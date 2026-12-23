# PHASE 07 — Review OS (Daily/Weekly/Monthly Closed Loop) & Zero-Fatigue LifeLog OS

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 06 committed & green
> **Target Output:** Complete closed-loop **Review OS** (optional 60s Morning MIT Lock, 4-Step 2-Minute Daily Shutdown with idempotent Daily Note auto-writer, 5–7m Weekly Review with 14-day Stale Task Detector, Monthly Review with MoM deltas, customizable Review Nudge Reminders) AND the optional **Zero-Fatigue LifeLog OS** (Passive Auto-Timeline stitching Tasks/Focus/Habits/Events/Notes + all active micro-loggers toggleable: Sleep/Wake, Mood/Energy, Quick Events, Manual Context Tags with ZERO GPS + 1-Tap Global Privacy Blur Shield).

---

## Strict Guardrails (DO NOT VIOLATE)
1. **Idempotent Daily Note Writer:** Daily Shutdown MUST write inside demarcated markers (`<!-- lifelog:daily-review:start --> ... <!-- lifelog:daily-review:end -->`) inside `Daily Notes/YYYY-MM-DD.md` — NEVER overwrite or erase manual notes the user already wrote in that Daily Note!
2. **ZERO GPS / Geolocation:** LifeLog OS MUST NEVER call `navigator.geolocation` or store latitude/longitude. Context tags (`Home`, `Desk`, `Library`, `Travel`) are strictly manual user chips.
3. **Every Active Micro-Logger Toggleable:** Gate Sleep, Mood/Energy, Quick Events, and Manual Context Chips behind `lifelog.sleepTracker`, `lifelog.moodEnergyTracker`, `lifelog.quickTimelineEvents`, and `lifelog.manualContextTags`.
4. **Global Privacy Blur Shield:** When `settings.privacyBlurActive === true` (toggleable from header button or shortcut), smoothly blur sensitive LifeLog text, personal notes snippets, and private figures while keeping navigation functional.

---

## Master Sub-Task Checklist
- [ ] **T7.1:** Review & LifeLog Domain Stores (`useReviewStore.ts`, `useLifeLogStore.ts`) + Idempotent Markdown Digest Writer (`reviewNoteWriter.ts`) + Stale Task Detector (`staleTaskDetector.ts`) + Unit Tests
- [ ] **T7.2:** Review OS Wizards (`ReviewOSModule.tsx`: Morning MIT Banner, 4-Step Daily Shutdown Wizard, Weekly Review with 1-Click Stale Task Triage, Monthly Review with MoM Comparison)
- [ ] **T7.3:** Zero-Fatigue LifeLog OS (`timelineBuilder.ts` passive aggregator + `LifeLogOSModule.tsx` chronological timeline + 1-Tap Micro-Log Chips bar)
- [ ] **T7.4:** Global 1-Tap Privacy Blur Shield (`privacyBlur` utility class + header icon with 2px blur crossfade) + Review Nudge Notification Wiring + Launcher Integration

---

## T7.1: `useReviewStore`, `useLifeLogStore`, Idempotent Digest Writer & Stale Detector

### Exact Files to Create
* `src/core/review/reviewNoteWriter.ts` (pure function `mergeMarkedMarkdownSection(existingMd, markerKey, generatedBlock)` + Markdown generators for Daily, Weekly, and Monthly digests)
* `src/core/review/staleTaskDetector.ts` (`findStaleTasks(tasks, nowMs, staleDays = 14)`: returns open non-deleted tasks untouched for `>= 14` days, sorted oldest-first)
* `src/stores/useReviewStore.ts` (hydrates `reviews`; submits Morning/Daily/Weekly/Monthly reviews, emits `'review:*_submitted'`)
* `src/stores/useLifeLogStore.ts` (hydrates `lifelogs`; 1-tap `logSleepWake`, `logMoodEnergy`, `logQuickEvent`, `logContextTag`, delete/edit)
* `src/core/review/__tests__/reviewNoteWriter.test.ts`

### Exact Implementation Spec
1. `mergeMarkedMarkdownSection` unit tests MUST verify:
   * On an empty note, creates clean Markdown with the demarcated block.
   * On a note containing manual user paragraphs before and after the block, re-submitting Daily Review replaces ONLY the inner demarcated block and preserves 100% of manual user text untouched!
2. Wire `orchestrator.ts` listeners for `'review:daily_submitted'`, `'review:weekly_submitted'`, and `'review:monthly_submitted'` to auto-create/update `Daily Notes/YYYY-MM-DD.md`, `Reviews/Weekly/YYYY-WXX.md`, and `Reviews/Monthly/YYYY-MM.md` via `useNoteStore`, linking `review.linkedNoteId`.

### Hard Task Gate (`T7.1`)
```bash
test -f src/core/review/reviewNoteWriter.ts && test -f src/core/review/staleTaskDetector.ts && test -f src/stores/useReviewStore.ts && test -f src/stores/useLifeLogStore.ts
npm run typecheck && npm run lint && npm test
```

---

