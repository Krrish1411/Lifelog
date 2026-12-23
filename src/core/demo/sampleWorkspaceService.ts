import type { BaseEntity } from '../db/types';
import {
  ENCRYPTED_ENTITY_STORES,
  getAllEncrypted,
  hardDelete,
  putEncrypted,
  type EncryptedEntityStoreName,
} from '../db/vaultDb';
import { eventBus } from '../events/eventBus';

/**
 * Checks whether any encrypted store currently holds sample (`isDemoData: true`) records.
 */
export async function hasSampleWorkspaceData(dek: CryptoKey): Promise<boolean> {
  const tasks = await getAllEncrypted<BaseEntity>(dek, 'tasks', true);
  if (tasks.some((t) => t.isDemoData === true)) return true;
  const notes = await getAllEncrypted<BaseEntity>(dek, 'notes', true);
  if (notes.some((n) => n.isDemoData === true)) return true;
  const habits = await getAllEncrypted<BaseEntity>(dek, 'habits', true);
  return habits.some((h) => h.isDemoData === true);
}

/**
 * Strictly lazy-loads `sampleWorkspaceGenerator` on demand so demo data stays
 * completely out of the main bundle.
 */
export async function loadSampleWorkspace(dek: CryptoKey): Promise<number> {
  const { generateSampleWorkspace } = await import('./sampleWorkspaceGenerator');
  const payload = generateSampleWorkspace(new Date());
  let written = 0;

  for (const [storeName, records] of Object.entries(payload)) {
    for (const rec of records as BaseEntity[]) {
      await putEncrypted(dek, storeName as EncryptedEntityStoreName, rec);
      written++;
    }
  }

  eventBus.emit('data:mutated', { storeName: 'all', entityId: 'demo_load', action: 'bulk' });
  eventBus.emit('reminders:resync_needed', { reason: 'demo_load' });
  return written;
}

/**
 * Deletes ONLY records where `isDemoData === true`. Real user records are untouched.
 */
export async function clearSampleWorkspace(dek: CryptoKey): Promise<number> {
  let removed = 0;
  for (const storeName of ENCRYPTED_ENTITY_STORES) {
    const records = await getAllEncrypted<BaseEntity>(dek, storeName, true);
    for (const rec of records) {
      if (rec.isDemoData === true) {
        await hardDelete(storeName, rec.id);
        removed++;
      }
    }
  }
  eventBus.emit('data:mutated', { storeName: 'all', entityId: 'demo_clear', action: 'bulk' });
  eventBus.emit('reminders:resync_needed', { reason: 'demo_clear' });
  return removed;
}
