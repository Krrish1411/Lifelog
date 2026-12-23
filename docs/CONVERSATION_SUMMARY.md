# LifeLog OS — Complete Planning & Decision Log

> **Date:** December 23, 2026
> **Repository:** `krrish1411/Lifelog` (Fresh Repo)
> **App Name:** LifeLog OS (`lifelog-os`)
> **Architecture Lead:** Neon | **Execution Engine:** Helium (AI Studio / Antigravity) | **Founder & QA:** Krrish

Yeh file hamari poori planning conversation ka **100% lossless record** hai. Agar kabhi 2 mahine baad ya kisi naye AI chat me ye yaad karna ho ki *"humne yeh feature aise kyun decide kiya tha?"*, toh is file me har faisla aur uska reason locked hai.

---

## 1. Strategic & Tech Stack Decisions
* **Non-Coder Execution Model:** Master Blueprint + Atomic Phase Files (`PHASE_01.md` to `PHASE_10.md`) + `AGENTS.md` + `memory/` folder taaki Helium (smaller model) zero guesswork ke saath phase-by-phase build kare.
* **No Electron:** RAM bloat ki wajah se Electron rejected.
* **Hybrid Native Architecture:**
  * **Shared Frontend Core:** React + TypeScript + Vite + Tailwind CSS + Zustand (decoupled slices — monolithic React Context strictly banned).
  * **Desktop (Linux, Windows, macOS):** **Tauri v2 (Rust)** — tiny ~5–6 MB native Linux builds (Arch `.pkg.tar.zst` repacked in CI, `.deb`, `.rpm`, and `_FALLBACK_ONLY.AppImage`), Windows `.exe`/`.msi`, macOS `.dmg` (non-blocking unsigned CI runner).
  * **Android:** **Capacitor 8** — battle-tested `AndroidKeyStore` (`BIOMETRIC_STRONG`), `MediaStore.Downloads` in-place backup rewrite, Android 15/16 Edge-to-Edge IME fix, R8 keep rules, Android 8+ Notification Channels.
  * **Web Preview / PWA:** GitHub Pages 2-job deploy + strict anti-auto-download guard.
  * **Bridge Pattern:** Unified `PlatformBridge` interface with runtime guards (`'__TAURI_INTERNALS__' in window` / `Capacitor.isNativePlatform()`).
* **Local 8 GB RAM Host Guardrail:** Local PC par sirf `tsc`, `eslint`, `vitest`, aur `vite build` chalega; saare Rust/Cargo aur Android Gradle builds **GitHub Actions** par offload honge.

---

## 2. Locked Product Decisions (Section-by-Section)

### Section 1: OS Shell, Launcher & Navigation
* **App Name:** `LifeLog OS`.
* **Home Screen:** Switchable **OS Launcher Grid (with live widgets)** + **Sidebar Studio** + **Compact Mobile Dock** (default boot screen user-selectable).
* **Live Mini-Timer Pill:** Har screen par visible jab Focus Timer active ho (Dynamic Island morph style).
* **Desktop Split-View:** Pro Mode me 2 OS modules side-by-side kholne ka support.
* **Global Command Palette (`Ctrl+K`) + Natural Language Quick Capture:** Offline parser (`"Revise GST tomorrow 5pm 45m #ca !p1"`).
* **Keyboard Shortcuts:** Fixed clean defaults + Cheat Sheet + **Full User Customization** (Click-to-record mapper with conflict detection & reset).
* **Android Launcher Shortcuts:** Quick Add Task, Start Focus, Daily Note (routed through auth lock gate).
* **Onboarding (60-Second Wizard):** Step 1 Essentials/Pro → Step 2 Vault Password or OS Keyring Skip → Step 3 Live 5-Theme + Accent Picker (Default selected: **Clean Minimal**) → Optional 1-click **"Load Sample Workspace"**.

