import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Copy,
  Laptop,
  Lock,
  Radio,
  ShieldCheck,
  Smartphone,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { Settings, State } from "../../types";
import { useApp } from "../../store";
import {
  pairWithLanHost,
  parseLanQrPayload,
  pullFromLanHost,
  pushToLanHost,
  type LanSession,
} from "../../sync/lanSyncClient";
import { Btn, TextInput, cn } from "../../components/ui";
import type { RenderSectionFn } from "./shared";

interface LanStatus {
  running: boolean;
  lanIp: string;
  port: number;
  roomId: string;
  token: string;
  pubKeyB64: string;
  qrPayload: string;
  paired: boolean;
  peerName: string | null;
}

const MODES: {
  id: "off" | "lan" | "relay";
  title: string;
  badge: string;
  desc: string;
  icon: typeof WifiOff;
}[] = [
  {
    id: "off",
    title: "Off (100% Air-Gapped Local)",
    badge: "0 Network Calls",
    desc: "Zero network calls ever. Export encrypted .lifelog backup files and transfer via Syncthing, LocalSend, or USB.",
    icon: WifiOff,
  },
  {
    id: "lan",
    title: "Same-WiFi Direct (LAN)",
    badge: "0 Internet · Local Only",
    desc: "Desktop runs an ephemeral ECDH + AES-256-GCM HTTP server on your local Wi-Fi IP. No third-party relay.",
    icon: Wifi,
  },
  {
    id: "relay",
    title: "P2P E2EE Relay (WebRTC + ntfy)",
    badge: "Cross-Network E2EE",
    desc: "Works across mobile & home networks via ntfy.sh / ntfy.envs.net signaling with 6-digit SAS verification.",
    icon: Radio,
  },
];

