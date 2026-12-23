# PHASE 03 — Habit OS (4 Archetypes, Loop Strength Score, Streak Freeze & Cross-OS Strip)

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 02 committed & green
> **Target Output:** Complete first-class **Habit OS** supporting Binary, Numeric (`+1`), Duration (Focus-linked), and Negative/Quit habits; flexible frequencies; Mini-Target partial credit; Morning/Afternoon/Evening/Anytime routines; Individual Rest Day + Global Vacation/Sick Freeze; Loop-style 0–100% Rolling Strength Score; GitHub-style Habit Heatmap; and the collapsible **Today's Habits Strip** inside Task OS Today view.

---

## Strict Guardrails (DO NOT VIOLATE)
1. Habit OS visibility is gated by `useFeatureFlag('module.habits')`; sub-features gated by `habits.miniTargets`, `habits.quitArchetype`, `habits.strengthScore`, and `tasks.todayHabitStrip`.
2. Missing 1 day on a habit with a Rest Day or active Vacation Window MUST preserve the streak (never reset to 0).
3. Strength Score (`0–100%`) uses exponential smoothing (Loop Habit Tracker math) so 1 missed day after 30 successes drops smoothly (~95%), never crashing to `0%`.
4. All charts/heatmaps MUST use custom responsive SVG with `useContainerWidth` (ZERO `recharts` / `preserveAspectRatio="none"`).

---

## Master Sub-Task Checklist
- [ ] **T3.1:** Pure Habit Math Engine (`habitMath.ts`: due-date evaluator, streak with rest/vacation freeze, Loop 0–100% Strength Score, day-of-week drop-off analyzer) + Unit Tests
- [ ] **T3.2:** Habit Domain Store (`useHabitStore.ts`) + Global Vacation/Sick Freeze Window Manager + Event Bus wiring (`habit:logged`, `habit:start_focus_requested`)
- [ ] **T3.3:** Habit OS Module UI (`HabitOSModule.tsx`: Routine grouping, 4 Archetype interactive cards, `+1` stepper, Quit relapse modal, Habit Detail Drawer with Yearly SVG Heatmap)
- [ ] **T3.4:** Cross-OS Wiring: Collapsible `<TodayHabitStrip />` inside Task OS `TodayView.tsx`, Launcher Habit Ring Widget, and Command Palette integration

---

## T3.1: Pure Habit Math Engine & Unit Tests

### Exact Files to Create
* `src/core/habits/habitMath.ts`
* `src/core/habits/__tests__/habitMath.test.ts`

### Exact Implementation Spec
Implement pure, deterministic functions (taking `todayKey: string` as an argument so tests are timezone/clock independent):
1. `isHabitDueOnDate(habit: Habit, dateKey: string, createdDateKey: string): boolean`:
   * Handles `daily`, `weekdays`, `every_n_days`, and `times_per_week` (marks due unless weekly target already satisfied for that week).
2. `isDateInVacation(dateKey: string, windows: VacationWindow[]): boolean`.
3. `computeHabitStreaks(habit: Habit, logs: HabitLogEntry[], vacationWindows: VacationWindow[], todayKey: string): { currentStreak: number; bestStreak: number }`:
   * Statuses `'completed'`, `'partial'` (when `miniTargetValue` met), `'skipped_rest'`, and `'vacation_freeze'` (or date inside active `VacationWindow`) preserve continuity; `'completed'` and `'partial'` increment streak count; `'skipped_rest'` / `'vacation_freeze'` keep streak alive without breaking.
   * For `quit` habits, counts consecutive clean days since creation or last `'relapsed'` entry.
4. `computeLoopStrengthScore(habit: Habit, logs: HabitLogEntry[], vacationWindows: VacationWindow[], todayKey: string): number`:
   * Exponentially weighted moving average over the past 90 scheduled days (`multiplier = 0.948` per scheduled day): `score = score * multiplier + dayValue * (1 - multiplier)`, where `completed = 1.0`, `partial = 0.6`, `missed/relapsed = 0`, and `skipped_rest`/`vacation_freeze` leaves `score` unchanged. Returns integer `0..100`.
5. `computeWeekdayDropoff(habit: Habit, logs: HabitLogEntry[], days?: number): { weekday: number; completionPct: number; missedCount: number }[]`.
6. Unit tests MUST verify all 4 archetypes, Mini-Target streak protection, Rest Day & Vacation Freeze preservation, Loop Strength smooth decay (`30 done + 1 missed > 85%`), and `times_per_week` scheduling.

