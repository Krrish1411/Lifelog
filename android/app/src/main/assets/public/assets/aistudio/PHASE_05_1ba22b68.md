# PHASE 05 — Calendar OS, Bi-Directional Time-Blocking, 14-Day Rolling Notifications & `.ics`

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 04 committed & green
> **Target Output:** Complete **Calendar OS** (Day, 3-Day mobile default, Week, Month, Agenda) with zero-shadow-copy bi-directional Task time-blocking, Unscheduled Task Drawer, 15-min drag/resize snap, **Planned vs Actual Focus Overlay**, optional Habit Calendar Overlay, Pure Calendar Events, **Unlimited DB Reminders → 14-Day Rolling OS Notification Scheduler** (max 400 cap + Complete/Snooze/Start Focus actions), and 100% offline RFC 5545 `.ics` Import & Export.

---

## Strict Guardrails (DO NOT VIOLATE)
1. Calendar OS MUST NEVER copy tasks into `calendar_events`. It reads directly from `useTaskStore` (`scheduledStart !== null`) and mutates `useTaskStore.scheduleTask(...)` so both OS views share one source of truth.
2. Unlimited reminders per Task/Event/Habit in IndexedDB (`reminders` store), BUT native OS scheduling MUST window strictly to the next **14 days** and cap at **400** items (protecting Android's 500-alarm limit).
3. `.ics` parser/serializer MUST be 100% offline, handle VEVENT DTSTART/DTEND/SUMMARY/DESCRIPTION/LOCATION/UID cleanly, and never crash on malformed files.
4. Keep 360px mobile ergonomics clean: default narrow viewports (`< 640px`) to `3-Day` or `Day` view with zero horizontal overflow.

---

## Master Sub-Task Checklist
- [ ] **T5.1:** Calendar Event & Unlimited Reminder Store (`useCalendarStore.ts`) + **14-Day Rolling Notification Scheduler** (`rollingNotificationScheduler.ts`) + Action Callbacks
- [ ] **T5.2:** Offline RFC 5545 `.ics` Parser & Serializer (`icsCodec.ts`) + Round-Trip Unit Tests
- [ ] **T5.3:** Time-Block Grid Engine (`TimeBlockGrid.tsx`: Day, 3-Day, Week views with 15-min snap / 5-min override, Drag-and-Drop from Unscheduled Task Drawer, Edge Resize, Bi-Directional Task Sync)
- [ ] **T5.4:** **Planned vs Actual Focus Overlay**, Optional Habit Overlay, Pure Calendar Event Modal (with Unlimited Reminders Editor), plus Month Grid & Agenda List Views
- [ ] **T5.5:** Notification Settings & Android 8+ Channel Sound Link + Wiring Calendar OS into `App.tsx` & Launcher

---

## T5.1: `useCalendarStore` & 14-Day Rolling Notification Scheduler

### Exact Files to Create
* `src/core/notifications/rollingNotificationScheduler.ts` (pure window selector + sync coordinator)
* `src/stores/useCalendarStore.ts` (hydrates `calendar_events` & `reminders`; CRUD for pure events and unlimited reminder triggers per `entityType + entityId`)
* `src/core/notifications/__tests__/rollingScheduler.test.ts`

### Exact Implementation Spec
1. `selectRolling14DayWindow(reminders: ReminderTrigger[], nowMs: number, maxCount = 400)`:
   * Filters `!r.dismissed && r.firedAt === null`.
   * Uses `effectiveFireAt = r.snoozedUntil ?? r.triggerAt`.
   * Includes items where `effectiveFireAt > nowMs && effectiveFireAt <= nowMs + 14 * 86_400_000`.
   * Sorts ascending by `effectiveFireAt` and slices to `maxCount` (`400`).
2. `hashReminderIdToInt32(id: string): number`: deterministic positive 32-bit integer hash for Android `LocalNotifications` IDs.
3. Wire `orchestrator.ts` to call `resyncNotifications()` on vault unlock, any task/event/habit/reminder mutation, and midnight rollover.
4. Wire `bridge.notifications.onActionTriggered` for:
   * `'complete'` → marks linked Task or Habit done.
   * `'snooze_15m'` → sets `snoozedUntil = Date.now() + 15 * 60_000` and resyncs.
   * `'start_focus'` → emits `'nav:jump_to_entity'` + launches Focus OS for that Task/Habit.
5. Unit test proves 600 DB reminders across 30 days schedules strictly the earliest `<= 400` within 14 days and excludes dismissed/past triggers.

### Hard Task Gate (`T5.1`)
```bash
test -f src/core/notifications/rollingNotificationScheduler.ts && test -f src/stores/useCalendarStore.ts
npm run typecheck && npm run lint && npm test
```

---

## T5.2: Offline `.ics` (iCalendar) Import & Export Engine

### Exact Files to Create
* `src/core/calendar/icsCodec.ts` (`exportEventsToIcs`, `parseIcsToEvents`)
* `src/core/calendar/__tests__/icsCodec.test.ts`

### Exact Implementation Spec
1. `exportEventsToIcs(events, scheduledTasks?)`: emits valid `BEGIN:VCALENDAR` (VERSION:2.0, PRODID:-//LifeLog OS//EN) with folded lines and properly escaped commas/semicolons/newlines.
2. `parseIcsToEvents(icsText)`: unfolds RFC 5545 continuation lines, parses `YYYYMMDD` (all-day) and `YYYYMMDDTHHMMSS[Z]` timestamps, preserves `UID` for idempotent re-imports (preventing duplicates when re-importing the same `.ics` file!).
3. Unit tests verify round-trip export → import parity, all-day events, escaped special characters, and malformed input graceful error return.

### Hard Task Gate (`T5.2`)
```bash
test -f src/core/calendar/icsCodec.ts && test -f src/core/calendar/__tests__/icsCodec.test.ts
npm run typecheck && npm run lint && npm test
```

---

## T5.3: Interactive Time-Block Grid & Unscheduled Task Drawer

### Exact Files to Create
* `src/modules/calendar/CalendarOSModule.tsx` (lazy-loaded root with `useSlidingPill` view switcher: `Day`, `3-Day`, `Week`, `Month`, `Agenda`; auto-defaults to `3-Day` on `< 640px` viewports)
* `src/modules/calendar/components/TimeBlockGrid.tsx` (hourly timeline 00:00–23:59 with live current-time hairline, drag-to-move, bottom-edge drag-to-resize snapping to 15m intervals, Alt/Shift or detail input for 5m precision)
* `src/modules/calendar/components/UnscheduledTaskDrawer.tsx` (collapsible side drawer on desktop / bottom sheet on mobile listing unscheduled Inbox & Today tasks; drag or 1-tap "Schedule at..." drops straight onto grid and calls `useTaskStore.scheduleTask`)

### Exact Implementation Spec
1. Moving or resizing a Task block updates `task.scheduledStart`, `task.scheduledEnd` immediately (and pushes an Undo command onto `undoManager`!).
2. Verify bi-directional sync: changing a Task's scheduled time inside Task OS immediately moves its block on Calendar OS.

### Hard Task Gate (`T5.3`)
```bash
test -f src/modules/calendar/CalendarOSModule.tsx && test -f src/modules/calendar/components/TimeBlockGrid.tsx && test -f src/modules/calendar/components/UnscheduledTaskDrawer.tsx
npm run typecheck && npm run lint && npm test
```

---

## T5.4: Planned vs Actual Overlay, Habit Overlay, Pure Events & Month/Agenda Views

### Exact Files to Create
* `src/modules/calendar/components/PlannedVsActualToggle.tsx` (gated by `calendar.plannedVsActual`: splits each day column into Left = Planned Tasks/Events, Right = Actual recorded `FocusSession` blocks with subtle accent fill & duration tooltip)
* `src/modules/calendar/components/CalendarEventModal.tsx` (create/edit Pure Calendar Events gated by `calendar.pureEvents`, plus reusable `<RemindersListEditor />` allowing unlimited custom reminders: exact time OR offset like `-10m`, `-30m`, `-1d`)
* `src/modules/calendar/components/MonthGridView.tsx` (clean monthly calendar with dot/pill indicators, tap day to jump to Day view)
* `src/modules/calendar/components/AgendaListView.tsx` (chronological mobile-friendly list combining Scheduled Tasks, Pure Events, and optional Habits)
* `src/modules/tasks/components/TaskDetailDrawer.tsx` (mount `<RemindersListEditor />` so Tasks also support unlimited reminders!)

### Hard Task Gate (`T5.4`)
```bash
test -f src/modules/calendar/components/CalendarEventModal.tsx && test -f src/modules/calendar/components/MonthGridView.tsx && test -f src/modules/calendar/components/AgendaListView.tsx
npm run typecheck && npm run lint && npm test
```

---

## T5.5: `.ics` UI, Notification Channel Settings & Wiring

### Exact Files to Edit
* `src/modules/calendar/CalendarOSModule.tsx` (wire `.ics` Import/Export toolbar buttons gated by `calendar.icsInterop`, using `bridge.files.pickImportFile(['.ics'])` with `beginSystemDialog()` lock guard!)
* `src/modules/settings/SettingsModule.tsx` (add Notifications section: permission request button, Android 8+ per-channel custom ringtone button calling `bridge.notifications.openAndroidChannelSettings(...)`, and scheduled 14-day window count readout)
* `src/App.tsx` (wire lazy `CalendarOSModule`)

### Hard Phase 05 Final Gate (MUST PASS BEFORE COMMIT)
```bash
grep -q "CalendarOSModule" src/App.tsx
grep -q "syncScheduled" src/core/notifications/rollingNotificationScheduler.ts
npm run typecheck && npm run lint && npm test && npm run build
```
