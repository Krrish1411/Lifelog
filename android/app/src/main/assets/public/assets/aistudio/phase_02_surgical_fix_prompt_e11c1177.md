# LifeLog OS — Phase 02 Surgical Fix Prompt (6 QA Blockers)

> **Target Repo:** `krrish1411/Lifelog` (`main` @ `01ef359`)  
> **Mode:** Surgical Fix Only — touch ONLY the files listed below. Do NOT refactor unrelated modules or change `src/core/db/types.ts`.  
> **Line-Cap Rule:** Every edited/created file MUST stay under the 350-line hard cap (`npm run check:lines`).

---

## Fix 1 — Hydrate `useTaskStore` on Vault Unlock & Wipe RAM on Vault Lock (`src/App.tsx`)

**Why:** Currently `useTaskStore.hydrate()` only runs when `TaskOSModule` mounts, so `Ctrl+K` search on `LauncherHome` is empty and `@Project` quick-capture creates duplicates. Worse, `useTaskStore.resetInMemory()` and `undoManager.clear()` are never called on vault lock, leaving decrypted tasks in RAM on `LockScreen`.

**File:** `src/App.tsx`

1. Add import near line 4:
```ts
import { useTaskStore } from './stores/useTaskStore';
```

2. Replace the `status !== 'unlocked'` effect (lines 73–81) with:
```ts
  useEffect(() => {
    if (status !== 'unlocked') {
      useTaskStore.getState().resetInMemory();
      undoManager.clear();
      return;
    }
    const dek = useVaultStore.getState().dek;
    if (dek && !useTaskStore.getState().hydrated) {
      void useTaskStore.getState().hydrate(dek);
    }
    const stopOrchestrator = initOrchestrator(() => useVaultStore.getState().dek);
    const stopUndo = undoManager.installKeyboardListener();
    return () => {
      stopOrchestrator();
      stopUndo();
    };
  }, [status]);
```

---

## Fix 2 — Guard Against Double `Deleted_` Prefix in `orchestrator.ts`

**Why:** `docs/specs/EVENT_BUS_AND_SYNC.md` Contract 2 requires avoiding double-prefixing (`Deleted_Deleted_...`) if a restored project/task is deleted again or already prefixed.

**File:** `src/core/events/orchestrator.ts`

1. Add this helper above `rewriteFocusSnapshotsForProject` (line 4):
```ts
function toDeletedSnapshot(label: string): string {
  return label.startsWith('Deleted_') ? label : `Deleted_${label}`;
}
```

2. Replace line 17:
```ts
      projectSnapshotName: toDeletedSnapshot(originalName),
```

3. Replace line 38:
```ts
      taskSnapshotTitle: toDeletedSnapshot(originalTitle),
```

---

## Fix 3 & Fix 4 — Soft-Delete Project Sections in IndexedDB + Add Undo Command & 5s Undo Toast to `softDeleteTask` (While Keeping `useTaskStore.ts` Under 300 Lines)

**Why:**
- `deleteProject()` removes project sections from Zustand state (`src/stores/useTaskStore.ts:208`) without soft-deleting them in IndexedDB, so orphaned sections resurrect on reload.
- `softDeleteTask()` (`src/stores/useTaskStore.ts:318-325`) violates `EVENT_BUS_AND_SYNC.md` Contract 11: it does not push an undo command to `undoManager` or trigger a 5-second Undo toast.
- `useTaskStore.ts` is already 345 lines (hard cap = 350). Extract the pure entity factory to a tiny helper file so `useTaskStore.ts` drops cleanly below 300 lines.