### Section 2: Anti-Fatigue & Universal User Control
* **Essentials Mode (Default):** Sirf 4 core modules (Today Tasks, Simple Focus, Quick Notes, 2-min Daily Review).
* **Pro Mode:** Sabhi 9 OS modules + advanced analytics + multi-engine UI.
* **Granular Control Center (Founder's Explicit Rule):** Jahan bhi koi extra feature user ko overwhelm kar sakta hai (e.g., Micro-steps, Dependencies, Knowledge Graph, Energy Tags, WIP Guard, Distraction Chips, Post-Session Rating, AFK Idle check, Habit Today-Strip, LifeLog micro-loggers), wahan **Settings → Feature Controls** me individual ON/OFF toggle milega. Toggle OFF karne par sirf UI clean hoga — data kabhi delete nahi hoga.
* **Zero-Friction Quick Add:** Sirf Task Title mandatory; baaki sab optional.

### Section 3: Core Data Engine & Interconnectivity
* **Prefixed UUIDs:** `tsk_`, `prj_`, `hab_`, `foc_`, `cal_`, `not_`, `rev_`, `log_`, `lnk_`, `tag_`.
* **30-Day Soft Delete Trash Bin + Global Undo Stack (`Ctrl+Z`).**
* **Project Delete Rule (Custom Founder Spec):**
  * Project delete karne par **2-Option Modal** aayega:
    1. *Delete Project & Move Tasks to Inbox* (Safe Default)
    2. *Delete Project & Move All Tasks to Trash*
  * Purane Focus Sessions / Reports me `Deleted_<ProjectName>` aur `Deleted_<TaskTitle>` snapshot preserve rahega taaki reports kabhi corrupt na hon aur user ko samajh aaye wo kaunsa deleted project tha.
* **Unified Global Tags + Cross-OS Full-Text Search.**
* **Multi-Note & Bidirectional Linking:**
  * Ek Task ya Habit se **multiple Notes** link ho sakti hain, aur ek Note se **multiple Tasks/Habits/Notes** link ho sakte hain.
  * Note ke andar Task pill click karo → direct Task OS me jump; Task detail me Linked Notes click karo → direct Notes OS (ya desktop Split-View) me jump.
* **Unified Knowledge Graph:** HTML5 Canvas force-directed Global Graph + 1-hop/2-hop Local Graph (Notes, Projects, Tasks, Habits, Tags — filterable by entity type).
* **Schema Versioning & Auto-Migrator** mandatory from Day 1.

### Section 4: Task OS
* **First-Class Subtasks:** Har subtask ki apni khud ki UUID, Focus Timer linking, Estimate, Due Date aur Schedule support.
* **Nesting Depth:** 2 levels max (`Task → Subtask → Micro-step`), with a **User Toggle to turn Micro-steps OFF** (limiting to 1 level cleanly).
* **Parent Rollup:** Auto-sum subtask estimates (manual override allowed) + configurable parent/subtask auto-complete prompts.
* **Task Statuses (Strictly NO `Today` status!):**
  * Statuses: `inbox | todo | in_progress | waiting | done | cancelled`
  * Dynamic Views: `Inbox`, `Today` (auto-aggregates due today + scheduled today + pinned "Do Today" + `in_progress`), `Upcoming`, `Projects` (with optional Area grouping), `Kanban Board`, `Eisenhower Matrix`.
* **Recurrence:** Fixed schedule + Completion-based; missed recurring tasks never spawn ugly duplicate stacks (missed logged in history).
* **Dependencies (`blockedBy[]`), Overdue Rollover, Energy/Context Tags:** Supported & toggleable via Feature Controls.

### Section 5: Habit OS (Added as Full First-Class OS Module)
* **4 Habit Types:** Binary (Yes/No), Numeric/Countable (`+1` stepper + progress bar), Duration/Timer-Linked (1-click opens Focus OS timer & auto-completes habit on finish), Negative/Quit Habits (clean-day tracking + shame-free relapse log).
* **Scheduling:** Daily, Specific Weekdays, X times/week, Every N days.
* **Anti-Fatigue Psychology:** Optional **Mini-Target** (partial credit preserves streak), Time-of-Day Routines (*Morning / Afternoon / Evening / Anytime*), Individual **Rest/Skip Day**, Global **Vacation/Sick Freeze Mode**, and **Loop-Style Rolling Strength Score (0–100%)** alongside raw streaks.
* **Cross-OS Hooks:** Collapsible **Today's Habits strip** in Task OS Today view (toggleable), optional Calendar overlay, Daily Note auto-summary, Daily/Weekly/Monthly Review inclusion, and **Habit × Focus × Mood/Sleep Correlations** in Reports OS.

### Section 6: Focus OS
* **3 Modes:** Pomodoro (custom work/short/long/cycles), Countdown (with overtime-to-Flow prompt), Flow Stopwatch (worked-time proportional break suggestion).
* **Strict Pause vs Break Separation:**
  * `pauseEvents[]` (unplanned interruptions + 1-tap optional Distraction Tags + configurable Pause Limit Threshold e.g. 10m alert).
  * `breakEvents[]` (planned recovery).
* **Wall-Clock Timestamp Recovery:** Crash/background proof (`startedAt` based).
* **Aborted Session Guard (< 2 min discard prompt), Manual Focus Log/Trim, Free-Focus (unlinked), Desktop AFK Idle Detection, Offline Web Audio Ambient Synth (Rain, Brown/Pink Noise, Tick), Zen Fullscreen & Tauri Always-on-Top Mini Pill.**

### Section 7: Calendar OS & Reminders
* **Views:** Day Time-Block, 3-Day (mobile), Week, Month, Agenda.
* **Bi-Directional Task Sync + Unscheduled Task Drawer + 15-min Snap (5-min override).**
* **Planned vs Actual Focus Overlay** side-by-side on Day/Week views.
* **Pure Calendar Events** (non-checkable) supported.
* **Unlimited Reminders per Task/Event/Habit:** Stored unbounded in DB; native OS scheduling uses a **14-Day Rolling Notification Window** to stay safely under Android's 500-alarm OS cap. Native action buttons: *Complete / Snooze 15m / Start Focus*.
* **`.ics` Import & Export** (100% offline).

### Section 8: Notes OS
* **Dual Export/Import:** Internal storage is encrypted IndexedDB (AES-256), with BOTH **Encrypted Vault Export/Import** AND **Unencrypted Clean Markdown (`.md` ZIP) Export/Import**.
* **Hybrid Editor:** Pure Markdown storage + `/` Slash Commands + Live Preview + Raw Toggle + Callouts + Tables + Code Blocks + Optional LaTeX.
* **Zero Ghost Files (Explicit Founder Spec):** New notes and Daily Notes stay in RAM draft buffer until the user types real content (or submits Daily Review). Once content exists, **debounced auto-save (800ms)** persists seamlessly.
* **Auto-Folders & Templates:** `Daily Notes/`, `Reviews/Weekly/`, `Reviews/Monthly/`, `Templates/` with dynamic variables (`{{date}}`, `{{completed_tasks}}`, etc.).
* **Media Handling (Explicit Founder Spec):**
  * Desktop & Android: User chooses **Compressed (WebP)** OR **Uncompressed (Original)** per settings/import.
  * **Web Browser:** **Always Compressed** automatically with a clear info banner/warning: *"Browser storage limits require compressed media. Download the native Desktop/Android app for uncompressed media."*
* **Revision History (last 5–10 local snapshots), Word Count, Reading Time, Zen Writing Mode.**

### Section 9: Review OS & Optional LifeLog OS
* **Morning Startup (optional 60s MIT lock) + 4-Step Daily Shutdown (<2m, auto-writes to Daily Note) + Weekly Review (Stale Task Detector + Accuracy Insights) + Monthly Review (MoM Delta + Heatmap).**
* **LifeLog Passive Timeline:** Auto-assembled from Tasks, Focus, Habits, Calendar, Daily Notes.
* **All Active Micro-Loggers Included as Optional Toggles:** Sleep/Wake, Mood/Energy, Quick Timeline Event, Habits link, Manual Context/Location tag (**Zero GPS ever**).
* **Review Nudge Notifications + 1-Tap Privacy Blur Shield.**

### Section 10: Reports & Insights OS
* **Custom Zero-Dependency Responsive SVG Charts** (`ResizeObserver` + true pixel `viewBox`, never `preserveAspectRatio="none"`).
* **Deep Metrics:** Net Focus, Session Count, Avg Focus, Avg Break, Pause Count, Avg Pause, Pause-to-Focus %, Pause Limit Breaches, Distraction Breakdown, Estimate vs Actual + Personal Bias Factor (excluding unestimated tasks), 24h Productivity Heatmap, Project×Hour Matrix, Habit×Focus×Sleep Correlations (gated by minimum 7-session baseline).
* **Exports:** Dual-mode Light/Dark safe PDF (`html-to-image` + `jsPDF`), CSV/Excel (`exceljs` with formula-injection sanitization), Markdown Digest to Notes OS, plus **Pin KPI Cards to Home Launcher**.

### Section 11: UI Customization, Motion & Performance
* **4 Modular UI Folders:** `src/ui/shells/`, `src/ui/themes/`, `src/ui/accents/`, `src/ui/typography/`.
* **5 Visual Themes:** `Clean Minimal` (first-boot default), `iOS Liquid Glass` (static chrome blur only — zero blur on scrolling lists!), `Warm Paper`, `High Contrast`, `AMOLED True Black`.
* **Authored Motion System:** Fast exits (25–30% quicker), `cubic-bezier(0.23, 1, 0.32, 1)`, 2D Sliding Pill, Tactile Press, Toggle Squash, Hold-to-Confirm deletes, Rolling Odometer `tabular-nums`, 0ms on high-frequency typing/lists, `prefers-reduced-motion`, and Fluid/Snappy/Zero Motion selector.
* **Strict 360px Mobile Ergonomics + Latin-trimmed local Inter/JetBrains Mono (`.woff2` only) + True `React.lazy()` per module + Virtualized lists for 10,000+ records.**

### Section 12: Security, Backup, Notice/Update & CI/CD
* **Master DEK + Dual Wrapper:** Password (`PBKDF2 600k`) OR Password-Skip (`keyring` / `AndroidKeyStore`), upgradeable/downgradeable anytime without re-encrypting DB. Optional 24-word local recovery key.
* **7-Day Rolling Auto-Backup:** Same-day in-place rewrite (`stateSig` dedup), `5–30` day clamp (default 7), Desktop/Android native writers, strict Web anti-download guard.
* **Smart Merge + Full Replace Restore.**
* **12-Hour Notice & Update Engine:** Checks `api.github.com/repos/krrish1411/Lifelog/releases/latest` + `https://krrish1411.github.io/Lifelog/notice.json` (with raw GitHub fallback), OS-aware 1-line install/upgrade commands, dismissible version-keyed notices, startup ON/OFF toggle + `*` offline transparency note.
* **Lazy Sample Workspace:** 1-click Load/Clear realistic demo data (strictly lazy-loaded chunk).
* **All Platforms in CI/CD:** Linux (Arch `.pkg.tar.zst`, `.deb`, `.rpm`, `_FALLBACK_ONLY.AppImage`), Windows (`.exe`, `.msi`), macOS (`.dmg`), Android Signed Release `.apk`, Web PWA (GitHub Pages 2-job deploy).
