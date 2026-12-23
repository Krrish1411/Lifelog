import { describe, expect, it } from 'vitest';
import type { CalendarEvent, FocusSession, Habit, HabitLogEntry, LifeLogEntry, Note, Task } from '../../../core/db/types';
import { buildDayTimeline } from '../timelineBuilder';

describe('buildDayTimeline', () => {
  const dateKey = '2026-04-12';
  const baseMs = new Date(2026, 3, 12, 9, 0, 0).getTime();

  it('stitches passive and manual entries for the target date and sorts newest-first', () => {
    const tasks: Task[] = [
      {
        id: 'tsk_1',
        schemaVersion: 1,
        createdAt: baseMs,
        updatedAt: baseMs,
        deletedAt: null,
        title: 'Ship Review OS',
        descriptionMd: '',
        status: 'done',
        priority: 1,
        projectId: null,
        sectionId: null,
        parentId: null,
        depth: 0,
        dueDate: dateKey,
        scheduledStart: null,
        scheduledEnd: null,
        doToday: true,
        estimatedMinutes: 30,
        estimateIsManualOverride: false,
        actualFocusSeconds: 1500,
        urgent: false,
        important: true,
        energyLevel: null,
        defaultFocusPresetId: null,
        blockedBy: [],
        tagIds: [],
        recurrence: null,
        missedDates: [],
        completedAt: baseMs + 60 * 60_000, // 10:00
        sortOrder: 0,
      },
      {
        id: 'tsk_other_day',
        schemaVersion: 1,
        createdAt: baseMs,
        updatedAt: baseMs,
        deletedAt: null,
        title: 'Yesterday task',
        descriptionMd: '',
        status: 'done',
        priority: 2,
        projectId: null,
        sectionId: null,
        parentId: null,
        depth: 0,
        dueDate: '2026-04-11',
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
        completedAt: baseMs - 24 * 60 * 60_000,
        sortOrder: 1,
      },
    ];

    const focusSessions: FocusSession[] = [
      {
        id: 'foc_1',
        schemaVersion: 1,
        createdAt: baseMs,
        updatedAt: baseMs,
        deletedAt: null,
        mode: 'pomodoro',
        startedAt: baseMs, // 09:00
        endedAt: baseMs + 25 * 60_000,
        dateKey,
        linkedTaskId: 'tsk_1',
        linkedProjectId: null,
        linkedHabitId: null,
        taskSnapshotTitle: 'Ship Review OS',
        projectSnapshotName: null,
        tagIds: [],
        targetWorkSec: 1500,
        netWorkSec: 1500,
        totalPauseSec: 0,
        totalBreakSec: 0,
        pauseEvents: [],
        breakEvents: [],
        overtimeSec: 0,
        completed: true,
        aborted: false,
        manualEntry: false,
        flowRating: 'deep_flow',
      },
    ];

    const habits: Habit[] = [
      {
        id: 'hab_1',
        schemaVersion: 1,
        createdAt: baseMs,
        updatedAt: baseMs,
        deletedAt: null,
        name: 'Morning Walk',
        archetype: 'binary',
        routine: 'morning',
        colorHex: '#10B981',
        frequency: { type: 'daily' },
        targetValue: 1,
        miniTargetValue: null,
        tagIds: [],
        archived: false,
        sortOrder: 0,
      },
    ];

    const habitLogs: HabitLogEntry[] = [
      {
        id: 'hlg_1',
        schemaVersion: 1,
        createdAt: baseMs - 30 * 60_000,
        updatedAt: baseMs - 30 * 60_000, // 08:30
        deletedAt: null,
        habitId: 'hab_1',
        dateKey,
        status: 'completed',
        value: 1,
      },
    ];

    const calendarEvents: CalendarEvent[] = [
      {
        id: 'cal_1',
        schemaVersion: 1,
        createdAt: baseMs,
        updatedAt: baseMs,
        deletedAt: null,
        title: 'Design Sync',
        startAt: baseMs + 2 * 60 * 60_000, // 11:00
        endAt: baseMs + 3 * 60 * 60_000,
        allDay: false,
        colorHex: '#6366F1',
        recurrence: null,
        tagIds: [],
      },
    ];

    const notes: Note[] = [
      {
        id: 'not_1',
        schemaVersion: 1,
        createdAt: baseMs,
        updatedAt: baseMs + 3 * 60 * 60_000, // 12:00
        deletedAt: null,
        title: `Daily Note — ${dateKey}`,
        folderId: null,
        contentMd: '# Morning\nGood calm energy today.',
        dateKey,
        pinned: false,
        tagIds: [],
        wordCount: 5,
        readingTimeMin: 1,
      },
    ];

    const lifeLogs: LifeLogEntry[] = [
      {
        id: 'log_1',
        schemaVersion: 1,
        createdAt: baseMs,
        updatedAt: baseMs,
        deletedAt: null,
        dateKey,
        timestamp: baseMs + 4 * 60 * 60_000, // 13:00
        category: 'context_tag',
        contextLabel: 'Library',
        tagIds: [],
      },
    ];

    const result = buildDayTimeline({
      dateKey,
      tasks,
      focusSessions,
      habits,
      habitLogs,
      calendarEvents,
      notes,
      lifeLogs,
    });

    expect(result.map((i) => i.kind)).toEqual([
      'context_tag',
      'note',
      'calendar',
      'task',
      'focus',
      'habit',
    ]);
    expect(result.find((i) => i.entityId === 'tsk_other_day')).toBeUndefined();
    expect(result.find((i) => i.kind === 'context_tag')?.origin).toBe('manual');
    expect(result.find((i) => i.kind === 'note')?.sensitive).toBe(true);
    expect(result.find((i) => i.kind === 'task')?.origin).toBe('passive');
  });
});
