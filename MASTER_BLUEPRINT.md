# LifeLog OS — Master Architecture Blueprint

> **Version:** 1.0 (Architecture Lock)
> **Target Repository:** `https://github.com/krrish1411/Lifelog`
> **App Identity:** LifeLog OS (`lifelog-os`)
> **Architecture Style:** 100% Local-First, Record-Level AES-256-GCM Encrypted Personal Operating System
> **Platforms:** Linux (Arch `.pkg.tar.zst`, `.deb`, `.rpm`, `_FALLBACK_ONLY.AppImage`), Windows (`.exe`, `.msi`), macOS (`.dmg`), Android (Capacitor 8 Signed `.apk`), Web PWA (GitHub Pages)

---

## 1. Executive Architecture Overview

**LifeLog OS** unifies nine deep personal productivity modules under one cohesive, zero-cloud, encrypted operating shell. Unlike monolithic tools that duplicate data across modules, LifeLog OS is engineered around a **Single Source of Truth (Normalized Encrypted IndexedDB)**, a **Typed Cross-OS Event Bus**, and **Decoupled Zustand Domain Stores** — keeping boot times fast and scrolling at 60fps even with `10,000+` tasks, `5,000+` focus sessions, and `2,000+` Markdown notes on 8 GB RAM laptops and budget Android phones.

### High-Level System Layers

```text
+-----------------------------------------------------------------------------+
|  LAYER 4: PLUGGABLE UI SHELL & DESIGN ENGINE                                |
|  src/ui/shells/ (LauncherGrid | SidebarStudio | CompactMobileDock)          |
|  src/ui/themes/ (CleanMinimal | LiquidGlass | WarmPaper | HighContrast |    |
|                  AmoledBlack)                                               |
|  src/ui/accents/ (Presets + WCAG Auto-Contrast Hex)  src/ui/typography/     |
+-----------------------------------------------------------------------------+
|  LAYER 3: 9 LAZY-LOADED OS MODULES (React.lazy per OS)                      |
|  [Launcher] [Task OS] [Habit OS] [Focus OS] [Calendar OS] [Notes OS]        |
|  [Review OS] [LifeLog OS] [Reports & Insights OS] + [Settings / Shortcuts]  |
+-----------------------------------------------------------------------------+
|  LAYER 2: CORE DOMAIN ENGINE (Decoupled Zustand Stores + Event Bus)         |
|  • Core Event Bus (src/core/events/eventBus.ts)                             |
|  • Feature Flags & Essentials/Pro Control Center                            |
|  • Unified Knowledge Graph Index & Full-Text Search Index (Unlocked RAM)    |
|  • Natural Language Quick Capture Parser & Global Undo/Redo Stack           |
|  • Analytics & Offline Correlation Engine (Focus/Pause/Estimate/Habit)      |
+-----------------------------------------------------------------------------+
|  LAYER 1: ENCRYPTED STORAGE & ROLLING BACKUP ENGINE                         |
|  • IndexedDB Normalized Tables + Record-Level AES-256-GCM (Master DEK)      |
|  • Dual Key Wrapper: PBKDF2-600k Password OR OS Keyring/AndroidKeyStore     |
|  • Schema Version Registry & Auto-Migrator                                  |
|  • 7-Day Rolling Auto-Backup (Pre-staged Snapshot, Same-Day Rewrite, stateSig) |
+-----------------------------------------------------------------------------+
|  LAYER 0: PLATFORM BRIDGE (src/platform/PlatformBridge.ts)                  |
|  • Tauri v2 Rust (Linux/Win/Mac): Keyring, FS Backup, xdg-open, Distro Info,|
|    Always-on-Top Timer Pill, DBus/Native Notifications, Graceful Close      |
|  • Capacitor 8 Android: BIOMETRIC_STRONG KeyStore, MediaStore.Downloads     |
|    in-place rewrite, Android 8+ Notification Channels, SystemBars IME,      |
|    Launcher Shortcuts                                                       |
|  • Web PWA: OPFS/IndexedDB + Manual Export Only + 12h GitHub Notice/Update  |
+-----------------------------------------------------------------------------+
```

