import React, { useState, useEffect, useRef } from "react";
import QRCode from "qrcode";
import {
  Wifi,
  WifiOff,
  Check,
  Copy,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  Radio,
  Zap,
  ArrowRight,
  ArrowLeftRight,
  KeyRound,
  Lock,
  Trash2,
  CheckCircle2,
  GitMerge,
  Heart,
} from "lucide-react";
import { useApp } from "../store";
import { syncEngine } from "../sync/syncEngine";
import type { SyncStatus, SyncPeerInfo } from "../sync/syncTypes";
import { Modal, Btn, TextInput, Seg, cn } from "./ui";
import { triggerHaptic } from "../utils/native";
import { cleanSeedData, isSeedTask } from "../utils/cleanSeed";
import { DiffConflictModal } from "./DiffConflictModal";

interface SyncDialogProps {
  open: boolean;
  onClose: () => void;
}

export const SyncDialog: React.FC<SyncDialogProps> = ({ open, onClose }) => {
  const { state, set, toast, confirm } = useApp();
  const [status, setStatus] = useState<SyncStatus>(syncEngine.getStatus());
  const [peer, setPeer] = useState<SyncPeerInfo | null>(syncEngine.getConnectedPeer());
  
  const [activeTab, setActiveTab] = useState<"host" | "join">("host");
  
  const [deviceName, setDeviceName] = useState(
    state.settings.profileName
      ? `${state.settings.profileName}'s Device`
      : typeof navigator !== "undefined" && /android/i.test(navigator.userAgent)
      ? "Android Phone"
      : "Desktop Workstation"
  );

  // Zero-knowledge ECDH Room Code & SAS verification state
  const [roomCode, setRoomCode] = useState("");
  const [qrPayload, setQrPayload] = useState("");
  const [pinQrUrl, setPinQrUrl] = useState("");
  const [joinInput, setJoinInput] = useState("");
  const [pinStatus, setPinStatus] = useState<string | null>(null);
  const [sasCode, setSasCode] = useState<string | null>(syncEngine.getSasCode());
  const [sasApprovedLocal, setSasApprovedLocal] = useState<boolean>(syncEngine.isLocalSasApproved());
  const [isPinConnecting, setIsPinConnecting] = useState(false);
  const hostStopperRef = useRef<{ stop: () => void } | null>(null);

  // UI state
  const [copied, setCopied] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [diffModalOpen, setDiffModalOpen] = useState(false);

  // Listen to live sync status changes
  useEffect(() => {
    const unsub = syncEngine.onStatusChange((nextStatus, nextPeer, nextSas) => {
      setStatus(nextStatus);
      if (nextPeer) setPeer(nextPeer);
      if (nextSas !== undefined) setSasCode(nextSas);
      setSasApprovedLocal(syncEngine.isLocalSasApproved());
      if (nextStatus === "connected") {
        setErrorMsg(null);
        setPinStatus(null);
        setIsPinConnecting(false);
        triggerHaptic("success");
      }
    });
    return unsub;
  }, []);

  // Listen to remote peer disconnect event
  useEffect(() => {
    const unsub = syncEngine.onPeerDisconnect(() => {
      setMasterEstablished(false);
      setMasterRole("master");
      setMasterDeviceName("");
      setPeerSelectedRole(null);
      setRoomCode("");
      setQrPayload("");
      setPinQrUrl("");
      setPinStatus(null);
      setSasCode(null);
      setSasApprovedLocal(false);
      setIsPinConnecting(false);
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem("lifelog.sync.masterEstablished");
        localStorage.removeItem("lifelog.sync.masterRole");
        localStorage.removeItem("lifelog.sync.masterDeviceName");
      }
      triggerHaptic("warning");
      toast("Peer disconnected. Sync session ended.", "ok");
    });
    return unsub;
  }, []);

  // Cleanup active hosting on unmount or dialog close (only if not connected/verifying)
  useEffect(() => {
    if (!open && syncEngine.getStatus() !== "connected" && syncEngine.getStatus() !== "verifying") {
      hostStopperRef.current?.stop();
      hostStopperRef.current = null;
      setIsPinConnecting(false);
      setPinStatus(null);
    }
  }, [open]);

  // Generate QR code utility
  const generateQr = async (text: string): Promise<string> => {
    try {
      return await QRCode.toDataURL(text, {
        width: 256,
        margin: 1.5,
        color: {
          dark: "#000000",
          light: "#ffffff",
        },
      });
    } catch (err) {
      console.error("Failed to generate QR code:", err);
      return "";
    }
  };

  /* ------------------- Zero-Knowledge ECDH Pairing Handlers ------------------- */
  const handleStartPinHost = async () => {
    try {
      setErrorMsg(null);
      setIsPinConnecting(true);
      setPinStatus("Initializing ECDH P-256 session...");
      triggerHaptic("medium");

      const session = await syncEngine.hostSession(
        deviceName.trim() || "LifeLog Device",
        (msg) => setPinStatus(msg)
      );
      hostStopperRef.current = session;
      setRoomCode(session.roomCode);
      setQrPayload(session.qrPayload);

      const qr = await generateQr(session.qrPayload);
      setPinQrUrl(qr);
      setIsPinConnecting(false);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Failed to start hosting session.");
      setIsPinConnecting(false);
      setRoomCode("");
      setQrPayload("");
      setPinQrUrl("");
      triggerHaptic("warning");
    }
  };

  const handleStopPinHost = () => {
    hostStopperRef.current?.stop();
    hostStopperRef.current = null;
    setIsPinConnecting(false);
    setPinStatus(null);
    setRoomCode("");
    setQrPayload("");
    setPinQrUrl("");
    setSasCode(null);
    setSasApprovedLocal(false);
    syncEngine.disconnect(false).catch(() => {});
  };

  const handleJoinSession = async () => {
    const raw = joinInput.trim();
    const cleaned = raw.startsWith("lifelog-v2:")
      ? raw
      : raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

    if (!raw.startsWith("lifelog-v2:") && cleaned.length !== 8) {
      setErrorMsg("Enter the 8-character Room Code or paste a LifeLog QR payload.");
      return;
    }
    try {
      setErrorMsg(null);
      setIsPinConnecting(true);
      setPinStatus("Deriving ECDH P-256 session key...");
      triggerHaptic("medium");

      const res = await syncEngine.joinSessionByCodeOrQr(
        cleaned,
        deviceName.trim() || "LifeLog Device",
        (msg) => setPinStatus(msg)
      );
      setSasCode(res.sasCode);
      setSasApprovedLocal(res.qrPinned);
      setIsPinConnecting(false);
      setPinStatus(null);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || "Connection failed. Please verify the Room Code.");
      setIsPinConnecting(false);
      setPinStatus(null);
      triggerHaptic("warning");
    }
  };

  const handleApproveSas = async () => {
    try {
      setSasApprovedLocal(true);
      await syncEngine.approveSas();
      triggerHaptic("success");
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to approve verification code.");
    }
  };

  const MASTER_KEY = "lifelog.sync.masterEstablished";
  const MASTER_ROLE_KEY = "lifelog.sync.masterRole";
  const MASTER_DEVICE_KEY = "lifelog.sync.masterDeviceName";

  const [masterEstablished, setMasterEstablished] = useState<boolean>(() => {
    if (typeof localStorage === "undefined") return false;
    return !!localStorage.getItem(MASTER_KEY);
  });
  const [masterRole, setMasterRole] = useState<string>(() => {
    if (typeof localStorage === "undefined") return "master";
    return localStorage.getItem(MASTER_ROLE_KEY) || "master";
  });
  const [masterDeviceName, setMasterDeviceName] = useState<string>(() => {
    if (typeof localStorage === "undefined") return "";
    return localStorage.getItem(MASTER_DEVICE_KEY) || "";
  });
  const [syncDirection, setSyncDirection] = useState<"clone_to_peer" | "two_way">("clone_to_peer");
  const [peerSelectedRole, setPeerSelectedRole] = useState<{ mode: "clone_to_peer" | "two_way"; masterDeviceName: string } | null>(null);
  const [isApplyingSync, setIsApplyingSync] = useState(false);

  // Listen to remote peer establishing master setup
  useEffect(() => {
    const unsub = syncEngine.onMasterSetup((event) => {
      setMasterEstablished(true);
      setPeerSelectedRole(null);
      const role = event.mode === "clone_to_peer" ? "secondary" : "two_way";
      setMasterRole(role);
      setMasterDeviceName(event.masterDeviceName);
      toast(
        event.mode === "clone_to_peer"
          ? `Primary device (${event.masterDeviceName}) initialized sync! Data mirrored cleanly from 0.`
          : `Two-way sync link established by ${event.masterDeviceName}!`,
        "ok"
      );
    });
    return unsub;
  }, []);

  // Listen to live role selection by peer (first-connection dynamic reaction)
  useEffect(() => {
    const unsub = syncEngine.onRoleSelection((event) => {
      setPeerSelectedRole(event);
      triggerHaptic("medium");
      toast(
        event.mode === "clone_to_peer"
          ? `👑 ${event.masterDeviceName} claimed Primary Control!`
          : `🔄 ${event.masterDeviceName} selected Two-Way Merge!`,
        "ok"
      );
    });
    return unsub;
  }, []);

  const handleSelectDirection = (dir: "clone_to_peer" | "two_way") => {
    setSyncDirection(dir);
    setPeerSelectedRole(null);
    const myDevice = deviceName.trim() || "LifeLog Device";
    syncEngine.sendRoleSelection(dir, myDevice).catch(() => {});
  };

  const demoTasksCount = state?.tasks ? state.tasks.filter(isSeedTask).length : 0;
  const isConnectedOrSyncing = status === "connected" || status === "syncing";

  const handleExecuteSync = async () => {
    if (!state) return;
    setIsApplyingSync(true);
    const myDevice = deviceName.trim() || "LifeLog Device";
    try {
      triggerHaptic("medium");
      if (syncDirection === "clone_to_peer") {
        await syncEngine.forceCloneToPeer(state, myDevice);
        triggerHaptic("success");
        toast(`Master sync complete! Cloned this device's records to ${peer?.deviceName || "peer"}!`, "ok");
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(MASTER_KEY, "true");
          localStorage.setItem(MASTER_ROLE_KEY, "master");
          localStorage.setItem(MASTER_DEVICE_KEY, myDevice);
        }
        setMasterRole("master");
      } else {
        await syncEngine.broadcastFullState(state, true);
        await syncEngine.sendMasterSetupEvent("two_way", myDevice);
        triggerHaptic("success");
        toast("Two-way sync complete (sample demo items filtered)!", "ok");
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(MASTER_KEY, "true");
          localStorage.setItem(MASTER_ROLE_KEY, "two_way");
          localStorage.setItem(MASTER_DEVICE_KEY, myDevice);
        }
        setMasterRole("two_way");
      }
      setMasterEstablished(true);
    } catch (err: any) {
      toast("Sync failed: " + (err?.message || "network error"), "err");
    } finally {
      setIsApplyingSync(false);
    }
  };

  const handlePurgeDemoData = async () => {
    if (!state) return;
    const ok = await confirm({
      title: "Purge Injected Demo Data?",
      body: "This will remove sample tasks ('Hero section redesign', 'Timer engine...'), sample habits, and demo projects that were synced from a new install. Your personal tasks, habits, and notes will NOT be touched.",
      confirmLabel: "Purge Demo Data",
      danger: true,
    });
    if (!ok) return;
    const { cleanedState, stats } = cleanSeedData(state);
    set(() => cleanedState);
    triggerHaptic("medium");
    toast(`Cleaned ${stats.tasksRemoved} demo tasks, ${stats.habitsRemoved} habits & ${stats.projectsRemoved} demo projects!`, "ok");
  };

  const handleSyncFullState = async () => {
    try {
      triggerHaptic("medium");
      await syncEngine.broadcastFullState(state, true);
      toast("All data synchronized with peer!", "ok");
    } catch {
      toast("Failed to synchronize state.", "err");
    }
  };

  const handleDisconnect = async () => {
    triggerHaptic("warning");
    handleStopPinHost();
    await syncEngine.disconnect(true, true);
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(MASTER_KEY);
      localStorage.removeItem(MASTER_ROLE_KEY);
      localStorage.removeItem(MASTER_DEVICE_KEY);
    }
    setMasterEstablished(false);
    setMasterRole("master");
    setMasterDeviceName("");
    setPeerSelectedRole(null);
    setRoomCode("");
    setQrPayload("");
    setPinQrUrl("");
    setSasCode(null);
    setSasApprovedLocal(false);
    toast("Sync session disconnected.", "ok");
  };

  const copyToClipboard = (text: string, label = "Code") => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    triggerHaptic("light");
    toast(`${label} copied!`, "ok");
    setTimeout(() => setCopied(null), 2500);
  };

  return (
    <>
      <Modal
      open={open}
      onClose={() => {
        if (!isConnectedOrSyncing) {
          handleStopPinHost();
        }
        onClose();
      }}
      title="Peer-to-Peer Device Sync"
      width={620}
      footer={
        <div className="flex items-center justify-between w-full">
          <div className="flex items-center gap-1.5 text-xs text-[var(--mut)]">
            <ShieldCheck size={14} className="text-emerald-500" />
            <span>AES-GCM-256 Encrypted</span>
          </div>
          <Btn variant="ghost" onClick={onClose}>
            Close
          </Btn>
        </div>
      }
    >
      <div className="space-y-4 text-[13px]">
        {/* Error notification */}
        {errorMsg && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400 text-xs">
            <AlertCircle size={16} className="shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Demo Data Injected Warning Banner (Clean tool) */}
        {demoTasksCount > 0 && (
          <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 font-bold text-xs text-amber-400">
                <AlertCircle size={15} />
                <span>Detected {demoTasksCount} Sample Demo Tasks</span>
              </div>
              <p className="text-[11.5px] text-[var(--mut)]">
                Sample tasks from a fresh device were synced into this device. Click to purge them safely.
              </p>
            </div>
            <Btn size="sm" variant="danger" onClick={handlePurgeDemoData} className="shrink-0 gap-1 text-xs">
              <Trash2 size={12} /> Purge Demo Data
            </Btn>
          </div>
        )}

        {/* 1. Connected State View */}
        {isConnectedOrSyncing && (
          <div className="p-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                  <Wifi size={20} />
                  <span className="absolute -top-0.5 -right-0.5 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                  </span>
                </div>
                <div>
                  <div className="font-bold text-[14px] text-[var(--text)] flex items-center gap-2">
                    <span>{peer?.deviceName || "Connected Device"}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono">
                      LIVE P2P
                    </span>
                  </div>
                  <div className="text-[11.5px] text-[var(--mut)]">
                    Always Sync Active · Low Latency (&lt;50ms)
                  </div>
                </div>
              </div>

              <Btn variant="danger" size="sm" onClick={handleDisconnect}>
                <WifiOff size={13} /> Disconnect
              </Btn>
            </div>

            {/* Sync Direction & Device Role Selector (1st Connection Setup or Active Status) */}
            {!masterEstablished ? (
              peerSelectedRole && peerSelectedRole.mode === "clone_to_peer" ? (
                <div className="p-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-xs text-[var(--text)] flex items-center gap-1.5">
                      <span>👑</span> Primary Control Claimed by {peerSelectedRole.masterDeviceName}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--accent)] px-2 py-0.5 rounded-md bg-[var(--panel)] border border-[var(--line)]">
                      Secondary Replica
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[var(--mut)] leading-relaxed">
                    <strong>{peerSelectedRole.masterDeviceName}</strong> has been selected as the Primary Device. 
                    This device is configured as a secondary replica and will mirror all records starting from 0.
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex items-center gap-2 text-xs text-[var(--text)] font-mono">
                      <RefreshCw size={13} className="animate-spin text-[var(--accent)]" />
                      <span>Waiting for {peerSelectedRole.masterDeviceName} to initiate sync...</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectDirection("clone_to_peer")}
                      className="text-[11px] text-[var(--accent)] hover:underline font-semibold cursor-pointer"
                    >
                      Make This Device Primary Instead
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-[var(--line)] bg-[var(--panel)] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-xs text-[var(--text)] flex items-center gap-1.5">
                      <ArrowLeftRight size={14} className="text-[var(--accent)]" /> 1st Connection: Device In Control Setup
                    </span>
                    <span className="text-[10px] font-mono text-[var(--accent)] px-2 py-0.5 rounded-md bg-[var(--accent-soft)]">
                      Action Required
                    </span>
                  </div>
                  <p className="text-[11.5px] text-[var(--mut)] leading-relaxed">
                    To guarantee zero sync errors or leftover sample demo entries, select which device is in control for this initial connection. 
                    Choosing <b>This Device as Master</b> will wipe data on the peer and mirror your local data starting from 0.
                  </p>

                  <div className="grid grid-cols-1 gap-2">
                    <button
                      type="button"
                      onClick={() => handleSelectDirection("clone_to_peer")}
                      className={cn(
                        "flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer",
                        syncDirection === "clone_to_peer"
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                          : "border-[var(--line)] bg-[var(--panel2)] hover:border-[var(--line-hi)]"
                      )}
                    >
                      <span className="mt-0.5 h-4 w-4 rounded-full border border-[var(--line)] flex items-center justify-center shrink-0">
                        {syncDirection === "clone_to_peer" && <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-[var(--text)] flex items-center gap-1.5">
                          <span>👑 Make THIS Device Primary (Wipe Peer &amp; Start from 0)</span>
                          <span className="chip !py-0 !px-1.5 text-[9px] font-bold text-emerald-500 border-emerald-500/30">Recommended</span>
                        </div>
                        <p className="text-[11px] text-[var(--mut)] mt-1 leading-snug">
                          This device is in control. Peer device data is completely cleared to 0 and replaced with your local tasks, notes, and habits. Guaranteed zero sync conflicts.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectDirection("two_way")}
                      className={cn(
                        "flex items-start gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer",
                        syncDirection === "two_way"
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent)]"
                          : "border-[var(--line)] bg-[var(--panel2)] hover:border-[var(--line-hi)]"
                      )}
                    >
                      <span className="mt-0.5 h-4 w-4 rounded-full border border-[var(--line)] flex items-center justify-center shrink-0">
                        {syncDirection === "two_way" && <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-xs text-[var(--text)]">
                          🔄 Smart Two-Way Merge (Keep Both Devices)
                        </div>
                        <p className="text-[11px] text-[var(--mut)] mt-1 leading-snug">
                          Retains data on both devices and exchanges new entries bidirectionally while automatically filtering out fresh demo tasks.
                        </p>
                      </div>
                    </button>
                  </div>

                  <Btn
                    variant="primary"
                    className="w-full justify-center gap-1.5 py-2.5 text-xs font-bold"
                    onClick={handleExecuteSync}
                    disabled={isApplyingSync}
                  >
                    {isApplyingSync ? <RefreshCw size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                    <span>{isApplyingSync ? "Setting Up Initial Sync..." : syncDirection === "clone_to_peer" ? `Establish Master: Wipe ${peer?.deviceName || "Peer"} & Mirror from 0` : "Establish Two-Way Synchronized Link"}</span>
                  </Btn>
                </div>
              )
            ) : (
              <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                    <span className="font-bold text-xs text-emerald-400">
                      {masterRole === "secondary"
                        ? `Secondary Replica · Master: ${masterDeviceName || peer?.deviceName || "Device 1"}`
                        : masterRole === "two_way" || syncDirection === "two_way"
                        ? "Continuous Two-Way Sync Active"
                        : "Master Control Active (Single Source of Truth)"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof localStorage !== "undefined") {
                        localStorage.removeItem(MASTER_KEY);
                        localStorage.removeItem(MASTER_ROLE_KEY);
                        localStorage.removeItem(MASTER_DEVICE_KEY);
                      }
                      setMasterEstablished(false);
                    }}
                    className="text-[11px] text-[var(--accent)] hover:underline font-semibold cursor-pointer"
                  >
                    Change Control Mode
                  </button>
                </div>
                <p className="text-[11.5px] text-[var(--mut)] leading-snug">
                  {masterRole === "secondary"
                    ? `This device is synced as a secondary replica of ${masterDeviceName || peer?.deviceName || "Device 1"}. Local records are mirrored from the primary device. Settings remain isolated on each device.`
                    : masterRole === "two_way" || syncDirection === "two_way"
                    ? `Bidirectional synchronization is active with deletion tracking and demo item filtration. Settings remain isolated on each device.`
                    : `This device is authoritative. Changes replicate continuously to ${peer?.deviceName || "peer"}. Settings remain isolated on each device.`}
                </p>
                <div className="pt-1 flex items-center gap-2">
                  <Btn
                    variant="outline"
                    size="sm"
                    className="flex-1 justify-center gap-1.5 text-xs"
                    onClick={handleExecuteSync}
                    disabled={isApplyingSync}
                  >
                    {isApplyingSync ? <RefreshCw size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                    <span>{isApplyingSync ? "Syncing..." : "Force Sync Now"}</span>
                  </Btn>
                  <Btn
                    variant="soft"
                    size="sm"
                    className="justify-center gap-1.5 text-xs border border-amber-500/30 text-amber-500 bg-amber-500/10 hover:bg-amber-500/20"
                    onClick={() => setDiffModalOpen(true)}
                    title="Inspect and resolve 3-way differences"
                  >
                    <GitMerge size={13} />
                    <span>Conflict Diff</span>
                  </Btn>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs pt-1 border-t border-[var(--line)]">
              <div className="p-2 rounded-xl bg-[var(--panel2)]">
                <span className="text-[var(--mut)] block text-[10.5px]">Transport Link</span>
                <span className="font-semibold text-[var(--text)] flex items-center gap-1">
                  {syncEngine.getTransportType() === "webrtc" ? (
                    <>
                      <Zap size={13} className="text-amber-400 shrink-0" />
                      <span>Direct WebRTC P2P (0 Server Load)</span>
                    </>
                  ) : (
                    <>
                      <Radio size={13} className="text-emerald-400 shrink-0" />
                      <span>Encrypted Cloud Relay (Failover Active)</span>
                    </>
                  )}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-[var(--panel2)]">
                <span className="text-[var(--mut)] block text-[10.5px]">End-to-End Security</span>
                <span className="font-semibold text-emerald-400 flex items-center gap-1">
                  <ShieldCheck size={13} className="text-emerald-400 shrink-0" />
                  <span>AES-GCM-256 (E2EE)</span>
                </span>
              </div>
            </div>
          </div>
        )}

        {/* SAS Verification Gate (Required before any vault data moves on manual code pairing) */}
        {status === "verifying" && sasCode && (
          <div className="p-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 space-y-3 text-center">
            <div className="flex items-center justify-center gap-2 text-amber-400 font-bold text-xs uppercase tracking-wider">
              <ShieldCheck size={16} />
              <span>Verify Security Code on Both Devices</span>
            </div>
            <p className="text-[11.5px] text-[var(--mut)] leading-relaxed">
              Confirm this 6-digit ECDH verification code matches <strong>{peer?.deviceName || "your peer device"}</strong>. No vault data is transmitted until both devices approve.
            </p>
            <div className="inline-flex items-center gap-2 font-mono text-3xl font-bold tracking-[0.2em] text-[var(--text)] bg-[var(--bg)] px-6 py-3 rounded-2xl border border-[var(--line)]">
              <span>{sasCode.slice(0, 3)}</span>
              <span className="text-[var(--mut)] opacity-40">·</span>
              <span>{sasCode.slice(3, 6)}</span>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <Btn
                variant="primary"
                size="sm"
                onClick={handleApproveSas}
                disabled={sasApprovedLocal}
              >
                <CheckCircle2 size={14} />
                <span>{sasApprovedLocal ? "Approved — Waiting for Peer..." : "Codes Match — Approve Sync"}</span>
              </Btn>
              <Btn variant="danger" size="sm" onClick={handleDisconnect}>
                Abort
              </Btn>
            </div>
          </div>
        )}

        {/* Reconnecting banner if connecting */}
        {!isConnectedOrSyncing && status === "connecting" && !isPinConnecting && (
          <div className="p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[var(--accent)]">
              <RefreshCw size={14} className="animate-spin shrink-0" />
              <span>Establishing encrypted ECDH P-256 link...</span>
            </div>
            <Btn size="sm" variant="ghost" onClick={handleDisconnect} className="text-xs">
              Cancel
            </Btn>
          </div>
        )}

        {/* 2. Pairing Configuration View (when not connected or verifying) */}
        {!isConnectedOrSyncing && status !== "verifying" && (
          <div className="space-y-4">
            {/* Device Name input */}
            <div>
              <label className="text-xs font-semibold text-[var(--mut)] block mb-1">
                Your Device Name
              </label>
              <TextInput
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="e.g. My Phone / Workstation"
              />
            </div>

            {/* Role Seg Tabs */}
            <div className="flex justify-center">
              <Seg<"host" | "join">
                value={activeTab}
                onChange={(v) => {
                  handleStopPinHost();
                  setActiveTab(v);
                  setErrorMsg(null);
                }}
                options={[
                  { value: "host", label: "Host Session (Device 1)" },
                  { value: "join", label: "Join Session (Device 2)" },
                ]}
              />
            </div>

            <div className="space-y-4 pt-1">
              {activeTab === "host" ? (
                !roomCode ? (
                  <div className="text-center py-5 space-y-3">
                    <p className="text-xs text-[var(--mut)] max-w-sm mx-auto">
                      Generate a zero-knowledge ECDH P-256 session. Keys are derived locally and never sent to any relay server.
                    </p>
                    <Btn
                      variant="primary"
                      onClick={handleStartPinHost}
                      disabled={isPinConnecting}
                      className="mx-auto"
                    >
                      {isPinConnecting ? (
                        <>
                          <RefreshCw size={14} className="animate-spin" /> Initializing ECDH...
                        </>
                      ) : (
                        <>
                          <Radio size={14} /> Generate Room Code &amp; QR
                        </>
                      )}
                    </Btn>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl border border-[var(--line)] bg-[var(--panel2)] flex flex-col items-center text-center space-y-3">
                    <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                      Scan QR or Enter 8-Char Room Code on Device 2
                    </span>

                    <div className="flex items-center gap-2 font-mono text-2xl font-bold tracking-widest text-[var(--accent)] bg-[var(--bg)] px-6 py-3 rounded-2xl border border-[var(--line)] shadow-sm">
                      <span>{roomCode.slice(0, 4)}</span>
                      <span className="text-[var(--mut)] opacity-50">-</span>
                      <span>{roomCode.slice(4, 8)}</span>
                    </div>

                    {pinQrUrl && (
                      <div className="p-2.5 rounded-xl bg-white shadow-md inline-block my-1">
                        <img
                          src={pinQrUrl}
                          alt="ECDH Pinned Pairing QR Code"
                          className="w-40 h-40 object-contain"
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-2 text-xs text-[var(--mut)]">
                      <Radio size={14} className="animate-pulse text-[var(--accent)]" />
                      <span>{pinStatus || "Waiting for Device 2 to join..."}</span>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                      <Btn variant="soft" size="sm" onClick={() => copyToClipboard(roomCode, "Room Code")}>
                        {copied === "Room Code" ? <Check size={13} /> : <Copy size={13} />} Copy Code
                      </Btn>
                      {qrPayload && (
                        <Btn variant="soft" size="sm" onClick={() => copyToClipboard(qrPayload, "QR Link")}>
                          {copied === "QR Link" ? <Check size={13} /> : <Copy size={13} />} Copy Pinned Token
                        </Btn>
                      )}
                      <Btn variant="danger" size="sm" onClick={handleStopPinHost}>
                        Cancel
                      </Btn>
                    </div>
                  </div>
                )
              ) : (
                <div className="p-4 rounded-2xl border border-[var(--line)] bg-[var(--panel2)] flex flex-col items-center text-center space-y-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                    Enter 8-Char Room Code or Pinned Token
                  </span>

                  <input
                    type="text"
                    value={joinInput}
                    onChange={(e) => setJoinInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleJoinSession()}
                    placeholder="XXXX-XXXX or lifelog-v2:..."
                    className="inp text-center font-mono text-lg tracking-wider font-bold h-12 w-72 max-w-full"
                  />

                  {pinStatus && (
                    <div className="flex items-center gap-2 text-xs text-[var(--accent)] animate-pulse">
                      <RefreshCw size={13} className="animate-spin" />
                      <span>{pinStatus}</span>
                    </div>
                  )}

                  <Btn
                    variant="primary"
                    onClick={handleJoinSession}
                    disabled={!joinInput.trim() || isPinConnecting}
                    className="w-52 justify-center"
                  >
                    {isPinConnecting ? (
                      <>
                        <RefreshCw size={14} className="animate-spin" /> Connecting...
                      </>
                    ) : (
                      <>
                        <ArrowRight size={14} /> Connect Securely
                      </>
                    )}
                  </Btn>
                </div>
              )}
            </div>
          </div>
        )}

        {/* P2P Infrastructure & Community Support Notice */}
        <div className="mt-4 p-3 rounded-xl border border-amber-500/25 bg-amber-500/5 space-y-1.5 text-left">
          <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-amber-500">
            <Heart size={13} className="text-amber-500 shrink-0" />
            <span>P2P Relay Infrastructure & Community Support</span>
          </div>
          <p className="text-[10.5px] text-[var(--mut)] leading-relaxed">
            LifeLog syncs via direct Same-WiFi LAN (ECDH P-256 + AES-256-GCM, 0 internet calls) or opt-in end-to-end encrypted multi-relay failover (<code>ntfy.envs.net</code> / <code>ntfy.sh</code>) with zero plaintext ever leaving your devices. Please consider supporting server infrastructure via <a href="https://buymeacoffee.com/Krrish1411" target="_blank" rel="noopener noreferrer" className="text-amber-400 font-semibold underline">Buy Me a Coffee</a> to keep zero-cloud signaling free forever. If server costs outpace community donations, automated P2P cloud signaling may become a Pro tier feature, while manual file backups remain forever free.
          </p>
        </div>
      </div>
    </Modal>

    <DiffConflictModal
      open={diffModalOpen}
      onClose={() => setDiffModalOpen(false)}
      peerDeviceName={peer?.deviceName || "Paired Device"}
    />
  </>
);
};
