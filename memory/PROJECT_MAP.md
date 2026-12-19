# Project Map

## Tech Stack
- Frontend: React 18 + TypeScript + Vite 6 + Tailwind CSS v4 + Framer Motion + 3-Engine Sovereign UI (`Kinetic Bento`, `Aura Spatial · Liquid Glass`, `Mono Swiss`) across 5 WCAG AAA atmospheric palettes (`Midnight`, `Plum`, `Mocha`, `Sage`, `Blush`) with 0 CDN, 0 telemetry, self-hosted Latin `.woff2` subset (`src/styles/fonts.css`, 161K total)
- Database: `sql.js` (SQLite WASM + IndexedDB in browser), native SQLite in Electron, Capacitor on Android
- Testing: Vitest (`vitest run` on Node environment, 13 suites, 56 tests)
- Packaging: GitHub Pages (web), Electron (`electron/`), Capacitor (`android/`)

## Folder Structure
- `src/`: React views, components, store, crypto, P2P sync, SQLite drivers
  - `src/styles/tokens.css`, `src/styles/engines.css` & `src/styles/fonts.css`: 5 WCAG AAA atmospheric palettes, 41 pure-CSS GPU `@keyframes`, deep `data-engine` overrides (`.ll-surface`, `.ll-subtile`, `.ll-page-title`, `.ll-btn`, `body::before` aurora mesh & `.ll-aura-orb`, Apple 2026 HIG frosted glass tokens in `glass`, `.ll-surface, .card { contain: none !important }`), and 8 self-hosted Latin `.woff2` font rules (161K total)
  - `src/hooks/useContainerWidth.ts`: Shared `ResizeObserver` hook driving responsive SVG charts
  - `src/ui/primitives.tsx` & `src/ui/MotionPrimitives.tsx`: Shared engine-aware primitives (`Surface` with pointer spotlight tracking, `PageHeader`, `PillTabs`, `SlideDrawer`, `ActionButton`, `EmptyState`, `SpotlightCard`, `RollingNumber`, `AnimatedStrikethrough`, `HoldToConfirmButton`, `SlidingPillTabs`)
  - `src/components/shell/`: Modular 3-engine shell architecture (`Shell.tsx` coordinator, `Sidebar.tsx` 244px Bento rail with Contextual Sidebar Takeover, `MonoSwissShell.tsx`, `LiquidGlassShell.tsx` Aura Spatial bar + magnifying dock, `DynamicIslandPill.tsx`, `TopBar.tsx`, `ShellChrome.tsx`, `ShellOverlays.tsx`, `viewLoaders.ts`) + engine-adaptive `MobileBottomNav.tsx`
  - `src/context/ContextualSidebarContext.tsx`: Slot provider for contextual sidebar takeovers in Bento mode (`Notes.tsx`, `Tasks.tsx`)
  - `src/components/tasks/TasksSidebar.tsx`: Linear/Things-style task sidebar (`+ Add Task`, Smart Views with counts, Projects + `+ New Project`, Priorities `All/P1/P2/P3/P4`, `#tag` chips) rendered via Contextual Sidebar Takeover in Bento and collapsible `w-[236px]` left rail in Swiss & Glass
  - `src/components/charts/`: Zero-CDN SVG telemetry (`LuminousCharts.tsx`: `GlowingAreaChart`, `HabitHeatmap28`; `ExecutiveSvgCharts.tsx`: `AdherenceSparklineSvg`, `StreakMilestoneArcSvg`, `FocusVsPlannedComboSvg`, `PillarDonutSvg`, `MoodFocusCorrelationSvg`; `CircadianBudgetBar.tsx`: 16h awake energy budget bar)
  - `src/components/softhour/`: Today Room atmospheric modules (`AmbientWorldBanner`, `LifeRingsWidget`, `LiquidHabitTile`, `BrainDumpBar`, `SundayResetDrawer`)
  - `src/components/focus/`, `src/components/habits/`, `src/components/reports/`: Modular subviews (`FocusFullStage`, `HabitDialogModal`, `ReportsWidgets`, `ReportsPdfModal`)
  - `src/views/`: `TodayRoom.tsx` (Today Hub), `Tasks.tsx`, `Calendar.tsx`, `Focus.tsx`, `Habits.tsx`, `Notes.tsx`, `DayLog.tsx`, `Review.tsx`, `Reports.tsx`, `Settings.tsx`, `Welcome.tsx`
  - `src/views/settings/`: Sticky horizontal `SlidingPillTabs` Settings (`Settings.tsx`) & tabs (`AppearanceTab` with UI Engine switcher, `SyncTab`, `SecurityTab`, `DataBackupTab`, `ShortcutsTab`, `AboutTab`, `shared`)
  - `src/services/noticeService.ts`: Opt-in remote Developer Notice checker & dismissal manager
  - `src/utils/autoContrast.ts`: Mathematical WCAG 2.1 AAA luminance & contrast solver with eye-comfort softening
  - `src/utils/autoBackup.ts`: Offline 7-day rolling auto-backup engine (same-day snapshot + retention cleanup across Desktop, Android MediaStore, and Web PWA manual/linked-folder)
  - `src/utils/lifeRings.ts`, `src/utils/brainDumpRouter.ts`, `src/utils/viewTransition.ts`: Pure 3-Ring calculator, offline NLP router, and `startViewTransition` helper
  - `src/sync/lanSyncClient.ts`: Same-WiFi direct LAN sync client (pairing, token auth, ECDH P-256 + AES-256-GCM)
  - `src/utils/motion.ts`: Spring presets, route/modal/contextual-sidebar variants, `useEscapeLayer` LIFO Escape stack
  - `src/__tests__/`: Vitest unit tests (`syncCrypto`, `backupValidation`, `autoBackup`, `autoContrast`, `noticeService`, `calendarGeometry`, `calendarSync`, `habitStreaks`, `cascadeDelete`, `recurringTasks`, `lifeRings`, `brainDumpRouter`, `uiEngines`)
