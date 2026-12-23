# LifeLog OS — Cross-OS Event Bus & Interconnectivity Contracts

> **Purpose:** Define the exact reactive contracts between all 9 OS modules so no module creates shadow copies, circular imports, or stale UI.
> **Implementation Path:** `src/core/events/eventBus.ts` and `src/core/events/orchestrator.ts`.

---

## 1. Typed Cross-OS Event Bus Architecture

Instead of modules directly importing and mutating each other's internals (which creates circular dependencies and defeats `React.lazy()`), all cross-OS side effects flow through a tiny, strictly typed synchronous/async pub-sub **Event Bus** wired once in `orchestrator.ts`.

```ts
export interface LifeLogEventMap {
  // Vault & Lifecycle
  'vault:unlocked': { vaultId: string };
  'vault:locked': { reason: 'manual' | 'timeout' | 'background' };
  'data:mutated': { storeName: string; entityId: string; action: 'upsert' | 'delete' | 'bulk' };

  // Task & Project Events
  'task:created': { taskId: `tsk_${string}` };
  'task:updated': { taskId: `tsk_${string}`; changedFields: string[] };
  'task:completed': { taskId: `tsk_${string}`; completedAt: number };
  'task:deleted': { taskId: `tsk_${string}`; originalTitle: string };
  'project:deleted': {
    projectId: `prj_${string}`;
    originalName: string;
    strategy: 'move_to_inbox' | 'trash_tasks';
  };

  // Habit Events
  'habit:logged': { habitId: `hab_${string}`; dateKey: string; status: string };
  'habit:start_focus_requested': { habitId: `hab_${string}`; targetMinutes: number };

  // Focus Events
  'focus:started': { sessionId: `foc_${string}`; mode: string };
  'focus:paused': { sessionId: `foc_${string}`; startedAt: number };
  'focus:resumed': { sessionId: `foc_${string}` };
  'focus:completed': {
    sessionId: `foc_${string}`;
    linkedTaskId: `tsk_${string}` | null;
    linkedHabitId: `hab_${string}` | null;
    netWorkSec: number;
    dateKey: string;
  };

  // Calendar & Reminder Events
  'calendar:block_moved': { taskId: `tsk_${string}`; scheduledStart: number; scheduledEnd: number };
  'reminders:resync_needed': { reason: string };

  // Notes & Graph Events
  'note:saved': { noteId: `not_${string}`; contentMd: string };
  'note:deleted': { noteId: `not_${string}` };
  'links:updated': { sourceId: string };

  // Review Events
  'review:daily_submitted': { reviewId: `rev_${string}`; dateKey: string };
  'review:weekly_submitted': { reviewId: `rev_${string}`; periodKey: string };
  'review:monthly_submitted': { reviewId: `rev_${string}`; periodKey: string };

  // Navigation & Deep-Link Events
  'nav:jump_to_entity': {
    entityType: 'task' | 'note' | 'habit' | 'project' | 'calendar' | 'focus';
    entityId: string;
    openInSplitPane?: boolean;
  };
}
```

---

## 2. The 12 Mandatory Cross-OS Interconnectivity Contracts

### Contract 1: Task OS ↔ Calendar OS (Single Source of Truth)
* **No Shadow Copies:** Calendar OS reads tasks directly from `useTaskStore` where `scheduledStart !== null && deletedAt === null`.
* **Drag/Drop & Resize:** Dropping an unscheduled task onto a 15-minute calendar slot or resizing an existing block dispatches `useTaskStore.getState().scheduleTask(taskId, startMs, endMs)`.
* **Estimate Sync Rule:** If `task.estimatedMinutes === null` (or user opted to sync duration), resizing updates `estimatedMinutes = Math.round((endMs - startMs) / 60000)`.
* **Planned vs Actual Overlay:** Day/Week views read `useFocusStore` sessions for the visible date range and render them in a parallel semi-transparent column beside scheduled tasks.

