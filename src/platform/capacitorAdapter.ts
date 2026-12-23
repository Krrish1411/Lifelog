import type { PlatformBridge } from './PlatformBridge';
import { createDialogGuard } from './PlatformBridge';
import { createWebAdapter } from './webAdapter';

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
    files: {
      ...fallback.files,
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
  };
}