- `public/`: Static assets (`version.json`, `notice.json`, `sql-wasm-browser.wasm`, `sql-wasm.wasm`, `manifest.json`, `sw.js`, icons)
- `electron/`: Desktop main/preload/db files (incl. `lifelog:save-auto-backup` & `lifelog:open-auto-backup-folder` IPC) + `lanSync.cjs` (hardened ephemeral local HTTP/ECDH P-256/AES-256-GCM server with AAD binding, rate limiting, and timestamp skew validation)
- `android/`: Capacitor Android project (`MainActivity.java` registering `MediaStoreBackupPlugin.java`, `res/raw/keep.xml`, `network_security_config.xml` for local LAN HTTP, ProGuard rules)
- `.github/workflows/`: Single-repo `krrish1411/Lifelog` GitHub Actions (Pages deploy on `main`, Android APK + Linux Electron on `v*` tags with typecheck/test gates, version-tag parity checks, and `SHA256SUMS`, daily cleanup)
- `scripts/`: `cleanup-storage.py` and `patch-local-notifications.js` (deprecated `deploy-release-web.sh` removed)

## Connections
- `src/store.tsx` connects UI views (`src/views/*`, lazy-loaded from `src/components/shell/viewLoaders.ts`) with SQLite drivers (`src/db/database.ts` -> `src/db/webSqlite.ts`, Electron IPC, or Capacitor native export).
- `src/components/Shell.tsx` manages keep-alive cached mounting for core views (`dashboard` -> `TodayRoom`, `tasks`, `calendar`, `notes`, `habits`, `focus`) and single `SlideDrawer` `More` navigation on mobile, delivering sub-16ms transitions.
- `src/db/webSqlite.ts` loads `./sql-wasm-browser.wasm` from `public/` and persists binary snapshots to IndexedDB.
- `src/views/settings/SyncTab.tsx` lets users choose between Off (air-gapped), Same-WiFi LAN (`electron/lanSync.cjs`), or P2P E2EE Relay (`ntfy.sh`).
