import { create } from 'zustand';
import type { VaultHeaderRecord } from '../core/db/types';
import {
  deriveKekFromPassword,
  exportDekBase64,
  generateDek,
  generateRecoveryPhrase24,
  importDekBase64,
  normalizeRecoveryPhrase,
  unwrapDek,
  wrapDek,
} from '../core/crypto/vaultCrypto';
import { getVaultHeader, putVaultHeader } from '../core/db/vaultDb';
import { getPlatformBridge } from '../platform/PlatformBridge';
import { eventBus } from '../core/events/eventBus';
import { useSettingsStore } from './useSettingsStore';
import { setSessionBackupPassword } from '../core/backup/rollingBackupService';

interface VaultState {
  status: 'loading' | 'onboarding' | 'locked' | 'unlocked';
  header: VaultHeaderRecord | null;
  dek: CryptoKey | null;
  pendingRecoveryPhrase: string | null;
  error: string | null;
  initialize: () => Promise<void>;
  createVaultWithPassword: (
    password: string,
    includeRecovery: boolean,
  ) => Promise<string | null>;
  acknowledgeRecoveryPhrase: () => void;
  setOrChangePassword: (newPassword: string, includeRecovery: boolean) => Promise<string | null>;
  removePassword: () => Promise<void>;
  createVaultWithoutPassword: () => Promise<void>;
  unlockWithPassword: (password: string) => Promise<boolean>;
  unlockWithRecoveryPhrase: (phrase: string) => Promise<boolean>;
  lock: (reason?: 'manual' | 'timeout' | 'background') => void;
}

