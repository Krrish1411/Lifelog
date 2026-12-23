# Phase 09 & Phase 10 — Zero-Guesswork Surgical Fix Prompt (for Helium)

**Target Commit:** `bdb6669` (`feat(core): complete Phase 10 Tauri desktop and Android native support`)  
**Goal:** Fix all **5 Release & Runtime Blockers** so GitHub Pages deploys cleanly, Tauri Desktop (Linux Arch/Deb/RPM/AppImage + Windows + macOS) compiles & saves files natively, Capacitor 8 Android compiles & signs in CI, and Phase 09 Auto-Backup + Privacy Blur shortcut work 100%.

> **Strict Guardrails (DO NOT VIOLATE):**
> - **NEVER** use `bun` or commit `bun.lock`. Use `npm` and `package-lock.json` ONLY.
> - **8 GB RAM HOST LAW:** NEVER run `cargo build`, `cargo tauri build`, or `./gradlew` locally! Validate JS/TS/Vite/tests locally and let GitHub Actions compile Rust and Android.
> - Keep every file in `src/` `<= 300` lines soft / `<= 350` lines hard (`npm run check:lines`).
> - Do NOT add any `OnApplyWindowInsetsListener` in `MainActivity.java` or any storage/location permissions in `AndroidManifest.xml`.

---

## Fix 1 — Install Missing Tauri v2 & Capacitor 8 npm Packages + Fix `tauriAdapter.ts` Imports (CRITICAL CI & RUNTIME BLOCKER)

**Root Cause:**
1. `src/platform/tauriAdapter.ts` dynamically imports `@tauri-apps/api/core`, `@tauri-apps/api/window`, `@tauri-apps/plugin-shell`, and `@tauri-apps/plugin-dialog` with `/* @vite-ignore */`, **none of which are in `package.json`**! Vite skips bundling them, so every Tauri IPC call (`get_host_platform_info`, `keyring_*`, `save_rolling_auto_backup`, `open_local_folder`, `onCloseRequested`) fails at runtime inside the compiled desktop app.
2. `.github/workflows/release.yml:149` runs `npx cap sync android`, but `@capacitor/core`, `@capacitor/android`, and `@capacitor/cli` are NOT in `package.json`.

**Exact Actions:**
1. Install the exact Tauri v2 & Capacitor 8 packages using `npm` (updating `package.json` and `package-lock.json` only — NO `bun.lock`):
   ```bash
   npm install @tauri-apps/api@^2 @tauri-apps/plugin-dialog@^2 @tauri-apps/plugin-notification@^2 @tauri-apps/plugin-shell@^2 @capacitor/core@^8 @capacitor/android@^8
   npm install -D @tauri-apps/cli@^2 @capacitor/cli@^8
   ```
2. In `src/platform/tauriAdapter.ts`:
   - **Remove** `/* @vite-ignore */` and the string-indirection variable `modPath` so Vite properly resolves and lazy-chunks `@tauri-apps/*` modules for Tauri Desktop builds while keeping Web initial bundle untouched:
     ```ts
     async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
       const { invoke } = await import('@tauri-apps/api/core');
       return invoke<T>(cmd, args);
     }
     ```
   - Replace `importTauriModule('@tauri-apps/plugin-shell')` with `await import('@tauri-apps/plugin-shell')`.
   - Replace `importTauriModule('@tauri-apps/api/window')` with `await import('@tauri-apps/api/window')`.
   - Replace `importTauriModule('@tauri-apps/plugin-dialog')` with `await import('@tauri-apps/plugin-dialog')`.
   - Delete the now-unused `importTauriModule` helper.

---

## Fix 2 — Scaffold Missing Capacitor Android Root/Gradle Wrapper Files (CRITICAL CI BLOCKER)

**Root Cause:** `android/` currently contains only `android/app/*` source files and is **missing** `android/gradlew`, `android/gradlew.bat`, `android/build.gradle`, `android/settings.gradle`, `android/variables.gradle`, `android/gradle/wrapper/*`, `android/app/src/main/res/xml/file_paths.xml`, and `res/values/styles.xml`. Running `./gradlew assembleRelease` in `.github/workflows/release.yml:168` will immediately fail with `No such file or directory`.