---

## 2. Technology Stack Lock

| Layer | Technology | Rationale |
|---|---|---|
| **UI Framework** | React 19 + TypeScript (Strict) + Vite | Single shared codebase across Desktop, Android, and Web; fast HMR & strict typing for Helium. |
| **Styling** | Tailwind CSS + Semantic CSS Custom Properties | Clean runtime switching across 5 Visual Surface Engines and arbitrary Custom Hex Accents without rebuilds. |
| **State Management** | Zustand (domain slices) | Eliminates monolithic React Context re-render storms; ~3 KB overhead. |
| **Local Storage** | IndexedDB (`idb` thin wrapper) | Asynchronous, non-blocking storage capable of gigabytes of encrypted records + compressed media blobs. |
| **Cryptography** | WebCrypto API (`AES-256-GCM`, `PBKDF2-SHA256` 600,000 iter) | Native hardware-accelerated AES-NI/ARMv8 crypto, zero heavy WASM dependencies for core vault. |
| **Desktop Shell** | Tauri v2 (Rust) | Native system WebView (`webkit2gtk-4.1` on Linux), ~5–6 MB packages, low RAM footprint vs Electron. |
| **Android Shell** | Capacitor 8 (Java/Kotlin native plugins) | Rock-solid Android 15/16 Edge-to-Edge `SystemBars`, `BIOMETRIC_STRONG`, `MediaStore.Downloads`, and R8 shrinking. |
| **Virtualization** | `@tanstack/react-virtual` (or custom windowing) | 60fps rendering on 10,000+ rows. |
| **Charts** | Custom Zero-Dependency Responsive SVG Primitives | 0 KB vendor bloat, `ResizeObserver` pixel-matched `viewBox`, dark/high-contrast/privacy-mask native. |
| **Exports** | Dynamically imported `html-to-image`, `jspdf`, `exceljs`, `fflate` (ZIP) | Zero main-bundle impact; clean PDF, Excel, CSV, Markdown ZIP exports. |
| **Testing & Lint** | Vitest + Testing Library + ESLint (`--max-warnings 0`) + `tsc -b --noEmit` | Fast local verification on 8 GB RAM host. |

---

## 3. Complete 9-Module Functional Specification

### Module 0: OS Shell, Launcher & Global Controls
* **3 Pluggable Layout Shells (`src/ui/shells/`):**
  1. `LauncherGridShell`: OS-style app tile grid + top live widgets (Today Task Progress, Active Focus Pill, Habit Completion Ring, Pinned KPI cards, Quick Capture bar).
  2. `SidebarStudioShell`: Desktop power layout with collapsible left OS rail, optional **2-Pane Split View** (e.g., Task/Focus left + Notes right), and quick breadcrumb bar.
  3. `CompactMobileShell`: Android & narrow-viewport (`<= 768px`) thumb-zone bottom bar + expandable OS app drawer + zero horizontal overflow down to `360px`.
* **Persistent Global Mini-Timer Pill:** Dynamic-Island-inspired floating pill visible across every OS module whenever a Focus session is active or paused (shows `tabular-nums` timer, Pause/Resume, Stop, and Jump-to-Focus).
* **Global Command Palette (`Ctrl+K` / `Alt+Space`):** Zero-stagger instant search across Tasks, Subtasks, Notes full-text, Habits, Projects, Calendar Events, and OS commands.
* **Natural Language Quick Capture:** 100% offline parser extracting date (`today`, `tomorrow`, `next mon`, `25 dec`), time (`5pm`, `14:30`), duration (`45m`, `1.5h`), tags (`#ca`, `#work`), priority (`!p1`..`!p4`), and project (`@study`).
* **Custom Keyboard Shortcuts Engine:** Clean defaults, modal cheat-sheet, click-to-record binding editor, duplicate conflict detector, per-key and global reset.
* **60-Second Onboarding Wizard:**
  1. Mode Picker: **Essentials** vs **Pro**
  2. Security: **Set Vault Password** (+ optional 24-word local recovery key) OR **Skip (Protected by OS Keyring)**
  3. Visual Theme Live Preview Cards: **Clean Minimal (default pre-selected)**, iOS Liquid Glass, Warm Paper, High Contrast, AMOLED True Black + Accent Picker
  4. Optional 1-click **"Load Sample Workspace"** (lazy-loaded demo data; 1-click clearable anytime from banner or Settings).

