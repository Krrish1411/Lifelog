import { describe, expect, it } from 'vitest';
import type { Task } from '../../db/types';
import { getBlockedState, wouldCreateDependencyCycle } from '../taskSelectors';

function makeTask(id: `tsk_${string}`, blockedBy: `tsk_${string}`[] = [], status: Task['status'] = 'todo'): Task {
  return {
    id,
    schemaVersion: 1,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    title: id,
    descriptionMd: '',
    status,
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
    blockedBy,
    tagIds: [],
    recurrence: null,
    missedDates: [],
    completedAt: null,
    sortOrder: 0,
  };
}

describe('task dependencies', () => {
  it('prevents direct and transitive circular dependencies', () => {
    const a = makeTask('tsk_a', ['tsk_b']);
    const b = makeTask('tsk_b', ['tsk_c']);
    const c = makeTask('tsk_c', []);
    const all = [a, b, c];

    expect(wouldCreateDependencyCycle('tsk_a', 'tsk_a', all)).toBe(true);
    expect(wouldCreateDependencyCycle('tsk_b', 'tsk_a', all)).toBe(true);
    expect(wouldCreateDependencyCycle('tsk_c', 'tsk_a', all)).toBe(true);
    expect(wouldCreateDependencyCycle('tsk_a', 'tsk_c', all)).toBe(false);
  });

  it('reports blocked state only when prerequisite is active', () => {
    const prereqDone = makeTask('tsk_1', [], 'done');
    const prereqOpen = makeTask('tsk_2', [], 'todo');
    const dependent = makeTask('tsk_3', ['tsk_1', 'tsk_2']);

    const state = getBlockedState(dependent, [prereqDone, prereqOpen, dependent]);
    expect(state.isBlocked).toBe(true);
    expect(state.blockingTaskIds).toEqual(['tsk_2']);
  });
});
