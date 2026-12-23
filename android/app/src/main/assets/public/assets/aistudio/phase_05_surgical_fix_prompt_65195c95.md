# Phase 05 (Calendar OS) — Zero-Guesswork Surgical Fix Prompt for Helium

> **Target Commit:** `92b8d63` (`feat: complete Phase 5 Calendar OS and notification scheduler`)  
> **Scope:** Fix **3 QA blockers** + 1 tiny counter polish across 5 files. Do NOT touch `icsCodec.ts`, `rollingNotificationScheduler.ts`, `useCalendarStore.ts`, or any test files unless needed. Keep every touched file strictly under the **350-line hard cap** (`npm run check:lines`).

---

## Fix 1 — `src/modules/calendar/components/TimeBlockGrid.tsx` (Drag/Click Collision, All-Day Strip & Day-Bounds Clamp)

### Exact Changes
1. **Suppress `onClick` after drag/resize & add `onPointerCancel`:**
   - Import `useRef` from `'react'`.
   - Add `const didDragRef = useRef(false);` inside `TimeBlockGrid`.
   - In `beginDrag`: set `didDragRef.current = false;` before `setDrag(state);`.
   - In `finishDrag`:
     - Check `if (Math.abs(e.clientY - drag.originY) > 4) didDragRef.current = true;`
     - Clamp `nextStart` and `nextEnd` to the block's own day boundaries (`const dayStart = dayStartMs(new Date(drag.origStartMs)); const dayEnd = dayStart + 24 * 60 * 60_000;`) so dragging near `00:00` or `23:59` never silently jumps the block to an adjacent day:
       - For `move`: `const dur = drag.origEndMs - drag.origStartMs; const nextStart = Math.max(dayStart, Math.min(dayEnd - dur, drag.origStartMs + deltaMs)); const nextEnd = nextStart + dur;`
       - For `resize`: `const nextStart = drag.origStartMs; const nextEnd = Math.min(dayEnd, Math.max(drag.origStartMs + 5 * 60_000, drag.origEndMs + deltaMs));`
   - Add `onPointerCancel={() => setDrag(null)}` on every draggable Event and Task block (and resize handle).
   - Guard both `onClick` handlers on Event and Task blocks:
     ```tsx
     onClick={(e) => {
       e.stopPropagation();
       if (didDragRef.current) {
         didDragRef.current = false;
         return;
       }
       onEditEvent(ev); // or onSelectTask(task.id)
     }}
     ```
   - On the Task bottom resize handle `<div>`, add `onClick={(e) => e.stopPropagation()}` and `onPointerCancel={() => setDrag(null)}`.
   - Add the same bottom resize handle `<div>` to Pure Event blocks (`kind: 'event', mode: 'resize'`) with `onClick={(e) => e.stopPropagation()}` and `onPointerCancel={() => setDrag(null)}`.

2. **Render All-Day Events strip in Day / 3-Day / Week views:**
   - Directly below the day-header row (`<div className="grid border-b ...">`) and above `<div className="max-h-[560px] overflow-y-auto relative">`, check if any visible day has an all-day event (`ev.deletedAt === null && ev.allDay && toLocalDateKey(new Date(ev.startAt)) === key`).
   - If at least one all-day event exists across `days`, render a compact all-day grid row (`gridTemplateColumns: \`52px repeat(${days.length}, minmax(0, 1fr))\``) with label `All day` in the left gutter and clickable pill buttons (`onClick={() => onEditEvent(ev)}`) in each matching day column using `borderLeftColor: ev.colorHex` and `bg-[var(--surface-2)]`.

---

## Fix 2 — `src/modules/tasks/components/TaskDetailDrawer.tsx` (Bi-Directional Scheduled Time Block Editor)

> **Line-Cap Guard:** `TaskDetailDrawer.tsx` is currently **327 lines** (hard cap **350**). Keep this addition compact (`<= 20` lines) so the file stays `<= 347` lines!

### Exact Changes
1. Pull `scheduleTask = useTaskStore((s) => s.scheduleTask);` alongside `updateTask`.
2. Add a tiny 4-line helper at module scope:
   ```ts
   function toLocalDt(ms: number | null): string {
     if (ms === null) return '';
     const d = new Date(ms);
     const p = (n: number) => String(n).padStart(2, '0');
     return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
   }
   ```
