# PHASE 10 — Tauri v2 Desktop (Linux/Win/Mac), Capacitor 8 Android, Multi-Platform CI/CD & 10-Gate QA

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 09 committed & green
> **Target Output:** Production-ready native desktop shell (**Tauri v2 Rust** targeting Arch `.pkg.tar.zst`, `.deb`, `.rpm`, `_FALLBACK_ONLY.AppImage`, Windows `.exe`/`.msi`, macOS `.dmg`), production-ready Android shell (**Capacitor 8** with `MediaStore.Downloads`, `BIOMETRIC_STRONG`, Notification Channels, Shortcuts, R8 keep rules, Android 15/16 Edge-to-Edge IME), complete **GitHub Actions CI/CD Workflows** (`ci.yml`, `pages.yml`, `release.yml`, `cleanup-runs.yml`), and passing **10-Gate Pre-Release QA Audit**.

---

## Strict Guardrails (DO NOT VIOLATE — CRITICAL!)
1. **8 GB RAM HOST LAW:** NEVER run `cargo build`, `cargo tauri build`, or `./gradlew` locally! Validate all TypeScript/Vite/tests locally (`npm run typecheck && npm run lint && npm test && npm run build && npm run build:tauri`), commit cleanly, and let **GitHub Actions** compile Rust and Android.
2. **No Linux Software-Rendering Hacks:** NEVER add `WEBKIT_DISABLE_DMABUF_RENDERER=1` or `WEBKIT_DISABLE_COMPOSITING_MODE=1` anywhere.
3. **Capacitor 8 Android IME Law:** NEVER add a manual `ViewCompat.setOnApplyWindowInsetsListener` to `MainActivity.java`! Keep `android:windowSoftInputMode="adjustNothing"` and `plugins: { SystemBars: { insetsHandling: 'css' } }`.
4. **Zero Android Storage/Location Permissions:** ZERO `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_*`, `ACCESS_FINE_LOCATION`, or `ACCESS_COARSE_LOCATION`.
5. **SIGPIPE CI Law:** In `.github/workflows/release.yml` under `set -o pipefail`, NEVER pipe `tar ... | head` — ALWAYS use `| sed -n '1,15p'`.
6. **Zero Committed Secrets:** NEVER commit `.jks`, `.keystore`, or `keystore.properties` — decode Android release signing strictly from GitHub Secrets in CI.

---

## Master Sub-Task Checklist
- [ ] **T10.1:** Tauri v2 Rust Desktop Backend (`src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`, `src-tauri/src/lib.rs`, `src-tauri/src/main.rs`) + Wire `src/platform/tauriAdapter.ts`
- [ ] **T10.2:** Capacitor 8 Android Shell (`capacitor.config.ts`, `AndroidManifest.xml`, clean `MainActivity.java`, `LifeLogStoragePlugin.java`, `LifeLogBiometricPlugin.java`, `LifeLogNotifyChannelPlugin.java`, `shortcuts.xml`, `keep.xml`, `proguard-rules.pro`, `build.gradle` R8 config) + Wire `src/platform/capacitorAdapter.ts`
- [ ] **T10.3:** GitHub Actions Workflows (`.github/workflows/ci.yml`, `pages.yml` 2-job deploy, `release.yml` Linux Arch/Deb/RPM/AppImage + Win + non-blocking Mac + Signed Android + Serialized `publish-release`, `cleanup-runs.yml`)
- [ ] **T10.4:** Version Lockstep Parity (`0.1.0` across all 6 manifests), Bundle & Font Audit (`dist/assets`), and Full **10-Gate Pre-Release QA Verification**

---

## T10.1: Tauri v2 Rust Desktop Shell (`src-tauri/`)

