import type { Task } from '../db/types';

export interface StaleTaskInfo {
  task: Task;
  daysUntouched: number;
}

const DAY_MS = 86_400_000;

/**
 * Returns open, non-deleted tasks untouched for >= staleDays (default 14),
 * sorted oldest-first so Weekly Review can triage them in one click.
 */
export function findStaleTasks(
  tasks: Task[],
  nowMs: number,
  staleDays = 14,
): StaleTaskInfo[] {
  const thresholdMs = staleDays * DAY_MS;
  return tasks
    .filter((t) => {
      if (t.deletedAt !== null) return false;
      if (t.status === 'done' || t.status === 'cancelled') return false;
      return nowMs - t.updatedAt >= thresholdMs;
    })
    .map((task) => ({
      task,
      daysUntouched: Math.floor((nowMs - task.updatedAt) / DAY_MS),
    }))
    .sort((a, b) => a.task.updatedAt - b.task.updatedAt);
}
