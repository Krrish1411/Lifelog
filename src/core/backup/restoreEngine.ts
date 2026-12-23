import type {
  BaseEntity,
  EncryptedBackupEnvelope,
  HabitLogEntry,
  PlaintextBackupEnvelope,
  UserSettings,
} from '../db/types';
import {
  ENCRYPTED_ENTITY_STORES,
  getAllEncrypted,
  getVaultDb,
  putEncrypted,
  type EncryptedEntityStoreName,
} from '../db/vaultDb';
import { eventBus } from '../events/eventBus';
import { getPlatformBridge } from '../../platform/PlatformBridge';
import { buildPlaintextSnapshot, decryptBackupEnvelope } from './backupCrypto';
import { AUTO_BACKUP_PREFIX, clampRetentionCount, formatAutoBackupFilename } from './retentionConfig';

export type BackupEnvelope = PlaintextBackupEnvelope | EncryptedBackupEnvelope;

export interface BackupInspectionResult {
  valid: boolean;
  error?: string;
  encrypted: boolean;
  envelope?: BackupEnvelope;
  schemaVersion?: number;
  appVersion?: string;
  exportedAt?: number;
  includesMedia?: boolean;
  stateSig?: string;
  totalRecords?: number | null;
  collectionCounts?: Record<string, number> | null;
}

export interface SmartMergeSummary {
  added: number;
  updated: number;
  skipped: number;
  dedupedHabitLogs: number;
  settingsUpdated: boolean;
}

export function inspectBackupFile(text: string): BackupInspectionResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { valid: false, encrypted: false, error: 'File is not valid JSON or .lifelog format.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, encrypted: false, error: 'Invalid backup payload.' };
  }
  const obj = parsed as Partial<BackupEnvelope>;
  if (obj.format !== 'lifelog_os_backup') {
    return { valid: false, encrypted: false, error: 'Unsupported file format (expected LifeLog OS backup).' };
  }
  if (obj.encrypted === true) {
    const enc = obj as EncryptedBackupEnvelope;
    if (!enc.kdf?.saltB64 || !enc.ivB64 || !enc.ciphertextB64) {
      return { valid: false, encrypted: true, error: 'Encrypted backup header is incomplete.' };
    }
    return {
      valid: true,
      encrypted: true,
      envelope: enc,
      schemaVersion: enc.schemaVersion,
      appVersion: enc.appVersion,
      exportedAt: enc.exportedAt,
      includesMedia: enc.includesMedia,
      stateSig: enc.stateSig,
      totalRecords: null,
      collectionCounts: null,
    };
  }
  if (obj.encrypted === false) {
    const plain = obj as PlaintextBackupEnvelope;
    if (!plain.collections || typeof plain.collections !== 'object') {
      return { valid: false, encrypted: false, error: 'Backup collections are missing.' };
    }
    const counts: Record<string, number> = {};
    let total = 0;
    for (const [key, list] of Object.entries(plain.collections)) {
      const len = Array.isArray(list) ? list.length : 0;
      counts[key] = len;
      total += len;
    }
    return {
      valid: true,
      encrypted: false,
      envelope: plain,
      schemaVersion: plain.schemaVersion,
      appVersion: plain.appVersion,
      exportedAt: plain.exportedAt,
      includesMedia: plain.includesMedia,
      stateSig: plain.stateSig,
      totalRecords: total,
      collectionCounts: counts,
    };
  }
  return { valid: false, encrypted: false, error: 'Unrecognized backup encryption flag.' };
}

export async function decryptBackupIfNeeded(
  envelope: BackupEnvelope,
  password?: string,
): Promise<PlaintextBackupEnvelope> {
  if (!envelope.encrypted) return envelope;
  return decryptBackupEnvelope(envelope, password ?? '');
}

async function savePreRestoreSafetyBackup(dek: CryptoKey, settings: UserSettings): Promise<void> {
  const safety = await buildPlaintextSnapshot(dek, settings, settings.autoBackupIncludeMedia);
  const db = await getVaultDb();
  await db.put('vault_meta', {
    id: 'pre_restore_safety_snapshot',
    createdAt: Date.now(),
    stateSig: safety.stateSig,
    payloadText: JSON.stringify(safety),
  });
  const bridge = await getPlatformBridge();
  if (bridge.runtime !== 'web') {
    await bridge.files.writeRollingAutoBackup({
      filename: formatAutoBackupFilename(new Date(), false).replace('.json', '-pre-restore.json'),
      payloadText: JSON.stringify(safety),
      prunePrefix: AUTO_BACKUP_PREFIX,
      maxRetained: clampRetentionCount(settings.autoBackupRetentionDays),
      customDirectory: settings.desktopBackupFolderPath,
    });
  }
}

