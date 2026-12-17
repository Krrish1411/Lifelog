import type { State, Task, Note, Habit, Project, Session, DayLog } from "../types";
import type { SyncMessage, SyncStatus, SyncPeerInfo, PartialStateDelta, EncryptedSyncPacket, SyncTransport, DeviceStats } from "./syncTypes";
import {
  encryptSyncMessage,
  decryptSyncMessage,
  generateRoomPairing,
  generateEphemeralKeyPair,
  exportPublicKeyB64,
  importPublicKeyB64,
  deriveSessionKey,
  base64UrlToBytes,
} from "./syncCrypto";
import { getActiveVaultKey } from "../security/masterKey";
import { decryptText } from "../utils/crypto";
import { cleanSeedData, isFreshSeedState } from "../utils/cleanSeed";

const SYNC_LEGACY_KEY = "lifelog.sync.activeSession";

export const RELAY_SERVERS = [
  "https://ntfy.envs.net",
  "https://ntfy.sh",
];

function detectPlatform(): SyncPeerInfo["platform"] {
  if (typeof navigator === "undefined") return "web";
  const ua = navigator.userAgent.toLowerCase();
  if (/android/i.test(ua)) return "android";
  if (/windows/i.test(ua)) return "windows";
  if (/linux/i.test(ua)) return "linux";
  if (/macintosh|mac os x/i.test(ua)) return "macos";
  return "web";
}

const STUN_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun3.l.google.com:19302" },
    { urls: "stun:stun4.l.google.com:19302" },
  ],
};

export interface HostSessionResult {
  roomId: string;
  roomCode: string;
  qrPayload: string;
  stop: () => void;
}

type SyncStatusListener = (status: SyncStatus, peer?: SyncPeerInfo, sasCode?: string | null) => void;
type StateApplyListener = (updater: (prev: State) => State) => void;

/**
 * Post JSON payload to relay servers in parallel for zero split-brain and resilient delivery.
 */
async function postRelay(
  topic: string,
  body: string,
  preferredRelay?: string
): Promise<{ ok: boolean; relayUrl: string; status: number }> {
  const servers = preferredRelay
    ? [preferredRelay, ...RELAY_SERVERS.filter((s) => s !== preferredRelay)]
    : RELAY_SERVERS;

  const promises = servers.map(async (base) => {
    try {
      const res = await fetch(`${base}/${topic}`, {
        method: "POST",
        body,
        headers: { "Content-Type": "application/json" },
      });
      return { ok: res.ok, relayUrl: base, status: res.status };
    } catch {
      return { ok: false, relayUrl: base, status: 0 };
    }
  });

  const results = await Promise.all(promises);
  const success = results.find((r) => r.ok);
  if (success) {
    return success;
  }
  return results[0] || { ok: false, relayUrl: servers[0], status: 0 };
}

/**
 * Query JSON messages from relay servers with automatic failover.
 */
async function queryRelayJson(
  topic: string,
  preferredRelay?: string
): Promise<{ data: any; relayUrl: string } | null> {
  const servers = preferredRelay
    ? [preferredRelay, ...RELAY_SERVERS.filter((s) => s !== preferredRelay)]
    : RELAY_SERVERS;

  for (const base of servers) {
    try {
      const res = await fetch(`${base}/${topic}/json?poll=1&since=all`);
      if (!res.ok) continue;
      const text = await res.text();
      const lines = text.trim().split("\n").filter(Boolean);
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          const evt = JSON.parse(lines[i]);
          if (evt.event === "message" && evt.message) {
            const parsed = JSON.parse(evt.message);
            if (parsed && parsed.hostPubB64 && parsed.hostPeer) {
              return { data: parsed, relayUrl: base };
            }
          }
        } catch {}
      }
    } catch {}
  }
  return null;
}

class WebRTCSyncEngine {
  private pc: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;

  // Ephemeral ECDH P-256 + HKDF-SHA256 session state (kept strictly in RAM)
  private sessionAesKey: CryptoKey | null = null;
  private myKeyPair: CryptoKeyPair | null = null;
  private myPubB64: string = "";
  private activeRoomId: string = "";
  private activeRoomCode: string = "";
  private pairingSaltBytes: Uint8Array | null = null;
  private sasCode: string | null = null;
  private localSasApproved: boolean = false;
  private peerSasApproved: boolean = false;
  private qrPinned: boolean = false;

  private status: SyncStatus = "idle";
  private connectedPeer: SyncPeerInfo | null = null;
  private transportType: SyncTransport = "relay";
  private statusListeners: Set<SyncStatusListener> = new Set();
  private stateApplyListeners: Set<StateApplyListener> = new Set();
  private masterSetupListeners: Set<(event: { mode: "clone_to_peer" | "two_way"; masterDeviceName: string }) => void> = new Set();
  private roleSelectionListeners: Set<(event: { mode: "clone_to_peer" | "two_way"; masterDeviceName: string }) => void> = new Set();
  private peerDisconnectListeners: Set<() => void> = new Set();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastHeartbeatReceived: number = Date.now();

