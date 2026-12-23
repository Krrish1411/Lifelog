# LifeLog OS — PlatformBridge, Native Adapters & Update/Notice Spec

> **Purpose:** Isolate ALL platform-specific APIs (Tauri v2 Rust, Capacitor 8 Android, Web PWA) behind one clean TypeScript interface (`src/platform/PlatformBridge.ts`) so shared React/Zustand code runs identically everywhere without broken imports.

---

## 1. Runtime Detection & Lazy Adapter Loading

```ts
export type RuntimePlatform = 'tauri' | 'capacitor' | 'web';

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    return 'tauri';
  }
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) {
    return 'capacitor';
  }
  return 'web';
}
```

> **CRITICAL RULE:** Shared code MUST NEVER statically import `@tauri-apps/api/*` or `@capacitor/*` at top level. Each adapter (`tauriAdapter.ts`, `capacitorAdapter.ts`, `webAdapter.ts`) is loaded dynamically inside `getPlatformBridge()` based on `detectRuntimePlatform()`.

---

## 2. Complete `PlatformBridge` TypeScript Contract

```ts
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
  id: number;                 // Stable positive 32-bit int hash of ReminderTrigger.id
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
  filename: string;           // "LifeLog-AutoBackup-YYYY-MM-DD.lifelog" or ".json"
  payloadText: string;
  prunePrefix: string;        // "LifeLog-AutoBackup-"
  maxRetained: number;        // Clamped 5..30 (default 7)
  customDirectory?: string | null;
}

export interface PlatformBridge {
  readonly runtime: RuntimePlatform;

  // 1. Platform & Window
  getHostOsInfo(): Promise<HostOsInfo>;
  openExternalUrl(url: string): Promise<void>;
  setStatusBarTheme(mode: 'light' | 'dark'): Promise<void>; // Android: called ONLY on theme change!
  triggerHaptic(kind: 'light' | 'medium' | 'success' | 'warning'): Promise<void>;
  toggleAlwaysOnTopMiniTimer(visible: boolean): Promise<void>; // Tauri desktop only
  getSystemIdleSeconds(): Promise<number>;                     // Desktop AFK detection (0 on web/mobile)

  // 2. OS Keyring & Hardware Biometrics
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

  // 3. 7-Day Rolling Auto-Backup, Manual Export & Safe Folder Open
  files: {
    writeRollingAutoBackup(req: AutoBackupWriteRequest): Promise<{ ok: boolean; path?: string; error?: string }>;
    saveManualFile(filename: string, content: string | Uint8Array, mimeType: string): Promise<{ ok: boolean; path?: string }>;
    pickImportFile(allowedExtensions: string[]): Promise<{ name: string; text: string; bytes: Uint8Array } | null>;
    pickDesktopBackupDirectory(): Promise<string | null>; // Desktop only
    openBackupFolder(dirPath?: string | null): Promise<void>; // Linux: env-stripped xdg-open
  };

  // 4. System Dialog Auto-Lock Guard
  dialogs: {
    beginSystemDialog(): void;
    endSystemDialog(): void;
    isSystemDialogOpen(): boolean;
  };

  // 5. Rolling Native Notifications (14-Day Window)
  notifications: {
    requestPermission(): Promise<boolean>;
    syncScheduled(items: ScheduledNotificationPayload[]): Promise<void>;
    openAndroidChannelSettings(channelId: ScheduledNotificationPayload['channelId']): Promise<void>;
    onActionTriggered(handler: (action: string, payload: ScheduledNotificationPayload) => void): () => void;
  };

  // 6. Lifecycle & Graceful Flush Hooks
  lifecycle: {
    onBeforeCloseOrBackground(handler: () => Promise<void>): () => void;
    onDeepLinkShortcut(handler: (shortcut: 'quick_task' | 'start_focus' | 'daily_note') => void): () => void;
  };
}
```

---

## 3. Platform-Specific Implementation Contracts