export const useVaultStore = create<VaultState>((set, get) => ({
  status: 'loading',
  header: null,
  dek: null,
  pendingRecoveryPhrase: null,
  error: null,

  async initialize() {
    const header = await getVaultHeader();
    if (!header) {
      set({ status: 'onboarding', header: null, dek: null, error: null });
      return;
    }
    if (header.protectionMode === 'os_keyring') {
      const bridge = await getPlatformBridge();
      const dekB64 = await bridge.keyring.loadDek(header.vaultId);
      if (dekB64) {
        const dek = await importDekBase64(dekB64);
        await useSettingsStore.getState().loadSettings(dek);
        eventBus.emit('vault:unlocked', { vaultId: header.vaultId });
        set({ status: 'unlocked', header, dek, error: null });
        return;
      }
    }
    set({ status: 'locked', header, dek: null, error: null });
  },

  async createVaultWithPassword(password, includeRecovery) {
    const now = Date.now();
    const vaultId = crypto.randomUUID();
    const dek = await generateDek();
    const { kek, kdf } = await deriveKekFromPassword(password);
    const passwordWrappedDek = await wrapDek(dek, kek);

    let recoveryPhrase: string | null = null;
    let recoveryKdf = undefined;
    let recoveryWrappedDek = undefined;

    if (includeRecovery) {
      recoveryPhrase = generateRecoveryPhrase24();
      const rec = await deriveKekFromPassword(normalizeRecoveryPhrase(recoveryPhrase));
      recoveryKdf = rec.kdf;
      recoveryWrappedDek = await wrapDek(dek, rec.kek);
    }

    const header: VaultHeaderRecord = {
      id: 'vault_header',
      vaultVersion: 1,
      vaultId,
      protectionMode: 'password',
      passwordKdf: kdf,
      passwordWrappedDek,
      recoveryKdf,
      recoveryWrappedDek,
      biometricEnabled: false,
      backupOnlyPasswordEnabled: false,
      createdAt: now,
      updatedAt: now,
    };

    await putVaultHeader(header);
    setSessionBackupPassword(password);
    await useSettingsStore.getState().updateSettings({ onboardingCompleted: true }, dek);
    eventBus.emit('vault:unlocked', { vaultId });
    if (recoveryPhrase) {
      set({
        status: 'onboarding',
        header,
        dek,
        pendingRecoveryPhrase: recoveryPhrase,
        error: null,
      });
    } else {
      set({
        status: 'unlocked',
        header,
        dek,
        pendingRecoveryPhrase: null,
        error: null,
      });
    }
    return recoveryPhrase;
  },

  acknowledgeRecoveryPhrase() {
    set({ status: 'unlocked', pendingRecoveryPhrase: null, error: null });
  },

  async setOrChangePassword(newPassword, includeRecovery) {
    const { dek, header } = get();
    if (!dek || !header) {
      throw new Error('Vault must be unlocked to set or change password.');
    }

    const { kek, kdf } = await deriveKekFromPassword(newPassword);
    const passwordWrappedDek = await wrapDek(dek, kek);

    let recoveryPhrase: string | null = null;
    let recoveryKdf = undefined;
    let recoveryWrappedDek = undefined;

    if (includeRecovery) {
      recoveryPhrase = generateRecoveryPhrase24();
      const rec = await deriveKekFromPassword(normalizeRecoveryPhrase(recoveryPhrase));
      recoveryKdf = rec.kdf;
      recoveryWrappedDek = await wrapDek(dek, rec.kek);
    }

    const nextHeader: VaultHeaderRecord = {
      ...header,
      protectionMode: 'password',
      passwordKdf: kdf,
      passwordWrappedDek,
      recoveryKdf,
      recoveryWrappedDek,
      biometricEnabled: false,
      updatedAt: Date.now(),
    };

    await putVaultHeader(nextHeader);
    setSessionBackupPassword(newPassword);
    const bridge = await getPlatformBridge();
    await bridge.keyring.deleteDek(header.vaultId);
    await bridge.biometrics.clearBiometricSecret(header.vaultId);
    set({ header: nextHeader, error: null });
    return recoveryPhrase;
  },

  async removePassword() {
    const { dek, header } = get();
    if (!dek || !header) {
      throw new Error('Vault must be unlocked to remove password.');
    }

    const dekB64 = await exportDekBase64(dek);
    const bridge = await getPlatformBridge();
    await bridge.keyring.saveDek(header.vaultId, dekB64);
    await bridge.biometrics.clearBiometricSecret(header.vaultId);

    const nextHeader: VaultHeaderRecord = {
      ...header,
      protectionMode: 'os_keyring',
      passwordKdf: undefined,
      passwordWrappedDek: undefined,
      recoveryKdf: undefined,
      recoveryWrappedDek: undefined,
      biometricEnabled: false,
      updatedAt: Date.now(),
    };

    await putVaultHeader(nextHeader);
    setSessionBackupPassword(null);
    set({ header: nextHeader, error: null });
  },

  async createVaultWithoutPassword() {
    const now = Date.now();
    const vaultId = crypto.randomUUID();
    const dek = await generateDek();
    const dekB64 = await exportDekBase64(dek);
    const bridge = await getPlatformBridge();
    await bridge.keyring.saveDek(vaultId, dekB64);

    const header: VaultHeaderRecord = {
      id: 'vault_header',
      vaultVersion: 1,
      vaultId,
      protectionMode: 'os_keyring',
      biometricEnabled: false,
      backupOnlyPasswordEnabled: false,
      createdAt: now,
      updatedAt: now,
    };

    await putVaultHeader(header);
    await useSettingsStore.getState().updateSettings({ onboardingCompleted: true }, dek);
    eventBus.emit('vault:unlocked', { vaultId });
    set({ status: 'unlocked', header, dek, error: null });
  },

  async unlockWithPassword(password) {
    const header = get().header;
    if (!header?.passwordKdf || !header.passwordWrappedDek) {
      set({ error: 'Password unlock is not configured for this vault.' });
      return false;
    }
    try {
      const { kek } = await deriveKekFromPassword(
        password,
        header.passwordKdf.saltB64,
        header.passwordKdf.iterations,
      );
      const dek = await unwrapDek(header.passwordWrappedDek, kek);
      await useSettingsStore.getState().loadSettings(dek);
      setSessionBackupPassword(password);
      eventBus.emit('vault:unlocked', { vaultId: header.vaultId });
      set({ status: 'unlocked', dek, error: null });
      return true;
    } catch {
      set({ error: 'Incorrect vault password.' });
      return false;
    }
  },

  async unlockWithRecoveryPhrase(phrase) {
    const header = get().header;
    if (!header?.recoveryKdf || !header.recoveryWrappedDek) {
      set({ error: 'No recovery phrase is configured for this vault.' });
      return false;
    }
    try {
      const normalized = normalizeRecoveryPhrase(phrase);
      const { kek } = await deriveKekFromPassword(
        normalized,
        header.recoveryKdf.saltB64,
        header.recoveryKdf.iterations,
      );
      const dek = await unwrapDek(header.recoveryWrappedDek, kek);
      await useSettingsStore.getState().loadSettings(dek);
      eventBus.emit('vault:unlocked', { vaultId: header.vaultId });
      set({ status: 'unlocked', dek, error: null });
      return true;
    } catch {
      set({ error: 'Invalid 24-word recovery phrase.' });
      return false;
    }
  },

  lock(reason = 'manual') {
    if (get().header?.protectionMode !== 'password') return;
    eventBus.emit('vault:locked', { reason });
    set({ status: 'locked', dek: null, error: null });
  },
}));
