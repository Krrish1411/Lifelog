# Project Map

## Tech Stack
- Frontend: React 18 + TypeScript + Vite 6 + Tailwind CSS v4 + Framer Motion + Unified Atmospheric Design System (`Midnight`, `Plum`, `Mocha`, `Sage`, `Blush` with 0 `backdrop-filter`, 0 CDN, 0 telemetry, self-hosted `@fontsource/instrument-serif`)
- Database: `sql.js` (SQLite WASM + IndexedDB in browser), native SQLite in Electron, Capacitor on Android
- Testing: Vitest (`vitest run` on Node environment, 10 suites, 43 tests)
- Packaging: GitHub Pages (web), Electron (`electron/`), Capacitor (`android/`)

## Folder Structure
- `src/`: React views, components, store, crypto, P2P sync, SQLite drivers
  - `src/styles/tokens.css`: Unified 5-theme WCAG AAA design tokens (including `--surface-solid` opaque overlay token) & 41 pure-CSS GPU `@keyframes`
  - `src/ui/primitives.tsx`: Shared UI primitives (`Surface`, `PageHeader`, `PillTabs`, `SlideDrawer`, `ActionButton`, `EmptyState`)
  - `src/components/shell/`: Modular shell architecture (`Shell.tsx` coordinator, `Sidebar.tsx`, `TopBar.tsx`, `ShellChrome.tsx`, `ShellOverlays.tsx`, `viewLoaders.ts`) + `MobileBottomNav.tsx`
  - `src/components/softhour/`: Today Room atmospheric modules (`AmbientWorldBanner`, `LifeRingsWidget`, `LiquidHabitTile`, `BrainDumpBar`, `SundayResetDrawer`)
  - `src/components/focus/`, `src/components/habits/`, `src/components/reports/`: Modular subviews (`FocusFullStage`, `HabitDialogModal`, `ReportsWidgets`, `ReportsPdfModal`)
  - `src/views/`: `TodayRoom.tsx` (Today Hub), `Tasks.tsx`, `Calendar.tsx`, `Focus.tsx`, `Habits.tsx`, `Notes.tsx`, `DayLog.tsx`, `Review.tsx`, `Reports.tsx`, `Settings.tsx`, `Welcome.tsx`
  - `src/views/settings/`: Sticky horizontal top pill tab Settings (`Settings.tsx`) & tabs (`AppearanceTab`, `SyncTab`, `SecurityTab`, `DataBackupTab`, `ShortcutsTab`, `AboutTab`, `shared`)
  - `src/services/noticeService.ts`: Opt-in remote Developer Notice checker & dismissal manager
  - `src/utils/autoContrast.ts`: Mathematical WCAG 2.1 AAA luminance & contrast solver with eye-comfort softening
  - `src/utils/lifeRings.ts` & `src/utils/brainDumpRouter.ts`: Pure 3-Ring Body/Mind/Life calculator and offline NLP `@note`/`@habit`/`@log`/task router
  - `src/sync/lanSyncClient.ts`: Same-WiFi direct LAN sync client (pairing, token auth, ECDH P-256 + AES-256-GCM)
  - `src/utils/motion.ts`: Spring presets, route/modal variants, `useEscapeLayer` LIFO Escape stack
  - `src/__tests__/`: Vitest unit tests (`syncCrypto`, `autoContrast`, `noticeService`, `calendarGeometry`, `calendarSync`, `habitStreaks`, `cascadeDelete`, `recurringTasks`, `lifeRings`, `brainDumpRouter`)
- `public/`: Static assets (`notice.json`, `sql-wasm-browser.wasm`, `sql-wasm.wasm`, `manifest.json`, `sw.js`, icons)
- `electron/`: Desktop main/preload/db files + `lanSync.cjs` (ephemeral local HTTP/ECDH P-256/AES-256-GCM sync server using built-in `http` + `crypto`)
- `android/`: Capacitor Android project (`MainActivity.java` edge-to-edge insets, ProGuard rules)
- `.github/workflows/`: GitHub Actions (Pages deploy on `main`, Android APK + Linux Electron on `v*` tags with SHA256SUMS, daily cleanup)
- `scripts/`: `cleanup-storage.py` and helper scripts

## Connections
- `src/store.tsx` connects UI views (`src/views/*`, lazy-loaded from `src/components/shell/viewLoaders.ts`) with SQLite drivers (`src/db/database.ts` -> `src/db/webSqlite.ts`, Electron IPC, or Capacitor native export).
- `src/components/Shell.tsx` manages keep-alive cached mounting for core views (`dashboard` -> `TodayRoom`, `tasks`, `calendar`, `notes`, `habits`, `focus`) and single `SlideDrawer` `More` navigation on mobile, delivering sub-16ms transitions.
- `src/db/webSqlite.ts` loads `./sql-wasm-browser.wasm` from `public/` and persists binary snapshots to IndexedDB.
- `src/views/settings/SyncTab.tsx` lets users choose between Off (air-gapped), Same-WiFi LAN (`electron/lanSync.cjs`), or P2P E2EE Relay (`ntfy.sh`).
