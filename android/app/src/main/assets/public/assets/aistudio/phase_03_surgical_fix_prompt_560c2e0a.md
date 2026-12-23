# LifeLog OS — Phase 03 Surgical Fix Prompt (5 QA Blockers)

> **Target Repo:** `krrish1411/Lifelog` (`main` @ `962096b`)  
> **Mode:** Surgical Fix Only — touch ONLY the 6 files listed below. Do NOT refactor unrelated modules or modify `src/core/db/types.ts`.  
> **Line-Cap Rule:** Every edited file MUST stay under the 350-line hard cap (`npm run check:lines`).

---

## Fix 1 — Fix Relapsed `quit` Habits & Dead `duration` Pill in `TodayHabitStrip.tsx`

**Why:**
1. `TodayHabitStrip.tsx:26,42` unconditionally treats `quit` habits as done (`true`), even when the user logged a slip (`status === 'relapsed'`) today.
2. Clicking a `duration` habit pill in `TodayHabitStrip.tsx:47-53` does nothing (dead button).

**File:** `src/modules/habits/components/TodayHabitStrip.tsx`

1. Import `useUiStore` near line 5:
```ts
import { useUiStore } from '../../../stores/useUiStore';
```

2. Inside `TodayHabitStrip`, grab `requestFocus` and `setActiveRoute`:
```ts
  const requestFocus = useHabitStore((s) => s.requestFocusForHabit);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
```

3. Replace `isDone` and `completedCount` (lines 21–26) with:
```ts
  const isDone = (habit: (typeof dueHabits)[number]) => {
    const log = logs.find((l) => l.habitId === habit.id && l.dateKey === todayKey && l.deletedAt === null);
    if (habit.archetype === 'quit') return log?.status !== 'relapsed';
    return log?.status === 'completed' || log?.status === 'partial';
  };

  const completedCount = dueHabits.filter((h) => isDone(h)).length;
```

4. In the pill render loop (lines 42–53), replace `done` and `onClick`:
```tsx
            const done = isDone(habit);
            return (
              <button
                key={habit.id}
                type="button"
                onClick={() => {
                  if (habit.archetype === 'binary') {
                    void toggleBinary(habit.id, todayKey);
                  } else if (habit.archetype === 'numeric') {
                    void incrementNumeric(habit.id, todayKey, 1);
                  } else if (habit.archetype === 'duration') {
                    requestFocus(habit.id);
                    setActiveRoute('focus');
                  } else {
                    setActiveRoute('habits');
                  }
                }}
```

---

## Fix 2 — Fix Relapsed `quit` Habits in `LauncherHome.tsx` Ring Widget

**Why:** `LauncherHome.tsx:29` unconditionally returns `true` for `quit` habits, inflating the Today Habits ring even when a slip was logged today.

**File:** `src/modules/launcher/LauncherHome.tsx`

Replace lines 28–32 with:
```ts
  const doneHabits = dueHabits.filter((h) => {
    const log = logs.find((l) => l.habitId === h.id && l.dateKey === todayKey && l.deletedAt === null);
    if (h.archetype === 'quit') return log?.status !== 'relapsed';
    return log?.status === 'completed' || log?.status === 'partial';
  }).length;
```

---

## Fix 3 — Wire Habits into `Ctrl+K` Command Palette (`searchIndex.ts` & `CommandPaletteModal.tsx`)

**Why:** `PHASES/PHASE_03.md` T3.4 requires Habit OS integration in the Command Palette (`Ctrl+K`).

### Step 3A — `src/core/search/searchIndex.ts`
1. Update line 1 import to include `Habit`:
```ts
import type { GlobalTag, Habit, Project, Task } from '../db/types';
```
2. Update `SearchResultItem['kind']` (line 5):
```ts
  kind: 'task' | 'project' | 'tag' | 'habit';
```
3. Add optional `habits: Habit[] = []` parameter to `buildSearchResults` (after `tags: GlobalTag[]`, before `limit = 20`) and add a loop before `return results;`:
```ts
  for (const habit of habits) {
    if (habit.deletedAt !== null || habit.archived) continue;
    if (!q || habit.name.toLowerCase().includes(q)) {
      results.push({ id: habit.id, kind: 'habit', title: habit.name, subtitle: `Habit • ${habit.routine}` });
    }
    if (results.length >= limit) return results;
  }
```

### Step 3B — `src/components/common/CommandPaletteModal.tsx`
1. Import `Flame` from `lucide-react` and `useHabitStore` from `../../stores/useHabitStore`.
2. Update `PaletteAction['kind']` to include `'habit'`.
3. Subscribe to habits:
```ts
  const habits = useHabitStore((s) => s.habits);
```
4. Pass gated habits to `buildSearchResults` (line 60):
```ts
    const searchableHabits = isFeatureEnabled(featureFlags, 'module.habits') ? habits : [];
    for (const hit of buildSearchResults(trimmed, tasks, projects, tags, searchableHabits, 12)) {
```
   (Add `habits` to the `useMemo` dependency array.)
5. In `execute` (around line 92), handle `'habit'`:
```ts
    } else if (action.kind === 'habit') {
      setActiveRoute('habits');
```
6. In the item icon render (around line 153), add:
```tsx
                {item.kind === 'habit' && <Flame className="w-4 h-4 shrink-0" />}
```

---

## Fix 4 — Gate Strength Score Stat Card in `HabitDetailDrawer.tsx`

**Why:** `PHASES/PHASE_03.md` Guardrail #1 requires gating strength score UI with `useFeatureFlag('habits.strengthScore')`. `HabitCard.tsx` already gates it, but `HabitDetailDrawer.tsx:85` shows it unconditionally.

**File:** `src/modules/habits/components/HabitDetailDrawer.tsx`

1. Import `useFeatureFlag` from `../../../stores/useSettingsStore`.
2. Inside `HabitDetailDrawer`, add:
```ts
  const showStrength = useFeatureFlag('habits.strengthScore');
```
3. Compute `strength` only when `showStrength` is true, and render the stat grid as `grid-cols-2` when `showStrength` is false (`grid-cols-3` when true), wrapping the Strength card in `{showStrength && ( ... )}`.

---

## Fix 5 — Add Soft-Deleted Habits to `TrashBinView.tsx`

**Why:** `useHabitStore.deleteHabit` soft-deletes habits, so users should be able to restore or permanently delete them in Settings → Trash Bin alongside Tasks, Projects, and Notes.

**File:** `src/modules/settings/TrashBinView.tsx`

1. Import `useHabitStore` from `../../stores/useHabitStore`.
2. Add `{ store: 'habits', label: 'Habit' }` to `WATCHED_STORES` (lines 15–19).
3. Inside `TrashBinView`, grab `const hydrateHabits = useHabitStore((s) => s.hydrate);` and call `await hydrateHabits(dek);` inside `handleRestore` right after `await hydrateTasks(dek);`.

---

## Mandatory Hard Gate (Run Before Commit)

Run ONLY these 8 GB RAM-safe commands (NEVER `cargo build` or `./gradlew`):

```bash
npm run typecheck
npm run lint
npm run check:lines
npm test
npm run build
```

Commit & push:
```bash
git add -A
git commit -m "fix(habits): resolve Phase 03 QA blockers (quit relapse ring, duration pill, Ctrl+K habits, strength flag, trash restore)"
git push origin main
```
