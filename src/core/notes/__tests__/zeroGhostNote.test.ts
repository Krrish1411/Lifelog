import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { generateDek } from '../../crypto/vaultCrypto';
import { getAllEncrypted, resetVaultDbConnection } from '../../db/vaultDb';
import type { Note } from '../../db/types';
import { useNoteStore } from '../../../stores/useNoteStore';
import { useVaultStore } from '../../../stores/useVaultStore';

describe('useNoteStore Zero-Ghost Draft Lifecycle', () => {
  let dek: CryptoKey;

  beforeEach(async () => {
    await resetVaultDbConnection();
    const req = indexedDB.deleteDatabase('lifelog_os_vault_v1');
    await new Promise<void>((resolve) => {
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
    dek = await generateDek();
    useVaultStore.setState({ dek, status: 'unlocked' });
    useNoteStore.getState().resetInMemory();
    await useNoteStore.getState().hydrate(dek);
  });

  it('keeps untouched Daily Note and New Note drafts in RAM with zero DB writes', async () => {
    useNoteStore.getState().openDailyNoteDraft('2026-12-23');
    expect(useNoteStore.getState().activeDraft?.isPersisted).toBe(false);
    expect(useNoteStore.getState().saveStatus).toBe('draft');
    useNoteStore.getState().closeActiveDraft();

    useNoteStore.getState().openNewNoteDraft(null, 'Blank');
    await useNoteStore.getState().updateDraftContent('   \n  ');
    useNoteStore.getState().closeActiveDraft();

    const stored = await getAllEncrypted<Note>(dek, 'notes');
    expect(stored).toHaveLength(0);
    expect(useNoteStore.getState().notes).toHaveLength(0);
  });

  it('persists once real content is typed and updates the same note ID without duplicates', async () => {
    useNoteStore.getState().openDailyNoteDraft('2026-12-23');
    await useNoteStore.getState().updateDraftContent('Hello');
    const firstId = useNoteStore.getState().activeDraft?.noteId;
    expect(firstId).toMatch(/^not_/);
    expect(useNoteStore.getState().activeDraft?.isPersisted).toBe(true);

    await useNoteStore.getState().updateDraftContent('Hello world updated');
    await useNoteStore.getState().flushActiveSave();

    const stored = await getAllEncrypted<Note>(dek, 'notes');
    expect(stored).toHaveLength(1);
    expect(stored[0].id).toBe(firstId);
    expect(stored[0].contentMd).toBe('Hello world updated');
    expect(stored[0].wordCount).toBe(3);
  });

  it('idempotently creates all 4 required system folders', () => {
    const keys = useNoteStore.getState().folders.map((f) => f.systemKey).filter(Boolean).sort();
    expect(keys).toEqual(['daily_notes', 'reviews_monthly', 'reviews_weekly', 'templates']);
  });
});
