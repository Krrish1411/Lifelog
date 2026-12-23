import type { HostOsInfo, PlatformBridge } from './PlatformBridge';
import { createDialogGuard } from './PlatformBridge';
import { createWebAdapter } from './webAdapter';

const SERVICE_NAME = 'io.github.krrish1411.lifelog';

async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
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
    async openExternalUrl(url: string) {
      if (!url.startsWith('https://')) return;
      try {
        const { open } = await import('@tauri-apps/plugin-shell');
        await open(url);
      } catch {
        await fallback.openExternalUrl(url);
      }
    },
    async toggleAlwaysOnTopMiniTimer(visible: boolean) {
      try {
        const { getCurrentWindow } = await import('@tauri-apps/api/window');
        await getCurrentWindow().setAlwaysOnTop(visible);
      } catch {
        // Ignore outside Tauri window context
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
      async saveManualFile(filename, content) {
        dialogs.beginSystemDialog();
        try {
          const { save } = await import('@tauri-apps/plugin-dialog');
          const targetPath = await save({ defaultPath: filename });
          if (!targetPath) return { ok: false };
          const bytes =
            typeof content === 'string'
              ? Array.from(new TextEncoder().encode(content))
              : Array.from(content);
          const savedPath = await invokeTauri<string>('save_manual_file', {
            path: targetPath,
            bytes,
          });
          return { ok: true, path: savedPath };
        } catch {
          return { ok: false };
        } finally {
          dialogs.endSystemDialog();
        }
      },
      async pickDesktopBackupDirectory() {
        dialogs.beginSystemDialog();
        try {
          const { open } = await import('@tauri-apps/plugin-dialog');
          const result = await open({ directory: true, multiple: false });
          return typeof result === 'string' ? result : null;
        } catch {
          return null;
        } finally {
          dialogs.endSystemDialog();
        }
      },
      async openBackupFolder(dirPath?: string | null) {
        await invokeTauri('open_local_folder', { path: dirPath ?? null });
      },
    },
    lifecycle: {
      onBeforeCloseOrBackground(handler) {
        let unlisten: (() => void) | null = null;
        let disposed = false;
        void import('@tauri-apps/api/window')
          .then(async ({ getCurrentWindow }) => {
            if (disposed) return;
            const win = getCurrentWindow();
            unlisten = await win.onCloseRequested(async (event) => {
              event.preventDefault();
              await Promise.race([
                handler().catch(() => undefined),
                new Promise<void>((resolve) => window.setTimeout(resolve, 2000)),
              ]);
              await win.destroy();
            });
          })
          .catch(() => undefined);
        return () => {
          disposed = true;
          unlisten?.();
        };
      },
      onDeepLinkShortcut() {
        return () => undefined;
      },
    },
  };
}
