/**
 * Same-WiFi Direct LAN Sync Client (0 internet calls, uses Web Crypto ECDH P-256 + HKDF + AES-256-GCM).
 * Pairs directly with Desktop's local HTTP server (`lifelog-lan://IP:PORT?room=...&token=...&pk=...`).
 */

const HKDF_SALT = new TextEncoder().encode("lifelog-lan-sync-v1");

export interface LanPairInfo {
  host: string;
  port: number;
  roomId: string;
  token: string;
  peerPubKeyB64?: string;
}

export interface LanSession {
  baseUrl: string;
  roomId: string;
  sessionAuth: string;
  aesKey: CryptoKey;
  deviceName: string;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function parseLanQrPayload(raw: string): LanPairInfo | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("lifelog-lan://")) {
    try {
      const normalized = trimmed.replace(/^lifelog-lan:\/\//, "http://");
      const url = new URL(normalized);
      const host = url.hostname.trim();
      const port = Number(url.port);
      const roomId = url.searchParams.get("room") || "";
      const token = url.searchParams.get("token") || "";
      const peerPubKeyB64 = url.searchParams.get("pk") || undefined;
      if (!host || /\s/.test(host) || !Number.isInteger(port) || port < 1024 || port > 65535 || !token) {
        return null;
      }
      return { host, port, roomId, token, peerPubKeyB64 };
    } catch {
      return null;
    }
  }

  return null;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy.buffer;
}

async function deriveSessionAesKey(
  privateKey: CryptoKey,
  serverPubB64: string,
  roomId: string
): Promise<CryptoKey> {
  const serverRaw = b64ToBytes(serverPubB64);
  const serverPubKey = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(serverRaw),
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  const sharedBits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: serverPubKey },
    privateKey,
    256
  );
  const hkdfKey = await crypto.subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: toArrayBuffer(HKDF_SALT),
      info: toArrayBuffer(new TextEncoder().encode(roomId)),
    },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptEnvelope(
  aesKey: CryptoKey,
  roomId: string,
  payload: unknown
): Promise<{ iv: string; ct: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const pt = new TextEncoder().encode(JSON.stringify(payload));
  const aad = new TextEncoder().encode(roomId);
  const ctBuf = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv), additionalData: toArrayBuffer(aad) },
    aesKey,
    toArrayBuffer(pt)
  );
  return {
    iv: bytesToB64(iv),
    ct: bytesToB64(new Uint8Array(ctBuf)),
  };
}

export async function decryptEnvelope<T = unknown>(
  aesKey: CryptoKey,
  roomId: string,
  env: { iv: string; ct: string }
): Promise<T> {
  const iv = b64ToBytes(env.iv);
  if (iv.length !== 12) throw new Error("Invalid IV length");
  const ct = b64ToBytes(env.ct);
  const aad = new TextEncoder().encode(roomId);
  const ptBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv), additionalData: toArrayBuffer(aad) },
    aesKey,
    toArrayBuffer(ct)
  );
  return JSON.parse(new TextDecoder().decode(ptBuf)) as T;
}

export async function pairWithLanHost(
  info: LanPairInfo,
  deviceName = "LifeLog Mobile"
): Promise<LanSession> {
  const kp = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  );
  const pubRaw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const baseUrl = `http://${info.host}:${info.port}`;

  const res = await fetchWithTimeout(`${baseUrl}/pair`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token: info.token,
      peerPubKeyB64: bytesToB64(pubRaw),
      deviceName,
    }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error || `LAN pair failed (${res.status})`);
  }

  const data = await res.json();
  const serverPub = data.pubKeyB64 || info.peerPubKeyB64;
  if (!serverPub || !data.sessionAuth) {
    throw new Error("Incomplete pairing response from desktop host");
  }

  const roomId = data.roomId || info.roomId;
  const aesKey = await deriveSessionAesKey(kp.privateKey, serverPub, roomId);
  return {
    baseUrl,
    roomId,
    sessionAuth: data.sessionAuth,
    aesKey,
    deviceName: data.deviceName || "Desktop Host",
  };
}

export async function pullFromLanHost<T = unknown>(
  session: LanSession
): Promise<{ ts: number; data: T | null }> {
  const res = await fetchWithTimeout(`${session.baseUrl}/sync`, {
    method: "GET",
    headers: { "X-LifeLog-Session": session.sessionAuth },
  });
  if (!res.ok) throw new Error(`LAN pull failed (${res.status})`);
  const json = await res.json();
  return decryptEnvelope<{ ts: number; data: T | null }>(
    session.aesKey,
    session.roomId,
    json.envelope
  );
}

export async function pushToLanHost(session: LanSession, payload: unknown): Promise<void> {
  const hasNumericTs =
    payload !== null &&
    typeof payload === "object" &&
    typeof (payload as { ts?: unknown }).ts === "number";
  const outgoing = hasNumericTs ? payload : { ts: Date.now(), data: payload };
  const envelope = await encryptEnvelope(session.aesKey, session.roomId, outgoing);
  const res = await fetchWithTimeout(`${session.baseUrl}/sync`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-LifeLog-Session": session.sessionAuth,
    },
    body: JSON.stringify({ envelope }),
  });
  if (!res.ok) throw new Error(`LAN push failed (${res.status})`);
}