### Exact Files to Create / Edit
* `src-tauri/Cargo.toml` (lean crates only: `tauri = "2"`, `tauri-plugin-notification = "2"`, `tauri-plugin-dialog = "2"`, `tauri-plugin-shell = "2"`, `serde`, `serde_json`, `dirs`, `keyring = { version = "3", features = ["apple-native", "windows-native", "sync-secret-service"] }`)
* `src-tauri/build.rs` (`fn main() { tauri_build::build() }`)
* `src-tauri/tauri.conf.json`:
  * `"productName": "LifeLog OS"`, `"version": "0.1.0"`, `"identifier": "io.github.krrish1411.lifelog"`
  * `"build": { "beforeBuildCommand": "npm run build:tauri", "frontendDist": "../dist" }`
  * Strict CSP under `app.security.csp`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://api.github.com https://krrish1411.github.io https://raw.githubusercontent.com; object-src 'none'; base-uri 'self'`
  * `"bundle": { "active": true, "targets": "all", "icon": ["icons/32x32.png", "icons/128x128.png", "icons/128x128@2x.png", "icons/icon.icns", "icons/icon.ico", "icons/icon.png"] }`
* `src-tauri/capabilities/default.json` (minimal required window/dialog/notification permissions)
* `src-tauri/src/lib.rs` implementing exact commands from `docs/specs/PLATFORM_BRIDGE.md`:
  1. `get_host_platform_info() -> String` (checks `APPIMAGE` + `/etc/os-release` for Arch/CachyOS/Manjaro/Fedora/Debian/Ubuntu)
  2. `keyring_set_secret`, `keyring_get_secret`, `keyring_delete_secret`
  3. `save_rolling_auto_backup(dir, filename, payload, prune_prefix, max_retained)` (atomic `.tmp` → rename in-place rewrite + prune oldest beyond `max_retained`; default `~/Documents/LifeLog-Backups/`; zero `.keep` placeholder files)
  4. `open_local_folder(path)` (Linux `xdg-open` with `LD_LIBRARY_PATH`, `QT_PLUGIN_PATH`, `QT_QPA_PLATFORM_PLUGIN_PATH`, `GTK_PATH`, `GIO_EXTRA_MODULES`, `APPDIR`, `APPIMAGE` stripped and stdio detached; Windows `explorer`; macOS `open`)
  5. `get_idle_seconds() -> u64`
* `src-tauri/src/main.rs` + clean generated placeholder/production app icons in `src-tauri/icons/`
* `src/platform/tauriAdapter.ts` (wire all `invoke(...)` calls + `getCurrentWindow().onCloseRequested` raced with **2,000 ms** timeout before `win.destroy()`)

### Hard Task Gate (`T10.1`)
```bash
test -f src-tauri/Cargo.toml && test -f src-tauri/tauri.conf.json && test -f src-tauri/src/lib.rs
grep -q "get_host_platform_info" src-tauri/src/lib.rs
grep -q "LD_LIBRARY_PATH" src-tauri/src/lib.rs
! grep -rn "WEBKIT_DISABLE_DMABUF_RENDERER\|WEBKIT_DISABLE_COMPOSITING_MODE" src-tauri/ src/
npm run typecheck && npm run lint && npm test && npm run build:tauri
```

---

## T10.2: Capacitor 8 Android Shell & Native Plugins (`android/`)

### Exact Files to Create / Edit
* `capacitor.config.ts`:
  * `appId: 'io.github.krrish1411.lifelog'`, `appName: 'LifeLog OS'`, `webDir: 'dist'`
  * `android: { allowMixedContent: false }`
  * `plugins: { SystemBars: { insetsHandling: 'css' } }`
* `android/app/src/main/AndroidManifest.xml`:
  * `android:windowSoftInputMode="adjustNothing"`
  * `android:usesCleartextTraffic="false"`
  * ONLY `POST_NOTIFICATIONS`, `SCHEDULE_EXACT_ALARM` (or `USE_EXACT_ALARM` / standard alarm), `VIBRATE`, `USE_BIOMETRIC`, `INTERNET` (for optional 12h update check). **ZERO storage or location permissions!**
  * `<meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />`
