import { useState } from "react";
import { Capacitor } from "@capacitor/core";
import { AlertCircle, Download, FolderOpen, Heart, Lock, Radio, RefreshCw, ShieldCheck, Trash2, Upload } from "lucide-react";
import { DEFAULT_SETTINGS, STATE_VERSION, type State } from "../../types";
import { useApp } from "../../store";
import { decryptBackup, decryptEnvelope, decryptText, encryptBackup } from "../../utils/crypto";
import { getActiveVaultKey } from "../../security/masterKey";
import { exportVaultBackup, importVaultBackupFromFile, wipeAllDatabaseData } from "../../db/database";
import { download, todayIso } from "../../utils/core";
import { clearIDB, saveErasedFlag } from "../../utils/idb";
import { cleanSeedData, isSeedTask } from "../../utils/cleanSeed";
import { triggerHaptic } from "../../utils/native";
import {
  DEFAULT_AUTO_BACKUP_LIMIT,
  MAX_AUTO_BACKUP_LIMIT,
  MIN_AUTO_BACKUP_LIMIT,
  flushPendingAutoBackup,
  getLastAutoBackupMeta,
  getStoredAutoBackupLimit,
  hasWebBackupDirectory,
  isAutoBackupEnabled,
  selectWebBackupDirectory,
  setAutoBackupEnabled,
  setStoredAutoBackupLimit,
  stageAutoBackup,
} from "../../utils/autoBackup";
import { Btn, Modal, Toggle } from "../../components/ui";
import { HoldToConfirmButton } from "../../ui/MotionPrimitives";
import type { RenderSectionFn } from "./shared";

