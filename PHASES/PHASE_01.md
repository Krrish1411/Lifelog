# PHASE 01 — Core Foundation, AES-256 Vault, PlatformBridge & Modular UI Engine

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 00 Blueprint & Governance Pack committed at repo root
> **Target Output:** Runnable, encrypted, AES-256 protected React+TS+Vite shell with `PlatformBridge`, 60-second Onboarding Wizard, Feature Flags Control Center, 3 Pluggable Layout Shells, 5 Visual Themes (`Clean Minimal` default + `iOS Liquid Glass`), WCAG Accent Engine, and Latin-only local Inter/JetBrains Mono typography.

---

## Strict Guardrails (DO NOT VIOLATE)
1. Use `npm` (`package-lock.json`) ONLY — zero `bun.lock`, `yarn.lock`, or `pnpm-lock.yaml`.
2. NEVER run `cargo` or `gradlew` locally.
3. ZERO monolithic React Context — use decoupled Zustand stores (`useVaultStore`, `useSettingsStore`, `useUiStore`).
4. NEVER load Google Fonts from external CDNs — import ONLY Latin `.woff2` subsets via `src/styles/fonts.css` (`U+20B9` included, total fonts <= 150 KB).
5. First-boot default visual theme MUST be `clean_minimal`. Onboarding Step 3 MUST display live preview cards for all 5 themes (`clean_minimal`, `liquid_glass`, `warm_paper`, `high_contrast`, `amoled_black`).
6. In `liquid_glass`, NEVER apply `backdrop-filter: blur(...)` to scrolling list containers or rows — static chrome ONLY.
7. NEVER hardcode `appMode === 'pro'` for sub-features — always route through `useFeatureFlag(...)`.

---

## Master Sub-Task Checklist
- [ ] **T1.1:** Project scaffold (Vite + React 19 + TS Strict + Tailwind + Vitest + ESLint + Latin `.woff2` Inter/JetBrains Mono + `tokens.css` & `motion.css`)
- [ ] **T1.2:** Core Types (`src/core/db/types.ts`), Prefixed UUID Generator, Event Bus (`src/core/events/eventBus.ts`), and 46-Flag Feature Flag Registry (`src/core/config/featureFlags.ts`)
- [ ] **T1.3:** Record-Level AES-256-GCM Vault Crypto (`src/core/crypto/`), Master DEK + Dual Wrapper (`password` PBKDF2-600k / `os_keyring`), 24-Word Local Recovery Key, and Encrypted IndexedDB + Migrator (`src/core/db/`)
- [ ] **T1.4:** Runtime-Guarded `PlatformBridge` (`src/platform/PlatformBridge.ts` + `webAdapter.ts` + runtime-guarded `tauriAdapter.ts` & `capacitorAdapter.ts` stubs ready for Phase 10 native hooks)
- [ ] **T1.5:** 4-Folder Pluggable UI Engine (`src/ui/themes/`, `src/ui/accents/`, `src/ui/typography/`, `src/ui/shells/` — all 5 themes + 3 shells + 2D `useSlidingPill` hook + Sonner Toast host)
- [ ] **T1.6:** Vault Lock Screen, 60-Second 3-Step Onboarding Wizard (with live 5-theme cards), Launcher Shell with Essentials/Pro Switcher, and Settings → Appearance & Feature Controls

---

## T1.1: Project Scaffold, Tooling & Latin-Only Local Fonts

### Objective & Why
Establish a clean, strict TypeScript + Vite + Tailwind + Vitest foundation with zero CDN font leaks and desktop-compatible relative base path (`build:tauri`).

### Exact Files to Create / Edit
* `package.json`
* `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`
* `vite.config.ts`
* `eslint.config.js`
* `index.html`
* `src/styles/fonts.css`
* `src/styles/tokens.css`
* `src/styles/motion.css`
* `src/styles/index.css`
* `src/main.tsx`

