# LifeLog — Final P0 Fixes & Complete Stitch UI Redraft Master Prompt (78/100 → 100/100)

> **Target Repo:** `krrish1411/Lifelog` (Audited at commit **`19cd7804`** — current score **78 / 100**, up from **43 → 72 → 78**)
> **Why This Prompt Exists:** Commit `19cd7804` fixed instant sidebar navigation, Dev Notice, Auto-Contrast, and `boot-guard.js`, **but left 3 critical gaps:**
> 1. `15,711` stale `node_modules/` files are STILL tracked in Git (breaking `typecheck`, `test`, and `build`).
> 2. `electron/lanSync.cjs` is **0 bytes (empty)** and `electron/main.cjs` + `electron/preload.cjs` have **0 LAN Sync IPC handlers**.
> 3. **7 out of 10 views** (`Dashboard`, `Focus`, `Habits`, `DayLog`, `Reports`, `Review`, `TaskDialog`) were **NOT redrafted** to the Stitch UI, `DEFAULT_SETTINGS.layout` is still `"glass"`, and `14` `backdrop-blur` + `5` legacy glass/gradient classes remain.
>
> **STRICT WORKER RULE:** Execute **EVERY** ticket `F-01` → `F-15` sequentially. Do **NOT** stop after CSS tokens. Every view file listed below **MUST** have its JSX layout redrafted to the exact Stitch specification. Do **NOT** touch Tauri. Do **NOT** run local Gradle or `electron-builder`.

---

## 0. Mandatory Anti-Slop & Zero-CDN Rules

1. **ZERO External CDNs:** Never import `cdn.tailwindcss.com`, `fonts.googleapis.com`, or `Material Symbols`. Use ONLY local Tailwind v4, `@fontsource/inter`, `@fontsource/jetbrains-mono`, and `lucide-react` (`strokeWidth={1.75}`).
2. **ZERO Frosted Glass / Gradients:** Delete ALL `backdrop-blur`, `backdrop-filter`, `glass-clear`, `glass-card`, and `bg-gradient-to-*` classes across `src/`. Every surface is **solid matte tonal layering + `1px solid var(--line)` hairline border**.
3. **Exact Stitch Tokens (Obsidian Matte Dark / Warm Alabaster Light):**
   - **Dark:** `--bg: #090A0E`, `--sidebar: #11131A`, `--panel: #171A23`, `--panel2: #1F2430`, `--line: #252A38`, `--text: #F3F4F8`, `--mut: #8E95A8`
   - **Light:** `--bg: #F7F6F3`, `--sidebar: #EFECE6`, `--panel: #FFFFFF`, `--panel2: #F0EEE9`, `--line: #E5E2DA`, `--text: #14161D`, `--mut: #6B7280`
   - **Accents:** Ember `--accent: #FF4D3D`, Emerald `--ok: #10B981`, Amber `--warn: #F59E0B`, Cobalt `--info: #3B82F6`.
   - **Radii:** `6px` inputs/checkboxes (`rounded-[6px]`), `8px` cards/buttons/blocks (`rounded-[8px]`), `12px` modals/containers (`rounded-[12px]`).
   - **Typography:** Headings `Inter` (`tracking-[-0.02em]`, sentence case, zero emoji chrome). All numbers, timers, dates, streaks, and KPIs MUST use `font-mono tabular-nums` (`JetBrains Mono`).

---

## 1. PART 1 — Three Remaining P0 Backend, Hygiene & Shell Fixes

### F-01 [P0] Remove 15,711 Tracked `node_modules/` Files & Lock Green Build + All 8 Tests
- **Exact Commands:**
  ```bash
  git rm -r --cached node_modules
  rm -rf node_modules && npm install
  npm run typecheck
  npm test
  npm run build
  ```
- **Acceptance Check:** `git ls-files node_modules | wc -l` = **`0`**. All 8 Vitest suites (`autoContrast`, `calendarGeometry`, `calendarSync`, `cascadeDelete`, `habitStreaks`, `noticeService`, `recurringTasks`, `syncCrypto`) PASS. `typecheck` and `build` exit **`0`**.