export function DataBackupTab({ section }: { section: RenderSectionFn }) {
  const { state, set, toast, confirm, openSyncDialog } = useApp();

  const [showUnencryptedWarningModal, setShowUnencryptedWarningModal] = useState(false);
  const [exportPwOpen, setExportPwOpen] = useState(false);
  const [exportPw1, setExportPw1] = useState("");
  const [exportPw2, setExportPw2] = useState("");
  const [exportPwErr, setExportPwErr] = useState("");
  const [importPwOpen, setImportPwOpen] = useState(false);
  const [importPw, setImportPw] = useState("");
  const [importPayload, setImportPayload] = useState<string | null>(null);
  const [importErr, setImportErr] = useState("");
  const [autoEnabled, setAutoEnabledState] = useState(() => isAutoBackupEnabled());
  const [autoLimit, setAutoLimitState] = useState(() => getStoredAutoBackupLimit());
  const [lastBackup, setLastBackup] = useState(() => getLastAutoBackupMeta());
  const [backingUp, setBackingUp] = useState(false);
  const [webFolderLinked, setWebFolderLinked] = useState(() => hasWebBackupDirectory());

  const isElectron = typeof window !== "undefined" && !!(window as unknown as { electronAPI?: { openAutoBackupFolder?: () => Promise<boolean> } }).electronAPI?.openAutoBackupFolder;
  const isAndroidNative = typeof window !== "undefined" && Capacitor.isNativePlatform();

  const handleToggleAutoBackup = (next: boolean) => {
    setAutoBackupEnabled(next);
    setAutoEnabledState(next);
    toast(next ? `Rolling auto-backup enabled (${autoLimit} days)` : "Rolling auto-backup paused", "ok");
  };

  const handleChangeRetention = (next: number) => {
    const saved = setStoredAutoBackupLimit(next);
    setAutoLimitState(saved);
  };

  const handleRunManualAutoBackup = async () => {
    setBackingUp(true);
    try {
      await stageAutoBackup(state);
      const res = await flushPendingAutoBackup("manual", state);
      if (res.saved) {
        setLastBackup(getLastAutoBackupMeta());
        toast(`Saved ${res.filename ?? "backup"}`, "ok");
      } else {
        toast(res.reason ? `Backup skipped: ${res.reason}` : "Backup could not be saved", "warn");
      }
    } catch (err) {
      toast("Backup failed: " + String(err), "err");
    } finally {
      setBackingUp(false);
    }
  };

  const handleSelectFolder = async () => {
    if (isElectron) {
      await (window as unknown as { electronAPI?: { openAutoBackupFolder?: () => Promise<boolean> } }).electronAPI?.openAutoBackupFolder?.();
      return;
    }
    const res = await selectWebBackupDirectory();
    if (res.ok) {
      setWebFolderLinked(true);
      toast(`Auto-backup folder linked: ${res.name ?? "Selected"}`, "ok");
    } else if (res.error) {
      toast(res.error, "warn");
    }
  };

  const demoTasksCount = state.tasks ? state.tasks.filter(isSeedTask).length : 0;

  const handlePurgeDemoData = async () => {
    const ok = await confirm({
      title: "Purge Injected Demo Data?",
      body: "This will remove sample demo tasks ('Hero section redesign', 'Timer engine...', 'Atlas website'), demo habits, and demo projects that were synced from a fresh install. Your personal tasks, habits, and notes will NOT be touched.",
      confirmLabel: "Purge Demo Data",
      danger: true,
    });
    if (!ok) return;
    const { cleanedState, stats } = cleanSeedData(state);
    set(() => cleanedState);
    triggerHaptic("medium");
    toast(
      `Purged ${stats.tasksRemoved} demo tasks, ${stats.habitsRemoved} habits & ${stats.projectsRemoved} demo projects!`,
      "ok"
    );
  };

  const handleExportLifelogSnapshot = async () => {
    try {
      const key = await getActiveVaultKey();
      const decryptedNotes = await Promise.all(
        state.notes.map(async (n) => {
          if (!n.blob) return n;
          try {
            const body = await decryptText(key, n.blob);
            return { ...n, body };
          } catch {
            return n;
          }
        })
      );
      const decryptedTasks = await Promise.all(
        state.tasks.map(async (t) => {
          if (!t.privateNote) return t;
          try {
            const privateNotePlain = await decryptText(key, t.privateNote);
            return { ...t, privateNotePlain };
          } catch {
            return t;
          }
        })
      );
      const snapshot = {
        lifelog_format: "portable_snapshot",
        version: 1,
        exportedAt: Date.now(),
        encryption: "none",
        warning: "UNENCRYPTED PORTABLE SNAPSHOT — For temporary migration or trusted offline drives only. Delete after use.",
        data: {
          ...state,
          notes: decryptedNotes,
          tasks: decryptedTasks,
        },
      };
      download(`lifelog_snapshot_${todayIso()}.lifelog`, JSON.stringify(snapshot, null, 2));
      setShowUnencryptedWarningModal(true);
    } catch (e) {
      toast("Export error: " + String(e), "err");
    }
  };

  const handleExportPasswordProtected = async () => {
    if (exportPw1.length < 4) {
      setExportPwErr("Password must be at least 4 characters");
      return;
    }
    if (exportPw1 !== exportPw2) {
      setExportPwErr("Passwords do not match");
      return;
    }
    try {
      const payload = await encryptBackup(exportPw1, state);
      download(`lifelog_protected_backup_${todayIso()}.lifelog`, payload);
      setExportPwOpen(false);
      setExportPw1("");
      setExportPw2("");
      setExportPwErr("");
      toast("Password-protected backup downloaded! Safe to store in cloud or email.", "ok");
    } catch (err) {
      setExportPwErr("Encryption failed: " + String(err));
    }
  };

  const exportPlain = async () => {
    try {
      download(`lifelog-export-${todayIso()}.json`, JSON.stringify(state, null, 2));
      toast("Plain JSON history exported", "ok");
    } catch (e) {
      toast("Export failed: " + String(e), "err");
    }
  };

  const runImport = async (text: string, password: string | null): Promise<State> => {
    let data: State | null = null;
    try {
      const env = JSON.parse(text) as {
        kind?: string;
        lifelog_format?: string;
        data?: State;
        d?: string;
      };
      if (env?.kind === "backup") {
        data = await decryptBackup<State>(password ?? "", text);
      } else if (env?.lifelog_format === "portable_snapshot" && env.data) {
        data = env.data;
      } else if (env?.kind === "device") {
        data = await decryptEnvelope<State>(await getActiveVaultKey(), text);
      } else if (env?.kind === "plain") {
        data = JSON.parse(env.d ?? "{}") as State;
      } else if (env && "schemaVersion" in env && env.data) {
        data = env.data;
      } else {
        data = env as unknown as State;
      }
    } catch (e) {
      throw new Error(
        e instanceof Error && /password/i.test(e.message)
          ? e.message
          : "Could not read that file — wrong password or not a LifeLog file"
      );
    }
    if (!data || !Array.isArray(data.tasks) || !Array.isArray(data.projects) || !Array.isArray(data.sessions)) {
      throw new Error("File has the wrong shape — not a valid LifeLog export");
    }
    return data;
  };

  const finishImport = async (text: string, password: string | null) => {
    try {
      const data = await runImport(text, password);
      const ok = await confirm({
        title: "Restore backup and replace current data?",
        body: `The file contains ${data.tasks.length} tasks, ${data.sessions.length} sessions, ${data.notes.length} notes, and ${data.habits.length} habits. Your current local data will be replaced and re-encrypted with this device's key.`,
        confirmLabel: "Import & replace",
        danger: true,
      });
      if (!ok) return;
      set(() => ({
        version: STATE_VERSION,
        projects: data.projects,
        tasks: data.tasks,
        habits: data.habits ?? [],
        folders: data.folders ?? [],
        notes: data.notes ?? [],
        sessions: data.sessions,
        dayLogs: data.dayLogs ?? {},
        tagColors: data.tagColors ?? {},
        settings: {
          ...DEFAULT_SETTINGS,
          ...(data.settings ?? {}),
          reportWidgets: { ...DEFAULT_SETTINGS.reportWidgets, ...(data.settings?.reportWidgets ?? {}) },
          shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...(data.settings?.shortcuts ?? {}) },
          tokens: data.settings?.tokens ?? {},
          customQuotes: data.settings?.customQuotes ?? [],
          zenPanels: { ...DEFAULT_SETTINGS.zenPanels, ...(data.settings?.zenPanels ?? {}) },
        },
        meta: { createdAt: data.meta?.createdAt ?? Date.now(), lastGreetingDay: data.meta?.lastGreetingDay ?? null },
      }));
      toast("Import complete — vault successfully restored!", "ok");
      setImportPwOpen(false);
      setImportPayload(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Import failed";
      if (password !== null) setImportErr(msg);
      else toast(msg, "err");
    }
  };

  const handleImportSqlite = async (f: File) => {
    try {
      const res = await importVaultBackupFromFile(f);
      if (res.success) {
        toast("SQLite database restored successfully! Reloading...", "ok");
        setTimeout(() => window.location.reload(), 600);
      } else if (res.error && res.error !== "Cancelled") {
        toast("SQLite import error: " + res.error, "err");
      }
    } catch (err) {
      toast("SQLite import failed: " + String(err), "err");
    }
  };

  const onImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;

    if (f.name.endsWith(".sqlite3") || f.name.endsWith(".db")) {
      handleImportSqlite(f);
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      toast("Error reading the selected file from your device", "err");
    };
    reader.onload = async () => {
      const text = String(reader.result ?? "").trim();
      try {
        const env = JSON.parse(text) as { kind?: string; lifelog_format?: string };
        if (env?.kind === "backup") {
          setImportPayload(text);
          setImportPw("");
          setImportErr("");
          setImportPwOpen(true);
          return;
        }
        await finishImport(text, null);
      } catch {
        if (text.startsWith("SQLite format 3")) {
          handleImportSqlite(f);
          return;
        }
        toast("Could not read that file — not valid LifeLog or JSON data", "err");
      }
    };
    reader.readAsText(f);
  };

  const resetAll = async () => {
    const ok = await confirm({
      title: "Erase LifeLog on this device",
      body: "Every project, task, session, note and habit — including the sample data — will be completely removed, leaving a blank LifeLog. There is no undo. To restore later, import a .lifelog backup or enter your 12-word recovery phrase.",
      confirmLabel: "Erase everything",
      danger: true,
      requireText: "DELETE",
    });
    if (!ok) return;
    try {
      await wipeAllDatabaseData();
    } catch (e) {
      console.warn("Could not wipe database:", e);
    }
    try {
      await clearIDB();
    } catch {}

    if (typeof window !== "undefined") {
      try {
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch (e) {
        console.warn("Could not purge caches:", e);
      }

      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch {}

      await saveErasedFlag();
      window.location.reload();
    }
  };

  return (
    <>
      {demoTasksCount > 0 && (
        <div className="card engine-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-amber-500/40 bg-amber-500/10 lg:col-span-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 font-display text-[14px] font-bold text-amber-400">
              <AlertCircle size={15} />
              <span>Injected Demo Data Detected ({demoTasksCount} sample tasks)</span>
            </div>
            <p className="text-[11.5px] font-semibold text-[var(--mut)]">
              Sample demo tasks ("Hero section redesign", "Atlas website", sample habits) were synced from a fresh device. Purge them now to restore your clean personal records.
            </p>
          </div>
          <Btn
            size="sm"
            variant="danger"
            onClick={handlePurgeDemoData}
            className="shrink-0 gap-1.5 text-xs font-bold cursor-pointer"
          >
            <Trash2 size={13} /> Purge Demo Data
          </Btn>
        </div>
      )}

      {section(
        "Device-to-Device Sync (P2P)",
        "End-to-end encrypted (AES-256-GCM) direct synchronization between phone and laptop without any cloud servers.",
        (
          <div className="flex flex-col gap-3">
            <div
              className="rounded-xl border p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
              style={{ borderColor: "var(--line)", background: "var(--bg)" }}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-bold text-[13px] text-[var(--text)]">
                  <Radio size={15} className="text-emerald-500 animate-pulse" />
                  <span>Zero-Cloud Peer-to-Peer Pairing</span>
                </div>
                <div className="text-[11.5px] text-[var(--mut)]">
                  Pair with QR code or session ticket. Once paired, tasks, notes, habits, and focus logs sync continuously in real-time.
                </div>
              </div>
              <Btn variant="primary" onClick={openSyncDialog} className="shrink-0">
                <Radio size={13} /> Open P2P Sync Pair
              </Btn>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-500">
                <Heart size={14} className="text-amber-500 shrink-0" />
                <span>P2P Relay Infrastructure &amp; Community Covenant</span>
              </div>
              <p className="text-[11.5px] text-[var(--mut)] leading-relaxed">
                Direct peer-to-peer pairing uses global WebRTC signaling relays and STUN/TURN traversal servers so devices connect instantly without port forwarding. Operating these fast, low-latency relay servers incurs recurring monthly server costs.
              </p>
              <p className="text-[11.5px] text-[var(--mut)] leading-relaxed">
                If you love seamless cross-device syncing, please consider supporting development via <a href="https://buymeacoffee.com/Krrish1411" target="_blank" rel="noopener noreferrer" className="text-amber-400 font-semibold underline underline-offset-2">Buy Me a Coffee</a>. If relay server expenses outgrow community donations in the future, automated cloud signaling may transition into an optional Pro add-on—while offline snapshot backups, QR manual sync, and local data sovereignty will always remain 100% free and open.
              </p>
            </div>
          </div>
        ),
        true
      )}

      {section(
        `${DEFAULT_AUTO_BACKUP_LIMIT}-Day Rolling Auto-Backup`,
        "Automatic same-day snapshots with rolling cleanup (Desktop userData/backups/, Android Downloads/LifeLog/, or manual/linked folder on Web PWA).",
        (
          <div className="rounded-xl border p-3.5 flex flex-col gap-3" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck size={16} className="text-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[var(--text)]">Enable rolling auto-backup</div>
                  <div className="text-[11px] text-[var(--mut)]">
                    {isElectron
                      ? "Saves silently on close, background, and 30s idle."
                      : isAndroidNative
                        ? "Saves to Downloads/LifeLog/ with zero extra permissions."
                        : webFolderLinked
                          ? "Linked local folder active — saves silently on changes."
                          : "Web PWA never spams downloads; use Back Up Now or link a folder."}
                  </div>
                </div>
              </div>
              <Toggle checked={autoEnabled} onChange={handleToggleAutoBackup} />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2.5 border-t" style={{ borderColor: "var(--line)" }}>
              <div className="flex flex-col gap-1 flex-1 min-w-0">
                <div className="flex items-center justify-between text-[11.5px] font-semibold">
                  <span className="text-[var(--mut)]">Retention window</span>
                  <span className="font-mono tabular-nums text-[var(--text)]">{autoLimit} days</span>
                </div>
                <input
                  type="range"
                  min={MIN_AUTO_BACKUP_LIMIT}
                  max={MAX_AUTO_BACKUP_LIMIT}
                  step={1}
                  value={autoLimit}
                  onChange={(e) => handleChangeRetention(Number(e.target.value))}
                  aria-label="Auto-backup retention days"
                  className="w-full accent-[var(--accent)] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-[var(--mut)]">
                  <span>{MIN_AUTO_BACKUP_LIMIT}d min</span>
                  <span>{DEFAULT_AUTO_BACKUP_LIMIT}d default</span>
                  <span>{MAX_AUTO_BACKUP_LIMIT}d max</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Btn size="sm" variant="primary" onClick={handleRunManualAutoBackup} disabled={backingUp}>
                  <RefreshCw size={12} className={backingUp ? "animate-spin" : ""} /> Back Up Now
                </Btn>
                {!isAndroidNative && (
                  <Btn size="sm" variant="outline" onClick={handleSelectFolder}>
                    <FolderOpen size={12} /> {isElectron ? "Open Backup Folder" : webFolderLinked ? "Change Local Folder" : "Select Local Folder"}
                  </Btn>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--mut)] bg-[var(--panel2)] rounded-lg px-2.5 py-1.5">
              <span>Last backup: {lastBackup.at ? new Date(lastBackup.at).toLocaleString() : "Not saved yet"}</span>
              <span className="truncate max-w-full">{lastBackup.file ?? "LifeLog-AutoBackup-YYYY-MM-DD"}</span>
            </div>
          </div>
        ),
        true
      )}

      {section(
        "Vault Backups & Migration",
        "Everything is encrypted at rest using your local device key. Export portable snapshots, SQLite vaults, or password-protected backups.",
        (
          <div className="flex flex-col gap-3">
            <div className="rounded-xl border p-3.5 flex flex-col gap-3" style={{ borderColor: "var(--line)", background: "var(--panel)" }}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 font-bold text-[13px] text-[var(--text)]">
                    <Download size={15} style={{ color: "var(--accent)" }} />
                    <span>Universal Backup &amp; Migration (.lifelog)</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 font-mono">PC ↔ Phone</span>
                  </div>
                  <div className="text-[11.5px] text-[var(--mut)]">
                    Complete portable database snapshot with all notes, tasks, habits, and attachments. 100% compatible across Desktop, Android, and Web.
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1 border-t" style={{ borderColor: "var(--line)" }}>
                <Btn
                  variant="primary"
                  onClick={handleExportLifelogSnapshot}
                  className="gap-1.5 text-xs font-bold cursor-pointer shadow-sm"
                >
                  <Download size={13} /> Export Portable Snapshot (.lifelog)
                </Btn>

                <Btn
                  variant="outline"
                  onClick={() => {
                    setExportPw1("");
                    setExportPw2("");
                    setExportPwErr("");
                    setExportPwOpen(true);
                  }}
                  className="gap-1.5 text-xs font-bold cursor-pointer"
                >
                  <Lock size={12} /> Password-Protect (.lifelog)
                </Btn>

                <Btn
                  variant="outline"
                  onClick={async () => {
                    const res = await exportVaultBackup();
                    if (res.success) toast("SQLite vault exported!", "ok");
                    else if (!res.canceled) toast("SQLite export failed", "err");
                  }}
                  className="gap-1.5 text-xs font-bold cursor-pointer"
                >
                  <Download size={12} /> Export SQLite Vault
                </Btn>

                <Btn
                  variant="ghost"
                  onClick={exportPlain}
                  className="gap-1.5 text-xs font-bold cursor-pointer"
                >
                  <Download size={12} /> JSON History
                </Btn>

                <label
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all hover:opacity-85 shadow-sm active:scale-95"
                  style={{
                    background: "var(--panel2)",
                    borderColor: "var(--line)",
                    color: "var(--text)",
                  }}
                >
                  <Upload size={12} /> Import Backup (.lifelog / .json / .db)
                  <input
                    type="file"
                    accept={isAndroidNative ? "*/*" : "*/*,.lifelog,.json,.sqlite3,.db,application/json,text/plain"}
                    className="hidden"
                    onChange={onImportFile}
                  />
                </label>
              </div>

              <div className="text-[11px] text-[var(--mut)] bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
                <AlertCircle size={13} className="text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Security Tip:</strong> Unencrypted portable snapshots are intended for easy migration or trusted offline drives. Delete snapshot files after use or use password protection if uploading to cloud storage.
                </span>
              </div>
            </div>
          </div>
        ),
        true
      )}

      {section(
        "Danger Zone",
        "Local-only means local-only: there is no cloud copy to restore from. Erasing removes everything — sample data included — and you start from a blank LifeLog.",
        (
          <div className="flex flex-wrap items-center gap-3">
            <HoldToConfirmButton
              label="Hold to erase all data"
              holdingLabel="Keep holding to erase…"
              durationMs={900}
              onConfirm={resetAll}
            />
            <span className="text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
              Hold 0.9s, then type DELETE to confirm.
            </span>
          </div>
        ),
        true
      )}

      <Modal
        open={importPwOpen}
        onClose={() => {
          setImportPwOpen(false);
          setImportPayload(null);
        }}
        title="Encrypted backup — enter master password"
        width={420}
        footer={
          <>
            <Btn
              variant="ghost"
              onClick={() => {
                setImportPwOpen(false);
                setImportPayload(null);
              }}
            >
              Cancel
            </Btn>
            <Btn
              variant="primary"
              disabled={!importPw}
              onClick={() => importPayload && finishImport(importPayload, importPw)}
            >
              <Lock size={12} /> Decrypt &amp; import
            </Btn>
          </>
        }
      >
        <p className="text-[13px] font-semibold" style={{ color: "var(--mut)" }}>
          This backup was sealed with a master password. It never touches any server — decryption happens right here.
        </p>
        <input
          autoFocus
          type="password"
          className="inp mt-3"
          placeholder="Master password"
          value={importPw}
          onChange={(e) => {
            setImportPw(e.target.value);
            setImportErr("");
          }}
          onKeyDown={(e) => e.key === "Enter" && importPayload && importPw && finishImport(importPayload, importPw)}
        />
        {importErr && (
          <div className="mt-2 text-[12px] font-bold" style={{ color: "var(--danger)" }}>
            {importErr}
          </div>
        )}
      </Modal>

      <Modal
        open={showUnencryptedWarningModal}
        onClose={() => setShowUnencryptedWarningModal(false)}
        title="⚠️ Unencrypted Portable Snapshot Exported"
        width={480}
        footer={
          <Btn variant="primary" onClick={() => setShowUnencryptedWarningModal(false)} className="font-bold">
            Got it, I understand
          </Btn>
        }
      >
        <div className="space-y-3">
          <p className="text-[13px] text-[var(--text)] font-semibold">
            Your complete LifeLog database snapshot has been exported to your downloads as a portable <code className="px-1.5 py-0.5 rounded bg-[var(--panel2)] font-mono text-xs">.lifelog</code> file.
          </p>

          <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-2 text-xs text-[var(--text)]">
            <div className="flex items-center gap-2 font-bold text-amber-400">
              <AlertCircle size={15} />
              <span>Important Security &amp; Privacy Advice</span>
            </div>
            <ul className="space-y-1.5 list-disc list-inside text-[var(--mut)] font-medium leading-relaxed">
              <li><strong className="text-[var(--text)]">Unencrypted by Design:</strong> This file is not password-protected so you can freely restore or migrate across devices with 0 passwords.</li>
              <li><strong className="text-[var(--text)]">Delete After Use:</strong> Once you import this file on your target device, permanently delete this snapshot from your computer or downloads folder.</li>
              <li><strong className="text-[var(--text)]">Trusted Storage Only:</strong> Keep it temporarily on trusted offline drives or USB sticks. Do <em>not</em> upload to public clouds or email.</li>
              <li><strong className="text-[var(--text)]">For Cloud Storage:</strong> If you want to backup to Google Drive or Dropbox, use the <strong className="text-[var(--text)]">Password-Protect (.lifelog)</strong> option instead.</li>
            </ul>
          </div>
        </div>
      </Modal>

      <Modal
        open={exportPwOpen}
        onClose={() => {
          setExportPwOpen(false);
          setExportPw1("");
          setExportPw2("");
          setExportPwErr("");
        }}
        title="🔒 Password-Protect Backup (.lifelog)"
        width={440}
        footer={
          <>
            <Btn
              variant="ghost"
              onClick={() => {
                setExportPwOpen(false);
                setExportPw1("");
                setExportPw2("");
                setExportPwErr("");
              }}
            >
              Cancel
            </Btn>
            <Btn
              variant="primary"
              disabled={!exportPw1 || !exportPw2}
              onClick={handleExportPasswordProtected}
              className="gap-1.5 font-bold"
            >
              <Lock size={12} /> Encrypt &amp; Export
            </Btn>
          </>
        }
      >
        <p className="text-[12.5px] font-semibold text-[var(--mut)] mb-3">
          Create a sealed AES-256-GCM encrypted backup. Safe to upload to Google Drive, Dropbox, or send via email.
        </p>
        <div className="space-y-2.5">
          <input
            type="password"
            className="inp w-full text-xs"
            placeholder="Master password (min 4 characters)"
            value={exportPw1}
            onChange={(e) => {
              setExportPw1(e.target.value);
              setExportPwErr("");
            }}
          />
          <input
            type="password"
            className="inp w-full text-xs"
            placeholder="Confirm master password"
            value={exportPw2}
            onChange={(e) => {
              setExportPw2(e.target.value);
              setExportPwErr("");
            }}
            onKeyDown={(e) => e.key === "Enter" && handleExportPasswordProtected()}
          />
        </div>
        {exportPwErr && (
          <div className="mt-2 text-[12px] font-bold text-red-400">
            {exportPwErr}
          </div>
        )}
      </Modal>
    </>
  );
}