* `android/app/src/main/java/io/github/krrish1411/lifelog/MainActivity.java`:
  * Registers ONLY `LifeLogStoragePlugin.class`, `LifeLogBiometricPlugin.class`, `LifeLogNotifyChannelPlugin.class` + `super.onCreate(savedInstanceState)` — **ZERO manual `OnApplyWindowInsetsListener`!**
* `android/app/src/main/java/io/github/krrish1411/lifelog/LifeLogStoragePlugin.java`:
  * `saveRollingAutoBackup` & `saveManualFile` writing into `Downloads/LifeLogOS/` via `MediaStore.Downloads` (`IS_PENDING = 1` → `openOutputStream(uri, "wt")` for same-day in-place rewrite → `IS_PENDING = 0` → prune oldest matching `prunePrefix` beyond `maxRetained`). Legacy API `< 29` fallback with canonical path safety check.
* `android/app/src/main/java/io/github/krrish1411/lifelog/LifeLogBiometricPlugin.java`:
  * `AndroidKeyStore` AES-256-GCM key (`setUserAuthenticationRequired(true)`, `setInvalidatedByBiometricEnrollment(true)`), `BIOMETRIC_STRONG`, `BiometricPrompt.CryptoObject`.
  * Overrides `handleOnPause()` calling `clearPendingAuth()` so dismissal/app-switching never causes an infinite spinner.
* `android/app/src/main/java/io/github/krrish1411/lifelog/LifeLogNotifyChannelPlugin.java`:
  * Creates 4 channels (`task_reminders`, `focus_timer`, `habit_reminders`, `review_nudges`) and exposes `openNotificationChannelSettings(channelId)` (`Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS`).
* `android/app/src/main/res/xml/shortcuts.xml` (`quick_task`, `start_focus`, `daily_note` deep-links routed through Vault Auth Gate)
* `android/app/src/main/res/raw/keep.xml` (`tools:keep` protecting all shortcut & notification XMLs/drawables from `shrinkResources true`)
* `android/app/proguard-rules.pro` (keep `@CapacitorPlugin`, `@PluginMethod`, `com.getcapacitor.**`, `androidx.biometric.**`, `io.github.krrish1411.lifelog.*Plugin`)
* `android/app/build.gradle`: `minifyEnabled true`, `shrinkResources true`, `versionCode 1`, `versionName "0.1.0"`, release signing config reading env vars decoded from GitHub Secrets.
* `src/platform/capacitorAdapter.ts` (wire all native plugin calls + `accept="*/*"` picker + `beginSystemDialog()` lock guard)

### Hard Task Gate (`T10.2`)
```bash
test -f capacitor.config.ts && test -f android/app/proguard-rules.pro && test -f android/app/src/main/res/raw/keep.xml
! grep -rn "setOnApplyWindowInsetsListener" android/
! grep -rn "READ_EXTERNAL_STORAGE\|WRITE_EXTERNAL_STORAGE\|ACCESS_FINE_LOCATION" android/
grep -q "clearPendingAuth" android/app/src/main/java/io/github/krrish1411/lifelog/LifeLogBiometricPlugin.java
npm run typecheck && npm run lint && npm test
```

---

## T10.3: Multi-Platform GitHub Actions CI/CD Workflows

### Exact Files to Create
* `.github/workflows/ci.yml`:
  * Runs on push & PR: `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run build:tauri`, plus checks that zero `bun.lock`/`yarn.lock`/`pnpm-lock.yaml` exist.
