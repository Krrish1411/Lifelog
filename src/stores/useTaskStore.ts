import { create } from 'zustand';
import type { Area, GlobalTag, Project, RecurrenceRule, Section, Task, TaskPriority, TaskStatus } from '../core/db/types';
import { getAllEncrypted, putEncrypted } from '../core/db/vaultDb';
import { eventBus } from '../core/events/eventBus';
import { createEntityId } from '../core/utils/ids';
import { toLocalDateKey } from '../core/utils/dateKeys';
import { computeNextRecurrenceDate, recordMissedCycles } from '../core/tasks/recurrence';
import { wouldCreateDependencyCycle } from '../core/tasks/taskSelectors';
import { undoManager } from '../core/undo/undoManager';
import { useVaultStore } from './useVaultStore';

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

interface TaskState {
  areas: Area[];
  projects: Project[];
  sections: Section[];
  tasks: Task[];
  tags: GlobalTag[];
  hydrated: boolean;
  hydrate: (dek: CryptoKey) => Promise<void>;
  resetInMemory: () => void;
  ensureTag: (name: string) => Promise<GlobalTag>;
  addArea: (name: string, colorHex?: string) => Promise<Area>;
  addProject: (name: string, areaId?: `area_${string}` | null, colorHex?: string) => Promise<Project>;
  renameProject: (projectId: `prj_${string}`, name: string) => Promise<void>;
  addSection: (projectId: `prj_${string}`, name: string) => Promise<Section>;
  deleteProject: (projectId: `prj_${string}`, strategy: 'move_to_inbox' | 'trash_tasks') => Promise<void>;
  addTask: (input: CreateTaskInput) => Promise<Task | null>;
  updateTask: (taskId: `tsk_${string}`, patch: Partial<Task>, recordUndo?: boolean) => Promise<boolean>;
  toggleTaskDone: (taskId: `tsk_${string}`) => Promise<{ completed: boolean; allSiblingsDone: boolean; parentId: `tsk_${string}` | null }>;
  softDeleteTask: (taskId: `tsk_${string}`) => Promise<void>;
  moveOverdueTasks: (mode: 'today' | 'backlog', todayKey?: string) => Promise<number>;
}

const getDek = () => useVaultStore.getState().dek;

async function save<T extends Task | Area | Project | Section | GlobalTag>(
  store: 'areas' | 'projects' | 'sections' | 'tasks' | 'tags',
  entity: T,
) {
  const dek = getDek();
  if (dek) await putEncrypted(dek, store, entity);
}

