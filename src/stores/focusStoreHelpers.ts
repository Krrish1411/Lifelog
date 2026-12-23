import type { FlowRating, FocusMode, FocusSession } from '../core/db/types';
import type { ActiveFocusRuntimeState, LiveFocusMetrics } from '../core/focus/focusEngine';
import { createEntityId } from '../core/utils/ids';
import { useTaskStore } from './useTaskStore';

export interface StartFocusInput {
  mode: FocusMode;
  linkedTaskId?: `tsk_${string}` | null;
  linkedProjectId?: `prj_${string}` | null;
  linkedHabitId?: `hab_${string}` | null;
  targetWorkSec?: number | null;
}

export interface FinishFocusOptions {
  forceSaveShort?: boolean;
  flowRating?: FlowRating | null;
  sessionNote?: string;
}

export interface ManualFocusInput {
  mode: FocusMode;
  dateKey: string;
  netWorkSec: number;
  linkedTaskId?: `tsk_${string}` | null;
  linkedProjectId?: `prj_${string}` | null;
  linkedHabitId?: `hab_${string}` | null;
  flowRating?: FlowRating | null;
  sessionNote?: string;
}

export function snapshotFocusTarget(
  linkedTaskId: `tsk_${string}` | null,
  linkedProjectId: `prj_${string}` | null,
) {
  const { tasks, projects } = useTaskStore.getState();
  const task = linkedTaskId ? tasks.find((t) => t.id === linkedTaskId) : undefined;
  const resolvedProjectId = linkedProjectId ?? task?.projectId ?? null;
  const project = resolvedProjectId ? projects.find((p) => p.id === resolvedProjectId) : undefined;
  return {
    linkedProjectId: resolvedProjectId,
    taskSnapshotTitle: task?.title ?? null,
    projectSnapshotName: project?.name ?? null,
    tagIds: task?.tagIds ? [...task.tagIds] : [],
  };
}

export function buildFocusSessionRecord(
  closed: ActiveFocusRuntimeState,
  metrics: LiveFocusMetrics,
  now: number,
  isShort: boolean,
  options: FinishFocusOptions,
): FocusSession {
  return {
    id: closed.sessionId,
    schemaVersion: 1,
    createdAt: closed.startedAt,
    updatedAt: now,
    deletedAt: null,
    mode: closed.mode,
    startedAt: closed.startedAt,
    endedAt: now,
    dateKey: closed.dateKey,
    linkedTaskId: closed.linkedTaskId,
    linkedProjectId: closed.linkedProjectId,
    linkedHabitId: closed.linkedHabitId,
    taskSnapshotTitle: closed.taskSnapshotTitle,
    projectSnapshotName: closed.projectSnapshotName,
    tagIds: closed.tagIds,
    targetWorkSec: closed.targetWorkSec,
    netWorkSec: metrics.netWorkSec,
    totalPauseSec: metrics.totalPauseSec,
    totalBreakSec: metrics.totalBreakSec,
    pauseEvents: closed.pauseEvents,
    breakEvents: closed.breakEvents,
    overtimeSec: metrics.overtimeSec,
    completed: !isShort,
    aborted: isShort,
    manualEntry: false,
    flowRating: options.flowRating ?? null,
    sessionNote: options.sessionNote?.trim() || undefined,
  };
}

export function buildManualFocusRecord(input: ManualFocusInput, now: number): FocusSession {
  const safeSec = Math.max(60, Math.floor(input.netWorkSec));
  const snap = snapshotFocusTarget(input.linkedTaskId ?? null, input.linkedProjectId ?? null);
  return {
    id: createEntityId('foc'),
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    mode: input.mode,
    startedAt: now - safeSec * 1000,
    endedAt: now,
    dateKey: input.dateKey,
    linkedTaskId: input.linkedTaskId ?? null,
    linkedProjectId: snap.linkedProjectId,
    linkedHabitId: input.linkedHabitId ?? null,
    taskSnapshotTitle: snap.taskSnapshotTitle,
    projectSnapshotName: snap.projectSnapshotName,
    tagIds: snap.tagIds,
    targetWorkSec: safeSec,
    netWorkSec: safeSec,
    totalPauseSec: 0,
    totalBreakSec: 0,
    pauseEvents: [],
    breakEvents: [],
    overtimeSec: 0,
    completed: true,
    aborted: false,
    manualEntry: true,
    flowRating: input.flowRating ?? null,
    sessionNote: input.sessionNote?.trim() || undefined,
  };
}
