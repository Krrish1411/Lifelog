# LifeLog OS — 10-Gate Pre-Release QA Audit & CI/CD Specification

> **Purpose:** Mandatory pre-flight checklist run before every version tag (`vX.Y.Z`) and after major phase milestones.
> **Output Standard:** Every audit produces a score `XX/100` (`GO`, `CONDITIONAL GO`, or `NO-GO`), separating **Blockers** (must fix before tag) from **Non-Blocking Polish**.

---

## 1. Version Lockstep Matrix (Must Match Identically Before Tagging)

Every release tag `vX.Y.Z` MUST synchronize the exact version string across ALL 6 locations:
1. `package.json` → `"version": "X.Y.Z"`
2. `package-lock.json` → root `"version": "X.Y.Z"`
3. `public/version.json` → `"version": "X.Y.Z"`
4. `src-tauri/tauri.conf.json` → `"version": "X.Y.Z"`
5. `src-tauri/Cargo.toml` → `version = "X.Y.Z"`
6. `android/app/build.gradle` → `versionName "X.Y.Z"` AND strictly incremented integer `versionCode`

Verify any existing git tag points to `HEAD`: `git rev-list -n 1 vX.Y.Z`.

---

## 2. The 10 Mandatory Pre-Release QA Gates

### Gate 1: Build, Types, Lint & Unit Tests (Local 8 GB RAM Safe)
* Commands MUST pass with zero errors and zero warnings:
  ```bash
  npm run typecheck          # tsc -b --noEmit
  npm run lint               # eslint src --max-warnings 0
  npm test                   # vitest run (crypto, schema, recurrence, focus math, backup, smart merge, NLP, ICS)
  npm run build              # vite build (web)
  npm run build:tauri        # VITE_BASE=./ vite build (desktop relative base check)
  ```
* Confirm no `cargo build` or `./gradlew` commands were executed on local low-RAM host.

### Gate 2: Version Parity, Tag Integrity & Release Notes
* Verify all 6 version files in Section 1 match identically.
* Confirm `release.yml` top `What's New` notes are updated above `---` and fallback tags match.
* Confirm `public/notice.json` is valid JSON with no unintended `active: true` debug banner.

### Gate 3: All 5 Visual Themes, Dark Mode & WCAG Contrast
* Grep `src/` for undefined Tailwind tokens (`brand-`, `navy-`, hardcoded `bg-white` without dark/semantic pairing).
* Manually verify all 5 visual surface engines (`clean_minimal` Light/Dark, `liquid_glass` Light/Dark, `warm_paper` Light/Dark, `high_contrast` Light/Dark, `amoled_black`) across Launcher, Task OS, Habit OS, Focus OS, Calendar OS, Notes OS, and Reports OS.
* Verify Custom Hex Accent picker maintains `>= 4.5:1` text contrast on primary buttons.
* Verify zero `backdrop-filter: blur(...)` classes appear on scrolling list items or virtualized rows.

### Gate 4: 360px Narrow Mobile Layout & Touch Ergonomics
* Inspect every OS module and modal at `360×800` and `360×480` (keyboard open).
* Confirm zero horizontal scroll (`document.documentElement.scrollWidth <= window.innerWidth`).
* Confirm `>= 44px` mobile touch targets, `tabular-nums` on timers/KPIs, and crisp SVG charts (zero squished labels / zero `preserveAspectRatio="none"`).

### Gate 5: Android 15/16 Edge-to-Edge, Notch & Soft Keyboard (IME)
* Confirm `android/app/src/main/java/.../MainActivity.java` registers ONLY custom plugins + `super.onCreate(savedInstanceState)` — **ZERO manual `ViewCompat.setOnApplyWindowInsetsListener`**.
* Confirm `AndroidManifest.xml` has `android:windowSoftInputMode="adjustNothing"`, `index.html` has `viewport-fit=cover`, and `capacitor.config.ts` sets `plugins: { SystemBars: { insetsHandling: 'css' } }`.
* Grep `src/` to verify zero `max-h-[*dvh]` on modals, zero nested `overflow-y-auto` modal containers, and compact modal headers under `@media (max-height: 500px)`.
* Verify `StatusBar.setStyle()` is called ONLY on theme mode changes, never on route navigation.

### Gate 6: Security, AES-256 Vault, Biometrics & Permissions
* Verify zero committed `.jks`, `.keystore`, `keystore.properties`, or secret tokens.
* Grep `src/` for forbidden sinks: `dangerouslySetInnerHTML`, `innerHTML`, `document.write`, `eval(`.
* Verify CSV/Excel exports sanitize leading `=`, `+`, `-`, `@`, `\t`, `\r` with `'`.
* Verify `AndroidManifest.xml` has ZERO `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_*`, `ACCESS_FINE_LOCATION`, or `ACCESS_COARSE_LOCATION` permissions, and `allowMixedContent: false`.
* Verify `proguard-rules.pro` keeps Capacitor plugins, custom `*Plugin` classes, and `androidx.biometric.**`, and `res/raw/keep.xml` protects all launcher shortcut & notification drawables/XMLs.
* Verify `LifeLogBiometricPlugin`: `BIOMETRIC_STRONG`, `setInvalidatedByBiometricEnrollment(true)`, `handleOnPause()` calling `clearPendingAuth()`, immediate verification on opt-in, secret persisted before modal unmount, and wiped on password change/remove/reset.
* Verify `beginSystemDialog()` / `endSystemDialog()` wraps every native file/folder picker.

