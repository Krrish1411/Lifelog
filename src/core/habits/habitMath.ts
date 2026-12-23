import type { Habit, HabitLogEntry, VacationWindow } from '../db/types';
import { getIsoWeekKey, toLocalDateKey } from '../utils/dateKeys';
import { addDaysToDateKey, parseLocalDateKey } from '../tasks/recurrence';

const DAY_MS = 86_400_000;
const LOOP_MULTIPLIER = 0.948;

export function isDateInVacation(dateKey: string, windows: VacationWindow[]): boolean {
  return windows.some((w) => w.active && dateKey >= w.startDate && dateKey <= w.endDate);
}

function diffDaysLocal(fromKey: string, toKey: string): number {
  const from = parseLocalDateKey(fromKey).getTime();
  const to = parseLocalDateKey(toKey).getTime();
  return Math.round((to - from) / DAY_MS);
}

function buildLogByDate(habitId: string, logs: HabitLogEntry[]): Map<string, HabitLogEntry> {
  const map = new Map<string, HabitLogEntry>();
  for (const log of logs) {
    if (log.deletedAt !== null || log.habitId !== habitId) continue;
    map.set(log.dateKey, log);
  }
  return map;
}

export function isHabitDueOnDate(
  habit: Habit,
  dateKey: string,
  createdDateKey: string,
  logs: HabitLogEntry[] = [],
  weekStartsOn: 0 | 1 = 1,
): boolean {
  if (dateKey < createdDateKey) return false;
  const freq = habit.frequency;
  const dateObj = parseLocalDateKey(dateKey);

  switch (freq.type) {
    case 'daily':
      return true;
    case 'weekdays':
      return (freq.weekdays ?? []).includes(dateObj.getDay());
    case 'every_n_days': {
      const n = Math.max(1, Math.floor(freq.everyNDays ?? 1));
      const delta = diffDaysLocal(createdDateKey, dateKey);
      return delta >= 0 && delta % n === 0;
    }
    case 'times_per_week': {
      const target = Math.max(1, Math.floor(freq.timesPerWeek ?? 1));
      const weekKey = getIsoWeekKey(dateObj, weekStartsOn);
      let completedThisWeek = 0;
      let alreadyLoggedToday = false;
      for (const log of logs) {
        if (log.deletedAt !== null || log.habitId !== habit.id) continue;
        const logWeek = getIsoWeekKey(parseLocalDateKey(log.dateKey), weekStartsOn);
        if (logWeek !== weekKey) continue;
        if (log.dateKey === dateKey) alreadyLoggedToday = true;
        if (log.status === 'completed' || log.status === 'partial') completedThisWeek++;
      }
      return alreadyLoggedToday || completedThisWeek < target;
    }
  }
}

export function computeHabitStreaks(
  habit: Habit,
  logs: HabitLogEntry[],
  vacationWindows: VacationWindow[],
  todayKey: string,
): { currentStreak: number; bestStreak: number } {
  const createdKey = toLocalDateKey(new Date(habit.createdAt));
  if (todayKey < createdKey) return { currentStreak: 0, bestStreak: 0 };

  const byDate = buildLogByDate(habit.id, logs);
  let running = 0;
  let bestStreak = 0;
  let cursor = createdKey;
  let safety = 0;

  while (cursor <= todayKey && safety < 3650) {
    safety++;
    const log = byDate.get(cursor);
    const inVacation = isDateInVacation(cursor, vacationWindows);
    const isFreeze = inVacation || log?.status === 'skipped_rest' || log?.status === 'vacation_freeze';

    if (habit.archetype === 'quit') {
      if (log?.status === 'relapsed') {
        running = 0;
      } else {
        running++;
        if (running > bestStreak) bestStreak = running;
      }
    } else if (isFreeze) {
      // Preserves streak continuity without incrementing
    } else if (log?.status === 'completed' || log?.status === 'partial') {
      running++;
      if (running > bestStreak) bestStreak = running;
    } else if (isHabitDueOnDate(habit, cursor, createdKey, logs)) {
      const isTodayUnlogged = cursor === todayKey && !log;
      if (!isTodayUnlogged) {
        running = 0;
      }
    }

    cursor = addDaysToDateKey(cursor, 1);
  }

  return { currentStreak: running, bestStreak };
}