export function SyncTab({
  section,
  patch,
  onOpenSecurityAudit,
}: {
  section: RenderSectionFn;
  patch: (p: Partial<Settings>) => void;
  onOpenSecurityAudit?: () => void;
}) {
  const { state, set, toast, openSyncDialog } = useApp();
  const syncMode = state.settings.syncMode ?? "off";
  const isElectron = typeof window !== "undefined" && !!window.electronAPI?.lanSyncStart;

  const [lanStatus, setLanStatus] = useState<LanStatus | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  // Client-side (Android / Web) LAN join state
  const [qrInput, setQrInput] = useState("");
  const [manualHost, setManualHost] = useState("");
  const [manualPort, setManualPort] = useState("");
  const [manualToken, setManualToken] = useState("");
  const [lanSession, setLanSession] = useState<LanSession | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isElectron || syncMode !== "lan") return;
    window.electronAPI?.lanSyncStatus?.().then((st) => {
      if (st) setLanStatus(st);
    }).catch(() => {});
  }, [isElectron, syncMode]);

  useEffect(() => {
    if (!lanStatus?.running || !lanStatus.qrPayload) {
      setQrDataUrl("");
      return;
    }
    QRCode.toDataURL(lanStatus.qrPayload, {
      margin: 1,
      width: 196,
      color: { dark: "#090A0E", light: "#F7F6F3" },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(""));
  }, [lanStatus?.running, lanStatus?.qrPayload]);

  const selectMode = async (mode: "off" | "lan" | "relay") => {
    patch({ syncMode: mode });
    if (mode !== "lan" && lanStatus?.running && window.electronAPI?.lanSyncStop) {
      await window.electronAPI.lanSyncStop().catch(() => {});
      setLanStatus((prev) => (prev ? { ...prev, running: false } : null));
    }
    if (mode === "off") toast("Sync disabled — 100% air-gapped mode active", "ok");
    if (mode === "lan") toast("Same-WiFi Direct (LAN) mode selected", "ok");
    if (mode === "relay") toast("P2P E2EE Relay mode selected", "ok");
  };

  const handleStartLanHost = async () => {
    if (!window.electronAPI?.lanSyncStart) return;
    setBusy(true);
    try {
      const st = await window.electronAPI.lanSyncStart();
      await window.electronAPI.lanSyncPushDelta({ state });
      setLanStatus(st);
      toast(`LAN Sync listening on ${st.lanIp}:${st.port}`, "ok");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to start LAN server", "err");
    } finally {
      setBusy(false);
    }
  };

  const handleStopLanHost = async () => {
    if (!window.electronAPI?.lanSyncStop) return;
    await window.electronAPI.lanSyncStop();
    setLanStatus(null);
    toast("Same-WiFi LAN server stopped", "warn");
  };

  const handleHostPushSnapshot = async () => {
    if (!window.electronAPI?.lanSyncPushDelta) return;
    await window.electronAPI.lanSyncPushDelta({ state });
    toast("Latest vault snapshot staged for paired phone", "ok");
  };

  const handleHostPullIncoming = async () => {
    if (!window.electronAPI?.lanSyncPullIncoming) return;
    const items = await window.electronAPI.lanSyncPullIncoming();
    if (!items || items.length === 0) {
      toast("No pending packets from paired device yet", "warn");
      return;
    }
    const latest = items[items.length - 1] as { state?: State };
    if (latest?.state && typeof latest.state === "object") {
      set(() => latest.state as State);
      toast("Applied encrypted vault update from paired device", "ok");
    } else {
      toast(`Received ${items.length} sync packet(s)`, "ok");
    }
  };

  const handleClientPair = async () => {
    setBusy(true);
    try {
      const parsed =
        parseLanQrPayload(qrInput) ??
        (manualHost.trim() && manualPort.trim() && manualToken.trim()
          ? {
              host: manualHost.trim(),
              port: Number(manualPort.trim()),
              roomId: "",
              token: manualToken.trim(),
            }
          : null);
      if (!parsed) {
        toast("Paste a lifelog-lan:// QR payload or enter IP, Port, and Token", "err");
        return;
      }
      const deviceLabel = state.settings.profileName
        ? `${state.settings.profileName}'s Device`
        : "LifeLog Client";
      const sess = await pairWithLanHost(parsed, deviceLabel);
      setLanSession(sess);
      toast(`Paired securely over Wi-Fi with ${sess.deviceName}`, "ok");
    } catch (err) {
      toast(err instanceof Error ? err.message : "LAN pairing failed", "err");
    } finally {
      setBusy(false);
    }
  };

  const handleClientPull = async () => {
    if (!lanSession) return;
    setBusy(true);
    try {
      const res = await pullFromLanHost<{ state?: State }>(lanSession);
      if (res?.data?.state) {
        set(() => res.data!.state as State);
        toast("Synced vault from Desktop over Same-WiFi LAN", "ok");
      } else {
        toast("Desktop host has not staged a snapshot yet", "warn");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "LAN pull failed", "err");
    } finally {
      setBusy(false);
    }
  };

  const handleClientPush = async () => {
    if (!lanSession) return;
    setBusy(true);
    try {
      await pushToLanHost(lanSession, { state });
      toast("Sent encrypted snapshot to Desktop over LAN", "ok");
    } catch (err) {
      toast(err instanceof Error ? err.message : "LAN push failed", "err");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {section(
        "Dual-Mode Device Sync",
        "Air-gapped by default — choose Same-WiFi LAN or P2P E2EE Relay only when needed",
        <div className="flex flex-col gap-3 pt-2">
          <div className="grid gap-3 md:grid-cols-3">
            {MODES.map((m) => {
              const Icon = m.icon;
              const active = syncMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMode(m.id)}
                  className={cn(
                    "flex flex-col gap-2 rounded-xl border p-3.5 text-left transition-colors cursor-pointer",
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-lg border",
                        active
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                          : "border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)]"
                      )}
                    >
                      <Icon size={16} />
                    </span>
                    <span
                      className={cn(
                        "chip !py-0.5 !px-2 text-[10px] font-bold",
                        active && "border-[var(--accent)] text-[var(--accent)]"
                      )}
                    >
                      {active ? "Active" : m.badge}
                    </span>
                  </div>
                  <div className="text-[13px] font-bold text-[var(--text)]">{m.title}</div>
                  <p className="text-[11.5px] leading-relaxed text-[var(--mut)]">{m.desc}</p>
                </button>
              );
            })}
          </div>

          {syncMode === "off" && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
              <div className="flex items-center gap-2.5 text-emerald-500 font-semibold">
                <ShieldCheck size={16} className="shrink-0" />
                <span>
                  Air-gapped mode enabled. Sync produces 0 network packets — use Data & Backup for encrypted `.lifelog` transfers.
                </span>
              </div>
            </div>
          )}

          {syncMode === "lan" && (
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4">
              {isElectron ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Laptop size={16} className="text-[var(--accent)]" />
                      <div>
                        <div className="text-[13px] font-bold">Desktop Same-WiFi Host</div>
                        <div className="text-[11px] text-[var(--mut)]">
                          Binds ephemerally to local Wi-Fi only · auto-stops after 30 min idle
                        </div>
                      </div>
                    </div>
                    {lanStatus?.running ? (
                      <Btn variant="danger" size="sm" onClick={handleStopLanHost}>
                        Stop LAN Server
                      </Btn>
                    ) : (
                      <Btn variant="primary" size="sm" disabled={busy} onClick={handleStartLanHost}>
                        <Wifi size={13} /> Start Same-WiFi Sync
                      </Btn>
                    )}
                  </div>

                  {lanStatus?.running && (
                    <div className="grid gap-4 sm:grid-cols-[200px_1fr] items-center pt-2 border-t border-[var(--line)]">
                      <div className="flex items-center justify-center rounded-xl border border-[var(--line)] bg-[#F7F6F3] p-2">
                        {qrDataUrl ? (
                          <img src={qrDataUrl} alt="LifeLog LAN Pairing QR" className="w-[180px] h-[180px]" />
                        ) : (
                          <span className="text-xs text-slate-500">Generating QR…</span>
                        )}
                      </div>
                      <div className="flex flex-col gap-2 text-xs">
                        <div className="font-mono text-[12px] font-bold text-[var(--text)]">
                          {lanStatus.lanIp}:{lanStatus.port}
                        </div>
                        <div className="text-[11px] text-[var(--mut)]">
                          One-time pairing code:{" "}
                          <span className="font-mono font-bold text-[var(--accent)]">{lanStatus.token}</span>
                        </div>
                        <div className="text-[11px] text-[var(--mut)]">
                          Status:{" "}
                          {lanStatus.paired ? (
                            <span className="font-bold text-emerald-500">
                              Paired with {lanStatus.peerName || "Device"}
                            </span>
                          ) : (
                            <span>Waiting for phone on same Wi-Fi…</span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <Btn
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              navigator.clipboard?.writeText(lanStatus.qrPayload);
                              setCopied(true);
                              setTimeout(() => setCopied(false), 1800);
                            }}
                          >
                            {copied ? <Check size={12} /> : <Copy size={12} />}
                            {copied ? "Copied URI" : "Copy Pairing URI"}
                          </Btn>
                          <Btn size="sm" variant="soft" onClick={handleHostPushSnapshot}>
                            <ArrowUpFromLine size={12} /> Stage Snapshot
                          </Btn>
                          <Btn size="sm" variant="soft" onClick={handleHostPullIncoming}>
                            <ArrowDownToLine size={12} /> Pull Incoming
                          </Btn>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <Smartphone size={16} className="text-[var(--accent)]" />
                    <div>
                      <div className="text-[13px] font-bold">Connect to Desktop Same-WiFi Host</div>
                      <div className="text-[11px] text-[var(--mut)]">
                        Paste the lifelog-lan:// pairing URI or enter Desktop LAN IP, Port & Token
                      </div>
                    </div>
                  </div>
                  <TextInput
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder="lifelog-lan://192.168.1.42:54321?room=...&token=..."
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <TextInput
                      value={manualHost}
                      onChange={(e) => setManualHost(e.target.value)}
                      placeholder="LAN IP (192.168.x.x)"
                    />
                    <TextInput
                      value={manualPort}
                      onChange={(e) => setManualPort(e.target.value)}
                      placeholder="Port"
                    />
                    <TextInput
                      value={manualToken}
                      onChange={(e) => setManualToken(e.target.value)}
                      placeholder="One-time token"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Btn size="sm" variant="primary" disabled={busy} onClick={handleClientPair}>
                      <Lock size={12} /> {lanSession ? "Re-Pair Host" : "Pair Over Wi-Fi"}
                    </Btn>
                    {lanSession && (
                      <>
                        <Btn size="sm" variant="soft" disabled={busy} onClick={handleClientPull}>
                          <ArrowDownToLine size={12} /> Pull from Desktop
                        </Btn>
                        <Btn size="sm" variant="outline" disabled={busy} onClick={handleClientPush}>
                          <ArrowUpFromLine size={12} /> Push to Desktop
                        </Btn>
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {syncMode === "relay" && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
              <div>
                <div className="text-[13px] font-bold">P2P Encrypted Relay (WebRTC + ntfy)</div>
                <div className="text-[11.5px] text-[var(--mut)]">
                  Uses ECDH P-256 + HKDF + 6-digit SAS code. Relay servers only see encrypted handshake envelopes.
                </div>
              </div>
              <Btn variant="primary" size="sm" onClick={openSyncDialog}>
                <Radio size={13} /> Open Sync & Pair Modal
              </Btn>
            </div>
          )}

          {onOpenSecurityAudit && (
            <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-[11.5px]">
              <span className="text-[var(--mut)]">
                Want to verify every outbound URL LifeLog can ever contact?
              </span>
              <button
                type="button"
                onClick={onOpenSecurityAudit}
                className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
              >
                View Network Calls Audit →
              </button>
            </div>
          )}
        </div>,
        true,
        undefined,
        false,
        syncMode === "off" ? "Off · Air-Gapped" : syncMode === "lan" ? "LAN Direct" : "E2EE Relay"
      )}
    </>
  );
}
