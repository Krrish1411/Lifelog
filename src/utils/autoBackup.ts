import { Capacitor, registerPlugin } from "@capacitor/core";
import { STATE_VERSION, type State } from "../types";
import { getActiveVaultKey } from "../security/masterKey";
import { encryptEnvelope } from "./crypto";
import { download, isoDate } from "./core";

export const DEFAULT_AUTO_BACKUP_LIMIT = 7;
export const MIN_AUTO_BACKUP_LIMIT = 5;
export const MAX_AUTO_BACKUP_LIMIT = 30;
export const AUTO_BACKUP_PREFIX = "LifeLog-AutoBackup-";

const KEY_ENABLED = "lifelog_auto_backup_enabled";
const KEY_LIMIT = "lifelog_auto_backup_limit";
const KEY_LAST_AT = "lifelog_last_auto_backup_at";
const KEY_LAST_FILE = "lifelog_last_auto_backup_file";

export type AutoBackupReason = "background" | "close" | "debounced" | "manual";

interface StagedBackup {
  filename: string;
  payloadText: string;
  stateSig: string;
  encrypted: boolean;
}

interface MediaStoreBackupPlugin {
  saveFile(options: {
    filename: string;
    content: string;
    subfolder?: string;
    replaceExisting?: boolean;
    prunePrefix?: string;
    maxRetained?: number;
  }): Promise<{ success: boolean; path?: string; error?: string }>;
}

const MediaStoreBackup = registerPlugin<MediaStoreBackupPlugin>("MediaStoreBackup");