### F-02 [P0] Implement Real Same-WiFi LAN Sync Server (`electron/lanSync.cjs`) & IPC Wiring
- **Where:** `electron/lanSync.cjs` (currently **0 bytes!**), `electron/main.cjs`, `electron/preload.cjs`, `src/types.ts`.
- **Exact Steps:**
  1. Write `electron/lanSync.cjs` using Node built-ins (`http`, `os`, `crypto` — 0 new npm packages):
     - `startLanSync()`: creates HTTP server bound to `0.0.0.0:0`, detects primary LAN IPv4 address (`os.networkInterfaces()`), generates 128-bit CSPRNG `token` + `roomId`, starts 30-min idle auto-shutdown timer, and stores an in-memory encrypted mailbox (`outgoingQueue[]`, `incomingQueue[]`).
     - HTTP Routes:
       - `POST /pair`: validates `token`, stores peer's public key, returns host public key + `roomId` (`401` on bad token).
       - `POST /push`: validates `Authorization: Bearer <token>`, stores encrypted `AES-256-GCM` payload into `incomingQueue`.
       - `GET /pull`: validates `Authorization: Bearer <token>`, returns & clears `outgoingQueue`.
     - Exports `{ startLanSync, stopLanSync, getLanSyncStatus, pushLanDelta, pullLanIncoming }`.
  2. Wire 5 IPC handlers in `electron/main.cjs`: `lanSync:start`, `lanSync:stop`, `lanSync:status`, `lanSync:pushDelta`, `lanSync:pullIncoming`, and call `stopLanSync()` on `app.on("before-quit")`.
  3. Expose `lanSyncStart`, `lanSyncStop`, `lanSyncStatus`, `lanSyncPushDelta`, `lanSyncPullIncoming` in `electron/preload.cjs` matching the exact method names already called by `src/views/settings/SyncTab.tsx`!
- **Acceptance Check:** `wc -c electron/lanSync.cjs` > `2500` bytes; `grep -c "lanSync" electron/main.cjs electron/preload.cjs` > `0` in both files; `npm run typecheck` exits `0`.

### F-03 [P0] Delete Legacy `"glass"` / Multi-Layout Chrome & Strip All 14 `backdrop-blur` + 5 Glass/Gradient Hits
- **Where:** `src/types.ts:336`, `src/components/Shell.tsx`, `src/components/shell/{Sidebar,TopBar,ShellChrome,ShellOverlays}.tsx`, `src/components/ui.tsx`, `src/index.css`.
- **Exact Steps:**
  1. Unify LifeLog into **ONE clean flagship layout** (Fixed `224px` collapsible Desktop Sidebar + Fluid Workspace on desktop; sleek solid matte Bottom Dock on mobile — matching Stitch Screens 1, 2, 17, 18).
  2. Remove the `"glass"` default (`DEFAULT_SETTINGS.layout = "planify"` or `"os"`), stop rendering legacy `"zen"` / `"control"` / `"desk"` chrome branches, and keep `Shell.tsx`'s `visitedCore` keep-alive + `startTransition` intact!
  3. Search the entire `src/` folder for `backdrop-blur`, `backdrop-filter`, `glass-clear`, `glass-card`, and `bg-gradient-to` — replace **every single occurrence** with solid matte `bg-[var(--panel)] border border-[var(--line)]` (or `bg-[var(--sidebar)]`).
- **Acceptance Check:** `grep -rnE "backdrop-blur|backdrop-filter|glass-clear|glass-card|bg-gradient-to" src/` returns **`0` hits**.

---

## 2. PART 2 — Complete View-by-View Stitch UI Redraft (Replace Old UI Completely!)

> **Every view below MUST be rebuilt to match the Stitch Obsidian Matte / Warm Alabaster visual hierarchy while preserving 100% of existing state hooks, keyboard shortcuts, and interconnectivity.**

### F-04 [P0] Redraft Desktop Sidebar (`Sidebar.tsx`) & Mobile Bottom Dock (`MobileBottomNav.tsx`)
- **Stitch Reference:** Screens `1, 2, 17, 18`.
- **Exact Desktop Spec (`224px` expanded / `64px` collapsed, `bg-[var(--sidebar)] border-r border-[var(--line)]`):**
  - Top Brand Row: Clean geometric 24px LifeLog SVG mark + `"LifeLog"` (`font-semibold text-[14px] tracking-[-0.02em]`) + subtle emerald dot + `"Local · AES-256"` (`text-[11px] font-mono text-[var(--ok)]`).
  - Quick Jump Trigger: Full-width `h-8 rounded-[6px] bg-[var(--panel)] border border-[var(--line)] px-2.5 flex items-center justify-between text-[12px] text-[var(--mut)]` showing `"Search or jump…"` + `<kbd className="font-mono text-[10px]">⌘K</kbd>`.
  - Two clean sections (NO decorative emojis — Lucide 16px icons only):
    - `Core`: Dashboard, Tasks, Calendar, Focus
    - `System`: Notes, Habits, DayLog, Reports, Review
  - Active item: `bg-[var(--panel2)] text-[var(--text)] border border-[var(--line)]` with a crisp `3px` Cobalt (`#3B82F6`) or Ember (`#FF4D3D`) left indicator bar (`layoutId="nav-active-bar"`).
  - Bottom Footer: `MiniTimerPill` (only when timer is running) + `Settings` button + 1-click Dark/Light mode toggle button.
