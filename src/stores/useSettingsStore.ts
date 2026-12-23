import { create } from 'zustand';
import type { BaseEntity, UserSettings } from '../core/db/types';
import { createDefaultSettings } from '../core/config/defaults';
import {
  getPresetFlags,
  isFeatureEnabled,
  type FeatureFlagKey,
} from '../core/config/featureFlags';
import { getEncrypted, putEncrypted } from '../core/db/vaultDb';

type SettingsEnvelopeEntity = UserSettings & BaseEntity;

interface SettingsState {
  settings: UserSettings;
  hydrated: boolean;
  loadSettings: (dek: CryptoKey) => Promise<void>;
  updateSettings: (
    patch: Partial<UserSettings>,
    dek?: CryptoKey | null,
  ) => Promise<void>;
  setAppMode: (mode: 'essentials' | 'pro', dek?: CryptoKey | null) => Promise<void>;
  toggleFeatureFlag: (
    key: FeatureFlagKey,
    enabled: boolean,
    dek?: CryptoKey | null,
  ) => Promise<void>;
  resetInMemory: () => void;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: createDefaultSettings(),
  hydrated: false,

  async loadSettings(dek: CryptoKey) {
    const saved = await getEncrypted<SettingsEnvelopeEntity>(
      dek,
      'settings',
      'user_settings',
    );
    if (saved) {
      set({ settings: { ...createDefaultSettings(), ...saved }, hydrated: true });
    } else {
      set({ hydrated: true });
    }
  },

  async updateSettings(patch, dek) {
    const next: UserSettings = {
      ...get().settings,
      ...patch,
      updatedAt: Date.now(),
    };
    set({ settings: next });
    if (dek) {
      const entity: SettingsEnvelopeEntity = {
        ...next,
        createdAt: next.updatedAt,
        deletedAt: null,
      };
      await putEncrypted(dek, 'settings', entity);
    }
  },

  async setAppMode(mode, dek) {
    await get().updateSettings(
      { appMode: mode, featureFlags: getPresetFlags(mode) },
      dek,
    );
  },

  async toggleFeatureFlag(key, enabled, dek) {
    const current = get().settings.featureFlags;
    await get().updateSettings(
      { featureFlags: { ...current, [key]: enabled } },
      dek,
    );
  },

  resetInMemory() {
    set({ settings: createDefaultSettings(), hydrated: false });
  },
}));

export function useFeatureFlag(key: FeatureFlagKey): boolean {
  return useSettingsStore((s) => isFeatureEnabled(s.settings.featureFlags, key));
}