### Step 3A — Create `src/stores/taskStoreHelpers.ts`
Create a new file `src/stores/taskStoreHelpers.ts`:
```ts
import type { Area, GlobalTag, Project, RecurrenceRule, Section, Task, TaskPriority, TaskStatus } from '../core/db/types';
import { createEntityId } from '../core/utils/ids';

export interface CreateTaskInput {
  title: string;
  descriptionMd?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  projectId?: `prj_${string}` | null;
  sectionId?: `sec_${string}` | null;
  parentId?: `tsk_${string}` | null;
  dueDate?: string | null;
  scheduledStart?: number | null;
  scheduledEnd?: number | null;
  doToday?: boolean;
  estimatedMinutes?: number | null;
  estimateIsManualOverride?: boolean;
  urgent?: boolean;
  important?: boolean;
  energyLevel?: Task['energyLevel'];
  tagIds?: `tag_${string}`[];
  recurrence?: RecurrenceRule | null;
}

export function buildNewTask(
  input: CreateTaskInput,
  parent: Task | undefined,
  sortOrder: number,
  now = Date.now(),
): Task {
  return {
    id: createEntityId('tsk'),
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    title: input.title.trim(),
    descriptionMd: input.descriptionMd ?? '',
    status: input.status ?? (input.projectId || input.dueDate || input.doToday ? 'todo' : 'inbox'),
    priority: input.priority ?? 4,
    projectId: input.projectId ?? parent?.projectId ?? null,
    sectionId: input.sectionId ?? parent?.sectionId ?? null,
    parentId: parent?.id ?? null,
    depth: parent ? ((parent.depth + 1) as 0 | 1 | 2) : 0,
    dueDate: input.dueDate ?? null,
    scheduledStart: input.scheduledStart ?? null,
    scheduledEnd: input.scheduledEnd ?? null,
    doToday: input.doToday ?? false,
    estimatedMinutes: input.estimatedMinutes ?? null,
    estimateIsManualOverride: input.estimateIsManualOverride ?? false,
    actualFocusSeconds: 0,
    urgent: input.urgent ?? false,
    important: input.important ?? false,
    energyLevel: input.energyLevel ?? null,
    defaultFocusPresetId: null,
    blockedBy: [],
    tagIds: input.tagIds ?? [],
    recurrence: input.recurrence ?? null,
    missedDates: [],
    completedAt: null,
    sortOrder,
  };
}

export function buildArea(name: string, colorHex: string, sortOrder: number, now = Date.now()): Area {
  return { id: createEntityId('area'), schemaVersion: 1, createdAt: now, updatedAt: now, deletedAt: null, name: name.trim(), colorHex, sortOrder };
}

export function buildProject(name: string, areaId: `area_${string}` | null, colorHex: string, sortOrder: number, now = Date.now()): Project {
  return { id: createEntityId('prj'), schemaVersion: 1, createdAt: now, updatedAt: now, deletedAt: null, areaId, name: name.trim(), colorHex, archived: false, sortOrder };
}

export function buildSection(projectId: `prj_${string}`, name: string, sortOrder: number, now = Date.now()): Section {
  return { id: createEntityId('sec'), schemaVersion: 1, createdAt: now, updatedAt: now, deletedAt: null, projectId, name: name.trim(), sortOrder };
}

export function buildTag(cleanName: string, now = Date.now()): GlobalTag {
  return { id: createEntityId('tag'), schemaVersion: 1, createdAt: now, updatedAt: now, deletedAt: null, name: cleanName.toLowerCase(), displayName: cleanName };
}
```

### Step 3B — Update `src/stores/useTaskStore.ts`
1. Re-export `CreateTaskInput` and import helpers + `useUiStore`:
```ts
import { buildArea, buildNewTask, buildProject, buildSection, buildTag, type CreateTaskInput } from './taskStoreHelpers';
import { useUiStore } from './useUiStore';
export type { CreateTaskInput };
```
(Remove unused `createEntityId`, `RecurrenceRule`, `TaskPriority`, `TaskStatus` imports if unused after refactoring.)

2. Update `ensureTag`, `addArea`, `addProject`, `addSection`, and `addTask` to use `buildTag`, `buildArea`, `buildProject`, `buildSection`, and `buildNewTask`.

3. Update `deleteProject` (around lines 181–212) to also persist soft-deleted sections in IndexedDB:
```ts
  async deleteProject(projectId, strategy) {
    const project = get().projects.find((p) => p.id === projectId);
    if (!project) return;
    const now = Date.now();
    await save('projects', { ...project, deletedAt: now, updatedAt: now });
    for (const sec of get().sections) {
      if (sec.projectId === projectId) {
        await save('sections', { ...sec, deletedAt: now, updatedAt: now });
      }
    }
    const nextTasks: Task[] = [];
    for (const task of get().tasks) {
      if (task.projectId !== projectId) {
        nextTasks.push(task);
        continue;
      }
      if (strategy === 'move_to_inbox') {
        const moved: Task = {
          ...task,
          projectId: null,
          sectionId: null,
          status: task.status === 'todo' ? 'inbox' : task.status,
          updatedAt: now,
        };
        await save('tasks', moved);
        nextTasks.push(moved);
      } else {
        await save('tasks', { ...task, deletedAt: now, updatedAt: now });
      }
    }
    set((s) => ({
      projects: s.projects.filter((p) => p.id !== projectId),
      sections: s.sections.filter((sec) => sec.projectId !== projectId),
      tasks: nextTasks,
    }));
    eventBus.emit('project:deleted', { projectId, originalName: project.name, strategy });
  },
```