- **Exact Mobile Spec (`390×844`):**
  - Fixed bottom bar `bg-[var(--sidebar)] border-t border-[var(--line)] pb-[env(safe-area-inset-bottom)]` with 5 crisp icon+label tabs (`Home`, `Tasks`, `Calendar`, `Focus`, `More`) + thumb-zone Ember `#FF4D3D` `+` circular Quick Capture button (opens `max-h-[90dvh]` rounded-t-[12px] matte bottom sheet for `+ Task / + Note / + Habit`).

### F-05 [P0] Redraft `src/views/Dashboard.tsx` (Currently 0 Lines Changed — Still Old UI!)
- **Stitch Reference:** Screens `1` (Dark), `2` (Light), `17` (Mobile).
- **Exact Layout to Build:**
  1. **Top Header Row:** Sentence-case greeting (`"Good afternoon, {name}"` in `text-[24px] font-semibold tracking-[-0.02em]`) + date subtitle (`text-[13px] text-[var(--mut)]`) on left; 3 crisp mono KPI pills on right (`bg-[var(--panel)] border border-[var(--line)] rounded-[8px] px-3 py-1.5 font-mono tabular-nums text-[12.5px]`): `Focus 2h 40m`, `Tasks 5/8`, `Habits 4/6`.
  2. **"Now / Up Next" Hero Strip:** Full-width `rounded-[10px] bg-[var(--panel)] border border-[var(--line)] border-l-[3px] border-l-[var(--accent)] px-4 py-3.5 flex items-center justify-between gap-4`:
     - Shows current or next scheduled Calendar block (or top priority task), `font-mono` time slot (`14:00 – 15:30`), and a bold Ember button `bg-[var(--accent)] text-[#090A0E] font-semibold rounded-[8px] px-4 py-2` (`"Start focus"`).
  3. **2-Column Asymmetric Bento (`grid-cols-1 lg:grid-cols-12 gap-5`):**
     - **Left (`lg:col-span-7`):** `"Today's tasks"` matte panel (`rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4`): clean task rows with `6px` circular/rounded checkboxes, inline expandable subtask checklists (`2/4` mono progress bar), project color dot, and hover Play (`requestFocus`) / Calendar icons.
     - **Right (`lg:col-span-5 space-y-4`):**
       - **Habits Radar Card:** Horizontal/grid row of 1-tap circular SVG completion rings (`#10B981` stroke) with habit label + streak mono badge.
       - **Quick Check-in Card:** 5 tactile matte energy level buttons (`1–5`) + clean mood pill selector (no emoji wall).
       - **Daily Note Preview Card:** Shows today's Daily Note snippet + `"Open note →"` button.

### F-06 [P0] Redraft `src/views/Tasks.tsx` & `src/components/TaskDialog.tsx`
- **Stitch Reference:** Screens `3` (Dark) & `4` (Light).
- **Exact Layout to Build:**
  1. **3-Zone Desktop Layout (`flex h-full`):**
     - **Sub-Sidebar (`w-[220px] shrink-0 border-r border-[var(--line)] bg-[var(--sidebar)] p-3 hidden md:flex flex-col`):** Smart filters (`Today`, `Upcoming`, `Inbox`, `Completed`) with right-aligned mono counts, `Projects` list (small `8px` color dot + name + count), `Tags` pills.
     - **Main Task Canvas (`flex-1 min-w-0 p-5 overflow-y-auto`):**
       - **NLP Quick-Add Bar:** Clean `rounded-[8px] bg-[var(--panel)] border border-[var(--line)] focus-within:border-[var(--accent)]` input with live parsed preview chips below (due date, time, `#project`, `!priority`).
       - **Task Rows:** Crisp matte cards (`rounded-[8px] bg-[var(--panel)] border border-[var(--line)] hover:bg-[var(--panel2)] px-3.5 py-2.5`): priority-colored tactile checkbox, title, mono metadata row (`dueTime`, `estimateMin`, Calendar block count badge, Linked Note chip, Logged Focus time chip).
       - **Indented Subtask Chain:** Clean `1px solid var(--line)` vertical connector line showing each subtask with checkbox, mono estimate pill (`15m`), inline **Focus ▶** button (`requestFocus(t.id, st.id)`), and **Schedule 📅** button.
     - **Slide-Over Task Inspector (`TaskDialog.tsx`):** Clean matte right drawer on desktop (`w-[380px] border-l border-[var(--line)] bg-[var(--panel)]`) / bottom sheet (`max-h-[90dvh]`) on mobile — zero gradient headers, clean sections for Schedule/Multi-Blocks, Subtasks, Linked Notes, Recurrence, and Encrypted Private Note.