export async function restoreFullReplace(
  dek: CryptoKey,
  snapshot: PlaintextBackupEnvelope,
  currentSettings: UserSettings,
): Promise<{ restoredCount: number; settings: UserSettings }> {
  await savePreRestoreSafetyBackup(dek, currentSettings);
  const db = await getVaultDb();
  let restoredCount = 0;

  for (const storeName of ENCRYPTED_ENTITY_STORES) {
    if (storeName === 'media_blobs' && !snapshot.includesMedia) continue;
    await db.clear(storeName);
    const rows = snapshot.collections[storeName] ?? [];
    for (const row of rows) {
      if (!row?.id) continue;
      await putEncrypted(dek, storeName, row);
      restoredCount++;
    }
  }

  const nextSettings: UserSettings = snapshot.settings
    ? { ...currentSettings, ...snapshot.settings, id: 'user_settings', onboardingCompleted: true }
    : currentSettings;
  await putEncrypted(dek, 'settings', {
    ...nextSettings,
    createdAt: nextSettings.updatedAt,
    deletedAt: null,
  });

  eventBus.emit('data:mutated', { storeName: 'all', entityId: 'full_restore', action: 'bulk' });
  eventBus.emit('reminders:resync_needed', { reason: 'full_restore' });
  return { restoredCount, settings: nextSettings };
}

function dedupeHabitLogsByDate(records: HabitLogEntry[]): {
  winners: HabitLogEntry[];
  droppedCount: number;
} {
  const byKey = new Map<string, HabitLogEntry>();
  let droppedCount = 0;
  for (const rec of records) {
    const key = `${rec.habitId}::${rec.dateKey}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, rec);
      continue;
    }
    droppedCount++;
    const incomingWins =
      rec.updatedAt > existing.updatedAt ||
      (rec.updatedAt === existing.updatedAt && rec.id < existing.id);
    if (incomingWins) byKey.set(key, rec);
  }
  return { winners: [...byKey.values()], droppedCount };
}

export async function restoreSmartMerge(
  dek: CryptoKey,
  snapshot: PlaintextBackupEnvelope,
  currentSettings: UserSettings,
): Promise<{ summary: SmartMergeSummary; settings: UserSettings }> {
  const summary: SmartMergeSummary = {
    added: 0,
    updated: 0,
    skipped: 0,
    dedupedHabitLogs: 0,
    settingsUpdated: false,
  };

  for (const storeName of ENCRYPTED_ENTITY_STORES as readonly EncryptedEntityStoreName[]) {
    const incoming = snapshot.collections[storeName];
    if (!Array.isArray(incoming) || incoming.length === 0) continue;

    const existingList = await getAllEncrypted<BaseEntity>(dek, storeName, true);
    const existingMap = new Map(existingList.map((r) => [r.id, r]));

    if (storeName === 'habit_logs') {
      const mergedMap = new Map<string, HabitLogEntry>();
      for (const r of existingList as HabitLogEntry[]) mergedMap.set(r.id, r);
      for (const rec of incoming as HabitLogEntry[]) {
        if (!rec?.id) continue;
        const local = existingMap.get(rec.id);
        if (!local) {
          mergedMap.set(rec.id, rec);
          summary.added++;
        } else if (rec.updatedAt > local.updatedAt) {
          mergedMap.set(rec.id, rec);
          summary.updated++;
        } else {
          summary.skipped++;
        }
      }
      const { winners, droppedCount } = dedupeHabitLogsByDate([...mergedMap.values()]);
      summary.dedupedHabitLogs = droppedCount;
      const db = await getVaultDb();
      await db.clear('habit_logs');
      for (const w of winners) await putEncrypted(dek, 'habit_logs', w);
      continue;
    }

    for (const rec of incoming) {
      if (!rec?.id) continue;
      const local = existingMap.get(rec.id);
      if (!local) {
        await putEncrypted(dek, storeName, rec);
        summary.added++;
      } else if (rec.updatedAt > local.updatedAt) {
        await putEncrypted(dek, storeName, rec);
        summary.updated++;
      } else {
        summary.skipped++;
      }
    }
  }

  let nextSettings = currentSettings;
  if (snapshot.settings && snapshot.settings.updatedAt > currentSettings.updatedAt) {
    nextSettings = { ...currentSettings, ...snapshot.settings, id: 'user_settings', onboardingCompleted: true };
    await putEncrypted(dek, 'settings', {
      ...nextSettings,
      createdAt: nextSettings.updatedAt,
      deletedAt: null,
    });
    summary.settingsUpdated = true;
  }

  eventBus.emit('data:mutated', { storeName: 'all', entityId: 'smart_merge', action: 'bulk' });
  eventBus.emit('reminders:resync_needed', { reason: 'smart_merge' });
  return { summary, settings: nextSettings };
}
