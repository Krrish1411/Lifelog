import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clampRetentionCount,
  DEFAULT_AUTO_BACKUP_LIMIT,
  formatAutoBackupFilename,
} from '../retentionConfig';
import {
  flushPendingAutoBackup,
  getStagedAutoBackup,
  resetBackupServiceForTest,
  stageAutoBackup,
} from '../rollingBackupService';
import { generateDek } from '../../crypto/vaultCrypto';
import { createDefaultSettings } from '../../config/defaults';
import { putEncrypted, resetVaultDbConnection } from '../../db/vaultDb';
import type { Task } from '../../db/types';
import type { PlatformBridge } from '../../../platform/PlatformBridge';

function makeMockBridge(runtime: 'web' | 'tauri'): PlatformBridge {
  return {
    runtime,
    getHostOsInfo: vi.fn(async () => (runtime === 'tauri' ? 'linux-arch' : 'web')),
    openExternalUrl: vi.fn(async () => undefined),
    setStatusBarTheme: vi.fn(async () => undefined),
    triggerHaptic: vi.fn(async () => undefined),
    toggleAlwaysOnTopMiniTimer: vi.fn(async () => undefined),
    getSystemIdleSeconds: vi.fn(async () => 0),
    keyring: {
      isAvailable: vi.fn(async () => true),
      saveDek: vi.fn(async () => undefined),
      loadDek: vi.fn(async () => null),
      deleteDek: vi.fn(async () => undefined),
    },
    biometrics: {
      isStrongAvailable: vi.fn(async () => false),
      authenticateOnly: vi.fn(async () => false),
      saveBiometricSecret: vi.fn(async () => false),
      unlockBiometricSecret: vi.fn(async () => null),
      clearBiometricSecret: vi.fn(async () => undefined),
    },
    files: {
      writeRollingAutoBackup: vi.fn(async () => ({ ok: true, path: '/mock/backup' })),
      saveManualFile: vi.fn(async () => ({ ok: true })),
      pickImportFile: vi.fn(async () => null),
      pickDesktopBackupDirectory: vi.fn(async () => null),
      openBackupFolder: vi.fn(async () => undefined),
    },
    dialogs: {
      beginSystemDialog: vi.fn(),
      endSystemDialog: vi.fn(),
      isSystemDialogOpen: vi.fn(() => false),
    },
    notifications: {
      requestPermission: vi.fn(async () => false),
      syncScheduled: vi.fn(async () => undefined),
      openAndroidChannelSettings: vi.fn(async () => undefined),
      onActionTriggered: vi.fn(() => () => undefined),
    },
    lifecycle: {
      onBeforeCloseOrBackground: vi.fn(() => () => undefined),
      onDeepLinkShortcut: vi.fn(() => () => undefined),
    },
  };
}

describe('rollingBackupService', () => {
  beforeEach(async () => {
    resetBackupServiceForTest();
    await resetVaultDbConnection();
    indexedDB.deleteDatabase('lifelog_os_vault_v1');
  });

  it('clamps retention counts safely within [5, 30] with default 7', () => {
    expect(DEFAULT_AUTO_BACKUP_LIMIT).toBe(7);
    expect(clampRetentionCount(-1)).toBe(7);
    expect(clampRetentionCount(2)).toBe(5);
    expect(clampRetentionCount(99)).toBe(30);
    expect(clampRetentionCount(14)).toBe(14);
    expect(clampRetentionCount(Number.NaN)).toBe(7);
  });

  it('uses deterministic same-day filenames and skips unchanged stateSig writes', async () => {
    const fixedDate = new Date(2026, 11, 23, 14, 30);
    const laterSameDay = new Date(2026, 11, 23, 21, 5);
    expect(formatAutoBackupFilename(fixedDate, true)).toBe('LifeLog-AutoBackup-2026-12-23.lifelog');
    expect(formatAutoBackupFilename(laterSameDay, true)).toBe('LifeLog-AutoBackup-2026-12-23.lifelog');
    expect(formatAutoBackupFilename(fixedDate, false)).toBe('LifeLog-AutoBackup-2026-12-23.json');

    const dek = await generateDek();
    const settings = createDefaultSettings();
    const task: Task = {
      id: 'tsk_backup_1',
      schemaVersion: 1,
      createdAt: 1000,
      updatedAt: 1000,
      deletedAt: null,
      title: 'Test Task',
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
    await putEncrypted(dek, 'tasks', task);

    const bridge = makeMockBridge('tauri');
    await stageAutoBackup({ dek, settings, header: null, passwordOverride: null, now: fixedDate });
    const first = await flushPendingAutoBackup('debounced', { bridge });
    expect(first.ok).toBe(true);
    expect(bridge.files.writeRollingAutoBackup).toHaveBeenCalledTimes(1);

    await stageAutoBackup({ dek, settings, header: null, passwordOverride: null, now: laterSameDay });
    const second = await flushPendingAutoBackup('debounced', { bridge });
    expect(second.skipped).toBe(true);
    expect(second.reason).toBe('unchanged_stateSig');
    expect(bridge.files.writeRollingAutoBackup).toHaveBeenCalledTimes(1);
  });

  it('never triggers automatic browser downloads on Web and clears staged RAM on lock', async () => {
    const dek = await generateDek();
    const settings = createDefaultSettings();
    const webBridge = makeMockBridge('web');

    await stageAutoBackup({ dek, settings, header: null, passwordOverride: null });
    expect(getStagedAutoBackup()).not.toBeNull();

    for (const reason of ['close', 'background', 'debounced'] as const) {
      const res = await flushPendingAutoBackup(reason, { bridge: webBridge });
      expect(res.skipped).toBe(true);
      expect(res.reason).toBe('web_auto_download_blocked');
    }
    expect(webBridge.files.saveManualFile).not.toHaveBeenCalled();

    const lockRes = await flushPendingAutoBackup('lock', { bridge: webBridge });
    expect(lockRes.skipped).toBe(true);
    expect(getStagedAutoBackup()).toBeNull();
    expect(webBridge.files.saveManualFile).not.toHaveBeenCalled();

    // Explicit manual export IS allowed on Web
    await stageAutoBackup({ dek, settings, header: null, passwordOverride: null });
    const manualRes = await flushPendingAutoBackup('manual', { bridge: webBridge });
    expect(manualRes.ok).toBe(true);
    expect(webBridge.files.saveManualFile).toHaveBeenCalledTimes(1);
  });
});