**Exact Actions (Zero Gradle Execution Required Locally!):**
1. Temporarily back up our custom Phase 10 Android files to `/tmp/lifelog-android-custom`:
   ```bash
   mkdir -p /tmp/lifelog-android-custom
   cp -r android/app/src/main/AndroidManifest.xml \
         android/app/src/main/java/io/github/krrish1411/lifelog \
         android/app/src/main/res/raw \
         android/app/src/main/res/xml \
         android/app/src/main/res/values/strings.xml \
         android/app/proguard-rules.pro \
         android/app/build.gradle \
         /tmp/lifelog-android-custom/
   ```
2. Remove the partial `android/` folder and run `npx cap add android` to generate the official Capacitor 8 Gradle wrapper, root `build.gradle`, `settings.gradle`, `variables.gradle`, `styles.xml`, `file_paths.xml`, and default mipmap icons:
   ```bash
   rm -rf android
   npm run build
   npx cap add android
   ```
3. Restore our custom Phase 10 Android files back on top of the generated scaffold:
   ```bash
   cp /tmp/lifelog-android-custom/AndroidManifest.xml android/app/src/main/AndroidManifest.xml
   rm -rf android/app/src/main/java/io/github/krrish1411/lifelog
   mkdir -p android/app/src/main/java/io/github/krrish1411
   cp -r /tmp/lifelog-android-custom/lifelog android/app/src/main/java/io/github/krrish1411/lifelog
   mkdir -p android/app/src/main/res/raw android/app/src/main/res/xml
   cp -r /tmp/lifelog-android-custom/raw/* android/app/src/main/res/raw/
   cp -r /tmp/lifelog-android-custom/xml/* android/app/src/main/res/xml/
   cp /tmp/lifelog-android-custom/strings.xml android/app/src/main/res/values/strings.xml
   cp /tmp/lifelog-android-custom/proguard-rules.pro android/app/proguard-rules.pro
   cp /tmp/lifelog-android-custom/build.gradle android/app/build.gradle
   rm -rf /tmp/lifelog-android-custom
   chmod +x android/gradlew
   ```
4. Verify all required Capacitor files exist AND guardrails still pass:
   ```bash
   test -x android/gradlew
   test -f android/settings.gradle && test -f android/variables.gradle
   test -f android/app/src/main/res/xml/file_paths.xml
   ! grep -rn "setOnApplyWindowInsetsListener" android/
   ! grep -rn "READ_EXTERNAL_STORAGE\|WRITE_EXTERNAL_STORAGE\|ACCESS_FINE_LOCATION" android/
   ```
5. Ensure `android/app/build.gradle` keeps `versionCode 1` and `versionName "0.1.0"`.

---

## Fix 3 — Add Native `save_manual_file` to Tauri Desktop (`src-tauri/src/lib.rs` + `tauriAdapter.ts`)

**Root Cause:** `src/platform/tauriAdapter.ts:92-124` does not override `files.saveManualFile`, falling back to Web `<a download>` which fails silently on Linux WebKitGTK (Tauri v2). Manual PDF, Excel, CSV, ICS, and Backup exports must use Tauri's native save dialog + Rust file write.

**Exact Code Changes:**
1. In `src-tauri/src/lib.rs`:
   - Add this command above `pub fn run()`:
     ```rust
     #[tauri::command]
     fn save_manual_file(path: String, bytes: Vec<u8>) -> Result<String, String> {
         let target = PathBuf::from(path.trim());
         if target.as_os_str().is_empty() {
             return Err("Empty save path".to_string());
         }
         if let Some(parent) = target.parent() {
             fs::create_dir_all(parent).map_err(|e| e.to_string())?;
         }
         fs::write(&target, &bytes).map_err(|e| e.to_string())?;
         Ok(target.to_string_lossy().to_string())
     }
     ```
   - Register `save_manual_file` inside `tauri::generate_handler![...]` (lines 214–222).
2. In `src/platform/tauriAdapter.ts` inside `files: { ... }`:
   - Override `saveManualFile`:
     ```ts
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
     ```

