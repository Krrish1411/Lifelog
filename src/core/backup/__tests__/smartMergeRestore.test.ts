import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { HabitLogEntry, PlaintextBackupEnvelope, Task } from '../../db/types';
import { generateDek } from '../../crypto/vaultCrypto';
import { createDefaultSettings } from '../../config/defaults';
import { getAllEncrypted, putEncrypted, resetVaultDbConnection } from '../../db/vaultDb';
import { buildPlaintextSnapshot, decryptBackupEnvelope, encryptBackupEnvelope } from '../backupCrypto';
import {
  decryptBackupIfNeeded,
  inspectBackupFile,
  restoreFullReplace,
  restoreSmartMerge,
} from '../restoreEngine';

function makeTask(id: `tsk_${string}`, title: string, updatedAt: number, deletedAt: number | null = null): Task {
  return {
    id,
    schemaVersion: 1,
    createdAt: 1000,
    updatedAt,
    deletedAt,
    title,
    descriptionMd: '',
    status: 'todo',
    priority: 2,
    projectId: null,
    sectionId: null,
    parentId: null,
    depth: 0,
    dueDate: null,
    scheduledStart: null,
    scheduledEnd: null,
    doToday: false,
    estimatedMinutes: null,
    estimateIsManualOverride: false,
    actualFocusSeconds: 0,
    urgent: false,
    important: false,
    energyLevel: null,
    defaultFocusPresetId: null,
    blockedBy: [],
    tagIds: [],
    recurrence: null,
    missedDates: [],
    completedAt: null,
    sortOrder: 0,
  };
}

describe('backup roundtrip & smartMergeRestore', () => {
  beforeEach(async () => {
    await resetVaultDbConnection();
    indexedDB.deleteDatabase('lifelog_os_vault_v1');
  });

  it('round-trips both plaintext .json and encrypted .lifelog backups cleanly', async () => {
    const dek = await generateDek();
    const settings = createDefaultSettings();
    await putEncrypted(dek, 'tasks', makeTask('tsk_rt', 'Roundtrip Task', 2000));

    const plain = await buildPlaintextSnapshot(dek, settings, false, 2000);
    const inspectedPlain = inspectBackupFile(JSON.stringify(plain));
    expect(inspectedPlain.valid).toBe(true);
    expect(inspectedPlain.encrypted).toBe(false);
    expect(inspectedPlain.totalRecords).toBe(1);

    const enc = await encryptBackupEnvelope(plain, 'secret-pass');
    const inspectedEnc = inspectBackupFile(JSON.stringify(enc));
    expect(inspectedEnc.valid).toBe(true);
    expect(inspectedEnc.encrypted).toBe(true);
    expect(inspectedEnc.totalRecords).toBeNull();

    await expect(decryptBackupEnvelope(enc, 'wrong-pass')).rejects.toThrow();
    const dec = await decryptBackupIfNeeded(inspectedEnc.envelope!, 'secret-pass');
    expect((dec.collections.tasks as Task[])[0].title).toBe('Roundtrip Task');

    // Wipe DB and Full Replace restore
    await resetVaultDbConnection();
    indexedDB.deleteDatabase('lifelog_os_vault_v1');
    const newDek = await generateDek();
    const res = await restoreFullReplace(newDek, dec, settings);
    expect(res.restoredCount).toBe(1);
    const tasksAfter = await getAllEncrypted<Task>(newDek, 'tasks', true);
    expect(tasksAfter).toHaveLength(1);
    expect(tasksAfter[0].title).toBe('Roundtrip Task');
  });

  it('merges non-overlapping edits, honors newer updatedAt (incl. deletedAt), dedupes habit logs, and stays idempotent', async () => {
    const dek = await generateDek();
    const settings = createDefaultSettings();

    // Local (Linux) state
    await putEncrypted(dek, 'tasks', makeTask('tsk_linux_only', 'Linux Task', 2000));
    await putEncrypted(dek, 'tasks', makeTask('tsk_conflict', 'Old Title', 2000));
    await putEncrypted(dek, 'tasks', makeTask('tsk_delete_test', 'Alive Task', 2000, null));
    const localLog: HabitLogEntry = {
      id: 'hlg_local',
      schemaVersion: 1,
      createdAt: 1000,
      updatedAt: 2000,
      deletedAt: null,
      habitId: 'hab_1',
      dateKey: '2026-12-23',
      status: 'partial',
      value: 1,
    };
    await putEncrypted(dek, 'habit_logs', localLog);

    // Incoming (Android) snapshot
    const incomingLog: HabitLogEntry = {
      id: 'hlg_android',
      schemaVersion: 1,
      createdAt: 1000,
      updatedAt: 5000,
      deletedAt: null,
      habitId: 'hab_1',
      dateKey: '2026-12-23',
      status: 'completed',
      value: 2,
    };
    const snapshot: PlaintextBackupEnvelope = {
      format: 'lifelog_os_backup',
      encrypted: false,
      schemaVersion: 1,
      appVersion: '0.1.0-alpha',
      exportedAt: 6000,
      includesMedia: false,
      stateSig: 'mock',
      settings: { ...settings, updatedAt: 1 },
      collections: {
        tasks: [
          makeTask('tsk_android_only', 'Android Task', 3000),
          makeTask('tsk_conflict', 'Newer Android Title', 5000),
          makeTask('tsk_delete_test', 'Alive Task', 5000, 5000),
        ],
        habit_logs: [incomingLog],
      },
    };

    const first = await restoreSmartMerge(dek, snapshot, settings);
    expect(first.summary.added).toBe(2); // android_only + hlg_android (before dedupe)
    expect(first.summary.updated).toBe(2); // conflict + delete_test
    expect(first.summary.dedupedHabitLogs).toBe(1);

    const tasks = await getAllEncrypted<Task>(dek, 'tasks', true);
    const byId = new Map(tasks.map((t) => [t.id, t]));
    expect(byId.get('tsk_linux_only')?.title).toBe('Linux Task');
    expect(byId.get('tsk_android_only')?.title).toBe('Android Task');
    expect(byId.get('tsk_conflict')?.title).toBe('Newer Android Title');
    expect(byId.get('tsk_delete_test')?.deletedAt).toBe(5000);

    const logs = await getAllEncrypted<HabitLogEntry>(dek, 'habit_logs', true);
    expect(logs).toHaveLength(1);
    expect(logs[0].status).toBe('completed');

    // Re-importing exact same snapshot must be idempotent
    const second = await restoreSmartMerge(dek, snapshot, settings);
    expect(second.summary.added).toBe(0);
    expect(second.summary.updated).toBe(0);
  });
});