export const useTaskStore = create<TaskState>((set, get) => ({
  areas: [],
  projects: [],
  sections: [],
  tasks: [],
  tags: [],
  hydrated: false,

  async hydrate(dek) {
    const [areas, projects, sections, tasks, tags] = await Promise.all([
      getAllEncrypted<Area>(dek, 'areas', false),
      getAllEncrypted<Project>(dek, 'projects', false),
      getAllEncrypted<Section>(dek, 'sections', false),
      getAllEncrypted<Task>(dek, 'tasks', false),
      getAllEncrypted<GlobalTag>(dek, 'tags', false),
    ]);
    const todayKey = toLocalDateKey();
    const rolledTasks = await Promise.all(
      tasks.map(async (task) => {
        const rolled = recordMissedCycles(task, todayKey);
        if (!rolled) return task;
        const next: Task = { ...task, dueDate: rolled.dueDate, missedDates: rolled.missedDates, updatedAt: Date.now() };
        await putEncrypted(dek, 'tasks', next);
        return next;
      }),
    );
    set({ areas, projects, sections, tasks: rolledTasks, tags, hydrated: true });
  },

  resetInMemory() {
    set({ areas: [], projects: [], sections: [], tasks: [], tags: [], hydrated: false });
  },

  async ensureTag(rawName) {
    const clean = rawName.trim().replace(/^#/, '');
    const normalized = clean.toLowerCase();
    const existing = get().tags.find((t) => t.name === normalized);
    if (existing) return existing;
    const now = Date.now();
    const tag: GlobalTag = {
      id: createEntityId('tag'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      name: normalized,
      displayName: clean,
    };
    await save('tags', tag);
    set((s) => ({ tags: [...s.tags, tag] }));
    return tag;
  },

  async addArea(name, colorHex = '#3B82F6') {
    const now = Date.now();
    const area: Area = {
      id: createEntityId('area'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      name: name.trim(),
      colorHex,
      sortOrder: get().areas.length,
    };
    await save('areas', area);
    set((s) => ({ areas: [...s.areas, area] }));
    eventBus.emit('data:mutated', { storeName: 'areas', entityId: area.id, action: 'upsert' });
    return area;
  },

  async addProject(name, areaId = null, colorHex = '#6366F1') {
    const now = Date.now();
    const project: Project = {
      id: createEntityId('prj'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      areaId,
      name: name.trim(),
      colorHex,
      archived: false,
      sortOrder: get().projects.length,
    };
    await save('projects', project);
    set((s) => ({ projects: [...s.projects, project] }));
    eventBus.emit('data:mutated', { storeName: 'projects', entityId: project.id, action: 'upsert' });
    return project;
  },

  async renameProject(projectId, name) {
    const existing = get().projects.find((p) => p.id === projectId);
    if (!existing || !name.trim()) return;
    const next: Project = { ...existing, name: name.trim(), updatedAt: Date.now() };
    await save('projects', next);
    set((s) => ({ projects: s.projects.map((p) => (p.id === projectId ? next : p)) }));
  },

  async addSection(projectId, name) {
    const now = Date.now();
    const section: Section = {
      id: createEntityId('sec'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      projectId,
      name: name.trim(),
      sortOrder: get().sections.filter((s) => s.projectId === projectId).length,
    };
    await save('sections', section);
    set((s) => ({ sections: [...s.sections, section] }));
    return section;
  },

  async deleteProject(projectId, strategy) {
    const project = get().projects.find((p) => p.id === projectId);
    if (!project) return;
    const now = Date.now();
    await save('projects', { ...project, deletedAt: now, updatedAt: now });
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

  async addTask(input) {
    const title = input.title.trim();
    if (!title) return null;
    const parent = input.parentId ? get().tasks.find((t) => t.id === input.parentId) : undefined;
    if (parent && parent.depth >= 2) return null;
    const now = Date.now();
    const task: Task = {
      id: createEntityId('tsk'),
      schemaVersion: 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      title,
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
      sortOrder: get().tasks.length,
    };
    await save('tasks', task);
    set((s) => ({ tasks: [...s.tasks, task] }));
    eventBus.emit('task:created', { taskId: task.id });
    undoManager.push({
      label: `Add "${task.title}"`,
      undo: () => get().softDeleteTask(task.id),
      redo: async () => {
        const restored: Task = { ...task, deletedAt: null, updatedAt: Date.now() };
        await save('tasks', restored);
        set((s) => ({ tasks: [...s.tasks.filter((t) => t.id !== task.id), restored] }));
      },
    });
    return task;
  },

  async updateTask(taskId, patch, recordUndo = true) {
    const prev = get().tasks.find((t) => t.id === taskId);
    if (!prev) return false;
    if (patch.blockedBy?.some((depId) => wouldCreateDependencyCycle(taskId, depId, get().tasks))) return false;
    const next: Task = { ...prev, ...patch, updatedAt: Date.now() };
    await save('tasks', next);
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? next : t)) }));
    eventBus.emit('task:updated', { taskId, changedFields: Object.keys(patch) });
    if (recordUndo) {
      undoManager.push({
        label: `Update "${prev.title}"`,
        undo: async () => {
          await save('tasks', { ...prev, updatedAt: Date.now() });
          set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? prev : t)) }));
        },
        redo: async () => {
          await save('tasks', { ...next, updatedAt: Date.now() });
          set((s) => ({ tasks: s.tasks.map((t) => (t.id === taskId ? next : t)) }));
        },
      });
    }
    return true;
  },

  async toggleTaskDone(taskId) {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return { completed: false, allSiblingsDone: false, parentId: null };
    const now = Date.now();
    const completing = task.status !== 'done';
    if (completing && task.recurrence) {
      const nextDue = computeNextRecurrenceDate(task.recurrence, task.dueDate, now);
      if (nextDue) {
        await get().updateTask(taskId, { dueDate: nextDue, status: 'todo', completedAt: now, doToday: false });
        eventBus.emit('task:completed', { taskId, completedAt: now });
        return { completed: true, allSiblingsDone: false, parentId: task.parentId };
      }
    }
    await get().updateTask(taskId, { status: completing ? 'done' : 'todo', completedAt: completing ? now : null });
    if (completing) eventBus.emit('task:completed', { taskId, completedAt: now });
    if (completing && task.parentId) {
      const siblings = get().tasks.filter((t) => t.deletedAt === null && t.parentId === task.parentId);
      const parent = get().tasks.find((t) => t.id === task.parentId);
      return {
        completed: true,
        allSiblingsDone: siblings.length > 0 && siblings.every((t) => t.status === 'done') && parent?.status !== 'done',
        parentId: task.parentId,
      };
    }
    return { completed: completing, allSiblingsDone: false, parentId: task.parentId };
  },

  async softDeleteTask(taskId) {
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return;
    const now = Date.now();
    await save('tasks', { ...task, deletedAt: now, updatedAt: now });
    set((s) => ({ tasks: s.tasks.filter((t) => t.id !== taskId) }));
    eventBus.emit('task:deleted', { taskId, originalTitle: task.title });
  },

  async moveOverdueTasks(mode, todayKey = toLocalDateKey()) {
    const overdue = get().tasks.filter(
      (t) => t.deletedAt === null && t.status !== 'done' && t.status !== 'cancelled' && t.dueDate !== null && t.dueDate < todayKey,
    );
    const now = Date.now();
    const map = new Map<string, Task>();
    for (const t of overdue) {
      const next: Task =
        mode === 'today'
          ? { ...t, dueDate: todayKey, doToday: true, updatedAt: now }
          : { ...t, dueDate: null, doToday: false, status: t.status === 'todo' ? 'inbox' : t.status, updatedAt: now };
      map.set(t.id, next);
      await save('tasks', next);
    }
    set((s) => ({ tasks: s.tasks.map((t) => map.get(t.id) ?? t) }));
    return overdue.length;
  },
}));