### F-07 [P0] Redraft `src/views/Calendar.tsx` (Keep Pointer-Event Engine 100% Intact!)
- **Stitch Reference:** Screens `5` (Dark), `6` (Light), `18` (Mobile).
- **CRITICAL:** Do **NOT** break or rewrite `calendarGeometry.ts`, `onPointerDown` drag/resize, or `isContinuation` logic! Apply ONLY the clean Stitch visual shell:
  1. **Left Unscheduled Tray (`w-[250px] border-r border-[var(--line)] bg-[var(--sidebar)]`):** Tabs (`Today`, `Overdue`, `All`) + `"Auto-schedule overdue"` compact button + draggable task cards with expandable draggable subtasks.
  2. **Time Grid Header:** Day / 3-Day / Week segmented control + Date stepper + daily **Time-Budget pill** (`Planned 5h 30m · Logged 2h 15m` in `font-mono`).
  3. **24h Grid Styling:** Ultra-crisp `1px solid var(--line)` hour lines, `opacity-40` 30-min lines, `font-mono text-[11px]` left hour gutter, glowing **Ember `#FF4D3D` 2px current-time laser line** with 8px dot.
  4. **Time-Blocks:** Solid matte `rounded-[8px] bg-[var(--panel)] border border-[var(--line)] border-l-[3px]` (left border uses project color), `font-mono text-[11px]` time range, bold title, completion check, subtle top/bottom resize handles; Day-2 overnight continuation uses `border-t-2 border-dashed` + `"Continued from yesterday"` micro-label.

### F-08 [P0] Redraft `src/views/Focus.tsx` (Currently 0 Lines Changed — Still Old UI!)
- **Stitch Reference:** Screens `7` (Dark), `8` (Light), `19` (Mobile).
- **Exact Layout to Build:**
  1. Calm centered container (`max-w-[520px] mx-auto py-8 flex flex-col items-center gap-6`).
  2. Top segmented mode pill (`Pomodoro` | `Countdown` | `Flow`) in `bg-[var(--panel)] border border-[var(--line)] rounded-[8px] p-1` + top-right Popout button.
  3. **Precision SVG Progress Ring (`260px` desktop / `210px` mobile):** `strokeWidth={6}`, track `var(--line)`, active stroke `#FF4D3D` (transitions to `#F59E0B` near completion / overtime), centered `48px` (`32px` mobile) `font-mono tabular-nums font-medium tracking-[-0.03em]` countdown (`24:18` or `+03:12`), active Task title + Subtask badge (`Step 2 of 4`) below.
  4. **Controls Bar:** Primary Ember `Pause / Resume` button (`rounded-[8px] px-6 py-2.5`), `+5m` hairline button, `Stop & Log` button, and compact Ambient Soundscape pill (`Rain / Lo-Fi / Brown Noise`).
  5. **Live Subtask Strip + Post-Session Reflection:** Clean matte card below ring allowing 1-tap subtask checkoff mid-session, plus a clean 1-line `"What did you finish?"` reflection input saved to `session.note`.

