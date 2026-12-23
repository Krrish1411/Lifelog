# PHASE 02 — Task OS (Super-Productivity Core, Subtasks, Recurrence & Safe Project Delete)

> **Project:** LifeLog OS (`krrish1411/Lifelog`)
> **Prerequisite:** Phase 01 committed & green
> **Target Output:** Complete, zero-fatigue Task OS with Areas/Projects/Sections, first-class Subtasks (2 levels max with user Micro-step toggle), 6 statuses (strictly NO `today` status), dynamic Today view, Recurrence engine, Dependencies, all 6 views (Inbox, Today, Upcoming, Projects, Kanban, Eisenhower Matrix), Offline NLP Quick Capture, Global Undo/Redo, and the Safe 2-Option Project Delete Modal preserving `Deleted_<ProjectName>` snapshots.

---

## Strict Guardrails (DO NOT VIOLATE)
1. `TaskStatus` is strictly `inbox | todo | in_progress | waiting | done | cancelled` — NEVER add `today`.
2. Every Subtask (`depth: 1`) and Micro-step (`depth: 2`) is a first-class `Task` entity (`id: tsk_...`, `parentId`). Level 2 Micro-steps MUST be gated by `useFeatureFlag('tasks.microStepsLevel2')`.
3. Deleting a Project MUST ALWAYS show `DeleteProjectModal` with Option 1 (*Move Tasks to Inbox* — safe default) and Option 2 (*Move Tasks to Trash* — Hold-to-Confirm). NEVER silently delete tasks or wipe historical Focus Sessions!
4. Lists exceeding 150 tasks MUST use progressive slicing or `@tanstack/react-virtual` (no unbounded DOM dumps).
5. High-frequency task typing and checkbox tapping MUST remain crisp (`<= 150ms` micro-feedback; zero heavy row blur).

---

## Master Sub-Task Checklist
- [ ] **T2.1:** Task Domain Store (`useTaskStore.ts`), Parent Estimate Rollup, Recurrence Engine (`recurrence.ts`), and Global Undo/Redo Manager (`undoManager.ts`)
- [ ] **T2.2:** Offline Natural Language Quick Capture Parser (`nlpParser.ts`) + Global Command Palette (`Ctrl+K`) wired to Tasks/Projects
- [ ] **T2.3:** Task Views Core (`Inbox`, dynamic `Today` with WIP Soft Guard & Overdue Rollover, `Upcoming`, `Projects/Areas`) + Virtualized `TaskRow` with First-Class Subtasks & Micro-Step Toggle
- [ ] **T2.4:** Pro Task Views (`Kanban Board` with drag/move + `Eisenhower 2x2 Matrix`) + Rich `TaskDetailDrawer` (Dependencies, Energy, Estimate Override, Recurrence Picker, Linked Notes slot)
- [ ] **T2.5:** Safe 2-Option `DeleteProjectModal` + Orchestrator Snapshot Rewriter (`Deleted_<ProjectName>` / `Deleted_<TaskTitle>`) + 30-Day Trash Bin View

---

## T2.1: `useTaskStore`, Recurrence Engine & Global Undo Stack

### Exact Files to Create
* `src/core/tasks/recurrence.ts` (pure functions: `computeNextRecurrenceDate(rule, currentDue, completedAt)`, `recordMissedCycles(task, todayKey)` — never duplicates overdue instances)
* `src/core/tasks/taskSelectors.ts` (pure memoizable selectors: `selectTodayTasks`, `selectInboxTasks`, `selectUpcomingTasks`, `computeEffectiveEstimateMinutes(task, allTasks)`, `getBlockedState(task, allTasks)`)
* `src/core/undo/undoManager.ts` (bounded 30-entry undo/redo stack + `Mod+Z` / `Mod+Shift+Z` listener outside inputs)
* `src/stores/useTaskStore.ts` (hydrates `areas`, `projects`, `sections`, `tasks`, `tags` from `vaultDb`, CRUD actions emitting `eventBus` events and pushing undo commands)
* `src/core/tasks/__tests__/recurrence.test.ts`
* `src/core/tasks/__tests__/taskSelectors.test.ts`

### Exact Implementation Spec
1. `selectTodayTasks(tasks, todayKey)` returns active (`deletedAt === null`, not `done`/`cancelled`) tasks where ANY of:
   * `dueDate === todayKey`
   * `scheduledStart` falls on `todayKey`
   * `doToday === true`
   * `status === 'in_progress'`
   Plus a separate `overdueTasks` list (`dueDate !== null && dueDate < todayKey`) for the collapsible Overdue Banner with 1-click **"Move all overdue to Today"** / **"Move to Backlog"**.