### Module 1: Task OS (Super-Productivity Core)
* **First-Class Entity Model:** Every Task AND Subtask has its own prefixed UUID (`tsk_`), independent estimates, due dates, scheduled time blocks, notes links, and Focus timer attachment.
* **Hierarchy:** Optional `Area` → `Project` → `Section` → `Task` → `Subtask` (Level 1) → `Micro-step` (Level 2).
  * **User Control:** Micro-steps (Level 2) have a dedicated ON/OFF toggle in Feature Controls.
* **Strict Status Lifecycle (NO `today` status):**
  * `inbox | todo | in_progress | waiting | done | cancelled`
  * Essentials Mode exposes clean checkbox (`todo`/`done`); Pro Mode exposes all 6 statuses.
* **Smart Views:**
  * `Inbox` (unprocessed tasks)
  * `Today` (dynamic aggregator: due today + scheduled today + pinned `doToday` + `in_progress` + overdue banner + collapsible **Today's Habits Strip**)
  * `Upcoming` (chronological 7-day / calendar strip)
  * `Projects` (grouped by Area/Section)
  * `Kanban Board` (columns by status or section, FLIP drag-to-reorder)
  * `Eisenhower Matrix` (2x2 Urgent × Important quadrants)
* **Parent Rollups:** Subtask `estimatedMinutes` auto-sums onto parent (manual override supported); configurable prompt when all subtasks complete or when completing a parent with open subtasks.
* **Recurrence Engine:** Fixed calendar rules (daily, weekdays, specific days, monthly day) AND completion-based rules (`N` days after completion). Missed cycles never stack duplicate overdue clutter — only latest active instance shows while missed dates are recorded in `missedDates[]`.
* **Dependencies & Attributes:** Optional `blockedBy[]` links, Priority (`P1–P4`), Energy Level (`low | medium | high`), default Focus preset, and **Daily WIP Limit Soft Guard** (optional warning when scheduled work exceeds daily capacity).
* **Safe Project Deletion Flow:** Deleting a project ALWAYS opens a 2-option modal:
  * **Option A (Safe Default):** Delete project, move all its tasks to `Inbox`.
  * **Option B (Destructive):** Delete project and move all its tasks to `Trash` (30-day soft delete).
  * In BOTH cases, historical Focus logs retain `projectSnapshotName: "Deleted_<ProjectName>"` and `taskSnapshotTitle: "Deleted_<TaskTitle>"`.

### Module 2: Habit OS (First-Class Consistency Engine)
* **4 Habit Archetypes:**
  1. `binary`: Yes/No completion
  2. `numeric`: Countable target (e.g., 8 glasses, 20 pages) with `+1` / custom stepper & progress bar
  3. `duration`: Timer-linked (e.g., 30 min Reading) — 1-click launches **Focus OS** in Countdown/Flow mode and auto-completes the habit upon target completion
  4. `quit`: Negative/bad-habit avoidance (tracks clean streak + non-judgmental relapse log with optional trigger note)
* **Flexible Frequencies:** Daily, specific weekdays, X times per week (rolling flexible), every N days.
* **Anti-Fatigue & Psychology:**
  * **Time-of-Day Routines:** `morning | afternoon | evening | anytime`
  * **Mini-Target (Partial Credit):** Optional lower threshold (e.g., 5 pages out of 20) that awards partial bar + protects streak.
  * **Streak Protection:** Per-habit **Planned Rest/Skip Day** + Global **Vacation / Sick Mode** freezing all streaks without penalty.
  * **Loop-Style Strength Score (`0–100%`):** Exponentially weighted rolling consistency score displayed beside raw streak so one missed day never feels like starting from zero.
* **Cross-OS Interlinking:** Collapsible strip on Task OS `Today` view, optional Calendar overlay, auto-summary block in Daily Notes, Review OS integration, and Reports OS **Habit × Focus × Energy/Sleep Correlation Engine**.

### Module 3: Focus OS (Pomodoro, Countdown, Flow & Pause Science)
* **3 Execution Modes:**
  1. `pomodoro`: Configurable Work / Short Break / Long Break / Cycles before Long Break + optional auto-advance.
  2. `countdown`: Custom target timer with chime + optional **"Continue in Overtime Flow"** transition.
  3. `flow`: Open stopwatch counting up; on Stop, suggests proportional recovery break (`Math.round(netWorkMinutes / 5)`).
* **Strict Pause vs Break Separation:**
  * `pauseEvents[]`: Unplanned mid-session interruptions (`start`, `end`, `durationSec`, optional `distractionTag`: `phone | people | fatigue | bio | context_switch | urgent`).
  * `breakEvents[]`: Planned recovery intervals (`start`, `end`, `durationSec`, `breakType`).
  * **Configurable Pause Limit Guard:** Default 10 minutes — if a single pause exceeds the threshold, prompts user to convert it to a Break or end the session cleanly.
* **Integrity & Ergonomics:**
  * **Wall-Clock Timestamp Engine:** Driven by `startedAt` + event timestamps — 100% accurate across Android backgrounding, sleep, or crashes.
  * **Aborted Session Threshold:** Sessions `< 2 minutes` prompt Discard (default) vs Save as Attempt.
  * **Free-Focus & Retroactive Logging:** Start focus without selecting a task (link later) + manual log/trim (`manualEntry: true`).
  * **Post-Session Micro-Rating:** Non-blocking 5s auto-dismiss toast (`distracted | normal | deep_flow`) + optional 1-line note.
  * **Desktop AFK Idle Detection:** Optional prompt on return after configurable idle period.
  * **Offline Ambient Sound Synthesizer:** 100% Web Audio API procedural Pink Noise, Brown Noise, Soft Rain, and Mechanical Tick (0 KB audio assets).
  * **Zen Fullscreen Mode & Tauri Always-on-Top Floating Timer Pill.**

### Module 4: Calendar OS & Rolling Notification Engine
* **Views:** Day Time-Block, 3-Day (mobile default), Week Grid, Month Grid, Agenda List.
* **Single-Source Bi-Directional Task Sync:** Calendar renders Tasks directly from `scheduledStart` / `scheduledEnd`. Dragging or resizing a block updates the Task entity immediately (no shadow copies).
* **Unscheduled Task Drawer:** Drag tasks from Inbox/Today/Backlog straight onto 15-minute snapped slots (5-minute precision override).
* **Planned vs Actual Overlay:** Toggleable split-column Day/Week overlay placing planned time-blocks alongside actual recorded Focus Sessions.
* **Pure Calendar Events:** Non-checkable events (exams, meetings, appointments, birthdays) with distinct visual styling.
* **Unlimited Reminders + 14-Day Rolling OS Scheduler:**
  * Database stores unlimited reminder triggers per Task, Event, or Habit.
  * Native OS scheduler (`AlarmManager` on Android, Tauri Notification plugin on Desktop) schedules strictly the next **14 days** of upcoming alerts and refreshes on app boot, midnight rollover, and any CRUD change — staying safely below Android's 500-alarm ceiling.
  * Action buttons: `Complete` / `Snooze 15m` / `Start Focus`.
* **`.ics` Import & Export:** 100% offline RFC 5545 parser/serializer.

### Module 5: Notes OS & Unified Knowledge Graph
* **Storage & Dual Portability:** Encrypted IndexedDB records inside the vault + 1-click **Encrypted Vault Export/Import** AND **Unencrypted Clean `.md` ZIP Export/Import**.
* **Hybrid Markdown Editor:** Pure Markdown source with `/` Slash Command Palette (Heading, Callout `> [!tip]`, Table, Checklist, Code Block, Divider, Embed Live Task/Habit), Live Preview, and Raw Markdown toggle (optional LaTeX math toggle).
* **Zero Ghost Note Rule:** New notes and Daily Notes open in an in-memory draft buffer. A persistent record is created ONLY when real content is typed (or Daily Review writes to it), after which 800ms debounced auto-save runs seamlessly.
* **Auto-Managed System Folders:** `Daily Notes/`, `Reviews/Weekly/`, `Reviews/Monthly/`, `Templates/` + unlimited custom user folders.
* **Dynamic Templates:** Variables `{{date}}`, `{{day}}`, `{{completed_tasks}}`, `{{completed_habits}}`, `{{focus_summary}}`.
* **Bi-Directional Multi-Linking:**
  * `[[Wiki-Links]]` autocomplete across Notes, Tasks, Projects, and Habits.
  * Clicking a Task pill inside a Note jumps to Task OS; clicking any of multiple Linked Notes inside a Task/Habit jumps to Notes OS (or opens side-by-side in Desktop Split-View).
  * **Backlinks Panel** + **Outline/TOC Panel** + **Revision History** (last 10 local snapshots per note).
* **Unified Knowledge Graph:** Custom HTML5 Canvas force-directed graph (0 heavy graph libraries) with entity-type filters (Notes, Tasks, Projects, Habits, Tags), click-to-preview, double-click-to-open, plus a **1-hop/2-hop Local Graph** side widget.
* **Media Attachment Policy:**
  * Desktop & Android: User-selectable **Compressed (WebP, ~500 KB cap)** OR **Uncompressed (Original)**, stored in a dedicated encrypted media blob store (with Auto-Backup toggle: *Include Media* vs *Text-Only*).
  * **Web Browser:** Automatically enforces **Compressed** mode with a clear notice banner advising native Desktop/Android installation for uncompressed attachments.

### Module 6: Review OS (Closed-Loop Productivity)
* **Optional Morning Startup (60s):** Lock Top 3 Most Important Tasks (MITs) + optional Energy check-in.
* **2-Minute Daily Shutdown (4-Step Wizard):**
  1. Auto-Recap (Completed Tasks, Completed/Pending Habits, Net Focus & Pause summary)
  2. Incomplete Task Triage (1-tap per task: Tomorrow / Backlog / Drop) + last-chance Habit check-in
  3. Micro-Reflection (1–2 line summary, Day Rating `1–5`, optional Mood/Energy)
  4. Auto-Write/Append to `Notes OS/Daily Notes/YYYY-MM-DD.md` + Lock Tomorrow's Top 3
* **Weekly Review (5–7m):** Configurable week start (Monday default / Sunday option), Focus vs Last Week delta, Estimation Accuracy %, Top 3 Projects, Peak Focus Window, Habit Consistency summary, and **Stale Task Detector** (tasks untouched `14+` days → 1-click Break into Subtasks / Reschedule / Drop). Auto-saves to `Notes OS/Reviews/Weekly/YYYY-WXX.md`.
* **Monthly Review:** MoM deltas, 30-day Focus & Habit heatmaps, Goal completion, Top Wins & Lessons. Auto-saves to `Notes OS/Reviews/Monthly/YYYY-MM.md`.
* **Review Nudge Notifications:** Customizable daily/weekly native reminder times.

### Module 7: Zero-Fatigue LifeLog OS (Optional Module)
* **Passive Auto-Timeline:** Automatically stitches Completed Tasks, Focus Sessions, Completed Habits, Calendar Events, and Daily Note snippets chronologically — zero manual typing required.
* **All Active Micro-Logs Toggleable in Settings:**
  * Sleep & Wake Time (1-tap "Woke up" / "Sleeping" or quick slider)
  * Mood & Energy Check-ins (`1–5` scale, optional multiple daily check-ins)
  * Quick 1-Line Timeline Event
  * Daily Habits integration
  * Manual Context/Location tag (`Home`, `Desk`, `Travel` — **ZERO GPS tracking ever**)
* **Privacy Shield:** 1-tap global Blur/Mask toggle hiding sensitive LifeLog entries, personal notes, and stats from shoulder-surfers.

### Module 8: Reports & Insights OS (Offline Analytics Engine)
* **Exact Focus & Interruption Math:** Net Focus Time, Session Count (completed vs aborted), Avg Focus Length, Longest Deep Flow, Total & Avg Planned Break Time, Pause Count, Avg Pause Duration, Pause-to-Focus Ratio %, Pause Limit Breaches, and Distraction Reason breakdown.
* **Estimate vs Actual Intelligence:** Task, Subtask, Project, and Tag comparison charts + Personal Estimation Accuracy % & Optimism Bias Factor (strictly excludes unestimated tasks from accuracy percentage).
* **Offline Rule-Based Insights (Gated by `>= 7` Sessions Baseline):**
  * **24-Hour × 7-Day Productivity Heatmap** (weighted by net focus + low pause ratio)
  * **Project/Tag × Time-of-Day Peak Matrix**
  * **Habit × Focus × Sleep/Energy Correlations** (e.g., focus lift % on days a specific habit or 7h+ sleep is achieved)
  * **Task Completion Velocity (Created vs Completed)** & **Calendar Schedule Adherence %**
* **Controls & Exports:** Timeframe selector (`Today`, `Week`, `Month`, `30d`, `90d`, `Custom`) + previous-period delta badges; Pin favourite KPI cards to Home Launcher; Dual-mode Light/Dark safe PDF (`html-to-image` + `jsPDF`), formula-safe CSV/Excel (`exceljs`), and 1-click Markdown Digest into Notes OS.

---

## 4. Security, Encryption & 7-Day Rolling Backup Architecture

### Master DEK + Dual Wrapper Vault
* Every database record is encrypted with **AES-256-GCM** using a randomly generated 256-bit **DEK (Data Encryption Key)** and unique 96-bit IV per write.
* **Password Mode:** User password derives a KEK via `PBKDF2-SHA256` (`600,000` iterations, random 16-byte salt) to wrap the DEK. Optional 24-word local recovery phrase wraps an independent backup copy of the DEK.
  * Supports Auto-Lock timer (`Immediate | 1m | 5m | 15m | 30m | Never`) + Android hardware-bound `BIOMETRIC_STRONG` (`BiometricPrompt.CryptoObject`).
* **Password-Skip Mode:** DEK is stored securely in Desktop OS Keyring (`libsecret` / Windows Credential Manager / macOS Keychain) or `AndroidKeyStore`. App launches directly with no lock screen while disk data remains AES-256 encrypted.
* **Instant Upgrade/Downgrade:** Adding, changing, or removing a vault password only re-wraps the 32-byte DEK — zero full-database re-encryption needed.

### 7-Day Rolling Auto-Backup
* **Deterministic Filename:** `LifeLog-AutoBackup-YYYY-MM-DD.<ext>` (local calendar date).
* **Same-Day In-Place Rewrite:** Multiple edits on the same day overwrite that date's file cleanly (zero `(1)`, `(2)` duplicates).
* **State Signature Deduplication (`stateSig`):** Record count + latest `updatedAt` hash; flushes skip disk I/O if nothing changed since last write.
* **Clamped Retention:** Default `7` days (`MIN = 5`, `MAX = 30`). Day `N+1` automatically prunes the oldest auto-backup file.
* **Payload Mode:**
  * Vault Password ON → AES-256 encrypted `.lifelog`
  * Vault Password Skipped → Versioned plaintext `.json` (so restore works on any new device without needing the old OS keyring) + optional Settings toggle to set a dedicated **Backup-Only Password**.
* **Platform Writers:**
  * Desktop (Tauri Rust): Atomic write to user folder (default `~/Documents/LifeLog-Backups/`) + safe env-stripped `xdg-open` "Open Folder" button + graceful `onCloseRequested` 2,000ms raced flush.
  * Android (Capacitor 8): `MediaStore.Downloads` (`Downloads/LifeLogOS/`) using `IS_PENDING = 1` → `openOutputStream(uri, "wt")` → `IS_PENDING = 0` + prune oldest (zero storage permissions!).
  * Web Browser: Strict anti-spam guard — NEVER triggers automatic browser downloads on close/blur/lock.
* **Cross-Device Restore:** Supports **Full Replace** (after creating a pre-restore safety snapshot) AND **Smart Merge** (deterministic `updatedAt` conflict resolution across Linux, Windows, macOS, and Android).

---

## 5. Offline Transparency, Update & Developer Notice System
* **Strict CSP Network Boundary:** All runtime network access is disabled EXCEPT the optional **Update & Notice Service**:
  * Releases API: `https://api.github.com/repos/krrish1411/Lifelog/releases/latest`
  * Notice Primary: `https://krrish1411.github.io/Lifelog/notice.json`
  * Notice Fallback: `https://raw.githubusercontent.com/krrish1411/Lifelog/main/public/notice.json`
* **12-Hour Sync Cooldown:** Runs non-blocking 4 seconds after startup if `>= 12 hours` elapsed since last check; manual **"Check Now"** button bypasses cooldown.
* **User Toggle & `*` Disclosure:** Settings → About & Updates includes an **"Auto-check Updates & Notices"** toggle and explicit `*` badge stating network is used solely for GitHub release/notice checks with zero telemetry.
* **OS-Aware Update Modal:** Uses Tauri's `get_host_platform_info()` (`/etc/os-release`) to show exact 1-line commands for Arch (`pacman -U`), Fedora (`dnf install`), Debian/Ubuntu (`curl + apt install`), plus direct installers for Windows, macOS, and Android.
* **Version-Keyed Notice Popup:** Dismissed `notice.id` values persist in local settings so notices never nag repeatedly.

---

## 6. Target Repository Directory Structure

```text
Lifelog/
├── AGENTS.md
├── MASTER_BLUEPRINT.md
├── DESIGN.md
├── QA_GATES.md
├── docs/
│   ├── NON_CODER_MASTER_GUIDE.md
│   ├── CONVERSATION_SUMMARY.md
│   └── specs/
│       ├── DATA_SCHEMA.md
│       ├── EVENT_BUS_AND_SYNC.md
│       ├── FEATURE_FLAGS.md
│       └── PLATFORM_BRIDGE.md
├── memory/
│   ├── PROJECT_MAP.md
│   ├── STATE.md
│   ├── DECISIONS.md
│   ├── DO_NOT_BREAK.md
│   └── CHANGELOG.md
├── PHASES/
│   ├── 00_HOW_TO_RUN_PHASES.md
│   └── PHASE_01.md ... PHASE_10.md
├── public/
│   ├── notice.json
│   └── version.json
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/                # fonts.css (Latin WOFF2), tokens.css, motion.css
│   ├── core/
│   │   ├── crypto/            # AES-256-GCM, DEK wrapper, PBKDF2, 24-word recovery
│   │   ├── db/                # Encrypted IndexedDB, migrations, snapshot/merge
│   │   ├── events/            # Typed Cross-OS Event Bus
│   │   ├── config/            # featureFlags.ts, shortcuts.ts, constants.ts
│   │   ├── backup/            # 7-day rolling staging, stateSig, restore engine
│   │   ├── search/            # In-memory unlocked full-text + NLP quick capture
│   │   ├── graph/             # Unified Knowledge Graph index builder
│   │   ├── analytics/         # Pure math: focus, pause, bias, correlations
│   │   ├── notifications/     # 14-day rolling scheduler
│   │   ├── updates/           # 12h cooldown GitHub release + notice.json service
│   │   └── demo/              # Strictly lazy-loaded Sample Workspace generator
│   ├── platform/              # PlatformBridge + tauriAdapter / capacitorAdapter / webAdapter
│   ├── stores/                # Decoupled Zustand slices (1 store per domain)
│   ├── ui/
│   │   ├── shells/            # LauncherGridShell, SidebarStudioShell, CompactMobileShell
│   │   ├── themes/            # CleanMinimal, LiquidGlass, WarmPaper, HighContrast, AmoledBlack
│   │   ├── accents/           # Accent presets + WCAG AA/AAA hex calculator
│   │   └── typography/        # Inter/JetBrains presets, density, custom font loader
│   ├── components/            # Shared primitives, custom SVG charts, modals, command palette
│   └── modules/               # 9 React.lazy OS directories (launcher, tasks, habits, focus,
│                              # calendar, notes, review, lifelog, reports, settings)
├── src-tauri/                 # Tauri v2 Rust desktop project (built in CI)
├── android/                   # Capacitor 8 Android project (built in CI)
└── .github/workflows/         # ci.yml, pages.yml, release.yml, cleanup-runs.yml
```

---

## 7. 10-Phase Build Roadmap (Helium Execution Sequence)

| Phase | Scope | Primary Deliverables |
|---|---|---|
| **Phase 01** | Core Shell, Vault & Visual Engine | Vite+TS+Tailwind setup, `PlatformBridge`, IndexedDB + AES-256 DEK/Keyring, Onboarding Wizard, 3 Shells + 5 Themes (Clean Minimal default + iOS Liquid Glass) + Accent/Font Engine, Feature Flags |
| **Phase 02** | Task OS | Projects/Areas, First-Class Subtasks (2-level + Micro-Step toggle), Statuses, Recurrence, Dependencies, All 6 Views, NLP Quick Capture, Safe 2-Option Project Delete Popup |
| **Phase 03** | Habit OS | 4 Habit Types, Scheduling, Mini-Target, Routines, Streak Freeze/Vacation, Loop Strength Score, Today Habit Strip, Habit↔Focus hooks |
| **Phase 04** | Focus OS | Pomodoro/Countdown/Flow, Pause vs Break Engine + Distraction Chips, AFK Idle Guard, Web Audio Ambient Synth, Dynamic Island Mini-Timer Pill, Zen Mode |
| **Phase 05** | Calendar OS & Reminders | Day/3-Day/Week/Month/Agenda, Bi-Directional Task Sync, Planned vs Actual Overlay, Pure Events, 14-Day Rolling Notification Scheduler, `.ics` Import/Export |
| **Phase 06** | Notes OS & Knowledge Graph | Hybrid Markdown + `/` Slash Commands + Live Preview, Zero-Ghost Draft Auto-Save, Auto-Folders, Templates, Compressed/Uncompressed Media (+ Browser Warning), Revision History, Bidirectional `[[Wiki-Links]]` & Unified Canvas Graph |
| **Phase 07** | Review OS & LifeLog OS | Morning MIT, 4-Step Daily Shutdown → Daily Note Writer, Weekly/Monthly Reviews + Stale Task Detector, Passive LifeLog Timeline, Toggleable Micro-Logs, Privacy Blur Shield |
| **Phase 08** | Reports & Insights OS | Custom Responsive SVG Charts, Focus/Pause/Break Math, Estimate vs Actual Bias, 24h Heatmap, Habit×Focus×Sleep Correlations, PDF/CSV/Excel/Markdown Exports, Pin KPIs |
| **Phase 09** | Backup, Shortcuts, Demo & Updates | 7-Day Rolling Auto-Backup + Same-Day Rewrite, Encrypted/Plaintext/ZIP Export, Full Replace & Smart Merge Restore, Custom Shortcuts Mapper, Lazy Sample Workspace, 12h Notice & Update Popup |
| **Phase 10** | Native Packaging, CI/CD & QA | Tauri v2 Rust backend + Arch/Deb/RPM/AppImage/Win/Mac builds, Capacitor 8 Android native plugins + R8 + IME Edge-to-Edge, GitHub Pages 2-job deploy, Serialized Releases, 10-Gate Pre-Release QA |