  // Relay SSE / streaming state
  private eventSource: EventSource | null = null;
  private outgoingTopic: string = "";
  private incomingTopic: string = "";
  private isHost: boolean = false;
  private activeRelayServer: string = RELAY_SERVERS[0];
  private localStateGetter: (() => State | null) | null = null;
  private processedMessageIds: Set<string> = new Set();

  constructor() {
    if (typeof localStorage !== "undefined") {
      try {
        // Purge any legacy plaintext session secret
        localStorage.removeItem(SYNC_LEGACY_KEY);
      } catch {}
    }
  }

  public isSasVerified(): boolean {
    return !!this.sessionAesKey && (this.qrPinned || (this.localSasApproved && this.peerSasApproved));
  }

  public getSasCode(): string | null {
    return this.sasCode;
  }

  public isLocalSasApproved(): boolean {
    return this.localSasApproved;
  }

  public getLocalPeerInfo(overrideName?: string): SyncPeerInfo {
    const rnd = Array.from(crypto.getRandomValues(new Uint8Array(4)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return {
      deviceId: (this.isHost ? "host-" : "joiner-") + rnd,
      deviceName: overrideName || (this.isHost ? "Host Device" : "Joiner Device"),
      platform: detectPlatform(),
      connectedAt: Date.now(),
      stats: this.getLocalStats(),
      relayServer: this.activeRelayServer,
    };
  }

  public getStatus(): SyncStatus {
    return this.status;
  }

  public getConnectedPeer(): SyncPeerInfo | null {
    return this.connectedPeer;
  }

  public getTransportType(): SyncTransport {
    return this.transportType;
  }

  public registerLocalStateGetter(getter: () => State | null) {
    this.localStateGetter = getter;
  }

  public onStatusChange(listener: SyncStatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status, this.connectedPeer ?? undefined, this.sasCode);
    return () => this.statusListeners.delete(listener);
  }

  public onStateApply(listener: StateApplyListener): () => void {
    this.stateApplyListeners.add(listener);
    return () => this.stateApplyListeners.delete(listener);
  }

  public onMasterSetup(listener: (event: { mode: "clone_to_peer" | "two_way"; masterDeviceName: string }) => void): () => void {
    this.masterSetupListeners.add(listener);
    return () => this.masterSetupListeners.delete(listener);
  }

  public async sendMasterSetupEvent(mode: "clone_to_peer" | "two_way", masterDeviceName: string): Promise<void> {
    if (!this.isSasVerified()) return;
    await this.sendMessage({
      type: "MASTER_SETUP_EVENT",
      mode,
      masterDeviceName,
      timestamp: Date.now(),
    });
  }

  public onRoleSelection(listener: (event: { mode: "clone_to_peer" | "two_way"; masterDeviceName: string }) => void): () => void {
    this.roleSelectionListeners.add(listener);
    return () => this.roleSelectionListeners.delete(listener);
  }

  public onPeerDisconnect(listener: () => void): () => void {
    this.peerDisconnectListeners.add(listener);
    return () => this.peerDisconnectListeners.delete(listener);
  }

  public async sendRoleSelection(mode: "clone_to_peer" | "two_way", masterDeviceName: string): Promise<void> {
    if (!this.isSasVerified()) return;
    await this.sendMessage({
      type: "ROLE_SELECTION",
      mode,
      masterDeviceName,
      timestamp: Date.now(),
    });
  }

  /**
   * Called when user confirms the 6-digit SAS code matches on both devices.
   */
  public async approveSas(): Promise<void> {
    if (!this.sessionAesKey) return;
    this.localSasApproved = true;
    await this.sendEncryptedControlMessage({
      type: "SAS_APPROVED",
      timestamp: Date.now(),
    });
    if (this.peerSasApproved) {
      this.setStatus("connected", this.connectedPeer);
    } else {
      this.setStatus("verifying", this.connectedPeer);
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastHeartbeatReceived = Date.now();

    if (this.transportType === "webrtc") {
      this.heartbeatTimer = setInterval(() => {
        if (this.status !== "connected" || this.transportType !== "webrtc") {
          this.stopHeartbeat();
          return;
        }
        this.sendEncryptedControlMessage({ type: "PING", timestamp: Date.now() }).catch(() => {});
        if (Date.now() - this.lastHeartbeatReceived > 45000) {
          this.transportType = "relay";
          this.stopHeartbeat();
        }
      }, 25000);
    }
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private setStatus(status: SyncStatus, peer?: SyncPeerInfo | null) {
    this.status = status;
    if (peer !== undefined) this.connectedPeer = peer;
    if (status === "connected") {
      this.startHeartbeat();
    } else {
      this.stopHeartbeat();
    }
    for (const l of this.statusListeners) {
      l(this.status, this.connectedPeer ?? undefined, this.sasCode);
    }
  }

  private async extractMessagePayload(data: any): Promise<string> {
    if (data.attachment && data.attachment.url) {
      try {
        const res = await fetch(data.attachment.url);
        return await res.text();
      } catch (e) {
        console.warn("[Sync] Failed to fetch attachment payload from relay:", e);
        return "";
      }
    }
    return data.message || "";
  }

  private startRelayListener(topic: string, selfPeer: SyncPeerInfo, relayServer?: string) {
    if (this.eventSource) {
      try { this.eventSource.close(); } catch {}
      this.eventSource = null;
    }

    const base = relayServer || this.activeRelayServer || RELAY_SERVERS[0];
    const url = `${base}/${topic}/sse?since=all`;
    const es = new EventSource(url);
    this.eventSource = es;

    es.onmessage = async (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.event !== "message") return;

        if (data.id && this.processedMessageIds.has(data.id)) return;
        if (data.id) {
          this.processedMessageIds.add(data.id);
          if (this.processedMessageIds.size > 500) {
            const first = this.processedMessageIds.values().next().value;
            if (first) this.processedMessageIds.delete(first);
          }
        }

        const payload = await this.extractMessagePayload(data);
        if (!payload) return;

        const parsed = JSON.parse(payload);

        // Handle unencrypted ECDH public-key exchange packet on Host
        if (
          this.isHost &&
          parsed.type === "KEY_EXCHANGE" &&
          parsed.joinerPubB64 &&
          this.myKeyPair &&
          this.pairingSaltBytes
        ) {
          await this.handleJoinerKeyExchange(parsed, selfPeer);
          return;
        }

        if (!this.sessionAesKey) return;

        const packet = parsed as EncryptedSyncPacket;
        const msg = await decryptSyncMessage(packet, this.sessionAesKey, this.activeRoomId);
        await this.handleIncomingMessage(msg, selfPeer);
      } catch (err) {
        console.warn("[Sync] Error decoding incoming relay packet:", err);
      }
    };

    es.onerror = () => {
      // Browser EventSource automatically handles reconnect
    };
  }

  private async handleJoinerKeyExchange(
    kx: {
      joinerPeer: SyncPeerInfo;
      joinerPubB64: string;
      sdpAnswer?: string;
      qrPinned?: boolean;
    },
    selfPeer: SyncPeerInfo
  ) {
    if (!this.myKeyPair || !this.pairingSaltBytes) return;

    const peerPub = await importPublicKeyB64(kx.joinerPubB64);
    const { aesKey, sasCode } = await deriveSessionKey(
      this.myKeyPair.privateKey,
      peerPub,
      this.pairingSaltBytes,
      this.myPubB64,
      kx.joinerPubB64
    );

    this.sessionAesKey = aesKey;
    this.sasCode = sasCode;
    this.connectedPeer = kx.joinerPeer;
    this.qrPinned = !!kx.qrPinned;

    if (kx.qrPinned) {
      this.localSasApproved = true;
      this.peerSasApproved = true;
    }

    if (kx.sdpAnswer && this.pc && this.pc.signalingState !== "closed" && !this.pc.currentRemoteDescription) {
      try {
        const desc = JSON.parse(kx.sdpAnswer) as RTCSessionDescriptionInit;
        await this.pc.setRemoteDescription(desc);
      } catch (e) {
        console.warn("[Sync] Failed to set remote WebRTC answer:", e);
      }
    }

    await this.sendEncryptedControlMessage({
      type: "HANDSHAKE_ACK",
      peer: { ...selfPeer, stats: this.getLocalStats() },
      lastSyncTs: Date.now(),
    });

    if (this.isSasVerified()) {
      this.setStatus("connected", kx.joinerPeer);
    } else {
      this.setStatus("verifying", kx.joinerPeer);
    }
  }

  private waitForAllIceCandidates(pc: RTCPeerConnection, maxMs: number = 1200): Promise<void> {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === "complete") {
        resolve();
        return;
      }
      let timer: ReturnType<typeof setTimeout> | null = null;
      const check = () => {
        if (pc.iceGatheringState === "complete") {
          pc.removeEventListener("icegatheringstatechange", check);
          if (timer) clearTimeout(timer);
          resolve();
        }
      };
      pc.addEventListener("icegatheringstatechange", check);
      timer = setTimeout(() => {
        pc.removeEventListener("icegatheringstatechange", check);
        resolve();
      }, maxMs);
    });
  }

  private setupChannel(ch: RTCDataChannel) {
    this.channel = ch;
    ch.onopen = () => {
      this.transportType = "webrtc";
      if (this.isSasVerified()) {
        this.setStatus("connected", this.connectedPeer);
      }
      this.sendEncryptedControlMessage({
        type: "HANDSHAKE",
        peer: this.getLocalPeerInfo(),
        lastSyncTs: Date.now(),
        stats: this.getLocalStats(),
      }).catch(() => {});
    };

    ch.onclose = () => {
      this.channel = null;
      if (this.status === "connected") {
        this.transportType = "relay";
      }
    };

    ch.onerror = () => {
      if (this.status === "connected") {
        this.transportType = "relay";
      }
    };

    ch.onmessage = async (e) => {
      try {
        if (!this.sessionAesKey) return;
        const rawPacket = JSON.parse(e.data) as EncryptedSyncPacket;
        const msg = await decryptSyncMessage(rawPacket, this.sessionAesKey, this.activeRoomId);
        await this.handleIncomingMessage(msg);
      } catch (err) {
        console.error("[Sync] Error decoding WebRTC message:", err);
      }
    };
  }

  /**
   * Device 1 (Host): Generates ephemeral ECDH P-256 keypair, 128-bit CSPRNG roomId & salt,
   * and 8-char Base32 roomCode. NEVER posts any secret or AES key to the relay.
   */
  public async hostSession(
    deviceName: string,
    onProgress?: (msg: string) => void
  ): Promise<HostSessionResult> {
    await this.disconnect(false);
    this.processedMessageIds.clear();
    this.setStatus("connecting");
    this.isHost = true;
    this.transportType = "relay";

    const { roomId, roomCode, saltBytes, saltB64 } = generateRoomPairing();
    this.activeRoomId = roomId;
    this.activeRoomCode = roomCode;
    this.pairingSaltBytes = saltBytes;

    onProgress?.("Generating ephemeral ECDH P-256 keys...");
    this.myKeyPair = await generateEphemeralKeyPair();
    this.myPubB64 = await exportPublicKeyB64(this.myKeyPair.publicKey);

    this.outgoingTopic = `lifelog-v2-${roomId}-h2j`;
    this.incomingTopic = `lifelog-v2-${roomId}-j2h`;

    const hostPeer: SyncPeerInfo = {
      deviceId: this.getLocalPeerInfo(deviceName).deviceId,
      deviceName,
      platform: detectPlatform(),
      connectedAt: Date.now(),
      stats: this.getLocalStats(),
    };

    onProgress?.("Preparing direct WebRTC offer...");
    let sdpOfferStr = "";
    try {
      this.pc = new RTCPeerConnection(STUN_SERVERS);
      const ch = this.pc.createDataChannel("lifelog-sync", { ordered: true });
      this.setupChannel(ch);

      const offer = await this.pc.createOffer();
      await this.pc.setLocalDescription(offer);
      await this.waitForAllIceCandidates(this.pc, 1000);
      sdpOfferStr = JSON.stringify(this.pc.localDescription);
    } catch (e) {
      console.warn("[Sync] WebRTC offer generation error (will use relay fallback):", e);
    }

    onProgress?.("Publishing public ECDH handshake to relays...");

    // Zero-knowledge metadata: ONLY public key & WebRTC offer — NEVER any secret!
    const metaPayload = JSON.stringify({
      roomId,
      saltB64,
      hostPubB64: this.myPubB64,
      hostPeer,
      sdpOffer: sdpOfferStr || undefined,
      createdAt: Date.now(),
    });

    const postRes = await postRelay(`lifelog-v2-${roomId}-meta`, metaPayload);
    await postRelay(`lifelog-v2-${roomCode}-meta`, metaPayload, postRes.relayUrl);
    this.activeRelayServer = postRes.relayUrl;

    onProgress?.("Waiting for Device 2 to scan QR or enter Room Code...");
    this.startRelayListener(this.incomingTopic, hostPeer, this.activeRelayServer);

    const qrPayload = `lifelog-v2:${roomId}:${saltB64}:${this.myPubB64}`;

    return {
      roomId,
      roomCode,
      qrPayload,
      stop: () => {
        if (this.status !== "connected" && this.status !== "verifying") {
          this.disconnect(false).catch(() => {});
        }
      },
    };
  }

  /**
   * Device 2 (Joiner): Connects via QR payload (`lifelog-v2:roomId:saltB64:hostPubB64`)
   * or 8-char Base32 Room Code, derives ECDH+HKDF AES-GCM key locally, and sends ONLY its public key.
   */
  public async joinSessionByCodeOrQr(
    input: string,
    deviceName: string,
    onProgress?: (msg: string) => void
  ): Promise<{ sasCode: string; qrPinned: boolean }> {
    await this.disconnect(false);
    this.processedMessageIds.clear();
    this.setStatus("connecting");
    this.isHost = false;
    this.transportType = "relay";

    const trimmed = input.trim();
    let roomId = "";
    let saltB64 = "";
    let pinnedHostPubB64 = "";
    let isQr = false;

    if (trimmed.startsWith("lifelog-v2:")) {
      const parts = trimmed.split(":");
      if (parts.length < 4) {
        throw new Error("Invalid LifeLog v2 QR pairing payload.");
      }
      roomId = parts[1];
      saltB64 = parts[2];
      pinnedHostPubB64 = parts[3];
      isQr = true;
    }

    const cleanCode = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const lookupTopic = isQr ? `lifelog-v2-${roomId}-meta` : `lifelog-v2-${cleanCode}-meta`;

    onProgress?.("Locating host public handshake...");
    let metaResult: { data: any; relayUrl: string } | null = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      metaResult = await queryRelayJson(lookupTopic);
      if (metaResult && metaResult.data?.hostPubB64 && metaResult.data?.hostPeer) break;
      await new Promise((r) => setTimeout(r, 600));
    }

    if (!metaResult || !metaResult.data) {
      throw new Error("No active host session found. Verify the Room Code or QR is still open on Host.");
    }

    const meta = metaResult.data;
    if (isQr && meta.hostPubB64 !== pinnedHostPubB64) {
      throw new Error("Host public key mismatch — possible relay tampering detected. Aborting.");
    }

    const effectiveRoomId = roomId || meta.roomId;
    const effectiveSaltB64 = saltB64 || meta.saltB64;
    const effectiveHostPubB64 = pinnedHostPubB64 || meta.hostPubB64;

    if (!effectiveRoomId || !effectiveSaltB64 || !effectiveHostPubB64) {
      throw new Error("Incomplete host ECDH handshake payload.");
    }

    this.activeRoomId = effectiveRoomId;
    this.activeRelayServer = metaResult.relayUrl;
    this.pairingSaltBytes = base64UrlToBytes(effectiveSaltB64);
    this.outgoingTopic = `lifelog-v2-${effectiveRoomId}-j2h`;
    this.incomingTopic = `lifelog-v2-${effectiveRoomId}-h2j`;
    this.qrPinned = isQr;

    onProgress?.("Deriving ECDH P-256 + HKDF-SHA256 session key...");
    this.myKeyPair = await generateEphemeralKeyPair();
    this.myPubB64 = await exportPublicKeyB64(this.myKeyPair.publicKey);
    const hostPub = await importPublicKeyB64(effectiveHostPubB64);

    const { aesKey, sasCode } = await deriveSessionKey(
      this.myKeyPair.privateKey,
      hostPub,
      this.pairingSaltBytes,
      this.myPubB64,
      effectiveHostPubB64
    );

    this.sessionAesKey = aesKey;
    this.sasCode = sasCode;
    if (isQr) {
      this.localSasApproved = true;
      this.peerSasApproved = true;
    }

    const joinerPeer: SyncPeerInfo = {
      deviceId: this.getLocalPeerInfo(deviceName).deviceId,
      deviceName,
      platform: detectPlatform(),
      connectedAt: Date.now(),
      stats: this.getLocalStats(),
    };

    this.startRelayListener(this.incomingTopic, joinerPeer, this.activeRelayServer);

    let sdpAnswerStr = "";
    if (meta.sdpOffer) {
      try {
        this.pc = new RTCPeerConnection(STUN_SERVERS);
        this.pc.ondatachannel = (e) => {
          this.setupChannel(e.channel);
        };
        const remoteDesc = JSON.parse(meta.sdpOffer) as RTCSessionDescriptionInit;
        await this.pc.setRemoteDescription(remoteDesc);
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        await this.waitForAllIceCandidates(this.pc, 1000);
        sdpAnswerStr = JSON.stringify(this.pc.localDescription);
      } catch (e) {
        console.warn("[Sync] WebRTC answer negotiation failed (relay will handle sync):", e);
      }
    }

    onProgress?.("Sending public ECDH key to Host...");
    // Publish ONLY Joiner public key + SDP answer — NEVER any secret!
    await postRelay(
      this.outgoingTopic,
      JSON.stringify({
        type: "KEY_EXCHANGE",
        joinerPeer,
        joinerPubB64: this.myPubB64,
        sdpAnswer: sdpAnswerStr || undefined,
        qrPinned: isQr,
      }),
      this.activeRelayServer
    );

    this.connectedPeer = meta.hostPeer;
    if (isQr) {
      this.setStatus("connected", meta.hostPeer);
      onProgress?.(`Verified & connected to ${meta.hostPeer.deviceName}!`);
    } else {
      this.setStatus("verifying", meta.hostPeer);
      onProgress?.(`Verify 6-digit SAS code (${sasCode}) on both devices before syncing.`);
    }

    return { sasCode, qrPinned: isQr };
  }

  private async sendEncryptedControlMessage(msg: SyncMessage): Promise<void> {
    if (!this.sessionAesKey) return;
    if (this.channel && this.channel.readyState === "open") {
      try {
        const packet = await encryptSyncMessage(msg, this.sessionAesKey, this.activeRoomId);
        this.channel.send(JSON.stringify(packet));
        return;
      } catch {
        this.transportType = "relay";
      }
    }
    if (this.outgoingTopic) {
      const packet = await encryptSyncMessage(msg, this.sessionAesKey, this.activeRoomId);
      const res = await postRelay(this.outgoingTopic, JSON.stringify(packet), this.activeRelayServer);
      if (res.ok && res.relayUrl !== this.activeRelayServer) {
        this.activeRelayServer = res.relayUrl;
      }
    }
  }

  /* ------------------- Unified Messaging & State Synchronization ------------------- */

  public async sendMessage(msg: SyncMessage): Promise<void> {
    // Hard gate: NEVER transmit vault data before SAS confirmation or QR public-key pin match
    if (!this.isSasVerified()) {
      throw new Error("Session not verified yet. Confirm the 6-digit SAS code before transmitting data.");
    }
    await this.sendEncryptedControlMessage(msg);
  }

  public async broadcastDelta(delta: PartialStateDelta): Promise<void> {
    if (this.status !== "connected" || !this.isSasVerified()) return;
    await this.sendMessage({
      type: "DELTA_STATE",
      delta,
      timestamp: Date.now(),
    });
  }

  public getLocalStats(): DeviceStats {
    const s = this.localStateGetter ? this.localStateGetter() : null;
    if (!s) {
      return { taskCount: 0, projectCount: 0, habitCount: 0, noteCount: 0, isFreshSeed: false };
    }
    return {
      taskCount: s.tasks ? s.tasks.length : 0,
      projectCount: s.projects ? s.projects.length : 0,
      habitCount: s.habits ? s.habits.length : 0,
      noteCount: s.notes ? s.notes.length : 0,
      isFreshSeed: isFreshSeedState(s),
    };
  }

  public async forceCloneToPeer(state: State, masterDeviceName?: string): Promise<void> {
    if (this.status !== "connected" || !this.isSasVerified()) return;
    this.setStatus("syncing");
    try {
      let payloadState = state;
      if (state.notes && state.notes.length > 0) {
        try {
          const key = await getActiveVaultKey();
          const safeNotes = await Promise.all(
            state.notes.map(async (n) => {
              if (n.blob && n.blob.plain === undefined && (n.blob.d || n.blob.iv)) {
                try {
                  const text = await decryptText(key, n.blob);
                  if (text && !text.startsWith("(decryption failed)")) {
                    return { ...n, blob: { ...n.blob, plain: text } };
                  }
                } catch {}
              }
              return n;
            })
          );
          payloadState = { ...state, notes: safeNotes };
        } catch {}
      }

      const devName = masterDeviceName || "Primary Device";
      await this.sendMessage({
        type: "FORCE_REPLACE_STATE",
        state: payloadState,
        masterDeviceName: devName,
        timestamp: Date.now(),
      });
      await this.sendMasterSetupEvent("clone_to_peer", devName);
    } finally {
      this.setStatus("connected");
    }
  }

  public async broadcastFullState(state: State, filterSeed = true): Promise<void> {
    if (this.status !== "connected" || !this.isSasVerified()) return;
    this.setStatus("syncing");
    try {
      let payloadState = state;
      if (state.notes && state.notes.length > 0) {
        try {
          const key = await getActiveVaultKey();
          const safeNotes = await Promise.all(
            state.notes.map(async (n) => {
              if (n.blob && n.blob.plain === undefined && (n.blob.d || n.blob.iv)) {
                try {
                  const text = await decryptText(key, n.blob);
                  if (text && !text.startsWith("(decryption failed)")) {
                    return { ...n, blob: { ...n.blob, plain: text } };
                  }
                } catch {}
              }
              return n;
            })
          );
          payloadState = { ...state, notes: safeNotes };
        } catch {}
      }

      await this.sendMessage({
        type: "FULL_STATE",
        state: payloadState,
        timestamp: Date.now(),
        filterSeed,
      });
    } finally {
      this.setStatus("connected");
    }
  }

  private async handleIncomingMessage(msg: SyncMessage, selfPeer?: SyncPeerInfo) {
    this.lastHeartbeatReceived = Date.now();

    if (msg.type === "SAS_APPROVED") {
      this.peerSasApproved = true;
      if (this.isSasVerified()) {
        this.setStatus("connected", this.connectedPeer);
      }
      return;
    }

    if (msg.type === "PING") {
      this.sendEncryptedControlMessage({ type: "PONG", timestamp: Date.now() }).catch(() => {});
      return;
    }

    if (msg.type === "PONG") {
      return;
    }

    if (msg.type === "HANDSHAKE") {
      this.connectedPeer = msg.peer;
      const replyPeer = selfPeer || this.getLocalPeerInfo();
      await this.sendEncryptedControlMessage({
        type: "HANDSHAKE_ACK",
        peer: { ...replyPeer, stats: this.getLocalStats() },
        lastSyncTs: Date.now(),
      });
      if (this.isSasVerified()) {
        this.setStatus("connected", msg.peer);
      } else {
        this.setStatus("verifying", msg.peer);
      }
      return;
    }

    if (msg.type === "HANDSHAKE_ACK") {
      this.connectedPeer = msg.peer;
      if (this.isSasVerified()) {
        this.setStatus("connected", msg.peer);
      } else {
        this.setStatus("verifying", msg.peer);
      }
      return;
    }

    if (msg.type === "DISCONNECT") {
      await this.disconnect(false, false);
      for (const l of this.peerDisconnectListeners) {
        try { l(); } catch {}
      }
      return;
    }

    // Refuse ALL vault data packets until SAS / QR pin is verified
    if (!this.isSasVerified()) {
      console.warn("[Sync] Ignored vault packet prior to SAS verification:", msg.type);
      return;
    }

    if (msg.type === "ROLE_SELECTION") {
      const masterName = msg.masterDeviceName || this.connectedPeer?.deviceName || "Primary Device";
      for (const l of this.roleSelectionListeners) {
        l({ mode: msg.mode, masterDeviceName: masterName });
      }
      return;
    }

    if (msg.type === "FORCE_REPLACE_STATE") {
      this.setStatus("syncing");
      this.dispatchStateMerge((local) => ({
        ...msg.state,
        settings: local.settings,
      }));
      const masterName = msg.masterDeviceName || this.connectedPeer?.deviceName || "Primary Device";
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("lifelog.sync.masterEstablished", "true");
        localStorage.setItem("lifelog.sync.masterRole", "secondary");
        localStorage.setItem("lifelog.sync.masterDeviceName", masterName);
      }
      for (const l of this.masterSetupListeners) {
        l({ mode: "clone_to_peer", masterDeviceName: masterName });
      }
      this.setStatus("connected");
      return;
    }

    if (msg.type === "MASTER_SETUP_EVENT") {
      const masterName = msg.masterDeviceName || this.connectedPeer?.deviceName || "Primary Device";
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("lifelog.sync.masterEstablished", "true");
        localStorage.setItem("lifelog.sync.masterRole", msg.mode === "clone_to_peer" ? "secondary" : "two_way");
        localStorage.setItem("lifelog.sync.masterDeviceName", masterName);
      }
      for (const l of this.masterSetupListeners) {
        l({ mode: msg.mode, masterDeviceName: masterName });
      }
      return;
    }

    if (msg.type === "FULL_STATE") {
      this.setStatus("syncing");
      const remoteState = msg.filterSeed ? cleanSeedData(msg.state).cleanedState : msg.state;
      this.dispatchStateMerge((local) => {
        const cleanLocal = msg.filterSeed ? cleanSeedData(local).cleanedState : local;
        return mergeFullState(cleanLocal, remoteState);
      });
      this.setStatus("connected");
      return;
    }

    if (msg.type === "DELTA_STATE") {
      this.dispatchStateMerge((local) => mergeDelta(local, msg.delta));
      return;
    }
  }

  private dispatchStateMerge(updater: (prev: State) => State) {
    for (const l of this.stateApplyListeners) {
      l(updater);
    }
  }

  public async disconnect(notifyPeer: boolean = true, forgetSession: boolean = false): Promise<void> {
    this.stopHeartbeat();

    if (notifyPeer && (this.status === "connected" || this.status === "syncing" || this.status === "verifying") && this.sessionAesKey) {
      try {
        await this.sendEncryptedControlMessage({
          type: "DISCONNECT",
          timestamp: Date.now(),
        });
        await new Promise((r) => setTimeout(r, 120));
      } catch (err) {
        console.warn("[Sync] Error dispatching disconnect packet:", err);
      }
    }

    if (this.eventSource) {
      try { this.eventSource.close(); } catch {}
      this.eventSource = null;
    }
    if (this.channel) {
      try { this.channel.close(); } catch {}
      this.channel = null;
    }
    if (this.pc) {
      try { this.pc.close(); } catch {}
      this.pc = null;
    }

    if (forgetSession && typeof localStorage !== "undefined") {
      try {
        localStorage.removeItem(SYNC_LEGACY_KEY);
        localStorage.removeItem("lifelog.sync.masterEstablished");
        localStorage.removeItem("lifelog.sync.masterRole");
        localStorage.removeItem("lifelog.sync.masterDeviceName");
      } catch {}
    }

    this.sessionAesKey = null;
    this.myKeyPair = null;
    this.myPubB64 = "";
    this.activeRoomId = "";
    this.activeRoomCode = "";
    this.pairingSaltBytes = null;
    this.sasCode = null;
    this.localSasApproved = false;
    this.peerSasApproved = false;
    this.qrPinned = false;
    this.outgoingTopic = "";
    this.incomingTopic = "";
    this.isHost = false;
    this.transportType = "relay";
    this.processedMessageIds.clear();
    this.setStatus("idle", null);
  }
}

