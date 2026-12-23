import { describe, expect, it } from 'vitest';
import type { Habit, HabitLogEntry, VacationWindow } from '../../db/types';
import { addDaysToDateKey, parseLocalDateKey } from '../../tasks/recurrence';
import {
  computeHabitStreaks,
  computeLoopStrengthScore,
  computeWeekdayDropoff,
  isDateInVacation,
  isHabitDueOnDate,
} from '../habitMath';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  const createdAt = parseLocalDateKey('2026-01-01').getTime();
  return {
    id: 'hab_test',
    schemaVersion: 1,
    createdAt,
    updatedAt: createdAt,
    deletedAt: null,
    name: 'Test Habit',
    archetype: 'binary',
    routine: 'morning',
    colorHex: '#3B82F6',
    frequency: { type: 'daily' },
    targetValue: 1,
    miniTargetValue: null,
    tagIds: [],
    archived: false,
    sortOrder: 0,
    ...overrides,
  };
}

function makeLog(dateKey: string, status: HabitLogEntry['status'], habitId: `hab_${string}` = 'hab_test', value = 1): HabitLogEntry {
  return {
    id: `hlg_${dateKey}`,
    schemaVersion: 1,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    habitId,
    dateKey,
    status,
    value,
  };
}

describe('habitMath', () => {
  it('supports binary completion, partial mini-target streak protection, and Loop smooth decay', () => {
    const habit = makeHabit({ archetype: 'numeric', targetValue: 10, miniTargetValue: 3 });
    const logs: HabitLogEntry[] = [];
    for (let i = 0; i < 30; i++) {
      const key = addDaysToDateKey('2026-01-01', i);
      logs.push(makeLog(key, i === 15 ? 'partial' : 'completed', habit.id, i === 15 ? 3 : 10));
    }

    const todayAfterMiss = '2026-02-01'; // 2026-01-31 missed
    const streak = computeHabitStreaks(habit, logs, [], '2026-01-30');
    expect(streak.currentStreak).toBe(30);
    expect(streak.bestStreak).toBe(30);

    const scoreAfterMiss = computeLoopStrengthScore(habit, logs, [], '2026-01-31');
    expect(scoreAfterMiss).toBeGreaterThan(85);
    expect(scoreAfterMiss).toBeLessThan(100);
    expect(computeLoopStrengthScore(habit, logs, [], todayAfterMiss)).toBeLessThan(scoreAfterMiss);
  });

  it('preserves streak across Rest Day and active Vacation Window', () => {
    const habit = makeHabit();
    const logs = [
      makeLog('2026-01-01', 'completed'),
      makeLog('2026-01-02', 'skipped_rest'),
      makeLog('2026-01-05', 'completed'),
    ];
    const vacation: VacationWindow[] = [
      { id: 'vac_1', startDate: '2026-01-03', endDate: '2026-01-04', active: true },
    ];
    expect(isDateInVacation('2026-01-03', vacation)).toBe(true);
    const { currentStreak } = computeHabitStreaks(habit, logs, vacation, '2026-01-05');
    expect(currentStreak).toBe(2);
  });

  it('counts consecutive clean days for quit habits and resets on relapse', () => {
    const habit = makeHabit({ archetype: 'quit', createdAt: parseLocalDateKey('2026-01-01').getTime() });
    const logs = [makeLog('2026-01-04', 'relapsed')];
    const res = computeHabitStreaks(habit, logs, [], '2026-01-08');
    expect(res.currentStreak).toBe(4); // Jan 5,6,7,8
    expect(res.bestStreak).toBe(4);
  });

  it('evaluates duration and times_per_week scheduling', () => {
    const habit = makeHabit({
      archetype: 'duration',
      targetValue: 30,
      frequency: { type: 'times_per_week', timesPerWeek: 2 },
    });
    const logs = [
      makeLog('2026-01-05', 'completed'), // Mon
      makeLog('2026-01-06', 'completed'), // Tue
    ];
    expect(isHabitDueOnDate(habit, '2026-01-07', '2026-01-01', logs)).toBe(false);
    expect(isHabitDueOnDate(habit, '2026-01-12', '2026-01-01', logs)).toBe(true);
  });

  it('computes weekday drop-off statistics cleanly', () => {
    const habit = makeHabit();
    const logs = [makeLog('2026-01-05', 'completed')]; // Monday
    const dropoff = computeWeekdayDropoff(habit, logs, 7, '2026-01-07');
    expect(dropoff).toHaveLength(7);
    const monday = dropoff.find((d) => d.weekday === 1)!;
    expect(monday.completionPct).toBe(100);
  });
});