2. `computeEffectiveEstimateMinutes(task, allTasks)`: if `task.estimateIsManualOverride` is `true` OR task has no children, returns `task.estimatedMinutes`; otherwise sums non-deleted child estimates recursively.
3. Completing a recurring task creates/advances the single next occurrence cleanly and logs completion history without stacking duplicate overdue items.
4. Unit tests MUST cover fixed weekly/monthly recurrence, completion-based recurrence (`N` days after done), missed cycle logging, parent estimate auto-sum vs manual override, and `selectTodayTasks` including `in_progress` tasks cleanly.

### Hard Task Gate (`T2.1`)
```bash
test -f src/core/tasks/recurrence.ts && test -f src/core/tasks/taskSelectors.ts && test -f src/stores/useTaskStore.ts && test -f src/core/undo/undoManager.ts
npm run typecheck && npm run lint && npm test
```

---

## T2.2: Offline NLP Quick Capture & Global Command Palette (`Ctrl+K`)

### Exact Files to Create
* `src/core/search/nlpQuickCapture.ts` (100% offline parser: extracts `today`, `tomorrow`, `next mon..sun`, `DD mon`, `5pm`/`17:30`, `45m`/`1.5h`, `!p1`..`!p4`, `#tag`, `@project`)
* `src/core/search/searchIndex.ts` (fast in-memory search index across Tasks, Projects, Tags — extensible in Phases 3–6 for Habits, Notes, Calendar)
* `src/components/common/CommandPaletteModal.tsx` (scale-in `150ms`, **0ms** result render/arrow nav, supports Quick Add Task + Jump to OS + Search)
* `src/components/common/QuickCaptureBar.tsx` (single-line zero-friction add where ONLY Title is required; live parsed preview chips below input)
* `src/core/search/__tests__/nlpQuickCapture.test.ts`

### Exact Implementation Spec
1. Input `"Revise GST tomorrow 5pm 45m #ca !p1 @Study"` MUST parse to:
   * `title`: `"Revise GST"`
   * `dueDate`: tomorrow's local `YYYY-MM-DD`
   * `scheduledStart` / `scheduledEnd`: tomorrow 17:00–17:45
   * `estimatedMinutes`: `45`
   * `tagNames`: `["ca"]`
   * `priority`: `1`
   * `projectName`: `"Study"`
2. Typing plain `"Buy milk"` with no tokens MUST work in 1 Enter press with zero required extra fields.

### Hard Task Gate (`T2.2`)
```bash
test -f src/core/search/nlpQuickCapture.ts && test -f src/components/common/CommandPaletteModal.tsx
npm run typecheck && npm run lint && npm test
```

---

## T2.3: Core Task OS Views, Virtualized Rows & Subtask Tree

### Exact Files to Create
* `src/modules/tasks/TaskOSModule.tsx` (lazy-loaded root with 2D `useSlidingPill` view switcher: `Inbox`, `Today`, `Upcoming`, `Projects`, plus gated `Kanban` & `Matrix`)
* `src/modules/tasks/components/TaskRow.tsx` (checkbox with crisp SVG strikethrough draw, priority badge, status pill when `tasks.proStatuses` ON, estimate/actual pill, focus play button hook, expand subtasks chevron)
* `src/modules/tasks/components/VirtualizedTaskList.tsx` (uses `@tanstack/react-virtual` or progressive 100-item windowing for smooth 10,000+ row scrolling)
* `src/modules/tasks/components/TodayView.tsx` (slot for Phase 03 `<TodayHabitStrip />`, WIP Limit Soft Guard banner gated by `tasks.wipLimitGuard`, Overdue Rollover banner, MIT badge)
* `src/modules/tasks/components/ProjectTreeSidebar.tsx` (Areas → Projects → Sections CRUD)

### Exact Implementation Spec
1. Inside `TaskRow`, adding a child task sets `depth = parent.depth + 1`.
   * If `useFeatureFlag('tasks.microStepsLevel2')` is `false`, hide the "+ Add Micro-step" button on `depth === 1` subtasks (existing level-2 items stay readable/preserved if toggled off).
   * Never allow `depth > 2`.
