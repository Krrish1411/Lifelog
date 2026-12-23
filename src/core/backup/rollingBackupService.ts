import type { UserSettings, VaultHeaderRecord } from '../db/types';
import { eventBus } from '../events/eventBus';
import { getPlatformBridge, type PlatformBridge } from '../../platform/PlatformBridge';
import { buildPlaintextSnapshot, encryptBackupEnvelope } from './backupCrypto';
import {
  AUTO_BACKUP_PREFIX,
  clampRetentionCount,
  formatAutoBackupFilename,
} from './retentionConfig';

export type AutoBackupFlushReason = 'close' | 'lock' | 'background' | 'debounced' | 'manual';

export interface StagedAutoBackup {
  filename: string;
  payloadText: string;
  stateSig: string;
  encrypted: boolean;
  maxRetained: number;
  customDirectory: string | null;
  stagedAt: number;
}

export interface LastBackupMeta {
  timestamp: number;
  filename: string;
  encrypted: boolean;
  path?: string;
}

export interface FlushResult {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  path?: string;
  error?: string;
}

const LAST_BACKUP_META_KEY = 'lifelog_last_backup_meta_v1';

let staged: StagedAutoBackup | null = null;
let lastSavedSig: string | null = null;
let sessionBackupPassword: string | null = null;
let debounceTimer: number | null = null;

export function setSessionBackupPassword(password: string | null): void {
  sessionBackupPassword = password && password.length > 0 ? password : null;
}

export function hasSessionBackupPassword(): boolean {
  return sessionBackupPassword !== null;
}

export function getStagedAutoBackup(): StagedAutoBackup | null {
  return staged;
}

export function getLastBackupMeta(): LastBackupMeta | null {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_META_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LastBackupMeta;
  } catch {
    return null;
  }
}

function saveLastBackupMeta(meta: LastBackupMeta): void {
  try {
    localStorage.setItem(LAST_BACKUP_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors for metadata
  }
}

export function clearStagedAutoBackup(): void {
  staged = null;
  sessionBackupPassword = null;
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

export function resetBackupServiceForTest(): void {
  clearStagedAutoBackup();
  lastSavedSig = null;
  try {
    localStorage.removeItem(LAST_BACKUP_META_KEY);
  } catch {
    // Ignore in non-DOM envs
  }
}

export async function stageAutoBackup(params: {
  dek: CryptoKey;
  settings: UserSettings;
  header: VaultHeaderRecord | null;
  passwordOverride?: string | null;
  now?: Date;
}): Promise<StagedAutoBackup> {
  const { dek, settings, passwordOverride, now = new Date() } = params;
  const snapshot = await buildPlaintextSnapshot(
    dek,
    settings,
    settings.autoBackupIncludeMedia,
    now.getTime(),
  );

  const pw = passwordOverride !== undefined ? passwordOverride : sessionBackupPassword;
  const encrypted = Boolean(pw);
  const envelope = pw ? await encryptBackupEnvelope(snapshot, pw) : snapshot;
  const filename = formatAutoBackupFilename(now, encrypted);
  const next: StagedAutoBackup = {
    filename,
    payloadText: JSON.stringify(envelope),
    stateSig: snapshot.stateSig,
    encrypted,
    maxRetained: clampRetentionCount(settings.autoBackupRetentionDays),
    customDirectory: settings.desktopBackupFolderPath,
    stagedAt: now.getTime(),
  };
  staged = next;
  return next;
}

export async function flushPendingAutoBackup(
  reason: AutoBackupFlushReason,
  options?: { bridge?: PlatformBridge },
): Promise<FlushResult> {
  const current = staged;
  try {
    if (!current) {
      return { ok: false, skipped: true, reason: 'no_staged_backup' };
    }
    if (reason !== 'manual' && current.stateSig === lastSavedSig) {
      return { ok: true, skipped: true, reason: 'unchanged_stateSig' };
    }

    const bridge = options?.bridge ?? (await getPlatformBridge());

    // Strict Web anti-spam guardrail: NEVER trigger automatic <a download> on Web!
    if (bridge.runtime === 'web' && reason !== 'manual') {
      return { ok: false, skipped: true, reason: 'web_auto_download_blocked' };
    }

    if (reason === 'manual') {
      const mimeType = current.encrypted ? 'application/octet-stream' : 'application/json';
      const res = await bridge.files.saveManualFile(current.filename, current.payloadText, mimeType);
      if (res.ok) {
        lastSavedSig = current.stateSig;
        saveLastBackupMeta({
          timestamp: Date.now(),
          filename: current.filename,
          encrypted: current.encrypted,
          path: res.path,
        });
      }
      return { ok: res.ok, path: res.path };
    }

    const res = await bridge.files.writeRollingAutoBackup({
      filename: current.filename,
      payloadText: current.payloadText,
      prunePrefix: AUTO_BACKUP_PREFIX,
      maxRetained: clampRetentionCount(current.maxRetained),
      customDirectory: current.customDirectory,
    });
    if (res.ok) {
      lastSavedSig = current.stateSig;
      saveLastBackupMeta({
        timestamp: Date.now(),
        filename: current.filename,
        encrypted: current.encrypted,
        path: res.path,
      });
      return { ok: true, path: res.path };
    }
    return { ok: false, error: res.error };
  } finally {
    if (reason === 'lock') {
      clearStagedAutoBackup();
    }
  }
}

export function initAutoBackupLifecycleHooks(getContext: () => {
  dek: CryptoKey | null;
  settings: UserSettings;
  header: VaultHeaderRecord | null;
}): () => void {
  const stageAndMaybeFlush = async (reason: AutoBackupFlushReason) => {
    const { dek, settings, header } = getContext();
    if (!dek || !settings.autoBackupEnabled) return;
    await stageAutoBackup({ dek, settings, header });
    await flushPendingAutoBackup(reason);
  };

  const unsubMutate = eventBus.on('data:mutated', () => {
    const { dek, settings } = getContext();
    if (!dek || !settings.autoBackupEnabled) return;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      void stageAndMaybeFlush('debounced');
    }, 2500);
  });

  const unsubLock = eventBus.on('vault:locked', () => {
    void flushPendingAutoBackup('lock');
  });

  let unsubLifecycle: (() => void) | null = null;
  let disposed = false;
  void getPlatformBridge().then((bridge) => {
    if (disposed) return;
    unsubLifecycle = bridge.lifecycle.onBeforeCloseOrBackground(async () => {
      await flushPendingAutoBackup('background', { bridge });
    });
  });

  return () => {
    disposed = true;
    unsubMutate();
    unsubLock();
    unsubLifecycle?.();
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };
}