### Gate 7: Empty States, Ghost Notes, Cancel Flows & Web Auto-Download Guard
* Fresh empty vault shows clean zero-data states everywhere (zero `NaN`, `Infinity`, or fake insights before 7-session baseline).
* Opening "Today's Daily Note" or "+ New Note" and navigating back without typing creates **0 records** in IndexedDB.
* Cancelling Vault unlock, Biometric prompt, Project Delete modal, or File Picker cleanly resets loading spinners.
* Closing, locking, or backgrounding the app in a pure Web Browser NEVER triggers automatic `<a download>` popups.
* Unit test passes for 7-day rolling retention clamp (`5..30`), same-day `stateSig` dedup, and Backup → Restore (Full Replace + Smart Merge) roundtrip.

### Gate 8: Performance, Lazy Loading & Motion Hygiene
* Verify every OS module (`tasks`, `habits`, `focus`, `calendar`, `notes`, `review`, `lifelog`, `reports`, `settings`), `demoData`, and export libs (`jspdf`, `exceljs`, `html-to-image`, `fflate`) are strictly lazy-loaded with zero defeating sibling static imports.
* Verify `useTaskStore` / `useNoteStore` / `useFocusStore` are decoupled Zustand slices (zero monolithic Context).
* Verify `0ms` animation on typing and command-palette arrow navigation; `prefers-reduced-motion` and `motionLevel === 'none'` disable motion; `.pdf-capturing` disables motion during PDF export.

### Gate 9: Bundle Size, Font Trimming & Repo Hygiene
* Inspect `ls -lhS dist/assets`:
  * Confirm Latin-only `.woff2` fonts (`du -ch dist/assets/*.woff*` <= ~150 KB; zero `.woff` legacy files, zero Cyrillic/Greek/Vietnamese subsets).
  * Confirm zero `recharts`, `chart.js`, `d3`, or `html2canvas` in bundle (`external: ['html2canvas']` in Vite `rollupOptions` alongside `jspdf`).
* Confirm ONLY `package-lock.json` exists (ZERO `bun.lock`, `yarn.lock`, `pnpm-lock.yaml`).
* Confirm no scratch/temp folders leak into `public/` or `dist/`.
* Confirm zero `WEBKIT_DISABLE_DMABUF_RENDERER=1` or `WEBKIT_DISABLE_COMPOSITING_MODE=1` exist anywhere in repo.

### Gate 10: Cross-Platform CI/CD & Pipeline Health
* **CI (`ci.yml`):** Runs `typecheck`, `lint`, `test`, `build`, `build:tauri` on every push/PR.
* **GitHub Pages (`pages.yml`):** Strictly uses the official **2-Job Pattern** (`configure-pages@v5` + `upload-pages-artifact@v4` in Job 1 `build` on `main` only; `deploy-pages@v4` alone in Job 2 `deploy-pages`).
* **Multi-Platform Release (`release.yml`):**
  * Linux (`ubuntu-latest`): Installs `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libsecret-1-dev zstd`. Builds `.deb`, `.rpm`, `_FALLBACK_ONLY.AppImage`, AND repacks `.deb` into genuine Arch `.pkg.tar.zst` (depends on `webkit2gtk-4.1` and `libsecret`). Uses `| sed -n '1,15p'` (NEVER `| head` under `pipefail` to prevent SIGPIPE exit 141!).
  * Windows (`windows-latest`): Uses `shell: bash` for artifact copy; collects `.exe` (NSIS) + `.msi`.
  * macOS (`macos-latest`): Sets `continue-on-error: true` so unsigned Apple runner flakes never block Linux/Windows/Android releases; collects `.dmg`.
  * Android (`ubuntu-latest`): Decodes release signing keystore strictly from GitHub Secrets, builds R8-minified signed `.apk`.
  * **Serialized Publishing:** Single downstream `publish-release` job downloads all artifacts and creates/updates the GitHub Release once (zero parallel release race conditions).
* **Maintenance (`cleanup-runs.yml`):** Scheduled daily job keeping only the latest 10 workflow runs per workflow.

---

## 3. Audit Report Output Template
```markdown
## LifeLog OS Pre-Release QA Audit — vX.Y.Z
**Score:** XX / 100 — **[GO | CONDITIONAL GO | NO-GO]**

| Gate | Status | Notes |
|---|---|---|
| 1. Build/Types/Lint/Tests | PASS/FAIL | ... |
| ... | ... | ... |

### Blockers (Must Fix Before Tag)
1. `path/to/file.ts:line` — Root cause & fix.

### Non-Blocking Polish
1. ...

### Next Action
`git tag -a vX.Y.Z -m "Release vX.Y.Z" && git push origin main --tags`
```