let staged: StagedBackup | null = null;
let lastSavedSig: string | null = null;
let webDirHandle: FileSystemDirectoryHandle | null = null;

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function clampRetentionCount(
  raw: unknown,
  min = MIN_AUTO_BACKUP_LIMIT,
  max = MAX_AUTO_BACKUP_LIMIT,
  fallback = DEFAULT_AUTO_BACKUP_LIMIT
): number {
  const n = typeof raw === "number" ? raw : Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function getStoredAutoBackupLimit(): number {
  const ls = safeLocalStorage();
  if (!ls) return DEFAULT_AUTO_BACKUP_LIMIT;
  return clampRetentionCount(ls.getItem(KEY_LIMIT));
}

export function setStoredAutoBackupLimit(limit: number): number {
  const clamped = clampRetentionCount(limit);
  safeLocalStorage()?.setItem(KEY_LIMIT, String(clamped));
  return clamped;
}

export function isAutoBackupEnabled(): boolean {
  const ls = safeLocalStorage();
  if (!ls) return true;
  const raw = ls.getItem(KEY_ENABLED);
  if (raw === null) return true;
  return raw !== "false" && raw !== "0";
}

export function setAutoBackupEnabled(enabled: boolean): void {
  safeLocalStorage()?.setItem(KEY_ENABLED, enabled ? "true" : "false");
}

export function getLastAutoBackupMeta(): { at: number | null; file: string | null } {
  const ls = safeLocalStorage();
  if (!ls) return { at: null, file: null };
  const rawAt = Number(ls.getItem(KEY_LAST_AT));
  return {
    at: Number.isFinite(rawAt) && rawAt > 0 ? rawAt : null,
    file: ls.getItem(KEY_LAST_FILE) || null,
  };
}

export function buildSameDayFilename(date = new Date(), encrypted = false): string {
  const day = isoDate(date);
  return `${AUTO_BACKUP_PREFIX}${day}${encrypted ? ".lifelog" : ".json"}`;
}

export function computeStateSignature(state: State): string {
  const latestTask = state.tasks.reduce(
    (m, t) => Math.max(m, t.doneAt ?? 0, t.createdAt ?? 0, t.order ?? 0),
    0
  );
  const latestNote = state.notes.reduce(
    (m, n) => Math.max(m, n.updatedAt ?? 0, n.createdAt ?? 0),
    0
  );
  const latestHabit = state.habits.reduce(
    (m, h) => Math.max(m, h.createdAt ?? 0, h.completions?.length ?? 0),
    0
  );
  const latestSession = state.sessions.reduce(
    (m, s) => Math.max(m, s.updatedAt ?? 0, s.endedAt ?? 0, s.startedAt ?? 0),
    0
  );
  const latestProject = state.projects.reduce(
    (m, p) => Math.max(m, p.createdAt ?? 0),
    0
  );
  const doneTasks = state.tasks.reduce((c, t) => c + (t.done ? 1 : 0), 0);
  const subtaskTotal = state.tasks.reduce((c, t) => c + (t.subtasks?.length ?? 0), 0);
  return [
    state.tasks.length,
    doneTasks,
    subtaskTotal,
    state.notes.length,
    state.habits.length,
    state.sessions.length,
    state.projects.length,
    latestTask,
    latestNote,
    latestHabit,
    latestSession,
    latestProject,
  ].join(":");
}

export async function stageAutoBackup(state: State): Promise<StagedBackup> {
  const stateSig = computeStateSignature(state);
  const envelope = {
    schemaVersion: STATE_VERSION,
    appVersion: "2.0.0",
    exportedAt: Date.now(),
    data: state,
  };

  let encrypted = false;
  let payloadText = JSON.stringify(envelope, null, 2);

  try {
    const key = await getActiveVaultKey();
    if (key) {
      payloadText = await encryptEnvelope(key, envelope);
      encrypted = true;
    }
  } catch {
    encrypted = false;
    payloadText = JSON.stringify(envelope, null, 2);
  }

  const filename = buildSameDayFilename(new Date(), encrypted);
  staged = { filename, payloadText, stateSig, encrypted };
  return staged;
}

export function __getStagedBackupForTest(): StagedBackup | null {
  return staged;
}

export function __resetAutoBackupStateForTest(): void {
  staged = null;
  lastSavedSig = null;
  webDirHandle = null;
}

export function hasWebBackupDirectory(): boolean {
  return !!webDirHandle;
}

export async function selectWebBackupDirectory(): Promise<{ ok: boolean; name?: string; error?: string }> {
  const picker = (window as unknown as { showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
  if (typeof picker !== "function") {
    return { ok: false, error: "Folder picker is not supported in this browser." };
  }
  try {
    const handle = await picker();
    webDirHandle = handle;
    return { ok: true, name: handle.name };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false };
    }
    return { ok: false, error: String(err) };
  }
}

async function writeToWebDirectory(
  handle: FileSystemDirectoryHandle,
  filename: string,
  payloadText: string,
  maxRetained: number
): Promise<boolean> {
  try {
    const fileHandle = await handle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(payloadText);
    await writable.close();

    // Best-effort pruning of old rolling backups in the chosen directory
    const names: string[] = [];
    const iterable = (handle as unknown as { keys?: () => AsyncIterable<string> }).keys;
    if (typeof iterable === "function") {
      for await (const name of iterable.call(handle)) {
        if (name.startsWith(AUTO_BACKUP_PREFIX)) names.push(name);
      }
      names.sort().reverse();
      for (const oldName of names.slice(maxRetained)) {
        try {
          await handle.removeEntry(oldName);
        } catch {}
      }
    }
    return true;
  } catch {
    return false;
  }
}

export interface FlushResult {
  saved: boolean;
  skipped?: boolean;
  reason?: string;
  filename?: string;
  platform?: "electron" | "android" | "web-fs" | "web-download" | "none";
}

export async function flushPendingAutoBackup(
  reason: AutoBackupReason,
  fallbackState?: State
): Promise<FlushResult> {
  if (reason !== "manual" && !isAutoBackupEnabled()) {
    return { saved: false, skipped: true, reason: "disabled", platform: "none" };
  }

  if (!staged && fallbackState) {
    await stageAutoBackup(fallbackState);
  }
  if (!staged) {
    return { saved: false, skipped: true, reason: "no-staged-data", platform: "none" };
  }
  if (reason !== "manual" && staged.stateSig === lastSavedSig) {
    return { saved: false, skipped: true, reason: "unchanged", platform: "none" };
  }

  const maxRetained = getStoredAutoBackupLimit();
  const { filename, payloadText, stateSig } = staged;
  const win = typeof window !== "undefined" ? (window as unknown as {
    electronAPI?: {
      saveAutoBackup?: (opts: {
        filename: string;
        payloadText: string;
        maxRetained: number;
        prunePrefix: string;
      }) => Promise<{ success: boolean; path?: string; error?: string }>;
    };
  }) : null;

  const markSaved = () => {
    lastSavedSig = stateSig;
    const ls = safeLocalStorage();
    ls?.setItem(KEY_LAST_AT, String(Date.now()));
    ls?.setItem(KEY_LAST_FILE, filename);
  };

  // 1. Electron Desktop -> userData/backups/
  if (win?.electronAPI?.saveAutoBackup) {
    try {
      const res = await win.electronAPI.saveAutoBackup({
        filename,
        payloadText,
        maxRetained,
        prunePrefix: AUTO_BACKUP_PREFIX,
      });
      if (res?.success) {
        markSaved();
        return { saved: true, filename, platform: "electron" };
      }
      return { saved: false, reason: res?.error ?? "electron-write-failed", platform: "electron" };
    } catch (e) {
      return { saved: false, reason: String(e), platform: "electron" };
    }
  }

  // 2. Android Capacitor 8 -> MediaStore.Downloads / Downloads/LifeLog/
  if (typeof window !== "undefined" && Capacitor.isNativePlatform()) {
    try {
      const res = await MediaStoreBackup.saveFile({
        filename,
        content: payloadText,
        subfolder: "LifeLog",
        replaceExisting: true,
        prunePrefix: AUTO_BACKUP_PREFIX,
        maxRetained,
      });
      if (res?.success) {
        markSaved();
        return { saved: true, filename, platform: "android" };
      }
      return { saved: false, reason: res?.error ?? "android-write-failed", platform: "android" };
    } catch (e) {
      return { saved: false, reason: String(e), platform: "android" };
    }
  }

  // 3. Web Browser / PWA — opt-in File System Access folder handle writes silently
  if (webDirHandle) {
    const ok = await writeToWebDirectory(webDirHandle, filename, payloadText, maxRetained);
    if (ok) {
      markSaved();
      return { saved: true, filename, platform: "web-fs" };
    }
  }

  // Strict Anti-Spam Guard: NEVER auto-download in browser on background/close/debounced
  if (reason !== "manual") {
    return { saved: false, skipped: true, reason: "web-manual-only", platform: "none" };
  }

  if (typeof document !== "undefined") {
    download(
      filename,
      payloadText,
      staged.encrypted ? "application/octet-stream" : "application/json"
    );
    markSaved();
    return { saved: true, filename, platform: "web-download" };
  }

  return { saved: false, skipped: true, reason: "no-target", platform: "none" };
}
