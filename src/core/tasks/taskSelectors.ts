import type { Task } from '../db/types';
import { toLocalDateKey } from '../utils/dateKeys';

const ACTIVE_STATUS = (t: Task) =>
  t.deletedAt === null && t.status !== 'done' && t.status !== 'cancelled';

export interface TodaySelection {
  todayTasks: Task[];
  overdueTasks: Task[];
}

export function selectTodayTasks(tasks: Task[], todayKey: string = toLocalDateKey()): TodaySelection {
  const todayTasks: Task[] = [];
  const overdueTasks: Task[] = [];

  for (const task of tasks) {
    if (!ACTIVE_STATUS(task)) continue;

    const scheduledKey =
      task.scheduledStart !== null ? toLocalDateKey(new Date(task.scheduledStart)) : null;

    const isToday =
      task.dueDate === todayKey ||
      scheduledKey === todayKey ||
      task.doToday === true ||
      task.status === 'in_progress';

    if (isToday) {
      todayTasks.push(task);
    } else if (task.dueDate !== null && task.dueDate < todayKey) {
      overdueTasks.push(task);
    }
  }

  const byOrder = (a: Task, b: Task) => a.priority - b.priority || a.sortOrder - b.sortOrder;
  return {
    todayTasks: todayTasks.sort(byOrder),
    overdueTasks: overdueTasks.sort(byOrder),
  };
}

export function selectInboxTasks(tasks: Task[]): Task[] {
  return tasks
    .filter(
      (t) =>
        ACTIVE_STATUS(t) &&
        t.parentId === null &&
        (t.status === 'inbox' || (t.projectId === null && t.dueDate === null && !t.doToday)),
    )
    .sort((a, b) => a.priority - b.priority || a.sortOrder - b.sortOrder);
}

export function selectUpcomingTasks(tasks: Task[], todayKey: string = toLocalDateKey()): Task[] {
  return tasks
    .filter((t) => ACTIVE_STATUS(t) && t.dueDate !== null && t.dueDate > todayKey)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '') || a.priority - b.priority);
}

export function getChildTasks(parentId: `tsk_${string}`, allTasks: Task[]): Task[] {
  return allTasks
    .filter((t) => t.deletedAt === null && t.parentId === parentId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
}

/**
 * If task has manual override OR no non-deleted children, returns task.estimatedMinutes.
 * Otherwise recursively sums child estimates (returns null only if no child has an estimate).
 */
export function computeEffectiveEstimateMinutes(
  task: Task,
  allTasks: Task[],
  visited = new Set<string>(),
): number | null {
  if (visited.has(task.id)) return task.estimatedMinutes;
  visited.add(task.id);

  if (task.estimateIsManualOverride) {
    return task.estimatedMinutes;
  }

  const children = allTasks.filter((t) => t.deletedAt === null && t.parentId === task.id);
  if (children.length === 0) {
    return task.estimatedMinutes;
  }

  let hasAny = false;
  let total = 0;
  for (const child of children) {
    const childEst = computeEffectiveEstimateMinutes(child, allTasks, visited);
    if (childEst !== null) {
      hasAny = true;
      total += childEst;
    }
  }
  return hasAny ? total : task.estimatedMinutes;
}

export interface BlockedState {
  isBlocked: boolean;
  blockingTaskIds: `tsk_${string}`[];
  blockingTasks: Task[];
}

export function getBlockedState(task: Task, allTasks: Task[]): BlockedState {
  if (task.blockedBy.length === 0) {
    return { isBlocked: false, blockingTaskIds: [], blockingTasks: [] };
  }
  const byId = new Map(allTasks.map((t) => [t.id, t]));
  const blockingTasks: Task[] = [];
  for (const depId of task.blockedBy) {
    const dep = byId.get(depId);
    if (dep && dep.deletedAt === null && dep.status !== 'done' && dep.status !== 'cancelled') {
      blockingTasks.push(dep);
    }
  }
  return {
    isBlocked: blockingTasks.length > 0,
    blockingTaskIds: blockingTasks.map((t) => t.id),
    blockingTasks,
  };
}

/** Returns true if adding `candidateBlockerId` to `taskId.blockedBy` would create a cycle. */
export function wouldCreateDependencyCycle(
  taskId: `tsk_${string}`,
  candidateBlockerId: `tsk_${string}`,
  allTasks: Task[],
): boolean {
  if (taskId === candidateBlockerId) return true;
  const byId = new Map(allTasks.map((t) => [t.id, t]));
  const visited = new Set<string>();
  const stack: string[] = [candidateBlockerId];

  while (stack.length > 0) {
    const currentId = stack.pop()!;
    if (currentId === taskId) return true;
    if (visited.has(currentId)) continue;
    visited.add(currentId);
    const current = byId.get(currentId as `tsk_${string}`);
    if (!current) continue;
    for (const nextDep of current.blockedBy) {
      stack.push(nextDep);
    }
  }
  return false;
}
