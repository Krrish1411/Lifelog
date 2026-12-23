import type { RecurrenceRule, Task } from '../db/types';
import { toLocalDateKey } from '../utils/dateKeys';

/** Parse YYYY-MM-DD into a local Date at midday (avoids DST/UTC shifts). */
export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/** Add days to a YYYY-MM-DD key safely in local time. */
export function addDaysToDateKey(dateKey: string, days: number): string {
  const dt = parseLocalDateKey(dateKey);
  dt.setDate(dt.getDate() + days);
  return toLocalDateKey(dt);
}

function addMonthsClamped(date: Date, months: number, targetDay?: number): Date {
  const wantedDay = targetDay ?? date.getDate();
  const base = new Date(date.getFullYear(), date.getMonth() + months, 1, 12, 0, 0, 0);
  const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  base.setDate(Math.min(wantedDay, lastDay));
  return base;
}

function nextWeekdayDate(from: Date, intervalWeeks: number, weekdays: number[]): Date {
  const sorted = [...new Set(weekdays.filter((d) => d >= 0 && d <= 6))].sort((a, b) => a - b);
  if (sorted.length === 0) {
    const fallback = new Date(from);
    fallback.setDate(fallback.getDate() + 7 * intervalWeeks);
    return fallback;
  }
  const currentDay = from.getDay();
  const laterThisWeek = sorted.find((d) => d > currentDay);
  if (laterThisWeek !== undefined) {
    const next = new Date(from);
    next.setDate(next.getDate() + (laterThisWeek - currentDay));
    return next;
  }
  const firstNextCycle = sorted[0];
  const daysToEndOfWeek = 7 - currentDay;
  const skipWeeks = Math.max(0, intervalWeeks - 1) * 7;
  const next = new Date(from);
  next.setDate(next.getDate() + daysToEndOfWeek + skipWeeks + firstNextCycle);
  return next;
}

/**
 * Compute the next local YYYY-MM-DD occurrence for a recurring task.
 * Returns null if the next date exceeds rule.endDate.
 */
export function computeNextRecurrenceDate(
  rule: RecurrenceRule,
  currentDue: string | null,
  completedAt: number = Date.now(),
): string | null {
  const interval = Math.max(1, Math.floor(rule.interval || 1));
  const completedKey = toLocalDateKey(new Date(completedAt));
  const anchorKey = rule.mode === 'after_completion' ? completedKey : currentDue ?? completedKey;
  const anchorDate = parseLocalDateKey(anchorKey);

  let nextDate: Date;
  switch (rule.unit) {
    case 'day':
      nextDate = new Date(anchorDate);
      nextDate.setDate(nextDate.getDate() + interval);
      break;
    case 'week':
      if (rule.mode === 'fixed' && rule.weekdays && rule.weekdays.length > 0) {
        nextDate = nextWeekdayDate(anchorDate, interval, rule.weekdays);
      } else {
        nextDate = new Date(anchorDate);
        nextDate.setDate(nextDate.getDate() + 7 * interval);
      }
      break;
    case 'month':
      nextDate = addMonthsClamped(anchorDate, interval, rule.monthDay);
      break;
    case 'year':
      nextDate = addMonthsClamped(anchorDate, interval * 12, rule.monthDay ?? anchorDate.getDate());
      break;
  }

  const nextKey = toLocalDateKey(nextDate);
  if (rule.endDate && nextKey > rule.endDate) {
    return null;
  }
  return nextKey;
}

/**
 * Advances a missed fixed recurring task up to todayKey while recording missed dates
 * without duplicating overdue task items. Returns null when no update is needed.
 */
export function recordMissedCycles(
  task: Task,
  todayKey: string,
  maxSteps = 365,
): { dueDate: string; missedDates: string[] } | null {
  if (!task.recurrence || task.recurrence.mode !== 'fixed') return null;
  if (!task.dueDate || task.dueDate >= todayKey) return null;
  if (task.status === 'done' || task.status === 'cancelled' || task.deletedAt !== null) return null;

  const missedSet = new Set(task.missedDates);
  let cursor = task.dueDate;
  let steps = 0;

  while (cursor < todayKey && steps < maxSteps) {
    missedSet.add(cursor);
    const next = computeNextRecurrenceDate(task.recurrence, cursor);
    if (!next || next <= cursor) break;
    cursor = next;
    steps++;
  }

  if (cursor === task.dueDate && missedSet.size === task.missedDates.length) {
    return null;
  }

  return {
    dueDate: cursor,
    missedDates: Array.from(missedSet).sort(),
  };
}
