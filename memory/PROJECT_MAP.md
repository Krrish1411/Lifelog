# LifeLog OS — Project File Map (`memory/PROJECT_MAP.md`)

> Update this file at the end of every Phase commit when new folders or core modules are introduced.

## Root Governance & Blueprint Docs
* `AGENTS.md` — Non-negotiable execution contract for coding agents (Helium / AI Studio)
* `MASTER_BLUEPRINT.md` — Complete technical architecture specification
* `DESIGN.md` — 4-folder UI engine, 5 visual themes, motion laws, SVG chart & 360px mobile specs
* `QA_GATES.md` — 10-gate pre-release audit checklist & CI/CD specification
* `docs/NON_CODER_MASTER_GUIDE.md` — Founder's Hinglish handbook & assembly-line guide
* `docs/CONVERSATION_SUMMARY.md` — Complete planning & decision history
* `docs/specs/DATA_SCHEMA.md` — TypeScript entities, IndexedDB layout, AES-256 envelopes, Smart Merge
* `docs/specs/EVENT_BUS_AND_SYNC.md` — Typed Event Bus & 12 cross-OS interconnectivity contracts
* `docs/specs/FEATURE_FLAGS.md` — Essentials/Pro presets & 46 granular user feature flags
* `docs/specs/PLATFORM_BRIDGE.md` — Runtime-guarded Tauri v2 / Capacitor 8 / Web adapters & 12h Notice/Update spec
* `PHASES/00_HOW_TO_RUN_PHASES.md` — Step-by-step guide to running Helium across Phases 1–10
* `PHASES/PHASE_01.md` .. `PHASES/PHASE_10.md` — Atomic surgical implementation prompts

## Application Source (`src/` — populated during Phases 1–9)
* `src/core/` — `crypto/`, `db/`, `events/` (`eventBus.ts`, `orchestrator.ts`), `config/` (`shortcuts.ts`, `shortcutListener.ts`), `utils/`, `tasks/`, `habits/` (`habitMath.ts`), `focus/` (`focusEngine.ts`, `ambientSynth.ts`), `calendar/` (`icsCodec.ts`), `notifications/` (`rollingNotificationScheduler.ts`), `notes/` (`safeMarkdown.ts`, `templateEngine.ts`, `linkExtractor.ts`, `mediaProcessor.ts`, `markdownZipInterop.ts`), `review/` (`reviewNoteWriter.ts`, `staleTaskDetector.ts`, `syncReviewNote.ts`, `reviewMetrics.ts`, `reviewNudgePrefs.ts`), `analytics/` (`analyticsEngine.ts`, `analyticsTimeSeries.ts`, `correlationEngine.ts`), `exports/` (`exportSanitizers.ts`, `reportExporter.ts`), `search/`, `undo/`, `backup/` (`retentionConfig.ts`, `backupCrypto.ts`, `rollingBackupService.ts`, `restoreEngine.ts`, `humanZipExport.ts`), `graph/` (`graphIndex.ts`), `updates/` (`updateService.ts`), `demo/` (`sampleWorkspaceGenerator.ts`, `sampleWorkspaceService.ts`)
* `src/platform/` — `PlatformBridge.ts`, `tauriAdapter.ts`, `capacitorAdapter.ts`, `webAdapter.ts`
* `src/stores/` — Decoupled Zustand domain stores (`useVaultStore`, `useSettingsStore`, `useUiStore`, `useTaskStore`, `useHabitStore`, `useFocusStore`, `useCalendarStore`, `useNoteStore` + `noteStoreHelpers.ts`, `useReviewStore`, `useLifeLogStore`)
* `src/ui/` — `shells/` (incl. `ShellControls.tsx`), `themes/`, `accents/`, `typography/`
* `src/components/` — UI primitives (`ui/CustomSelect.tsx`, `ui/SegmentedControl.tsx`, `ui/AppLogo.tsx`, `ui/PageHeader.tsx`, `ui/EmptyState.tsx`), shared tools (`QuickCaptureBar`, `CommandPaletteModal`, `GlobalMiniTimerPill`, `HoldToConfirmButton`, `ToastHost`, `useSlidingPill`, `PrivacyBlurText`, `PrivacyBlurButton`, `SampleDataBanner`, `AppRuntimeHooks`, `ShortcutCheatSheetModal`, `UpdateAvailableModal`, `DeveloperNoticeModal`), custom SVG charts (`charts/useContainerWidth.ts`, `charts/SvgHabitHeatmap.tsx`, `charts/SvgBarLineChart.tsx`, `charts/SvgDonutChart.tsx`, `charts/SvgProductivityHeatmap.tsx`, `charts/SvgEstimateComparisonChart.tsx`), modals
* `src/modules/` — Lazy-loaded OS modules (`onboarding/`, `vault/`, `launcher/` incl. pinned KPIs, `placeholder/`, `tasks/`, `habits/` incl. `TodayHabitStrip`, `focus/` incl. `ZenFocusOverlay`, `calendar/` incl. `RemindersListEditor`, `notes/`, `review/`, `lifelog/`, `reports/` incl. `KpiStatCard`, `InsightsPanel`, `ReportTabsBody`, `settings/` incl. `NotificationSettingsTab`, `ReviewNudgeSettings`, `SecuritySettingsTab`, `BackupSettingsPanel`, `BackupRestoreModal`, `ShortcutsSettingsPanel`, `AboutUpdatesPanel` & `TrashBinView`)
* `scripts/check-lines.mjs` — File size discipline checker (300 soft / 350 hard line cap)

## Native & CI Shells (populated in Phase 10)
* `public/` — `favicon.svg`, `version.json`
* `src-tauri/` — `Cargo.toml`, `build.rs`, `tauri.conf.json`, `capabilities/default.json`, `src/lib.rs`, `src/main.rs`, `icons/` (32/128/256/512 PNG + `.ico` + `.icns`)
* `android/` — `gradlew`, `gradlew.bat`, `gradle/`, `build.gradle`, `settings.gradle`, `variables.gradle`, `gradle.properties`, `capacitor.config.ts`, `app/build.gradle`, `app/proguard-rules.pro`, `app/src/main/AndroidManifest.xml`, `MainActivity.java`, `LifeLogStoragePlugin.java`, `LifeLogBiometricPlugin.java`, `LifeLogNotifyChannelPlugin.java`, `res/xml/shortcuts.xml`, `res/xml/file_paths.xml`, `res/raw/keep.xml`, `res/values/strings.xml`, `res/values/styles.xml`
* `.github/workflows/` — `ci.yml`, `pages.yml` (2-job deploy + `dist/404.html` SPA fallback), `release.yml` (Linux Arch/Deb/RPM/AppImage + Win + non-blocking Mac + Signed Android + serialized `publish-release`), `cleanup-runs.yml` (keep latest 10 runs)
