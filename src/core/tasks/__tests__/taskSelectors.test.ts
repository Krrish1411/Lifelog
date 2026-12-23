import { describe, expect, it } from 'vitest';
import type { Task } from '../../db/types';
import {
  computeEffectiveEstimateMinutes,
  selectInboxTasks,
  selectTodayTasks,
} from '../taskSelectors';

function makeTask(id: `tsk_${string}`, overrides: Partial<Task> = {}): Task {
  return {
    id,
    schemaVersion: 1,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    title: id,
    descriptionMd: '',
    status: 'todo',
    priority: 3,
    projectId: null,
    sectionId: null,
    parentId: null,
    depth: 0,
    dueDate: null,
    scheduledStart: null,
    scheduledEnd: null,
    doToday: false,
    estimatedMinutes: null,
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

describe('taskSelectors', () => {
  it('selects dynamic Today tasks including in_progress and separates overdue', () => {
    const todayKey = '2026-06-15';
    const dueToday = makeTask('tsk_due', { dueDate: todayKey });
    const inProgress = makeTask('tsk_wip', { status: 'in_progress' });
    const doToday = makeTask('tsk_flag', { doToday: true });
    const overdue = makeTask('tsk_old', { dueDate: '2026-06-12' });
    const done = makeTask('tsk_done', { dueDate: todayKey, status: 'done' });

    const { todayTasks, overdueTasks } = selectTodayTasks(
      [dueToday, inProgress, doToday, overdue, done],
      todayKey,
    );
    expect(todayTasks.map((t) => t.id)).toEqual(['tsk_due', 'tsk_wip', 'tsk_flag']);
    expect(overdueTasks.map((t) => t.id)).toEqual(['tsk_old']);
  });

  it('auto-sums child estimates recursively unless manual override is active', () => {
    const parent = makeTask('tsk_p', { estimatedMinutes: 15, estimateIsManualOverride: false });
    const childA = makeTask('tsk_a', { parentId: 'tsk_p', depth: 1, estimatedMinutes: 20 });
    const childB = makeTask('tsk_b', { parentId: 'tsk_p', depth: 1, estimatedMinutes: 10 });
    const grand = makeTask('tsk_g', { parentId: 'tsk_b', depth: 2, estimatedMinutes: 35 });

    expect(computeEffectiveEstimateMinutes(parent, [parent, childA, childB, grand])).toBe(55);

    const overridden = { ...parent, estimateIsManualOverride: true, estimatedMinutes: 90 };
    expect(computeEffectiveEstimateMinutes(overridden, [overridden, childA, childB, grand])).toBe(90);
  });

  it('selects inbox tasks cleanly', () => {
    const inbox = makeTask('tsk_i', { status: 'inbox' });
    const assigned = makeTask('tsk_assigned', { status: 'todo', projectId: 'prj_1' });
    expect(selectInboxTasks([inbox, assigned]).map((t) => t.id)).toEqual(['tsk_i']);
  });
});