* `.github/workflows/pages.yml`:
  * Official **2-Job Pattern**: Job 1 (`build`, `main` push only) runs `VITE_BASE=/Lifelog/ npm run build`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v4`; Job 2 (`deploy-pages`) runs ONLY `actions/deploy-pages@v4`.
* `.github/workflows/release.yml`:
  * Triggered on `v*` tags + `workflow_dispatch`.
  * **Job 1 (`build-desktop` matrix):**
    * `ubuntu-latest`: installs `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libsecret-1-dev zstd`. Builds Tauri `.deb`, `.rpm`, `.AppImage` (renamed to `LifeLog-OS_${TAG}_FALLBACK_ONLY.AppImage`), AND repacks `.deb` into genuine Arch `LifeLog-OS_${TAG}_Arch_Linux_x86_64.pkg.tar.zst` (depends on `webkit2gtk-4.1` and `libsecret`). Verifies archive listing with `| sed -n '1,15p'` (**NEVER `| head`**!).
    * `windows-latest`: `shell: bash` for artifact copy; collects NSIS `.exe` and `.msi` (with `npm install --no-audit --no-fund` fallback if optional native Rollup binaries fail).
    * `macos-latest`: `continue-on-error: true` so unsigned macOS runner flakes never block Linux/Win/Android releases; collects `.dmg`.
  * **Job 2 (`build-android` on `ubuntu-latest`):**
    * Builds web dist, runs `npx cap sync android`, decodes `ANDROID_KEYSTORE_BASE64` secret (only if provided; fails clearly if missing on tag release), runs `./gradlew assembleRelease`, uploads signed `LifeLog-OS_${TAG}_Android.apk`.
  * **Job 3 (`publish-release` — Serialized Downstream Publisher):**
    * `needs: [build-desktop, build-android]`, `if: always() && needs.build-android.result == 'success'` (allowing non-blocking macOS).
    * Downloads all artifacts and publishes a single GitHub Release with top `What's New` notes and exact 1-line Arch (`pacman -U`), Fedora (`dnf install`), Debian/Ubuntu (`curl + apt install`), Windows, macOS (Right-Click → Open), and Android install commands!
* `.github/workflows/cleanup-runs.yml`:
  * Daily cron schedule keeping only the latest **10 workflow runs** per workflow via GitHub CLI/API.

### Hard Task Gate (`T10.3`)
```bash
test -f .github/workflows/ci.yml && test -f .github/workflows/pages.yml && test -f .github/workflows/release.yml && test -f .github/workflows/cleanup-runs.yml
! grep -rn "| head" .github/workflows/
grep -q "sed -n '1,15p'" .github/workflows/release.yml
grep -q "libsecret-1-dev" .github/workflows/release.yml
```

---

## T10.4: Version Lockstep, Bundle Audit & Final 10-Gate QA Run

### Exact Verification Steps
1. Confirm exact version `0.1.0` parity across:
   * `package.json`
   * `package-lock.json`
   * `public/version.json`
   * `src-tauri/tauri.conf.json`
   * `src-tauri/Cargo.toml`
   * `android/app/build.gradle` (`versionName "0.1.0"`, `versionCode 1`)
2. Run bundle & font inspection:
   ```bash
   npm run build
   ls -lhS dist/assets
   du -ch dist/assets/*.woff*
   ```
   Verify total `.woff2` fonts <= ~150 KB, zero legacy `.woff`, zero `recharts`/`html2canvas`, and separate lazy chunks for all 9 OS modules + `jspdf` + `exceljs` + `demoData`.
3. Run all 10 gates in `QA_GATES.md`, update `memory/STATE.md` (marking all 10 Phases complete!), `memory/PROJECT_MAP.md`, and `memory/CHANGELOG.md`.

### Hard Phase 10 Final Release Gate (MUST PASS BEFORE COMMIT)
```bash
npm run typecheck && npm run lint && npm test && npm run build && npm run build:tauri
test ! -f bun.lock && test ! -f yarn.lock && test ! -f pnpm-lock.yaml
! grep -rn "dangerouslySetInnerHTML\|innerHTML\|document\.write" src/
! grep -rn "fonts.googleapis.com" index.html src/
```