2. When all subtasks of a parent are checked off (or parent is checked off with open children) and `tasks.autoCompleteParentPrompt` is ON, show a clean non-blocking toast prompt (*"All subtasks done — complete parent?"*).

### Hard Task Gate (`T2.3`)
```bash
test -f src/modules/tasks/TaskOSModule.tsx && test -f src/modules/tasks/components/TaskRow.tsx && test -f src/modules/tasks/components/TodayView.tsx
npm run typecheck && npm run lint && npm test
```

---

## T2.4: Kanban Board, Eisenhower Matrix & Rich Task Detail Drawer

### Exact Files to Create
* `src/modules/tasks/components/KanbanBoardView.tsx` (columns for `inbox`, `todo`, `in_progress`, `waiting`, `done`; drag/drop or quick status move menu for 360px mobile accessibility)
* `src/modules/tasks/components/EisenhowerMatrixView.tsx` (2x2 grid: Urgent+Important, Not Urgent+Important, Urgent+Not Important, Delegate/Drop; 1-tap toggle `urgent`/`important`)
* `src/modules/tasks/components/TaskDetailDrawer.tsx` (single-scroll percentage modal `max-h-[96%]` on mobile, side drawer on desktop: Title, Markdown description, Status, Priority, Project/Section, Due & Time Block, Estimate + Manual Override toggle, Recurrence editor, gated Dependencies `blockedBy[]`, gated Energy Level, Tags, Linked Notes placeholder wired in Phase 06)

### Exact Implementation Spec
1. Gate `KanbanBoardView` and `EisenhowerMatrixView` tabs behind `useFeatureFlag('tasks.eisenhowerAndKanban')`.
2. Verify circular dependency prevention: Task A cannot depend on Task B if Task B (directly or transitively) depends on Task A — add a unit test in `src/core/tasks/__tests__/dependencies.test.ts`.
3. Follow `DESIGN.md` Section 8 Android IME modal rules (`max-h-[96%]`, no `dvh`, no nested scroll containers, `scrollIntoView` on focus).

### Hard Task Gate (`T2.4`)
```bash
test -f src/modules/tasks/components/KanbanBoardView.tsx && test -f src/modules/tasks/components/EisenhowerMatrixView.tsx && test -f src/modules/tasks/components/TaskDetailDrawer.tsx
! grep -rn "max-h-\[.*dvh\]" src/modules/tasks/
npm run typecheck && npm run lint && npm test
```

---

## T2.5: Safe 2-Option Project Delete Modal, Snapshot Orchestrator & Trash Bin

### Exact Files to Create / Edit
* `src/core/events/orchestrator.ts` (centralized cross-OS listener hub; handles `project:deleted` and `task:deleted` snapshot preservation in `focus_sessions` + undo support)
* `src/modules/tasks/components/DeleteProjectModal.tsx` (explicit 2-option modal: Option 1 safe button *"Delete Project & Move Tasks to Inbox"*, Option 2 `HoldToConfirmButton` *"Delete Project & Move All Tasks to Trash"*)
* `src/modules/settings/TrashBinView.tsx` (30-day soft-deleted items viewer with Restore & Permanent Delete)
* `src/App.tsx` (replace Task OS placeholder with lazy `TaskOSModule`, initialize `orchestrator` on vault unlock)
* `src/core/events/__tests__/projectDelete.test.ts`

### Exact Implementation Spec
1. Unit test in `projectDelete.test.ts` MUST verify:
   * `strategy: 'move_to_inbox'` keeps all project tasks alive with `projectId: null` and `status: 'inbox'` (for `todo` tasks) while soft-deleting the project.
   * `strategy: 'trash_tasks'` soft-deletes both project and its tasks (`deletedAt !== null`).
   * In BOTH strategies, any existing `FocusSession` referencing that project has `projectSnapshotName` rewritten to `"Deleted_<OriginalProjectName>"` and is NEVER deleted.
2. Update `memory/STATE.md`, `memory/PROJECT_MAP.md`, and `memory/CHANGELOG.md`.

### Hard Phase 02 Final Gate (MUST PASS BEFORE COMMIT)
```bash
test -f src/modules/tasks/components/DeleteProjectModal.tsx && test -f src/core/events/orchestrator.ts && test -f src/modules/settings/TrashBinView.tsx
grep -q "Deleted_" src/core/events/orchestrator.ts
npm run typecheck && npm run lint && npm test && npm run build
```
