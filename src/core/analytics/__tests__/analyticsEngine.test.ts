import { describe, expect, it } from 'vitest';
import type { FocusSession, Habit, HabitLogEntry, LifeLogEntry, Project, Task } from '../../db/types';
import {
  computeDailySeries,
  computeEstimateVsActual,
  computeFocusSummary,
  computeHourlyHeatmap,
  computePeriodComparison,
  computeProjectTimeOfDayMatrix,
  computeTaskVelocityAndAdherence,
} from '../analyticsEngine';
import { computeCorrelations } from '../correlationEngine';

function makeSession(overrides: Partial<FocusSession>): FocusSession {
  const start = new Date(2026, 3, 10, 10, 0, 0).getTime();
  return {
    id: `foc_${Math.random().toString(36).slice(2, 8)}`,
    schemaVersion: 1,
    createdAt: start,
    updatedAt: start,
    deletedAt: null,
    mode: 'pomodoro',
    startedAt: start,
    endedAt: start + 1800_000,
    dateKey: '2026-04-10',
    linkedTaskId: null,
    linkedProjectId: null,
    linkedHabitId: null,
    taskSnapshotTitle: null,
    projectSnapshotName: null,
    tagIds: [],
    targetWorkSec: 1800,
    netWorkSec: 1800,
    totalPauseSec: 0,
    totalBreakSec: 300,
    pauseEvents: [],
    breakEvents: [{ startedAt: start, endedAt: start + 300_000, durationSec: 300, breakType: 'short' }],
    overtimeSec: 0,
    completed: true,
    aborted: false,
    manualEntry: false,
    flowRating: 'normal',
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task>): Task {
  const now = new Date(2026, 3, 10, 9, 0, 0).getTime();
  return {
    id: 'tsk_1',
    schemaVersion: 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    title: 'Sample Task',
    descriptionMd: '',
    status: 'done',
    priority: 2,
    projectId: null,
    sectionId: null,
    parentId: null,
    depth: 0,
    dueDate: '2026-04-10',
    scheduledStart: null,
    scheduledEnd: null,
    doToday: true,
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
    completedAt: now + 3600_000,
    sortOrder: 0,
    ...overrides,
  };
}

describe('analyticsEngine', () => {
  it('returns clean zeros (never NaN/Infinity) for empty sessions', () => {
    const summary = computeFocusSummary([]);
    expect(summary.totalNetWorkSec).toBe(0);
    expect(summary.avgFocusSec).toBe(0);
    expect(summary.pauseToFocusRatioPct).toBe(0);
    expect(summary.distractionBreakdown.phone.count).toBe(0);
    expect(computePeriodComparison(100, 0)).toBeNull();
    expect(computePeriodComparison(114, 100)).toBe(14);
  });

  it('keeps pause vs break separate and counts distraction tags and limit breaches', () => {
    const s = makeSession({
      netWorkSec: 1200,
      totalBreakSec: 300,
      totalPauseSec: 240,
      pauseEvents: [
        { startedAt: 0, endedAt: 180_000, durationSec: 180, distractionTag: 'phone', breachedPauseLimit: true },
        { startedAt: 200_000, endedAt: 260_000, durationSec: 60, distractionTag: 'people', breachedPauseLimit: false },
      ],
    });
    const summary = computeFocusSummary([s]);
    expect(summary.totalPauseCount).toBe(2);
    expect(summary.totalPauseSec).toBe(240);
    expect(summary.totalBreakSec).toBe(300);
    expect(summary.pauseLimitBreaches).toBe(1);
    expect(summary.pauseToFocusRatioPct).toBe(20);
    expect(summary.distractionBreakdown.phone).toEqual({ count: 1, totalSec: 180 });
    expect(summary.distractionBreakdown.people).toEqual({ count: 1, totalSec: 60 });
  });

  it('excludes unestimated tasks from accuracy math and preserves Deleted_ snapshots', () => {
    const projects: Project[] = [
      { id: 'prj_1', schemaVersion: 1, createdAt: 0, updatedAt: 0, deletedAt: null, areaId: null, name: 'Core', colorHex: '#3B82F6', archived: false, sortOrder: 0 },
    ];
    const tasks: Task[] = [
      makeTask({ id: 'tsk_est', title: 'Write spec', projectId: 'prj_1', estimatedMinutes: 50 }),
      makeTask({ id: 'tsk_no_est', title: 'Quick email', projectId: 'prj_1', estimatedMinutes: null }),
    ];
    const sessions: FocusSession[] = [
      makeSession({ linkedTaskId: 'tsk_est', linkedProjectId: 'prj_1', netWorkSec: 3840 }), // 64m vs 50m -> 1.28x bias
      makeSession({ linkedTaskId: 'tsk_no_est', linkedProjectId: 'prj_1', netWorkSec: 1200 }), // 20m unestimated
      makeSession({
        linkedTaskId: null,
        taskSnapshotTitle: 'Deleted_OldTask',
        linkedProjectId: null,
        projectSnapshotName: 'Deleted_OldProj',
        netWorkSec: 600,
      }),
    ];

    const report = computeEstimateVsActual(tasks, sessions, projects);
    expect(report.totalEstimatedMin).toBe(50);
    expect(report.totalActualEstimatedMin).toBe(64);
    expect(report.unestimatedLoggedMinutes).toBe(30); // 20m + 10m deleted snapshot
    expect(report.optimismBiasFactor).toBe(1.28);
    expect(report.biasMessage).toContain('28%');
    expect(report.perProject.some((p) => p.label === 'Deleted_OldProj' && p.isDeletedSnapshot)).toBe(true);
    expect(report.perTask.some((t) => t.label === 'Deleted_OldTask' && t.isDeletedSnapshot)).toBe(true);
  });

  it('computes peak productivity window and project time-of-day matrix', () => {
    const morning = new Date(2026, 3, 10, 9, 30, 0).getTime();
    const evening = new Date(2026, 3, 10, 19, 0, 0).getTime();
    const projects: Project[] = [
      { id: 'prj_1', schemaVersion: 1, createdAt: 0, updatedAt: 0, deletedAt: null, areaId: null, name: 'DeepWork', colorHex: '#10B981', archived: false, sortOrder: 0 },
    ];
    const sessions = [
      makeSession({ startedAt: morning, linkedProjectId: 'prj_1', netWorkSec: 3600 }),
      makeSession({ startedAt: evening, linkedProjectId: 'prj_1', netWorkSec: 900 }),
    ];
    const heat = computeHourlyHeatmap(sessions);
    expect(heat.maxScore).toBeGreaterThan(0);
    expect(heat.peakWindowLabel).toMatch(/\d{2}:00–\d{2}:00/);

    const tod = computeProjectTimeOfDayMatrix(sessions, projects);
    expect(tod[0].bestWindow).toBe('Morning');
    expect(tod[0].morningMin).toBe(60);
    expect(tod[0].eveningMin).toBe(15);
  });

  it('computes task velocity and calendar schedule adherence', () => {
    const sched = new Date(2026, 3, 10, 10, 0, 0).getTime();
    const tasks = [
      makeTask({ id: 'tsk_1', scheduledStart: sched, status: 'done' }),
      makeTask({ id: 'tsk_2', scheduledStart: sched, status: 'todo', completedAt: null }),
    ];
    const report = computeTaskVelocityAndAdherence(tasks, [], { startKey: '2026-04-10', endKey: '2026-04-10' });
    expect(report.createdCount).toBe(2);
    expect(report.completedCount).toBe(1);
    expect(report.scheduleAdherencePct).toBe(50);
  });

  it('excludes subtasks so parent tasks and subtasks are never double-counted', () => {
    const tasks = [
      makeTask({ id: 'tsk_parent', parentId: null, status: 'done' }),
      makeTask({ id: 'tsk_sub_1', parentId: 'tsk_parent', depth: 1, status: 'done' }),
      makeTask({ id: 'tsk_sub_2', parentId: 'tsk_parent', depth: 1, status: 'done' }),
    ];
    const range = { startKey: '2026-04-10', endKey: '2026-04-10', dayCount: 1 };
    const velocity = computeTaskVelocityAndAdherence(tasks, [], range);
    expect(velocity.createdCount).toBe(1);
    expect(velocity.completedCount).toBe(1);

    const series = computeDailySeries(range, [], tasks);
    expect(series).toHaveLength(1);
    expect(series[0].completedTasks).toBe(1);
  });
});

describe('correlationEngine', () => {
  it('blocks insights until at least 7 completed focus sessions exist', () => {
    const sessions = Array.from({ length: 6 }, (_, i) => makeSession({ id: `foc_${i}`, dateKey: `2026-04-0${i + 1}` }));
    const res = computeCorrelations(sessions, [], [], []);
    expect(res.ready).toBe(false);
    expect(res.currentSessions).toBe(6);
    expect(res.requiredSessions).toBe(7);
    expect(res.insights).toEqual([]);
  });

  it('surfaces habit and sleep lift insights when >= 7 sessions exist', () => {
    const habit: Habit = {
      id: 'hab_1',
      schemaVersion: 1,
      createdAt: 0,
      updatedAt: 0,
      deletedAt: null,
      name: 'Morning Run',
      archetype: 'binary',
      routine: 'morning',
      colorHex: '#10B981',
      frequency: { type: 'daily' },
      targetValue: 1,
      miniTargetValue: null,
      tagIds: [],
      archived: false,
      sortOrder: 0,
    };
    const sessions = [
      makeSession({ id: 'foc_1', dateKey: '2026-04-01', netWorkSec: 7200 }),
      makeSession({ id: 'foc_2', dateKey: '2026-04-02', netWorkSec: 7200 }),
      makeSession({ id: 'foc_3', dateKey: '2026-04-03', netWorkSec: 7200 }),
      makeSession({ id: 'foc_4', dateKey: '2026-04-04', netWorkSec: 3600 }),
      makeSession({ id: 'foc_5', dateKey: '2026-04-05', netWorkSec: 3600 }),
      makeSession({ id: 'foc_6', dateKey: '2026-04-06', netWorkSec: 3600 }),
      makeSession({ id: 'foc_7', dateKey: '2026-04-07', netWorkSec: 3600 }),
    ];
    const logs: HabitLogEntry[] = ['2026-04-01', '2026-04-02', '2026-04-03'].map((dk, i) => ({
      id: `hlg_${i}`,
      schemaVersion: 1,
      createdAt: 0,
      updatedAt: 0,
      deletedAt: null,
      habitId: 'hab_1',
      dateKey: dk,
      status: 'completed',
      value: 1,
    }));
    const lifelogs: LifeLogEntry[] = [
      { id: 'log_1', schemaVersion: 1, createdAt: 0, updatedAt: 0, deletedAt: null, dateKey: '2026-04-01', timestamp: 0, category: 'sleep', sleepDurationMin: 480, tagIds: [] },
      { id: 'log_2', schemaVersion: 1, createdAt: 0, updatedAt: 0, deletedAt: null, dateKey: '2026-04-02', timestamp: 0, category: 'sleep', sleepDurationMin: 450, tagIds: [] },
      { id: 'log_3', schemaVersion: 1, createdAt: 0, updatedAt: 0, deletedAt: null, dateKey: '2026-04-04', timestamp: 0, category: 'sleep', sleepDurationMin: 340, tagIds: [] },
      { id: 'log_4', schemaVersion: 1, createdAt: 0, updatedAt: 0, deletedAt: null, dateKey: '2026-04-05', timestamp: 0, category: 'sleep', sleepDurationMin: 360, tagIds: [] },
    ];

    const res = computeCorrelations(sessions, [habit], logs, lifelogs);
    expect(res.ready).toBe(true);
    expect(res.insights.some((i) => i.kind === 'habit_focus' && i.deltaPct === 100)).toBe(true);
    expect(res.insights.some((i) => i.kind === 'sleep_focus' && i.deltaPct === 100)).toBe(true);
  });
});