3. Directly above `<RemindersListEditor ... />`, render a compact **Scheduled Time Block** row that reads `task.scheduledStart` and calls `scheduleTask`:
   ```tsx
   <div className="space-y-1.5 text-xs border-t border-[var(--border-subtle)] pt-3">
     <div className="flex items-center justify-between">
       <span className="font-semibold text-[var(--ink-secondary)]">Time Block</span>
       {task.scheduledStart !== null && (
         <button type="button" onClick={() => void scheduleTask(task.id, null, null)} className="text-[11px] text-[var(--status-danger)] hover:underline">
           Unschedule
         </button>
       )}
     </div>
     <input
       type="datetime-local"
       aria-label="Scheduled start"
       value={toLocalDt(task.scheduledStart)}
       onChange={(e) => {
         const start = e.target.value ? new Date(e.target.value).getTime() : null;
         if (start === null || !Number.isFinite(start)) return;
         const dur = task.scheduledStart && task.scheduledEnd ? Math.max(5 * 60_000, task.scheduledEnd - task.scheduledStart) : (task.estimatedMinutes ?? 30) * 60_000;
         void scheduleTask(task.id, start, start + dur);
       }}
       className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 tabular-nums"
     />
   </div>
   ```
4. Verify `npm run check:lines` reports `TaskDetailDrawer.tsx <= 350` lines (if it exceeds 348, tighten blank lines or extract `toLocalDt` into a utility).

---

## Fix 3 — `src/core/events/orchestrator.ts`, `src/modules/settings/TrashBinView.tsx` & `src/modules/calendar/components/MonthGridView.tsx`

### 3A. `src/core/events/orchestrator.ts`
1. **Recurring-safe notification `'complete'` action (lines 116–122):**
   Replace:
   ```ts
   if (payload.entityType === 'task') {
     void useTaskStore.getState().updateTask(payload.entityId as `tsk_${string}`, { status: 'done', completedAt: Date.now() });
   }
   ```
   With:
   ```ts
   if (payload.entityType === 'task') {
     const task = useTaskStore.getState().tasks.find((t) => t.id === payload.entityId);
     if (task && task.status !== 'done') {
       void useTaskStore.getState().toggleTaskDone(task.id);
     }
   }
   ```
2. **Recurring midnight rollover resync (lines 137–145):**
   Replace the one-shot `midnightTimer` with a recursive scheduler so desktop sessions staying open across multiple days keep rolling the 14-day window:
   ```ts
   let midnightTimer = 0;
   const scheduleNextMidnight = () => {
     const now = new Date();
     const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5).getTime();
     midnightTimer = window.setTimeout(() => {
       if (disposed) return;
       void useCalendarStore.getState().resyncNotifications();
       scheduleNextMidnight();
     }, Math.max(1000, nextMidnight - Date.now()));
   };
   scheduleNextMidnight();
   ```

### 3B. `src/modules/settings/TrashBinView.tsx`
1. Import `useCalendarStore` from `'../../stores/useCalendarStore'`.
2. Add `{ store: 'calendar_events', label: 'Event' }` to `WATCHED_STORES`.
3. Pull `const hydrateCalendar = useCalendarStore((s) => s.hydrate);` and call `await hydrateCalendar(dek);` inside `handleRestore` alongside `hydrateTasks` and `hydrateHabits`.

### 3C. `src/modules/calendar/components/MonthGridView.tsx` (1-line polish)
- Around lines 63–76, compute the actual rendered pill count so `+N more` is accurate when both events and tasks exist on the same day:
  ```tsx
  const shownCount = Math.min(2, dayEvents.length) + Math.min(2, dayTasks.length);
  ```
  And render `{count > shownCount && <span className="text-[9px] text-[var(--ink-muted)] hidden sm:inline">+{count - shownCount} more</span>}`.

---

## Verification & Commit Gate (MUST RUN & PASS)
1. Run:
   ```bash
   npm run typecheck && npm run lint && npm run check:lines && npm test && npm run build
   ```
2. Confirm all 5 checks pass with **0 errors, 0 warnings, 0 files > 350 lines**.
3. Append a 1-line Phase 05 QA Fix entry to `memory/CHANGELOG.md`.
4. Commit and push to `origin/main`:
   ```bash
   git add -A && git commit -m "fix(calendar): resolve Phase 05 QA blockers for grid drag, task time-block sync, and trash restore" && git push origin main
   ```
