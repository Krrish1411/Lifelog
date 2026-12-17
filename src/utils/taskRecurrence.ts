import type { Task } from "../types";
import { addDaysIso, dayDiff, isoDate, nextOccurrence } from "./core";

/**
 * Advances a recurring task to its next occurrence on check-off:
 * - logs completion timestamp
 * - preserves scheduled `dueTime`
 * - resets all subtasks to unchecked (`done: false, doneAt: null`)
 * - shifts multi-block calendar schedules forward by `Math.max(1, dayDelta)` and resets `done`
 */
export function completeRecurringTask(task: Task, nowMs = Date.now()): Task {
  if (!task.recurrence) return task;
  const anchor = task.due ?? isoDate(new Date(nowMs));
  const nextDue = nextOccurrence(anchor, task.recurrence);
  const delta = Math.max(1, dayDiff(anchor, nextDue));

  return {
    ...task,
    completions: [...task.completions, { at: nowMs }],
    due: nextDue,
    dueTime: task.dueTime,
    subtasks: task.subtasks.map((st) => ({
      ...st,
      done: false,
      doneAt: null,
    })),
    timeBlocks: task.timeBlocks?.map((b) => ({
      ...b,
      date: b.date ? addDaysIso(b.date, delta) : nextDue,
      done: false,
      doneAt: null,
    })),
  };
}