### Hard Task Gate (`T3.1`)
```bash
test -f src/core/habits/habitMath.ts && test -f src/core/habits/__tests__/habitMath.test.ts
npm run typecheck && npm run lint && npm test
```

---

## T3.2: `useHabitStore` & Event Bus Integration

### Exact Files to Create / Edit
* `src/stores/useHabitStore.ts`
* `src/core/events/orchestrator.ts` (wire `focus:completed` with `linkedHabitId` → auto-accumulate duration minutes & upsert `HabitLogEntry` with `completed`/`partial` status!)

### Exact Implementation Spec
1. Actions in `useHabitStore`: `hydrate`, `createHabit`, `updateHabit`, `archiveHabit`, `deleteHabit` (soft delete), `toggleBinaryHabit(habitId, dateKey)`, `incrementNumericHabit(habitId, dateKey, delta)`, `logDurationHabit(habitId, dateKey, minutes, focusSessionId?)`, `logQuitRelapse(habitId, dateKey, triggerNote)`, `markRestDay(habitId, dateKey)`, `addMicroNote(habitId, dateKey, note)`.
2. Every log mutation enforces unique `(habitId, dateKey)` upsert and emits `'habit:logged'` + `'data:mutated'`.
3. Clicking "Start Timer" on a `duration` habit emits `'habit:start_focus_requested'` (which Phase 04 Focus OS subscribes to immediately, and shows a clean transition).

### Hard Task Gate (`T3.2`)
```bash
test -f src/stores/useHabitStore.ts
grep -q "habit:logged" src/stores/useHabitStore.ts
npm run typecheck && npm run lint && npm test
```

---

## T3.3: Habit OS Module UI & Custom SVG Yearly Heatmap

### Exact Files to Create
* `src/components/charts/useContainerWidth.ts` (reusable `ResizeObserver` hook clamped `>= 260px`)
* `src/components/charts/SvgHabitHeatmap.tsx` (GitHub-style responsive SVG consistency grid, zero `preserveAspectRatio="none"`, High-Contrast pattern support, Privacy Blur safe)
* `src/modules/habits/HabitOSModule.tsx` (lazy-loaded root: Routine tabs `All / Morning / Afternoon / Evening / Anytime` via `useSlidingPill`, Vacation Mode banner/toggle, Habit Cards)
* `src/modules/habits/components/HabitCard.tsx` (renders tailored control per archetype: Checkbox for `binary`, `- / value / +1` progress bar for `numeric`, `Start Timer (30m)` button for `duration`, Clean-Days counter + shame-free `Log Slip` for `quit`; shows Streak + optional Loop Strength % badge + 1-tap Rest Day)
* `src/modules/habits/components/HabitFormModal.tsx` (create/edit all 4 archetypes, frequency picker, optional Mini-Target gated by `habits.miniTargets`, optional Calendar time-block overlay)
* `src/modules/habits/components/HabitDetailDrawer.tsx` (Yearly SVG Heatmap, weekday drop-off insight, recent check-in micro-notes, Linked Notes slot)

### Hard Task Gate (`T3.3`)
```bash
test -f src/components/charts/useContainerWidth.ts && test -f src/modules/habits/HabitOSModule.tsx && test -f src/components/charts/SvgHabitHeatmap.tsx
! grep -rn 'preserveAspectRatio="none"' src/components/charts/
npm run typecheck && npm run lint && npm test
```

---

## T3.4: Cross-OS Wiring (Today Habit Strip & Launcher Widget)

### Exact Files to Create / Edit
* `src/modules/habits/components/TodayHabitStrip.tsx` (compact collapsible horizontal/wrap strip showing `"Today's Habits: X/Y"` with 1-tap toggle pills)
* `src/modules/tasks/components/TodayView.tsx` (render `<TodayHabitStrip />` when both `module.habits` and `tasks.todayHabitStrip` flags are enabled)
* `src/modules/launcher/LauncherHome.tsx` (wire live Today Habits completion ring widget)
* `src/App.tsx` (wire lazy `HabitOSModule`)

### Hard Phase 03 Final Gate (MUST PASS BEFORE COMMIT)
```bash
test -f src/modules/habits/components/TodayHabitStrip.tsx
grep -q "HabitOSModule" src/App.tsx
npm run typecheck && npm run lint && npm test && npm run build
```