### Exact Implementation Spec
1. Install runtime dependencies with `npm`: `react`, `react-dom`, `zustand`, `idb`, `lucide-react`, `@fontsource/inter`, `@fontsource/jetbrains-mono`.
2. Install dev dependencies: `vite`, `@vitejs/plugin-react`, `typescript`, `tailwindcss`, `@tailwindcss/vite` (or `postcss` + `autoprefixer`), `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `fake-indexeddb`, `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`.
3. Define scripts in `package.json`:
   ```json
   {
     "scripts": {
       "dev": "vite",
       "typecheck": "tsc -b --noEmit",
       "lint": "eslint src --max-warnings 0",
       "check:lines": "node scripts/check-lines.mjs",
       "test": "vitest run",
       "build": "vite build",
       "build:tauri": "VITE_BASE=./ vite build"
     }
   }
   ```
4. In `vite.config.ts`:
   * Set `base: process.env.VITE_BASE || './'`.
   * Configure `build.rollupOptions.external: ['html2canvas']` (pre-hardened for Phase 08 `jspdf`).
   * Configure Vitest environment `jsdom` with setup file importing `@testing-library/jest-dom` and `fake-indexeddb/auto`.
5. In `index.html`:
   * Include `<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />`.
   * Set title `LifeLog OS`. Zero external `<link>` tags.
6. In `src/styles/fonts.css`:
   * Define `@font-face` rules pointing strictly to `@fontsource/inter/files/inter-latin-{400,500,600,700}-normal.woff2` and `@fontsource/jetbrains-mono/files/jetbrains-mono-latin-{400,500,600}-normal.woff2` with `unicode-range` covering Latin + `U+20B9` (`₹`). Never import full `@fontsource/inter/index.css`.
7. In `src/styles/tokens.css` and `src/styles/motion.css`:
   * Implement all CSS custom properties, 5 theme attribute blocks (`[data-theme="clean_minimal"]`, `[data-theme="liquid_glass"]`, `[data-theme="warm_paper"]`, `[data-theme="high_contrast"]`, `[data-theme="amoled_black"]`) across `[data-mode="light"]` and `[data-mode="dark"]`, authored easing tokens, `prefers-reduced-motion` override, `[data-motion="none"]`, and `.pdf-capturing` freeze rule exactly as specified in `DESIGN.md`.

### Hard Task Gate (`T1.1`)
```bash
test -f src/styles/fonts.css && test -f src/styles/tokens.css && test -f src/styles/motion.css
! grep -rn "fonts.googleapis.com" index.html src/
test ! -f bun.lock && test ! -f yarn.lock && test ! -f pnpm-lock.yaml
npm run typecheck && npm run lint && npm test && npm run build && npm run build:tauri && npm run check:lines
```

---

## T1.2: Core Types, Prefixed IDs, Event Bus & 46-Flag Feature Registry

### Objective & Why
Lock the Single Source of Truth types from `docs/specs/DATA_SCHEMA.md`, `EVENT_BUS_AND_SYNC.md`, and `FEATURE_FLAGS.md` before any store or UI is built.

### Exact Files to Create
* `src/core/db/types.ts` (copy all interfaces verbatim from `docs/specs/DATA_SCHEMA.md`)
* `src/core/utils/ids.ts` (`createEntityId(prefix)` using `crypto.randomUUID()`)
* `src/core/utils/dateKeys.ts` (`toLocalDateKey(date)`, `getIsoWeekKey(date, weekStartsOn)`, `toMonthKey(date)`)
* `src/core/events/eventBus.ts` (typed `LifeLogEventMap` pub/sub with `on`, `off`, `emit`, `clearAll`)
* `src/core/config/featureFlags.ts` (all 46 flags, `ESSENTIALS_PRESET`, `PRO_PRESET`, `getPresetFlags`, `isFeatureEnabled`, category metadata for Settings accordions)
* `src/core/config/defaults.ts` (`createDefaultSettings()`, default Focus presets)
* `src/core/config/__tests__/featureFlags.test.ts`
* `src/core/events/__tests__/eventBus.test.ts`

### Exact Implementation Spec
1. Verify `TaskStatus` in `src/core/db/types.ts` is strictly `'inbox' | 'todo' | 'in_progress' | 'waiting' | 'done' | 'cancelled'` (NO `'today'`).
2. `createEntityId` enforces exact prefix mapping (`tsk_`, `prj_`, `hab_`, `hlg_`, `foc_`, `cal_`, `rem_`, `fld_`, `not_`, `nrv_`, `tpl_`, `med_`, `rev_`, `log_`, `lnk_`, `tag_`, `area_`, `sec_`).
3. Write Vitest tests proving: (a) Essentials vs Pro presets match `docs/specs/FEATURE_FLAGS.md`, (b) Event Bus delivers typed payloads and cleans up unsubscribed listeners, (c) `toLocalDateKey` uses local calendar date (not UTC shift bugs).

### Hard Task Gate (`T1.2`)
```bash
test -f src/core/db/types.ts && test -f src/core/events/eventBus.ts && test -f src/core/config/featureFlags.ts
! grep -E "['\"]today['\"]" src/core/db/types.ts
npm run typecheck && npm run lint && npm test
```

---

## T1.3: AES-256-GCM Master DEK Vault Crypto & Encrypted IndexedDB

### Objective & Why
Implement record-level AES-256-GCM encryption with AAD binding, Master DEK Dual Wrapper (`password` PBKDF2-600k OR `os_keyring`), optional 24-word recovery key, and schema-versioned IndexedDB persistence.

### Exact Files to Create
* `src/core/crypto/vaultCrypto.ts` (`generateDek`, `deriveKekFromPassword`, `wrapDek`, `unwrapDek`, `encryptRecord`, `decryptRecord`, `generateRecoveryPhrase24`, `normalizeRecoveryPhrase`)
* `src/core/crypto/wordlist.ts` (compact offline 256-word or BIP39-subset clean mnemonic list for 24-word recovery key)
* `src/core/db/migrations.ts` (`CURRENT_SCHEMA_VERSION = 1`, `migrateRecordIfNeeded`, `migrateBackupSnapshot`)
* `src/core/db/vaultDb.ts` (opens `lifelog_os_vault_v1` with all 21 stores from `DATA_SCHEMA.md`, `putEncrypted`, `getEncrypted`, `getAllEncrypted`, `hardDelete`, `purgeExpiredTrash30Days`, `computeStateSig`)
* `src/core/crypto/__tests__/vaultCrypto.test.ts`
* `src/core/db/__tests__/vaultDb.test.ts`

### Exact Implementation Spec
1. `encryptRecord(dek, storeName, entity)` generates a fresh 12-byte random IV (`crypto.getRandomValues`), sets `additionalData = TextEncoder.encode(`${storeName}:${entity.id}`)`, and returns `EncryptedRecordEnvelope`.
2. `decryptRecord(dek, storeName, envelope)` verifies the exact AAD — attempting to decrypt with a tampered store name or wrong key MUST throw cleanly.
3. Password KDF uses `PBKDF2` + `SHA-256` with `600000` iterations (allow an injected test override `iterations` parameter strictly in unit tests so Vitest stays fast while production default is locked at `600000`).
4. Changing or removing password re-wraps ONLY the 32-byte DEK in `vault_meta.vault_header` — write a unit test asserting existing encrypted records decrypt identically after password change and after switching `password -> os_keyring -> password`.

### Hard Task Gate (`T1.3`)
```bash
test -f src/core/crypto/vaultCrypto.ts && test -f src/core/db/vaultDb.ts && test -f src/core/db/migrations.ts
grep -q "600000" src/core/crypto/vaultCrypto.ts
npm run typecheck && npm run lint && npm test
```

---

## T1.4: Runtime-Guarded `PlatformBridge` & Adapters

### Objective & Why
Establish the single platform abstraction layer so shared React/Zustand code never statically imports Tauri or Capacitor packages.

### Exact Files to Create
* `src/platform/PlatformBridge.ts` (exact interface + `detectRuntimePlatform()` + lazy singleton `getPlatformBridge()`)
* `src/platform/webAdapter.ts` (Web PWA implementation: strict NO auto-download in `writeRollingAutoBackup`, forced media compression flag, manual `<a download>`, IndexedDB fallback device key for password-skip)
* `src/platform/tauriAdapter.ts` (dynamically calls `import('@tauri-apps/api/core')` only when `'__TAURI_INTERNALS__' in window`; graceful fallback if unavailable)
* `src/platform/capacitorAdapter.ts` (dynamically invokes Capacitor bridge plugins only when `Capacitor.isNativePlatform()` is true; `accept="*/*"` picker logic; `beginSystemDialog`/`endSystemDialog`)
* `src/platform/__tests__/platformBridge.test.ts`

### Exact Implementation Spec
1. Implement `dialogs.beginSystemDialog()` / `endSystemDialog()` / `isSystemDialogOpen()` with reference counting so nested dialogs never clear the guard prematurely.
2. Verify in unit tests that `webAdapter.files.writeRollingAutoBackup()` NEVER creates or clicks an anchor `<a>` download element.

### Hard Task Gate (`T1.4`)
```bash
test -f src/platform/PlatformBridge.ts && test -f src/platform/webAdapter.ts && test -f src/platform/tauriAdapter.ts && test -f src/platform/capacitorAdapter.ts
! grep -rn "^import .*@tauri-apps" src/
npm run typecheck && npm run lint && npm test
```

---

## T1.5: 4-Folder Modular UI Engine, Motion Hooks & Stores

### Objective & Why
Build the decoupled Zustand stores (`useVaultStore`, `useSettingsStore`, `useUiStore`), all 5 visual themes, WCAG accent engine, custom font loader, 2D `useSlidingPill`, and 3 layout shells.

### Exact Files to Create
* `src/stores/useVaultStore.ts` (unlock/lock lifecycle, auto-lock timer respecting `isSystemDialogOpen()`, password upgrade/downgrade)
* `src/stores/useSettingsStore.ts` (persists `UserSettings` encrypted to `settings` store, `setAppMode`, `toggleFeatureFlag`, `useFeatureFlag` selector hook)
* `src/stores/useUiStore.ts` (active OS route, split-pane secondary OS route, command palette open state, toast stack, privacy blur toggle)
* `src/ui/themes/themeRegistry.ts` + `cleanMinimal.ts`, `liquidGlass.ts`, `warmPaper.ts`, `highContrast.ts`, `amoledBlack.ts`
* `src/ui/accents/accentEngine.ts` (10 presets + WCAG 2.1 luminance/contrast calculator setting `--accent`, `--accent-hover`, `--accent-soft`, `--accent-ink`) + `moduleTints.ts`
* `src/ui/typography/typographyEngine.ts` + `customFontLoader.ts`
* `src/components/common/useSlidingPill.ts` (2D `ResizeObserver` pill hook with `triggerKey`)
* `src/components/common/ToastHost.tsx` (Sonner-style stacking toasts with Undo action button)
* `src/components/common/HoldToConfirmButton.tsx` (`1.1s` crimson progress fill + haptic)
* `src/ui/shells/ShellRouter.tsx`, `LauncherGridShell.tsx`, `SidebarStudioShell.tsx`, `CompactMobileShell.tsx`
* `src/ui/accents/__tests__/accentEngine.test.ts`

### Exact Implementation Spec
1. `themeRegistry.ts` sets `document.documentElement.dataset.theme`, `dataset.mode` (`light|dark`), `dataset.motion`, `dataset.density`, and calls `bridge.setStatusBarTheme(resolvedMode)` ONLY when resolved `light|dark` changes (never on route change!).
2. `accentEngine.ts` unit tests verify that both light hex colors (e.g., `#FACC15`) and dark hex colors (e.g., `#1E3A8A`) yield `--accent-ink` with `>= 4.5:1` contrast ratio.
3. `LauncherGridShell`, `SidebarStudioShell`, and `CompactMobileShell` filter visible OS modules dynamically using `useFeatureFlag('module.*')`.
4. Ensure zero horizontal overflow at `360px` width and `>= 44px` mobile tap targets.