### Contract 2: Safe Project Deletion & Historical Snapshot Preservation
When the user clicks Delete on a Project (`prj_X`, name `"CA Final"`):
1. UI **MUST** open `DeleteProjectModal` with two explicit choices:
   * **Option 1 (Default / Primary):** *"Delete Project & Move Tasks to Inbox"* (`strategy = 'move_to_inbox'`)
   * **Option 2 (Hold-to-Confirm Destructive):** *"Delete Project & Move All Tasks to Trash"* (`strategy = 'trash_tasks'`)
2. On confirm, `orchestrator.ts` executes atomically:
   * Soft-deletes `prj_X` (`deletedAt = now`).
   * If `move_to_inbox`: updates all child tasks to `projectId = null, sectionId = null`, setting `status = 'inbox'` for tasks still in `'todo'` (preserving `'in_progress'` / `'done'` statuses).
   * If `trash_tasks`: soft-deletes all child tasks (`deletedAt = now`).
   * **Report Integrity:** Scans `focus_sessions` where `linkedProjectId === prj_X` and sets `projectSnapshotName = "Deleted_CA Final"` (avoiding double-prefixing if already prefixed).
   * Similarly, on `'task:deleted'`, updates matching `focus_sessions` with `taskSnapshotTitle = "Deleted_<TaskTitle>"`.

### Contract 3: Habit OS ↔ Focus OS (Duration Habit Auto-Completion)
1. User clicks **"Start Timer"** on a `duration` habit (e.g., *"Read 30 mins"*).
2. Emits `'habit:start_focus_requested'`, which opens Focus OS in `countdown` mode pre-linked to `linkedHabitId` with `targetWorkSec = targetValue * 60`.
3. When `'focus:completed'` fires with `linkedHabitId !== null`:
   * Accumulates total focused minutes for `(habitId, dateKey)`.
   * Automatically upserts `HabitLogEntry`:
     * `achievedMin >= targetValue` → `status = 'completed'`
     * `miniTargetValue && achievedMin >= miniTargetValue` → `status = 'partial'`
   * Shows a peak-end celebratory toast (*"Habit completed via Focus OS!"*).

### Contract 4: Habit OS ↔ Task OS Today Strip & Calendar Overlay
* Task OS `Today` view renders `<TodayHabitStrip />` (collapsible, guarded by `featureFlags.showTodayHabitStrip`) reading directly from `useHabitStore` selector for today's due habits.
* Calendar OS reads habits with `calendarStartMinutes != null` when `featureFlags.showHabitsOnCalendar` is enabled, rendering them as subtle dashed blocks.

### Contract 5: Task OS ↔ Focus OS (Actual Time Rollup)
* On `'focus:completed'` with `linkedTaskId`:
  * Increments `task.actualFocusSeconds += netWorkSec`.
  * If `task` is a Subtask (`parentId !== null`), parent's displayed rollup sums `parent.actualFocusSeconds + sum(children.actualFocusSeconds)` dynamically without double-counting in global reports.
* **Report Anti-Double-Count Rule:** Global Reports OS ALWAYS aggregates directly from `focus_sessions` (never from `task.actualFocusSeconds`).

### Contract 6: Notes OS ↔ Tasks / Habits / Projects (Multi-Link & Bidirectional Jump)
* **Forward Parse:** On `'note:saved'`, a pure markdown link extractor scans for `[[Entity Title]]` and `/link(id)` tokens and reconciles `entity_links` (`sourceType: 'note'`, `sourceId: noteId`).
* **Manual Multi-Linking:** Inside any Task or Habit detail drawer, a **"Linked Notes"** section allows attaching 1 or multiple notes (`relation: 'manual_link'`), plus a **"+ Create Linked Note"** shortcut.
* **Bidirectional Jump:**
  * Clicking a Task pill inside Notes OS emits `'nav:jump_to_entity'` (`entityType: 'task'`, `entityId`).
  * Clicking a Linked Note inside Task/Habit OS emits `'nav:jump_to_entity'` (`entityType: 'note'`, `entityId`, `openInSplitPane: true` if Desktop Split-View is enabled).
* **Backlinks & Knowledge Graph:** Both the Backlinks Panel and `src/core/graph/graphIndex.ts` derive edges directly from `entity_links` + shared `tagIds` + project-task ownership.

