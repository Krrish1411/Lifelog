import { describe, it, expect, beforeEach } from 'vitest';
import {
  ENCRYPTED_ENTITY_STORES,
  THIRTY_DAYS_MS,
  computeStateSig,
  getAllEncrypted,
  getEncrypted,
  getVaultDb,
  hardDelete,
  purgeExpiredTrash30Days,
  putEncrypted,
} from '../vaultDb';
import { generateDek } from '../../crypto/vaultCrypto';
import type { BaseEntity } from '../types';

interface TestNote extends BaseEntity {
  title: string;
}

describe('vaultDb', () => {
  beforeEach(async () => {
    const db = await getVaultDb();
    for (const store of ENCRYPTED_ENTITY_STORES) {
      await db.clear(store);
    }
  });

  it('creates all 21 IndexedDB object stores', async () => {
    const db = await getVaultDb();
    expect(db.objectStoreNames.length).toBe(21);
    expect(db.objectStoreNames.contains('vault_meta')).toBe(true);
    expect(db.objectStoreNames.contains('settings')).toBe(true);
    expect(db.objectStoreNames.contains('custom_fonts')).toBe(true);
    expect(db.objectStoreNames.contains('tasks')).toBe(true);
  });

  it('persists, reads, deletes, purges 30-day trash, and computes stateSig', async () => {
    const dek = await generateDek();
    const now = Date.now();
    const active: TestNote = {
      id: 'not_active',
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      title: 'Active note',
    };
    const expired: TestNote = {
      id: 'not_old_trash',
      schemaVersion: 1,
      createdAt: now - THIRTY_DAYS_MS - 5000,
      updatedAt: now - THIRTY_DAYS_MS - 5000,
      deletedAt: now - THIRTY_DAYS_MS - 5000,
      title: 'Old trashed note',
    };

    await putEncrypted(dek, 'notes', active);
    await putEncrypted(dek, 'notes', expired);

    expect(await getEncrypted<TestNote>(dek, 'notes', 'not_active')).toEqual(active);
    expect(await getAllEncrypted<TestNote>(dek, 'notes')).toHaveLength(1);
    expect(await getAllEncrypted<TestNote>(dek, 'notes', true)).toHaveLength(2);

    const sig = await computeStateSig();
    expect(sig).toBe(`1:${now}:1`);

    const purged = await purgeExpiredTrash30Days(now);
    expect(purged).toBe(1);
    expect(await getAllEncrypted<TestNote>(dek, 'notes', true)).toHaveLength(1);

    await hardDelete('notes', 'not_active');
    expect(await getEncrypted<TestNote>(dek, 'notes', 'not_active')).toBeNull();
  });
});
