import { beforeEach, describe, expect, it } from 'vitest';
import type { BaseEntity } from '../../core/db/types';
import { getEncrypted, getVaultDb, getVaultHeader, putEncrypted } from '../../core/db/vaultDb';
import { useSettingsStore } from '../useSettingsStore';
import { useVaultStore } from '../useVaultStore';

interface TestTask extends BaseEntity {
  title: string;
}

describe('useVaultStore', () => {
  beforeEach(async () => {
    const db = await getVaultDb();
    await db.clear('vault_meta');
    await db.clear('settings');
    await db.clear('tasks');
    useSettingsStore.getState().resetInMemory();
    useVaultStore.setState({
      status: 'loading',
      header: null,
      dek: null,
      pendingRecoveryPhrase: null,
      error: null,
    });
  });

  it('keeps onboarding active until recovery phrase is acknowledged', async () => {
    const phrase = await useVaultStore.getState().createVaultWithPassword('secret123', true);
    expect(phrase).toBeTruthy();
    expect(phrase?.split(/\s+/)).toHaveLength(24);
    expect(useVaultStore.getState().status).toBe('onboarding');
    expect(useVaultStore.getState().pendingRecoveryPhrase).toBe(phrase);

    useVaultStore.getState().acknowledgeRecoveryPhrase();
    expect(useVaultStore.getState().status).toBe('unlocked');
    expect(useVaultStore.getState().pendingRecoveryPhrase).toBeNull();
  });

  it('re-wraps only the DEK on password change and removal while tasks decrypt identically', async () => {
    await useVaultStore.getState().createVaultWithPassword('firstPass!', false);
    expect(useVaultStore.getState().status).toBe('unlocked');
    const initialDek = useVaultStore.getState().dek;
    expect(initialDek).not.toBeNull();

    const now = Date.now();
    const task: TestTask = {
      id: 'tsk_rewrap_1',
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      title: 'Survives key re-wrap',
    };
    await putEncrypted(initialDek!, 'tasks', task);

    const nextPhrase = await useVaultStore.getState().setOrChangePassword('secondPass!', true);
    expect(nextPhrase?.split(/\s+/)).toHaveLength(24);
    useVaultStore.getState().lock('manual');
    expect(useVaultStore.getState().status).toBe('locked');

    expect(await useVaultStore.getState().unlockWithPassword('firstPass!')).toBe(false);
    expect(await useVaultStore.getState().unlockWithPassword('secondPass!')).toBe(true);
    const dekAfterChange = useVaultStore.getState().dek!;
    expect(await getEncrypted<TestTask>(dekAfterChange, 'tasks', task.id)).toEqual(task);

    await useVaultStore.getState().removePassword();
    const header = await getVaultHeader();
    expect(header?.protectionMode).toBe('os_keyring');
    expect(header?.passwordKdf).toBeUndefined();
    expect(header?.recoveryWrappedDek).toBeUndefined();

    useVaultStore.setState({ status: 'loading', header: null, dek: null });
    await useVaultStore.getState().initialize();
    expect(useVaultStore.getState().status).toBe('unlocked');
    const dekAfterRemove = useVaultStore.getState().dek!;
    expect(await getEncrypted<TestTask>(dekAfterRemove, 'tasks', task.id)).toEqual(task);
  });

  it('ignores lock() when vault protection mode is os_keyring', async () => {
    await useVaultStore.getState().createVaultWithoutPassword();
    expect(useVaultStore.getState().status).toBe('unlocked');
    expect(useVaultStore.getState().header?.protectionMode).toBe('os_keyring');

    useVaultStore.getState().lock('manual');
    expect(useVaultStore.getState().status).toBe('unlocked');
    expect(useVaultStore.getState().dek).not.toBeNull();
  });
});
