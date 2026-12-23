export type RuntimePlatform = 'tauri' | 'capacitor' | 'web';

export type HostOsInfo =
  | 'linux-arch'
  | 'linux-fedora'
  | 'linux-debian'
  | 'linux-appimage'
  | 'linux-other'
  | 'windows'
  | 'macos'
  | 'android'
  | 'web';

export interface ScheduledNotificationPayload {
  id: number;
  reminderId: string;
  channelId: 'task_reminders' | 'focus_timer' | 'habit_reminders' | 'review_nudges';
  title: string;
  body: string;
  triggerAtMs: number;
  entityType: 'task' | 'calendar_event' | 'habit' | 'review';
  entityId: string;
  actions: ('complete' | 'snooze_15m' | 'start_focus')[];
}

export interface AutoBackupWriteRequest {
  filename: string;
  payloadText: string;
  prunePrefix: string;
  maxRetained: number;
  customDirectory?: string | null;
}

export interface PlatformBridge {
  readonly runtime: RuntimePlatform;
  getHostOsInfo(): Promise<HostOsInfo>;
  openExternalUrl(url: string): Promise<void>;
  setStatusBarTheme(mode: 'light' | 'dark'): Promise<void>;
  triggerHaptic(kind: 'light' | 'medium' | 'success' | 'warning'): Promise<void>;
  toggleAlwaysOnTopMiniTimer(visible: boolean): Promise<void>;
  getSystemIdleSeconds(): Promise<number>;
  keyring: {
    isAvailable(): Promise<boolean>;
    saveDek(vaultId: string, dekB64: string): Promise<void>;
    loadDek(vaultId: string): Promise<string | null>;
    deleteDek(vaultId: string): Promise<void>;
  };
  biometrics: {
    isStrongAvailable(): Promise<boolean>;
    authenticateOnly(reason: string): Promise<boolean>;
    saveBiometricSecret(vaultId: string, dekB64: string): Promise<boolean>;
    unlockBiometricSecret(vaultId: string, reason: string): Promise<string | null>;
    clearBiometricSecret(vaultId: string): Promise<void>;
  };
  files: {
    writeRollingAutoBackup(
      req: AutoBackupWriteRequest,
    ): Promise<{ ok: boolean; path?: string; error?: string }>;
    saveManualFile(
      filename: string,
      content: string | Uint8Array,
      mimeType: string,
    ): Promise<{ ok: boolean; path?: string }>;
    pickImportFile(
      allowedExtensions: string[],
    ): Promise<{ name: string; text: string; bytes: Uint8Array } | null>;
    pickDesktopBackupDirectory(): Promise<string | null>;
    openBackupFolder(dirPath?: string | null): Promise<void>;
  };
  dialogs: {
    beginSystemDialog(): void;
    endSystemDialog(): void;
    isSystemDialogOpen(): boolean;
  };
  notifications: {
    requestPermission(): Promise<boolean>;
    syncScheduled(items: ScheduledNotificationPayload[]): Promise<void>;
    openAndroidChannelSettings(channelId: ScheduledNotificationPayload['channelId']): Promise<void>;
    onActionTriggered(
      handler: (action: string, payload: ScheduledNotificationPayload) => void,
    ): () => void;
  };
  lifecycle: {
    onBeforeCloseOrBackground(handler: () => Promise<void>): () => void;
    onDeepLinkShortcut(
      handler: (shortcut: 'quick_task' | 'start_focus' | 'daily_note') => void,
    ): () => void;
  };
}

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    return 'tauri';
  }
  const cap =
    typeof window !== 'undefined'
      ? (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
      : undefined;
  if (cap?.isNativePlatform?.()) {
    return 'capacitor';
  }
  return 'web';
}

export function createDialogGuard() {
  let depth = 0;
  return {
    beginSystemDialog(): void {
      depth++;
    },
    endSystemDialog(): void {
      depth = Math.max(0, depth - 1);
    },
    isSystemDialogOpen(): boolean {
      return depth > 0;
    },
  };
}

let cachedBridge: Promise<PlatformBridge> | null = null;

export function getPlatformBridge(): Promise<PlatformBridge> {
  if (!cachedBridge) {
    const runtime = detectRuntimePlatform();
    if (runtime === 'tauri') {
      cachedBridge = import('./tauriAdapter').then((m) => m.createTauriAdapter());
    } else if (runtime === 'capacitor') {
      cachedBridge = import('./capacitorAdapter').then((m) => m.createCapacitorAdapter());
    } else {
      cachedBridge = import('./webAdapter').then((m) => m.createWebAdapter());
    }
  }
  return cachedBridge;
}

export function resetPlatformBridgeCache(): void {
  cachedBridge = null;
}