### Hard Task Gate (`T1.5`)
```bash
test -f src/ui/themes/cleanMinimal.ts && test -f src/ui/themes/liquidGlass.ts && test -f src/ui/accents/accentEngine.ts
test -f src/ui/shells/LauncherGridShell.tsx && test -f src/ui/shells/SidebarStudioShell.tsx && test -f src/ui/shells/CompactMobileShell.tsx
npm run typecheck && npm run lint && npm test
```

---

## T1.6: Onboarding Wizard, Vault Lock Screen, App Router & Appearance Settings

### Objective & Why
Wire the complete boot flow (`App.tsx`) with lazy-loaded OS route boundaries, 60-second Onboarding Wizard (with live 5-theme preview cards, Clean Minimal pre-selected), Lock Screen, and Settings → Appearance & Feature Controls.

### Exact Files to Create / Edit
* `src/App.tsx`
* `src/modules/onboarding/OnboardingWizard.tsx` (Step 1: Essentials/Pro, Step 2: Password + Optional 24-word Recovery OR Skip with OS Keyring, Step 3: Live 5-Theme Preview Cards with `Clean Minimal` default + Accent swatches)
* `src/modules/vault/LockScreen.tsx` (Password unlock, Android Biometric button if enabled, 24-word recovery fallback)
* `src/modules/launcher/LauncherHome.tsx` (OS App Grid + Top Live Widgets placeholder ready for Phases 2–8 + Quick Capture bar)
* `src/modules/settings/SettingsModule.tsx` (Appearance tab: Shell/5 Themes/Accent/Font/Density/Motion; Feature Controls tab: Pure-CSS `0fr->1fr` accordions for all 46 flags; Security tab: Add/Change/Remove Password & Auto-Lock)

### Exact Implementation Spec
1. Every OS module route in `App.tsx` MUST be wrapped in `React.lazy()` + `<Suspense>` with clean empty/placeholder cards for Phases 2–8 until each phase replaces them.
2. When `onboardingCompleted === false`, render `OnboardingWizard`. Selecting any of the 5 theme preview cards in Step 3 applies the theme live immediately so the user sees `Clean Minimal` vs `iOS Liquid Glass` vs `Warm Paper` vs `High Contrast` vs `AMOLED Black` in real time.
3. Update `memory/STATE.md`, `memory/PROJECT_MAP.md`, and `memory/CHANGELOG.md` marking Phase 01 complete.

### Hard Phase 01 Final Gate (MUST PASS BEFORE COMMIT)
```bash
test -f src/modules/onboarding/OnboardingWizard.tsx && test -f src/modules/vault/LockScreen.tsx && test -f src/modules/settings/SettingsModule.tsx
grep -q "React.lazy" src/App.tsx
! grep -rn "dangerouslySetInnerHTML" src/
npm run typecheck && npm run lint && npm test && npm run build && npm run build:tauri && npm run check:lines
```
