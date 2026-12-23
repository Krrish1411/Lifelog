import type { BaseEntity, PlaintextBackupEnvelope } from './types';

export const CURRENT_SCHEMA_VERSION = 1;

export function migrateRecordIfNeeded<T extends BaseEntity>(record: T): T {
  const currentVersion = record.schemaVersion ?? 1;
  if (currentVersion >= CURRENT_SCHEMA_VERSION) {
    return record;
  }
  return {
    ...record,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}

export function migrateBackupSnapshot(
  snapshot: PlaintextBackupEnvelope,
): PlaintextBackupEnvelope {
  if (snapshot.schemaVersion >= CURRENT_SCHEMA_VERSION) {
    return snapshot;
  }
  const migratedCollections: Record<string, BaseEntity[]> = {};
  for (const [store, records] of Object.entries(snapshot.collections)) {
    migratedCollections[store] = records.map((r) => migrateRecordIfNeeded(r));
  }
  return {
    ...snapshot,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    collections: migratedCollections,
  };
}
