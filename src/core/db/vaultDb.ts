import { openDB, type IDBPDatabase } from 'idb';
import type { BaseEntity, EncryptedRecordEnvelope, VaultHeaderRecord } from './types';
import { decryptRecord, encryptRecord } from '../crypto/vaultCrypto';
import { CURRENT_SCHEMA_VERSION, migrateRecordIfNeeded } from './migrations';

export const VAULT_DB_NAME = 'lifelog_os_vault_v1';
export const VAULT_DB_VERSION = 1;
export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export const ENCRYPTED_ENTITY_STORES = [
  'areas',
  'projects',
  'sections',
  'tasks',
  'habits',
  'habit_logs',
  'focus_sessions',
  'calendar_events',
  'reminders',
  'note_folders',
  'notes',
  'note_revisions',
  'note_templates',
  'media_blobs',
  'reviews',
  'lifelogs',
  'entity_links',
  'tags',
] as const;

export type EncryptedEntityStoreName = (typeof ENCRYPTED_ENTITY_STORES)[number];
export type VaultStoreName =
  | 'vault_meta'
  | 'settings'
  | 'custom_fonts'
  | EncryptedEntityStoreName;

let dbPromise: Promise<IDBPDatabase> | null = null;

export function getVaultDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(VAULT_DB_NAME, VAULT_DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('vault_meta')) {
          db.createObjectStore('vault_meta', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('custom_fonts')) {
          db.createObjectStore('custom_fonts', { keyPath: 'id' });
        }
        for (const name of ENCRYPTED_ENTITY_STORES) {
          if (!db.objectStoreNames.contains(name)) {
            const store = db.createObjectStore(name, { keyPath: 'id' });
            store.createIndex('updatedAt', 'updatedAt');
            store.createIndex('deletedAt', 'deletedAt');
          }
        }
      },
    });
  }
  return dbPromise;
}

export async function resetVaultDbConnection(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}

export async function getVaultHeader(): Promise<VaultHeaderRecord | undefined> {
  const db = await getVaultDb();
  return db.get('vault_meta', 'vault_header') as Promise<VaultHeaderRecord | undefined>;
}

export async function putVaultHeader(header: VaultHeaderRecord): Promise<void> {
  const db = await getVaultDb();
  await db.put('vault_meta', header);
}

export async function putEncrypted<T extends BaseEntity>(
  dek: CryptoKey,
  storeName: VaultStoreName,
  entity: T,
): Promise<EncryptedRecordEnvelope> {
  const envelope = await encryptRecord(dek, storeName, entity);
  const db = await getVaultDb();
  await db.put(storeName, envelope);
  return envelope;
}

export async function getEncrypted<T extends BaseEntity>(
  dek: CryptoKey,
  storeName: VaultStoreName,
  id: string,
): Promise<T | null> {
  const db = await getVaultDb();
  const envelope = (await db.get(storeName, id)) as EncryptedRecordEnvelope | undefined;
  if (!envelope) return null;
  const record = await decryptRecord<T>(dek, storeName, envelope);
  return migrateRecordIfNeeded(record);
}

export async function getAllEncrypted<T extends BaseEntity>(
  dek: CryptoKey,
  storeName: VaultStoreName,
  includeDeleted = false,
): Promise<T[]> {
  const db = await getVaultDb();
  const envelopes = (await db.getAll(storeName)) as EncryptedRecordEnvelope[];
  const results: T[] = [];
  for (const env of envelopes) {
    if (!includeDeleted && env.deletedAt !== null) continue;
    const record = await decryptRecord<T>(dek, storeName, env);
    results.push(migrateRecordIfNeeded(record));
  }
  return results;
}

export async function hardDelete(storeName: VaultStoreName, id: string): Promise<void> {
  const db = await getVaultDb();
  await db.delete(storeName, id);
}

export async function purgeExpiredTrash30Days(now: number = Date.now()): Promise<number> {
  const db = await getVaultDb();
  let purged = 0;
  for (const storeName of ENCRYPTED_ENTITY_STORES) {
    const envelopes = (await db.getAll(storeName)) as EncryptedRecordEnvelope[];
    for (const env of envelopes) {
      if (env.deletedAt !== null && now - env.deletedAt > THIRTY_DAYS_MS) {
        await db.delete(storeName, env.id);
        purged++;
      }
    }
  }
  return purged;
}

export async function computeStateSig(): Promise<string> {
  const db = await getVaultDb();
  let totalActive = 0;
  let maxUpdatedAt = 0;
  for (const storeName of ENCRYPTED_ENTITY_STORES) {
    const envelopes = (await db.getAll(storeName)) as EncryptedRecordEnvelope[];
    for (const env of envelopes) {
      if (env.deletedAt === null) {
        totalActive++;
      }
      if (env.updatedAt > maxUpdatedAt) {
        maxUpdatedAt = env.updatedAt;
      }
    }
  }
  return `${totalActive}:${maxUpdatedAt}:${CURRENT_SCHEMA_VERSION}`;
}