### F-09 [P0] Redraft `src/views/Notes.tsx` (Obsidian-Grade Editorial Workspace)
- **Stitch Reference:** Screens `9` (Dark Split), `10` (Light Write), `20` (Mobile).
- **Exact Layout to Build:**
  1. **Left Explorer (`w-[240px] border-r border-[var(--line)] bg-[var(--sidebar)]`):** Search input, `+ Folder` / `+ Note` hairline icon buttons, Pinned section, collapsible folder tree with mono counts, and `#tag` filter chips.
  2. **Top Utility Bar (`h-11 border-b border-[var(--line)] px-4 flex items-center justify-between`):** Folder breadcrumb, `Write | Split | Read` segmented control, emerald `AES-256 Saved` badge (`font-mono text-[11px] text-[var(--ok)]`), Pin, Export `.md`, Fullscreen toggle.
  3. **Daily Note Auto-Chain Banner (when `selNote.daily`):** Crisp bar with `← Yesterday` / `Tomorrow →` buttons + compact read-only `"Today's Tasks & Focus"` summary strip.
  4. **Editorial Canvas:** Centered `max-w-[720px]` in Write/Read (or clean `grid-cols-2 divide-x divide-[var(--line)]` in Split mode), borderless `28px` title, metadata bar (Folder, `#tags`, word count, reading time, Cobalt Linked Task pills), floating `/` Slash Command Menu popover, and bottom **Two-Way Backlinks** tray.
  5. **Mobile:** Sticky compact formatting toolbar pinned cleanly above the mobile keyboard.

### F-10 [P0] Redraft `src/views/Habits.tsx` (Currently 0 Lines Changed — Still Old UI!)
- **Stitch Reference:** Screens `11` (Dark) & `12` (Light).
- **Exact Layout to Build:**
  1. **Hero Progress Header:** Circular Emerald SVG ring (`4 of 6 · 67%`), weekly adherence mono pill, Archive toggle, and `+ New habit` Ember button.
  2. **2-Column Grid of Matte Habit Cards (`grid-cols-1 lg:grid-cols-2 gap-4`):**
     - Card header: Icon badge, Habit name, schedule pill (`Mon·Wed·Fri · 07:00 · 45m`), bold `font-mono` Streak counter (`14d`), and tactile **Complete Today** button (or SVG multi-count ring `5/8` for targetCount > 1).
     - Card bottom: Crisp 12-week **Emerald `#10B981`** stepped contribution heatmap (`rounded-[3px]` cells) with hover date tooltip.

### F-11 [P0] Redraft `src/views/DayLog.tsx`, `src/views/Reports.tsx`, `src/views/Review.tsx` (Currently 0 Lines Changed!)
- **Stitch Reference:** Screens `13` (Dark) & `14` (Light).
- **DayLog (`DayLog.tsx`):** Date stepper + Mood/Energy check-in card + vertical **Chronological Daily Receipt Timeline** (`border-l border-[var(--line)]`) unifying Focus sessions (with `session.note`), completed Tasks, completed Habits, and inline Daily Note card.
- **Reports (`Reports.tsx`):** `7D / 30D / 90D` segmented toggle + 4 mono KPI cards (`Focus Hours`, `Completion Rate`, `Avg Session`, `Best Streak`) + flat matte horizontal Project & Tag bars (clickable → jumps to Tasks filtered by that project/tag) + Time-of-Day rhythm heatmap.
- **Review (`Review.tsx`):** Clean weekly summary card + 1-click Ember CTA `"Carry over unfinished tasks to tomorrow"`.

### F-12 [P1] Polish `CommandPalette.tsx`, `Settings.tsx` Tabs, `UpdateModal.tsx` & `DeveloperNoticeModal.tsx`
- **Stitch Reference:** Screens `14, 15, 16`.
- Ensure `CommandPalette.tsx` is a crisp `580px` matte modal (`rounded-[12px] bg-[var(--panel)] border border-[var(--line)]`) with mono keycap hints (`↑↓`, `↵`, `Esc`) and zero backdrop-blur.
- Ensure `Settings.tsx` uses a clean 2-column layout (`220px` left category rail: `Appearance`, `Security & Network`, `Sync & Devices`, `Data & Backups`, `Shortcuts`, `About`) with the Auto-Contrast AAA badge, 3-Mode Sync cards (Off / Same-WiFi LAN / E2EE Relay), and 3-Endpoint Network Transparency card.

---

## 3. PART 3 — Final 100/100 Verification Gate

### F-13 [P0] Run Full Automated Gate (Paste Exact Outputs Before Finishing)
```bash
git ls-files node_modules | wc -l                                             # Must be 0
wc -c electron/lanSync.cjs                                                    # Must be > 2500
grep -c "lanSync" electron/main.cjs electron/preload.cjs                      # Must be > 0 in both
grep -rnE "backdrop-blur|backdrop-filter|glass-clear|glass-card|bg-gradient-to" src/ | wc -l  # Must be 0
grep -rnE "cdn\.tailwindcss|fonts\.googleapis|Material Symbols" src/ index.html | wc -l       # Must be 0
npm test                                                                      # All 8 suites PASS
npm run typecheck                                                             # Exit code 0
npm run build                                                                 # Exit code 0, 0 warnings
```
