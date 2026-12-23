import { describe, it, expect, vi } from 'vitest';
import { createDialogGuard, detectRuntimePlatform } from '../PlatformBridge';
import { createWebAdapter } from '../webAdapter';

describe('PlatformBridge', () => {
  it('defaults to web runtime in jsdom', () => {
    expect(detectRuntimePlatform()).toBe('web');
  });

  it('reference-counts nested system dialogs cleanly', () => {
    const guard = createDialogGuard();
    expect(guard.isSystemDialogOpen()).toBe(false);
    guard.beginSystemDialog();
    guard.beginSystemDialog();
    expect(guard.isSystemDialogOpen()).toBe(true);
    guard.endSystemDialog();
    expect(guard.isSystemDialogOpen()).toBe(true);
    guard.endSystemDialog();
    expect(guard.isSystemDialogOpen()).toBe(false);
    guard.endSystemDialog();
    expect(guard.isSystemDialogOpen()).toBe(false);
  });

  it('never triggers automatic <a> download on web rolling auto-backup', async () => {
    const adapter = createWebAdapter();
    const createSpy = vi.spyOn(document, 'createElement');

    const res = await adapter.files.writeRollingAutoBackup({
      filename: 'LifeLog-AutoBackup-2026-12-23.json',
      payloadText: '{}',
      prunePrefix: 'LifeLog-AutoBackup-',
      maxRetained: 7,
    });

    expect(res.ok).toBe(false);
    expect(createSpy).not.toHaveBeenCalledWith('a');
    createSpy.mockRestore();
  });
});