---

## Fix 4 — Fix Auto-Backup Flush on Vault Lock + Wire `global.privacy_blur` Shortcut Properly

**Files:** `src/App.tsx`, `src/components/common/AppRuntimeHooks.tsx`

**Root Cause:**
1. `<AppRuntimeHooks />` is currently rendered ONLY inside the unlocked branch of `App.tsx:269`. When the user locks the vault (`status` → `'locked'`), `<AppRuntimeHooks />` unmounts and cleans up `initAutoBackupLifecycleHooks()` — racing with `vault:locked` and cancelling any pending 2.5s debounce timer before it flushes!
2. In `AppRuntimeHooks.tsx:58-59`, pressing the `global.privacy_blur` shortcut calls `ui.togglePrivacyBlurOverride()`, which nothing in the app reads! `PrivacyBlurButton`, `PrivacyBlurText`, and `ShellRouter` all read `settings.privacyBlurActive`.

**Exact Code Changes:**
1. In `src/components/common/AppRuntimeHooks.tsx`:
   - In the shortcut handler (`actionId === 'global.privacy_blur'`, lines 58–59), replace:
     ```ts
     } else if (actionId === 'global.privacy_blur') {
       ui.togglePrivacyBlurOverride();
     ```
     with:
     ```ts
     } else if (actionId === 'global.privacy_blur') {
       const current = useSettingsStore.getState().settings.privacyBlurActive;
       void useSettingsStore
         .getState()
         .updateSettings({ privacyBlurActive: !current }, useVaultStore.getState().dek);
     ```
   - Guard the shortcut handler so shortcuts only execute when `useVaultStore.getState().status === 'unlocked'`:
     ```ts
     onAction: (actionId) => {
       if (useVaultStore.getState().status !== 'unlocked') return;
       const ui = useUiStore.getState();
       ...
     ```
2. In `src/App.tsx`:
   - Move `initAutoBackupLifecycleHooks` registration into a top-level `useEffect` in `App()` (outside the `status === 'unlocked'` return branch) OR mount `<AppRuntimeHooks />` cleanly at root level so it never unmounts on `unlocked → locked` transitions. *(Mounting `initAutoBackupLifecycleHooks` in a top-level `useEffect` in `App.tsx` keeps `AppRuntimeHooks.tsx` cleanly scoped to modals + shortcuts while guaranteeing `vault:locked` always flushes!)*

---

## Fix 5 — GitHub Pages Polish (`favicon.svg`, `index.html`, and SPA `404.html` Fallback)

**Files:** `public/favicon.svg`, `index.html`, `.github/workflows/pages.yml`

**Exact Actions:**
1. Create a lightweight inline vector icon `public/favicon.svg` (clean `#6366F1` rounded square with minimalist `L` monogram, `< 500 bytes`).
2. Update `index.html` `<head>` to include:
   ```html
   <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
   <meta name="description" content="LifeLog OS — 100% Local-First Encrypted Personal Operating System" />
   ```
   *(Using `./favicon.svg` ensures it resolves cleanly on BOTH GitHub Pages `/Lifelog/` subpath and Tauri/Capacitor relative builds!)*
3. In `.github/workflows/pages.yml`, right after `npm run build` (line 37), add a 1-line SPA fallback copy so deep links under `/Lifelog/...` never hit a GitHub 404 page:
   ```yaml
      - name: Add GitHub Pages SPA 404 fallback
        run: cp dist/index.html dist/404.html
   ```

---

## Final Verification Gate (Run Before Commit & Push)

Run all 6 checks locally and confirm **100% PASS** with zero warnings/errors:

```bash
npm run typecheck && npm run lint && npm run check:lines && npm test && npm run build && npm run build:tauri
```

Then confirm:
1. `test ! -f bun.lock && test ! -f yarn.lock && test ! -f pnpm-lock.yaml`
2. `test -x android/gradlew && test -f public/favicon.svg`
3. Commit with message: `fix(phase-09-10): wire Tauri/Capacitor packages, scaffold Android gradle wrapper, native desktop save, lock flush, and Pages polish` and push to `main`.