### 3.1 Tauri v2 Desktop Adapter (`src/platform/tauriAdapter.ts` + `src-tauri/src/lib.rs`)
* **Relative Asset Base:** `package.json` includes `"build:tauri": "VITE_BASE=./ vite build"` and `src-tauri/tauri.conf.json` sets `"beforeBuildCommand": "npm run build:tauri"` and `"frontendDist": "../dist"`.
* **Required Rust Commands in `src-tauri/src/lib.rs`:**
  1. `get_host_platform_info() -> String`: Inspects `APPIMAGE` env and `/etc/os-release` to distinguish `linux-arch`, `linux-fedora`, `linux-debian`, `linux-appimage`, `linux-other`, `windows`, `macos`.
  2. `keyring_set_secret(service, key, value)`, `keyring_get_secret(service, key)`, `keyring_delete_secret(service, key)`: Uses `keyring = { version = "3", features = ["apple-native", "windows-native", "sync-secret-service"] }`.
  3. `save_rolling_auto_backup(dir, filename, payload, prune_prefix, max_retained)`: Writes atomically (write `.tmp` → rename onto `filename` for same-day in-place rewrite), lists files starting with `prune_prefix`, sorts newest-first, deletes any beyond `max_retained`. Default dir: `~/Documents/LifeLog-Backups/`. Never writes placeholder `.keep` files.
  4. `open_local_folder(path)`: On Linux spawns `xdg-open` with `LD_LIBRARY_PATH`, `QT_PLUGIN_PATH`, `QT_QPA_PLATFORM_PLUGIN_PATH`, `GTK_PATH`, `GIO_EXTRA_MODULES`, `APPDIR`, `APPIMAGE` stripped and stdio detached (`Stdio::null()`); on Windows `explorer`; on macOS `open`.
  5. `get_idle_seconds() -> u64`: Lightweight OS idle query (or graceful fallback `0`).
* **Graceful Window Close Flush:** Hooks `getCurrentWindow().onCloseRequested`, calls `event.preventDefault()`, races `flushPendingAutoBackup('close')` against a **2,000 ms timeout** (`Promise.race`), then calls `await win.destroy()`.
* **No Software Rendering Hacks:** NEVER set `WEBKIT_DISABLE_DMABUF_RENDERER=1` or `WEBKIT_DISABLE_COMPOSITING_MODE=1`.

### 3.2 Capacitor 8 Android Adapter (`src/platform/capacitorAdapter.ts` + `android/`)
* **Android 15/16 Edge-to-Edge & IME:**
  * `MainActivity.java` ONLY registers custom plugins (`registerPlugin(LifeLogStoragePlugin.class)`, `registerPlugin(LifeLogBiometricPlugin.class)`, `registerPlugin(LifeLogNotifyChannelPlugin.class)`) + `super.onCreate(savedInstanceState)`.
  * **ZERO manual `ViewCompat.setOnApplyWindowInsetsListener`** in `MainActivity.java` (Capacitor 8 `SystemBars` handles it via `insetsHandling: 'css'`).
  * `AndroidManifest.xml`: `android:windowSoftInputMode="adjustNothing"`.
  * `index.html`: `viewport-fit=cover`.
* **Zero Storage Permissions (`MediaStore.Downloads`):**
  * `LifeLogStoragePlugin` writes auto-backups and exports to `Downloads/LifeLogOS/` using `MediaStore.Downloads.EXTERNAL_CONTENT_URI` on API 29+:
    * Queries existing row matching `filename` in `Downloads/LifeLogOS/`.
    * If found: sets `IS_PENDING = 1`, opens `openOutputStream(uri, "wt")` (in-place truncate & overwrite), flushes, sets `IS_PENDING = 0`.
    * If not found: inserts pending row, writes, publishes (`IS_PENDING = 0`).
    * Prunes oldest rows matching `prunePrefix` sorted by `DATE_MODIFIED DESC` exceeding `maxRetained`.
* **Android Custom File Picker Rule:**
  * Always sets `accept="*/*"` on `<input type="file">` on Android WebView so `.lifelog`, `.json`, `.ics`, and `.zip` files are never greyed out; validates extension and JSON/header schema in TypeScript with a clear error toast.
  * Wraps picker calls in `beginSystemDialog()` / `endSystemDialog()` so `appStateChange` pause never triggers a false auto-lock.
* **Hardware-Bound Biometrics (`LifeLogBiometricPlugin`):**
  * `AndroidKeyStore` AES-256-GCM key with `setUserAuthenticationRequired(true)`, `setInvalidatedByBiometricEnrollment(true)`, `BIOMETRIC_STRONG`, and `BiometricPrompt.CryptoObject`.
  * Overrides `handleOnPause()` calling `clearPendingAuth()` so rapid taps, dismissal, or app-switching never leave an infinite spinner.
  * Immediately verifies biometrics when enabled; persists secret BEFORE closing/unmounting the setup modal; wipes biometric secret on password change/removal/reset.