## T7.2: Closed-Loop Review OS UI (Morning, Daily Shutdown, Weekly & Monthly)

### Exact Files to Create
* `src/modules/review/ReviewOSModule.tsx` (lazy-loaded root with `useSlidingPill` tabs: `Daily Shutdown` always available; `Weekly` & `Monthly` gated by `review.weeklyAndMonthly`; past review archive list)
* `src/modules/review/components/MorningStartupBanner.tsx` (mounted optionally at top of Task OS `TodayView` when `review.morningStartup` ON: pick up to 3 MIT tasks + 1-tap morning energy chip, dismissible in 1 tap)
* `src/modules/review/components/DailyShutdownWizard.tsx` (exact 4-step guided flow under 2 minutes:
  * Step 1: Auto-Recap cards — Completed Tasks, Habits done/pending, Net Focus & Pause summary
  * Step 2: Incomplete Today Task Triage — 1-tap buttons per task (`Tomorrow` / `Backlog` / `Drop`) + last-chance Habit check-in chips
  * Step 3: Micro-Reflection — 1–2 line textarea + Day Rating 1–5 + optional Mood/Energy
  * Step 4: Tomorrow's Top 3 MIT picker + Submit button saving directly into `Daily Notes/YYYY-MM-DD.md`)
* `src/modules/review/components/WeeklyReviewWizard.tsx` (Respects `settings.weekStartsOn`; Focus vs Last Week delta, Estimate Accuracy %, Top 3 Projects, Peak Focus Window, Habit Consistency summary, and **Stale Tasks Panel** with 1-click *Break into Subtask / Reschedule / Drop* actions; saves to `Reviews/Weekly/YYYY-WXX.md`)
* `src/modules/review/components/MonthlyReviewWizard.tsx` (Month-over-Month delta cards, 30-day SVG heatmap, Project time share, Wins & Lessons prompts; saves to `Reviews/Monthly/YYYY-MM.md`)

### Hard Task Gate (`T7.2`)
```bash
test -f src/modules/review/ReviewOSModule.tsx && test -f src/modules/review/components/DailyShutdownWizard.tsx && test -f src/modules/review/components/WeeklyReviewWizard.tsx && test -f src/modules/review/components/MonthlyReviewWizard.tsx
npm run typecheck && npm run lint && npm test
```

---

## T7.3: Zero-Fatigue LifeLog OS (Passive Auto-Timeline + Optional Micro-Logs)

### Exact Files to Create
* `src/modules/lifelog/timelineBuilder.ts` (pure memoized function merging Completed Tasks, Focus Sessions, Habit Logs, Calendar Events, Daily Note snippet, and active `LifeLogEntry` records for a selected `dateKey`, chronologically sorted)
* `src/modules/lifelog/LifeLogOSModule.tsx` (lazy-loaded root: date navigator, Passive/All filter chips, clean vertical timeline with distinct entity badges, and 1-tap Micro-Log Bar)
* `src/modules/lifelog/components/MicroLogBar.tsx` (renders ONLY toggles enabled in Feature Controls:
  * Sleep/Wake 1-tap `"Woke Up"` / `"Going to Bed"` or quick duration slider (`lifelog.sleepTracker`)
  * 1–5 Mood & Energy instant tap chips (`lifelog.moodEnergyTracker`)
  * 1-line Quick Event input (`lifelog.quickTimelineEvents`)
  * Manual Context/Place chips `Home / Desk / Library / Office / Travel / Custom` (`lifelog.manualContextTags`))
* `src/modules/lifelog/__tests__/timelineBuilder.test.ts`

### Hard Task Gate (`T7.3`)
```bash
test -f src/modules/lifelog/timelineBuilder.ts && test -f src/modules/lifelog/LifeLogOSModule.tsx
! grep -rn "geolocation" src/
npm run typecheck && npm run lint && npm test
```

---

## T7.4: Global Privacy Blur Shield, Review Nudges & App Wiring

### Exact Files to Create / Edit
* `src/components/common/PrivacyBlurText.tsx` (applies smooth CSS `filter: blur(6px)` with `select-none` when `settings.privacyBlurActive` is true; hover/tap optional temporary peek)
* `src/ui/shells/ShellRouter.tsx` (add 1-tap Eye/EyeOff Privacy Blur button in header with `160ms` 2px blur crossfade when `ui.privacyBlurButton` ON)
* `src/modules/settings/SettingsModule.tsx` (add Review Nudge schedule pickers — e.g. Daily Shutdown time default `21:30`, Weekly Review day/time default `Sun 19:00` — wired into the 14-day Rolling Notification Scheduler!)
* `src/App.tsx` (wire lazy `ReviewOSModule` and `LifeLogOSModule`)

### Hard Phase 07 Final Gate (MUST PASS BEFORE COMMIT)
```bash
test -f src/components/common/PrivacyBlurText.tsx
grep -q "ReviewOSModule" src/App.tsx && grep -q "LifeLogOSModule" src/App.tsx
! grep -rn "geolocation" src/
npm run typecheck && npm run lint && npm test && npm run build
```
