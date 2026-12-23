import { toLocalDateKey } from '../utils/dateKeys';

export const DEFAULT_AUTO_BACKUP_LIMIT = 7;
export const MIN_AUTO_BACKUP_LIMIT = 5;
export const MAX_AUTO_BACKUP_LIMIT = 30;
export const AUTO_BACKUP_PREFIX = 'LifeLog-AutoBackup-';
export const APP_VERSION = '0.1.0-alpha';

/**
 * Clamps retention days safely into [5, 30].
 * Invalid, NaN, or negative values fall back to DEFAULT_AUTO_BACKUP_LIMIT (7).
 */
export function clampRetentionCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return DEFAULT_AUTO_BACKUP_LIMIT;
  }
  const rounded = Math.round(value);
  return Math.min(MAX_AUTO_BACKUP_LIMIT, Math.max(MIN_AUTO_BACKUP_LIMIT, rounded));
}

/** Deterministic local calendar date filename for same-day in-place rewrite. */
export function formatAutoBackupFilename(
  date: Date = new Date(),
  encrypted = true,
): string {
  const ext = encrypted ? 'lifelog' : 'json';
  return `${AUTO_BACKUP_PREFIX}${toLocalDateKey(date)}.${ext}`;
}