### Contract 7: Zero-Ghost Note Lifecycle (Daily Notes & New Notes)
1. Opening **"Today's Daily Note"** or clicking **"+ New Note"** creates an **in-memory draft** in `useNoteStore.activeDraft` (`isPersisted: false`). Nothing is written to IndexedDB.
2. **Trigger to Persist:** The moment `contentMd.trim().length > 0` OR `title.trim()` is explicitly edited by the user (or Review OS submits a Daily Review), the draft promotes to a persisted `Note` (`id: not_...`), gets inserted into IndexedDB, and starts **800ms debounced auto-save**.
3. Navigating away from an untouched blank draft simply discards `activeDraft` — **zero empty files ever exist**.

### Contract 8: Review OS → Notes OS Auto-Writer
* Submitting **Daily Shutdown** (`'review:daily_submitted'`):
  * Ensures `Daily Notes/` system folder exists (`systemKey: 'daily_notes'`).
  * Finds or promotes `Daily Notes/YYYY-MM-DD.md`.
  * Idempotently replaces or appends a demarcated Markdown block (`<!-- lifelog:daily-review:start --> ... <!-- lifelog:daily-review:end -->`) containing completed tasks, habits summary, net focus/pause metrics, and the user's reflection — **never overwriting** manual notes the user wrote earlier in the same Daily Note!
* Submitting **Weekly** or **Monthly Review** writes `Reviews/Weekly/YYYY-WXX.md` or `Reviews/Monthly/YYYY-MM.md` with the same idempotent section update rule.

### Contract 9: LifeLog Passive Auto-Timeline Aggregator
* `src/modules/lifelog/timelineBuilder.ts` is a pure memoized function merging for any `dateKey`:
  1. Completed Tasks (`completedAt`)
  2. Focus Sessions (`startedAt`..`endedAt`)
  3. Logged Habits (`updatedAt`)
  4. Calendar Events (`startAt`..`endAt`)
  5. Daily Note snippet
  6. Active `LifeLogEntry` micro-logs (sleep, mood/energy, quick events, manual context tags)
* Sorted chronologically; zero duplicated storage.

### Contract 10: Unlimited Reminders → 14-Day Rolling OS Notification Scheduler
* Listening to `'task:created'`, `'task:updated'`, `'task:completed'`, `'task:deleted'`, `'reminders:resync_needed'`, app boot, and midnight rollover:
  1. Queries all active reminders (`!dismissed && firedAt === null && triggerAt > now && triggerAt <= now + 14 days`).
  2. Caps safety ceiling at `400` pending OS schedules (safely under Android's 500 alarm limit).
  3. Diffs against previously scheduled IDs and calls `PlatformBridge.notifications.syncScheduled(windowReminders)`.
  4. Handles native notification action callbacks:
     * `complete` → marks Task or Habit done.
     * `snooze_15m` → sets `snoozedUntil = now + 15 * 60_000` and reschedules.
     * `start_focus` → opens Focus OS linked to that Task/Habit.

### Contract 11: Global Undo / Redo Stack
* `src/core/undo/undoManager.ts` maintains a bounded stack (`max 30` entries) of reversible inverse commands for Task completion, Task/Note/Project soft-delete, and Calendar drag reschedule.
* Triggers a non-blocking **5-second Sonner-style Undo Toast** (`"Task moved to Trash — Undo"`).
* Keyboard shortcuts `Mod+Z` (Undo) and `Mod+Shift+Z` (Redo) execute outside text inputs.

### Contract 12: Mutation → Staged 7-Day Rolling Auto-Backup
* Every `'data:mutated'` event triggers a **1,500ms debounced `stageAutoBackup()`** call in `src/core/backup/rollingBackupService.ts`.
* `stageAutoBackup()` computes `stateSig` (`totalActiveRecords + ':' + maxUpdatedAt + ':' + vaultSchemaVersion`).
* If `stateSig !== lastStagedSig`, it serializes (and AES-256 encrypts if Vault Password or Backup-Only Password is active) the snapshot into memory so `lock`, `background`, and `window close` flushes execute instantaneously without blocking UI teardown.
* On `'vault:locked'`, the in-memory staged buffer is flushed (on native Desktop/Android) and immediately wiped (`staged = null`).