/**
 * Loop Habit Tracker-style exponentially weighted moving average (0..100).
 * Normalized by accumulated weight so 30 completions + 1 miss decays smoothly (~94%).
 */
export function computeLoopStrengthScore(
  habit: Habit,
  logs: HabitLogEntry[],
  vacationWindows: VacationWindow[],
  todayKey: string,
): number {
  const createdKey = toLocalDateKey(new Date(habit.createdAt));
  if (todayKey < createdKey) return 0;

  const byDate = buildLogByDate(habit.id, logs);
  const windowStart = addDaysToDateKey(todayKey, -89);
  const startKey = windowStart > createdKey ? windowStart : createdKey;

  let weightedSum = 0;
  let totalWeight = 0;
  let cursor = startKey;
  let safety = 0;

  while (cursor <= todayKey && safety < 120) {
    safety++;
    const log = byDate.get(cursor);
    const inVacation = isDateInVacation(cursor, vacationWindows);
    const isFreeze = inVacation || log?.status === 'skipped_rest' || log?.status === 'vacation_freeze';

    if (!isFreeze) {
      const due = isHabitDueOnDate(habit, cursor, createdKey, logs);
      let dayValue: number | null = null;

      if (habit.archetype === 'quit') {
        dayValue = log?.status === 'relapsed' ? 0 : 1;
      } else if (log?.status === 'completed') {
        dayValue = 1.0;
      } else if (log?.status === 'partial') {
        dayValue = 0.6;
      } else if (log?.status === 'missed') {
        dayValue = 0;
      } else if (due && cursor < todayKey) {
        dayValue = 0;
      }

      if (dayValue !== null) {
        weightedSum = weightedSum * LOOP_MULTIPLIER + dayValue * (1 - LOOP_MULTIPLIER);
        totalWeight = totalWeight * LOOP_MULTIPLIER + (1 - LOOP_MULTIPLIER);
      }
    }

    cursor = addDaysToDateKey(cursor, 1);
  }

  if (totalWeight <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((weightedSum / totalWeight) * 100)));
}

export function computeWeekdayDropoff(
  habit: Habit,
  logs: HabitLogEntry[],
  days = 90,
  todayKey: string = toLocalDateKey(),
): { weekday: number; completionPct: number; missedCount: number }[] {
  const byDate = buildLogByDate(habit.id, logs);
  const createdKey = toLocalDateKey(new Date(habit.createdAt));
  const stats = Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    scheduled: 0,
    completed: 0,
    missed: 0,
  }));

  for (let i = days - 1; i >= 0; i--) {
    const key = addDaysToDateKey(todayKey, -i);
    if (key < createdKey) continue;
    const dow = parseLocalDateKey(key).getDay();
    const log = byDate.get(key);
    if (log?.status === 'skipped_rest' || log?.status === 'vacation_freeze') continue;
    const due = isHabitDueOnDate(habit, key, createdKey, logs);
    if (!due && !log) continue;

    stats[dow].scheduled++;
    if (log?.status === 'completed' || log?.status === 'partial' || (habit.archetype === 'quit' && log?.status !== 'relapsed')) {
      stats[dow].completed++;
    } else if (key < todayKey || log?.status === 'missed' || log?.status === 'relapsed') {
      stats[dow].missed++;
    }
  }

  return stats.map((s) => ({
    weekday: s.weekday,
    completionPct: s.scheduled > 0 ? Math.round((s.completed / s.scheduled) * 100) : 100,
    missedCount: s.missed,
  }));
}