export function getSessionLatestTs(s: Session): number {
  let ts = s.startedAt;
  if (s.updatedAt) ts = Math.max(ts, s.updatedAt);
  if (s.endedAt) ts = Math.max(ts, s.endedAt);
  for (const p of s.pauses) {
    ts = Math.max(ts, p.at);
    if (p.resumeAt) ts = Math.max(ts, p.resumeAt);
  }
  return ts;
}

export function sanitizeSessions(sessions: Session[]): Session[] {
  let latestRunning: Session | null = null;
  let latestRunningTs = -1;

  for (const s of sessions) {
    if (s.status === "running") {
      const ts = getSessionLatestTs(s);
      if (ts > latestRunningTs) {
        latestRunningTs = ts;
        latestRunning = s;
      }
    }
  }

  if (!latestRunning) return sessions;

  return sessions.map((s) => {
    if (s.status === "running" && s.id !== latestRunning!.id) {
      return {
        ...s,
        status: "stopped",
        endedAt: s.endedAt || latestRunning!.startedAt,
        updatedAt: Math.max(s.updatedAt || 0, latestRunning!.startedAt),
      };
    }
    return s;
  });
}

export function mergeFullState(local: State, remote: State): State {
  const mergedDeleted = {
    notes: { ...(local.deleted?.notes ?? {}), ...(remote.deleted?.notes ?? {}) },
    tasks: { ...(local.deleted?.tasks ?? {}), ...(remote.deleted?.tasks ?? {}) },
    projects: { ...(local.deleted?.projects ?? {}), ...(remote.deleted?.projects ?? {}) },
    habits: { ...(local.deleted?.habits ?? {}), ...(remote.deleted?.habits ?? {}) },
  };

  let mergedTasks = mergeList(local.tasks, remote.tasks, (t) => t.doneAt ?? t.createdAt);
  let mergedNotes = mergeList(local.notes, remote.notes, (n) => n.updatedAt ?? n.createdAt);
  let mergedProjects = mergeList(local.projects, remote.projects, (p) => p.createdAt);
  let mergedHabits = mergeList(local.habits, remote.habits, (h) => h.createdAt);
  let mergedSessions = sanitizeSessions(
    mergeList(local.sessions, remote.sessions, getSessionLatestTs)
  );

  if (mergedDeleted.notes) {
    mergedNotes = mergedNotes.filter((n) => {
      const delAt = mergedDeleted.notes[n.id];
      if (!delAt) return true;
      return (n.updatedAt ?? n.createdAt) > delAt;
    });
  }
  if (mergedDeleted.tasks) {
    mergedTasks = mergedTasks.filter((t) => {
      const delAt = mergedDeleted.tasks[t.id];
      if (!delAt) return true;
      return t.createdAt > delAt;
    });
  }
  if (mergedDeleted.projects) {
    mergedProjects = mergedProjects.filter((p) => {
      const delAt = mergedDeleted.projects[p.id];
      if (!delAt) return true;
      return p.createdAt > delAt;
    });
  }
  if (mergedDeleted.habits) {
    mergedHabits = mergedHabits.filter((h) => {
      const delAt = mergedDeleted.habits[h.id];
      if (!delAt) return true;
      return h.createdAt > delAt;
    });
  }

  const mergedDayLogs = { ...local.dayLogs };
  for (const [day, rLog] of Object.entries(remote.dayLogs ?? {})) {
    const lLog = mergedDayLogs[day];
    if (!lLog || (rLog.updatedAt ?? 0) >= (lLog.updatedAt ?? 0)) {
      mergedDayLogs[day] = rLog;
    }
  }

  return {
    ...local,
    tasks: mergedTasks,
    notes: mergedNotes,
    projects: mergedProjects,
    habits: mergedHabits,
    sessions: mergedSessions,
    dayLogs: mergedDayLogs,
    folders: mergeList(local.folders, remote.folders, () => 0),
    deleted: mergedDeleted,
    settings: local.settings,
  };
}

