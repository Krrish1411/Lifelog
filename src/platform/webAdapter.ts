import type { PlatformBridge } from './PlatformBridge';
import { createDialogGuard } from './PlatformBridge';
import { getVaultDb } from '../core/db/vaultDb';

export function createWebAdapter(sharedDialogs = createDialogGuard()): PlatformBridge {
  const dialogs = sharedDialogs;

  return {
    runtime: 'web',
    async getHostOsInfo() {
      return 'web';
    },
    async openExternalUrl(url: string) {
      window.open(url, '_blank', 'noopener,noreferrer');
    },
    async setStatusBarTheme() {
      // No-op on web
    },
    async triggerHaptic(kind) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        const ms = kind === 'warning' ? 35 : kind === 'medium' ? 20 : 10;
        navigator.vibrate(ms);
      }
    },
    async toggleAlwaysOnTopMiniTimer() {
      // Desktop only
    },
    async getSystemIdleSeconds() {
      return 0;
    },
    keyring: {
      async isAvailable() {
        return true;
      },
      async saveDek(vaultId: string, dekB64: string) {
        const db = await getVaultDb();
        await db.put('vault_meta', { id: `web_key_${vaultId}`, dekB64 });
      },
      async loadDek(vaultId: string) {
        const db = await getVaultDb();
        const row = (await db.get('vault_meta', `web_key_${vaultId}`)) as
          | { dekB64?: string }
          | undefined;
        return row?.dekB64 ?? null;
      },
      async deleteDek(vaultId: string) {
        const db = await getVaultDb();
        await db.delete('vault_meta', `web_key_${vaultId}`);
      },
    },
    biometrics: {
      async isStrongAvailable() {
        return false;
      },
      async authenticateOnly() {
        return false;
      },
      async saveBiometricSecret() {
        return false;
      },
      async unlockBiometricSecret() {
        return null;
      },
      async clearBiometricSecret() {
        // No-op on web
      },
    },
    files: {
      // Strict anti-spam rule: NEVER trigger automatic <a download> on web!
      async writeRollingAutoBackup() {
        return {
          ok: false,
          error: 'Web auto-backup requires a manual export or native app.',
        };
      },
      async saveManualFile(filename: string, content: string | Uint8Array, mimeType: string) {
        const part: BlobPart =
          typeof content === 'string'
            ? content
            : new Uint8Array(content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength) as ArrayBuffer);
        const blob = new Blob([part], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        return { ok: true };
      },
      async pickImportFile(allowedExtensions: string[]) {
        dialogs.beginSystemDialog();
        return new Promise((resolve) => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = allowedExtensions.join(',');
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
      async pickDesktopBackupDirectory() {
        return null;
      },
      async openBackupFolder() {
        // No-op on web
      },
    },
    dialogs,
    notifications: {
      async requestPermission() {
        if (typeof Notification === 'undefined') return false;
        const result = await Notification.requestPermission();
        return result === 'granted';
      },
      async syncScheduled() {
        // Web uses in-app reminder polling instead of OS alarms
      },
      async openAndroidChannelSettings() {
        // Android only
      },
      onActionTriggered() {
        return () => undefined;
      },
    },
    lifecycle: {
      onBeforeCloseOrBackground() {
        return () => undefined;
      },
      onDeepLinkShortcut() {
        return () => undefined;
      },
    },
  };
}
