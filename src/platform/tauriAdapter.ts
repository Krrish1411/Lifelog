import type { HostOsInfo, PlatformBridge } from './PlatformBridge';
import { createDialogGuard } from './PlatformBridge';
import { createWebAdapter } from './webAdapter';

const SERVICE_NAME = 'io.github.krrish1411.lifelog';

async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const modPath = '@tauri-apps/api/core';
  const mod = (await import(/* @vite-ignore */ modPath)) as {
    invoke: <R>(command: string, payload?: Record<string, unknown>) => Promise<R>;
  };
  return mod.invoke<T>(cmd, args);
}

async function importTauriModule<T>(modPath: string): Promise<T | null> {
  try {
    return (await import(/* @vite-ignore */ modPath)) as T;
  } catch {
    return null;
  }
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
      const shell = await importTauriModule<{ open: (target: string) => Promise<void> }>(
        '@tauri-apps/plugin-shell',
      );
      if (shell?.open) {
        await shell.open(url);
      } else {
        await fallback.openExternalUrl(url);
      }
    },
    async toggleAlwaysOnTopMiniTimer(visible: boolean) {
      const winMod = await importTauriModule<{
        getCurrentWindow: () => { setAlwaysOnTop: (on: boolean) => Promise<void> };
      }>('@tauri-apps/api/window');
      if (winMod?.getCurrentWindow) {
        await winMod.getCurrentWindow().setAlwaysOnTop(visible);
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
      async pickDesktopBackupDirectory() {
        dialogs.beginSystemDialog();
        try {
          const dialog = await importTauriModule<{
            open: (opts: { directory: boolean; multiple: boolean }) => Promise<string | null>;
          }>('@tauri-apps/plugin-dialog');
          if (!dialog?.open) return null;
          const result = await dialog.open({ directory: true, multiple: false });
          return typeof result === 'string' ? result : null;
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
        void importTauriModule<{
          getCurrentWindow: () => {
            onCloseRequested: (cb: (e: { preventDefault: () => void }) => Promise<void>) => Promise<() => void>;
            destroy: () => Promise<void>;
          };
        }>('@tauri-apps/api/window').then(async (winMod) => {
          if (disposed || !winMod?.getCurrentWindow) return;
          const win = winMod.getCurrentWindow();
          unlisten = await win.onCloseRequested(async (event) => {
            event.preventDefault();
            // Race flush against a 2,000ms timeout before destroying window
            await Promise.race([
              handler().catch(() => undefined),
              new Promise<void>((resolve) => window.setTimeout(resolve, 2000)),
            ]);
            await win.destroy();
          });
        });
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
