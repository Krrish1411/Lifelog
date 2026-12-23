import type { HostOsInfo, PlatformBridge } from './PlatformBridge';
import { createDialogGuard } from './PlatformBridge';
import { createWebAdapter } from './webAdapter';

const SERVICE_NAME = 'com.krrish1411.lifelog';

async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const modPath = '@tauri-apps/api/core';
  const mod = (await import(/* @vite-ignore */ modPath)) as {
    invoke: <R>(command: string, payload?: Record<string, unknown>) => Promise<R>;
  };
  return mod.invoke<T>(cmd, args);
}

export function createTauriAdapter(): PlatformBridge {
  const dialogs = createDialogGuard();
  const fallback = createWebAdapter(dialogs);

  return {
    ...fallback,
    runtime: 'tauri',
    dialogs,
    async getHostOsInfo(): Promise<HostOsInfo> {
      try {
        return await invokeTauri<HostOsInfo>('get_host_platform_info');
      } catch {
        return 'linux-other';
      }
    },
    async getSystemIdleSeconds(): Promise<number> {
      try {
        return await invokeTauri<number>('get_idle_seconds');
      } catch {
        return 0;
      }
    },
    keyring: {
      async isAvailable() {
        return true;
      },
      async saveDek(vaultId: string, dekB64: string) {
        await invokeTauri('keyring_set_secret', {
          service: SERVICE_NAME,
          key: vaultId,
          value: dekB64,
        });
      },
      async loadDek(vaultId: string) {
        try {
          return await invokeTauri<string | null>('keyring_get_secret', {
            service: SERVICE_NAME,
            key: vaultId,
          });
        } catch {
          return null;
        }
      },
      async deleteDek(vaultId: string) {
        await invokeTauri('keyring_delete_secret', {
          service: SERVICE_NAME,
          key: vaultId,
        });
      },
    },
    files: {
      ...fallback.files,
      async writeRollingAutoBackup(req) {
        try {
          const path = await invokeTauri<string>('save_rolling_auto_backup', {
            dir: req.customDirectory ?? null,
            filename: req.filename,
            payload: req.payloadText,
            prunePrefix: req.prunePrefix,
            maxRetained: req.maxRetained,
          });
          return { ok: true, path };
        } catch (err) {
          return { ok: false, error: String(err) };
        }
      },
      async openBackupFolder(dirPath?: string | null) {
        await invokeTauri('open_local_folder', { path: dirPath ?? null });
      },
    },
  };
}
