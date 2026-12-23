import { describe, expect, it } from 'vitest';
import type { Task } from '../../db/types';
import { computeNextRecurrenceDate, recordMissedCycles } from '../recurrence';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'tsk_rec_1',
    schemaVersion: 1,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    title: 'Recurring',
    descriptionMd: '',
    status: 'todo',
    priority: 3,
    projectId: null,
    sectionId: null,
    parentId: null,
    depth: 0,
    dueDate: '2026-01-01',
    scheduledStart: null,
    scheduledEnd: null,
    doToday: false,
    estimatedMinutes: 30,
    estimateIsManualOverride: false,
    actualFocusSeconds: 0,
    urgent: false,
    important: false,
    energyLevel: null,
    defaultFocusPresetId: null,
    blockedBy: [],
    tagIds: [],
    recurrence: null,
    missedDates: [],
    completedAt: null,
    sortOrder: 0,
    ...overrides,
  };
}

describe('recurrence engine', () => {
  it('computes fixed weekly weekday recurrence', () => {
    // 2026-01-05 is Monday (1)
    const next = computeNextRecurrenceDate(
      { mode: 'fixed', unit: 'week', interval: 1, weekdays: [1, 3, 5] },
      '2026-01-05',
    );
    expect(next).toBe('2026-01-07'); // Wednesday
  });

  it('computes fixed monthly recurrence clamping to month end', () => {
    const next = computeNextRecurrenceDate(
      { mode: 'fixed', unit: 'month', interval: 1, monthDay: 31 },
      '2026-01-31',
    );
    expect(next).toBe('2026-02-28');
  });

  it('computes completion-based recurrence N days after done', () => {
    const completedAt = new Date(2026, 4, 10, 14, 0, 0).getTime(); // 2026-05-10
    const next = computeNextRecurrenceDate(
      { mode: 'after_completion', unit: 'day', interval: 5 },
      '2026-05-01',
      completedAt,
    );
    expect(next).toBe('2026-05-15');
  });

  it('respects endDate and returns null when exceeded', () => {
    const next = computeNextRecurrenceDate(
      { mode: 'fixed', unit: 'day', interval: 3, endDate: '2026-01-05' },
      '2026-01-04',
    );
    expect(next).toBeNull();
  });

  it('records missed cycles without duplicating tasks', () => {
    const task = makeTask({
      dueDate: '2026-01-01',
      recurrence: { mode: 'fixed', unit: 'day', interval: 1 },
    });
    const rolled = recordMissedCycles(task, '2026-01-04');
    expect(rolled).toEqual({
      dueDate: '2026-01-04',
      missedDates: ['2026-01-01', '2026-01-02', '2026-01-03'],
    });
  });
});