* **Android 8+ Notification Channels & Shortcuts:**
  * Creates 4 channels (`task_reminders`, `focus_timer`, `habit_reminders`, `review_nudges`).
  * `openNotificationChannelSettings(channelId)` launches `Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS`.
  * Launcher shortcuts (`res/xml/shortcuts.xml`) for `quick_task`, `start_focus`, `daily_note` route through the auth lock gate; all drawables & XMLs protected in `res/raw/keep.xml` and `proguard-rules.pro`.

### 3.3 Web PWA Adapter (`src/platform/webAdapter.ts`)
* **Strict Anti-Spam Auto-Backup Guard:** `writeRollingAutoBackup()` NEVER triggers an automatic `<a download>` browser popup on `'close'`, `'lock'`, `'background'`, or `'debounced-save'`. If the user has not explicitly granted a File System Access API directory handle, it silently stores the latest snapshot status in IndexedDB metadata and surfaces a calm manual backup indicator.
* **Media Compression Enforcement:** Always forces compressed WebP media (`max ~500 KB`) on Web and exposes `isWebCompressionEnforced = true` so Notes OS displays the info banner: *"Browser storage limits require compressed media. Download the native Desktop or Android app for uncompressed originals."*
* **Keyring Fallback:** In pure Web browser when user skips password, stores a non-extractable wrapped local device key in IndexedDB (`vault_meta`) with a subtle note recommending a vault password or native app for hardware keyring isolation.

---

## 4. 12-Hour Notice & Update Engine (`src/core/updates/updateService.ts`)

### 4.1 Strict Endpoints & CSP Allowlist
Network access is strictly limited to these three read-only endpoints (zero user data sent, zero analytics):
1. **GitHub Latest Release:** `https://api.github.com/repos/krrish1411/Lifelog/releases/latest`
2. **Developer Notice (Primary — Zero Rate Limit):** `https://krrish1411.github.io/Lifelog/notice.json`
3. **Developer Notice (Fallback):** `https://raw.githubusercontent.com/krrish1411/Lifelog/main/public/notice.json`

### 4.2 `public/notice.json` Schema
```json
{
  "notices": [
    {
      "id": "notice-2026-12-welcome",
      "active": false,
      "severity": "info",
      "title": "Welcome to LifeLog OS",
      "message": "Short clear announcement text.",
      "minVersion": "0.1.0",
      "maxVersion": "99.0.0",
      "actionLabel": "Read Release Notes",
      "actionUrl": "https://github.com/krrish1411/Lifelog/releases"
    }
  ]
}
```

### 4.3 Sync Cadence & Transparency Rules
* **Startup Check:** Runs **4,000 ms** after app boot IF `settings.autoCheckUpdatesAndNotices === true` AND `(Date.now() - (settings.lastUpdateCheckAt ?? 0)) >= 12 * 60 * 60 * 1000` (12 hours).
* **Manual Check:** Clicking **"Check for Updates & Notices Now"** in Settings bypasses the 12-hour cooldown and displays live status (*"Up to date"*, *"Update available"*, or *"Offline — couldn't reach GitHub"*).
* **Offline Disclosure (`*` Badge):** Settings → About & Privacy MUST display:
  > `* 100% Local-First & Offline. Network access is used strictly for optional GitHub Release Update & Developer Notice checks (12h cache) — zero telemetry, zero user data ever leaves your device.`
* **OS-Aware Update Modal Commands (Auto-Selected by `getHostOsInfo()`):**
  * `linux-arch`: `sudo pacman -U <asset_url>`
  * `linux-fedora`: `sudo dnf install <asset_url>`
  * `linux-debian`: `curl -fLo /tmp/lifelog.deb <asset_url> && sudo apt install -y /tmp/lifelog.deb && rm -f /tmp/lifelog.deb`
  * `windows` / `macos` / `android` / `linux-appimage`: Direct release asset download button (with macOS Right-Click → Open note).
* **Dismissal Persistence:** Update modal offers **Update Now**, **Remind Later**, and **Skip This Version** (`settings.skippedReleaseTag`). Notice popup records dismissed `notice.id` in `settings.dismissedNoticeIds`.