4. Update `softDeleteTask` signature in `TaskState` to `softDeleteTask: (taskId: \`tsk_${string}\`, recordUndo?: boolean) => Promise&lt;void&gt;;` and replace its implementation (lines 318–325) with:
```ts
  async softDeleteTask(taskId, recordUndo = true) {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;
    const now = Date.now();
    await save('tasks', { ...task, deletedAt: now, updatedAt: now });
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== taskId) }));
    eventBus.emit('task:deleted', { taskId, originalTitle: task.title });
    if (recordUndo) {
      const restore = async () => {
        const restored: Task = { ...task, deletedAt: null, updatedAt: Date.now() };
        await save('tasks', restored);
        set((s) => ({ tasks: [...s.tasks.filter((t) => t.id !== task.id), restored] }));
      };
      undoManager.push({
        label: `Delete "${task.title}"`,
        undo: restore,
        redo: () => get().softDeleteTask(task.id, false),
      });
      useUiStore.getState().pushToast(
        {
          message: `"${task.title}" moved to Trash`,
          tone: 'info',
          actionLabel: 'Undo',
          onAction: () => {
            void undoManager.undo();
          },
        },
        5000,
      );
    }
  },
```
5. In `addTask`'s `undoManager.push(...)`, pass `false` so undoing an add doesn't push a nested delete undo toast:
```ts
      undo: () => get().softDeleteTask(task.id, false),
```

---

## Fix 5 — Filter Disabled Feature-Flagged Modules in `CommandPaletteModal.tsx`

**Why:** Disabled Pro modules currently appear in `Ctrl+K` even in Essentials mode, violating `FEATURE_FLAGS.md` and `DO_NOT_BREAK.md` Invariant #3.

**File:** `src/components/common/CommandPaletteModal.tsx`

1. Add imports:
```ts
import { isFeatureEnabled } from '../../core/config/featureFlags';
import { useSettingsStore } from '../../stores/useSettingsStore';
```

2. Inside `CommandPaletteModal`, subscribe to `featureFlags`:
```ts
  const featureFlags = useSettingsStore((s) => s.settings.featureFlags);
```

3. Update the `NAV_ITEMS` loop (lines 52–56) and `useMemo` dependency array:
```ts
    for (const nav of NAV_ITEMS) {
      if (nav.flag && !isFeatureEnabled(featureFlags, nav.flag)) continue;
      if (!qLower || nav.label.toLowerCase().includes(qLower)) {
        list.push({ key: `nav_${nav.route}`, label: `Go to ${nav.label}`, subtitle: 'Module', kind: 'nav', route: nav.route });
      }
    }
```
Include `featureFlags` in the `useMemo` dependency array: `[query, tasks, projects, tags, featureFlags]`.

---

## Fix 6 — Add Parent-Checked-With-Open-Subtasks Prompt in `TaskRow.tsx`

**Why:** `PHASES/PHASE_02.md` T2.3 requires prompting in BOTH directions when `tasks.autoCompleteParentPrompt` is ON: (a) all subtasks done → offer to complete parent, and (b) parent checked off with open subtasks → offer to complete open subtasks.

**File:** `src/modules/tasks/components/TaskRow.tsx`

Replace `handleToggle` (lines 54–67) with:
```ts
  const handleToggle = async () => {
    const res = await toggleDone(task.id);
    if (!autoCompletePrompt) return;
    if (res.allSiblingsDone && res.parentId) {
      const parentId = res.parentId;
      pushToast(
        {
          message: 'All subtasks done — complete parent?',
          tone: 'success',
          actionLabel: 'Complete',
          onAction: () => {
            void toggleDone(parentId);
          },
        },
        6500,
      );
      return;
    }
    const openChildren = children.filter((c) => c.status !== 'done' && c.status !== 'cancelled');
    if (res.completed && openChildren.length > 0) {
      pushToast(
        {
          message: `Complete ${openChildren.length} open subtask${openChildren.length > 1 ? 's' : ''} too?`,
          tone: 'info',
          actionLabel: 'Complete all',
          onAction: () => {
            for (const child of openChildren) {
              void toggleDone(child.id);
            }
          },
        },
        6500,
      );
    }
  };
```

---

## Fix 7 — Add Regression Assertions to `src/core/events/__tests__/projectDelete.test.ts`

In `src/core/events/__tests__/projectDelete.test.ts`:
1. In the `move_to_inbox` test, also create a section via `addSection(project.id, 'Backlog')`, and after `deleteProject`, assert that the section in IndexedDB has `deletedAt !== null`.
2. Add a short unit test confirming `rewriteFocusSnapshotsForProject(dek, project.id, 'Deleted_Client Alpha')` does NOT double-prefix to `'Deleted_Deleted_Client Alpha'`.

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

Commit message:
```bash
git add -A
git commit -m "fix(tasks): resolve Phase 02 QA blockers (vault lock wipe, section soft-delete, undo toast, Ctrl+K flags)"
git push origin main
```
