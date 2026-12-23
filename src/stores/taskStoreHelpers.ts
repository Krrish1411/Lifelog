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
