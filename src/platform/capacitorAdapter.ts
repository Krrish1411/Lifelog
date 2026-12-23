import type { PlatformBridge } from './PlatformBridge';
import { createDialogGuard } from './PlatformBridge';
import { createWebAdapter } from './webAdapter';

interface CapPluginRegistry {
  LifeLogStorage?: {
    saveRollingAutoBackup: (opts: {
      filename: string;
      payloadText: string;
      prunePrefix: string;
      maxRetained: number;
    }) => Promise<{ ok: boolean; path?: string; error?: string }>;
    saveManualFile: (opts: {
      filename: string;
      mimeType: string;
      contentText?: string;
      contentBase64?: string;
    }) => Promise<{ ok: boolean; path?: string }>;
  };
  LifeLogBiometric?: {
    isStrongAvailable: () => Promise<{ available: boolean }>;
    saveBiometricSecret: (opts: { vaultId: string; dekB64: string; reason: string }) => Promise<{ ok: boolean }>;
    unlockBiometricSecret: (opts: { vaultId: string; reason: string }) => Promise<{ ok?: boolean; dekB64?: string | null }>;
    clearBiometricSecret: (opts: { vaultId: string }) => Promise<void>;
  };
  LifeLogNotifyChannel?: {
    openNotificationChannelSettings: (opts: { channelId: string }) => Promise<void>;
  };
}

function getCapPlugins(): CapPluginRegistry | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: { Plugins?: CapPluginRegistry } }).Capacitor?.Plugins;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function createCapacitorAdapter(): PlatformBridge {
  const dialogs = createDialogGuard();
  const fallback = createWebAdapter(dialogs);

  return {
    ...fallback,
    runtime: 'capacitor',
    dialogs,
    async getHostOsInfo() {
      return 'android';
    },
    biometrics: {
      async isStrongAvailable() {
        try {
          const res = await getCapPlugins()?.LifeLogBiometric?.isStrongAvailable();
          return Boolean(res?.available);
        } catch {
          return false;
        }
      },
      async authenticateOnly(reason: string) {
        const res = await getCapPlugins()?.LifeLogBiometric?.unlockBiometricSecret({
          vaultId: '__verify__',
          reason,
        });
        return Boolean(res?.ok);
      },
      async saveBiometricSecret(vaultId: string, dekB64: string) {
        try {
          const res = await getCapPlugins()?.LifeLogBiometric?.saveBiometricSecret({
            vaultId,
            dekB64,
            reason: 'Enable biometric vault unlock',
          });
          return Boolean(res?.ok);
        } catch {
          return false;
        }
      },
      async unlockBiometricSecret(vaultId: string, reason: string) {
        try {
          const res = await getCapPlugins()?.LifeLogBiometric?.unlockBiometricSecret({
            vaultId,
            reason,
          });
          return res?.dekB64 ?? null;
        } catch {
          return null;
        }
      },
      async clearBiometricSecret(vaultId: string) {
        await getCapPlugins()?.LifeLogBiometric?.clearBiometricSecret({ vaultId });
      },
    },
    files: {
      ...fallback.files,
      async writeRollingAutoBackup(req) {
        const plugin = getCapPlugins()?.LifeLogStorage;
        if (!plugin) return { ok: false, error: 'LifeLogStorage plugin unavailable.' };
        return plugin.saveRollingAutoBackup({
          filename: req.filename,
          payloadText: req.payloadText,
          prunePrefix: req.prunePrefix,
          maxRetained: req.maxRetained,
        });
      },
      async saveManualFile(filename, content, mimeType) {
        const plugin = getCapPlugins()?.LifeLogStorage;
        if (!plugin) return fallback.files.saveManualFile(filename, content, mimeType);
        if (typeof content === 'string') {
          return plugin.saveManualFile({ filename, mimeType, contentText: content });
        }
        return plugin.saveManualFile({ filename, mimeType, contentBase64: bytesToB64(content) });
      },
      // Android WebView custom extension picker rule: always use accept="*/*"
      async pickImportFile() {
        dialogs.beginSystemDialog();
        return new Promise((resolve) => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '*/*';
          input.onchange = async () => {
            try {
              const file = input.files?.[0];
              if (!file) {
                resolve(null);
                return;
              }
              const bytes = new Uint8Array(await file.arrayBuffer());
              const text = new TextDecoder().decode(bytes);
              resolve({ name: file.name, text, bytes });
            } finally {
              dialogs.endSystemDialog();
            }
          };
          input.oncancel = () => {
            dialogs.endSystemDialog();
            resolve(null);
          };
          input.click();
        });
      },
    },
    notifications: {
      ...fallback.notifications,
      async openAndroidChannelSettings(channelId) {
        await getCapPlugins()?.LifeLogNotifyChannel?.openNotificationChannelSettings({ channelId });
      },
    },
  };
}