export function mergeDelta(local: State, delta: PartialStateDelta): State {
  let next = { ...local };

  if (delta.tasks) {
    next.tasks = mergeList(next.tasks, delta.tasks, (t) => t.doneAt ?? t.createdAt);
  }
  if (delta.notes) {
    next.notes = mergeList(next.notes, delta.notes, (n) => n.updatedAt ?? n.createdAt);
  }
  if (delta.projects) {
    next.projects = mergeList(next.projects, delta.projects, (p) => p.createdAt);
  }
  if (delta.habits) {
    next.habits = mergeList(next.habits, delta.habits, (h) => h.createdAt);
  }
  if (delta.sessions) {
    next.sessions = sanitizeSessions(
      mergeList(next.sessions, delta.sessions, getSessionLatestTs)
    );
  }
  if (delta.dayLogs) {
    next.dayLogs = { ...next.dayLogs, ...delta.dayLogs };
  }
  if (delta.deletedTaskIds?.length) {
    next.tasks = next.tasks.filter((t) => !delta.deletedTaskIds!.includes(t.id));
  }
  if (delta.deletedNoteIds?.length) {
    next.notes = next.notes.filter((n) => !delta.deletedNoteIds!.includes(n.id));
  }
  if (delta.deletedHabitIds?.length) {
    next.habits = next.habits.filter((h) => !delta.deletedHabitIds!.includes(h.id));
  }
  if (delta.deletedProjectIds?.length) {
    next.projects = next.projects.filter((p) => !delta.deletedProjectIds!.includes(p.id));
  }

  return next;
}

function mergeList<T extends { id: string }>(
  localList: T[],
  remoteList: T[],
  getTs: (item: T) => number
): T[] {
  const map = new Map<string, T>();
  for (const item of localList) map.set(item.id, item);
  for (const rItem of remoteList) {
    const lItem = map.get(rItem.id);
    if (!lItem || getTs(rItem) >= getTs(lItem)) {
      map.set(rItem.id, rItem);
    }
  }
  return Array.from(map.values());
}

export const syncEngine = new WebRTCSyncEngine();
