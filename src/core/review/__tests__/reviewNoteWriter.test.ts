import { describe, expect, it } from 'vitest';
import type { ReviewRecord, Task } from '../../db/types';
import { formatDailyReviewDigest, mergeMarkedMarkdownSection } from '../reviewNoteWriter';
import { findStaleTasks } from '../staleTaskDetector';

describe('reviewNoteWriter & staleTaskDetector', () => {
  it('creates clean demarcated Markdown on an empty note', () => {
    const merged = mergeMarkedMarkdownSection('', 'daily-review', '## Daily Shutdown\nGreat day!');
    expect(merged).toContain('<!-- lifelog:daily-review:start -->');
    expect(merged).toContain('Great day!');
    expect(merged).toContain('<!-- lifelog:daily-review:end -->');
  });

  it('replaces ONLY the inner demarcated block and preserves manual user paragraphs before and after', () => {
    const existing = [
      '# Morning Thoughts',
      'Manual intro paragraph that must survive.',
      '',
      '<!-- lifelog:daily-review:start -->',
      'OLD DIGEST CONTENT',
      '<!-- lifelog:daily-review:end -->',
      '',
      '## Evening Scribbles',
      'Manual closing note that must also survive.',
    ].join('\n');

    const updated = mergeMarkedMarkdownSection(existing, 'daily-review', 'NEW DIGEST CONTENT');
    expect(updated).toContain('Manual intro paragraph that must survive.');
    expect(updated).toContain('Manual closing note that must also survive.');
    expect(updated).toContain('NEW DIGEST CONTENT');
    expect(updated).not.toContain('OLD DIGEST CONTENT');
    expect(updated.match(/<!-- lifelog:daily-review:start -->/g)).toHaveLength(1);
    expect(updated.match(/<!-- lifelog:daily-review:end -->/g)).toHaveLength(1);
  });

  it('formats daily review digest cleanly with ratings and reflection', () => {
    const review: ReviewRecord = {
      id: 'rev_1',
      schemaVersion: 1,
      createdAt: 0,
      updatedAt: 0,
      deletedAt: null,
      periodType: 'daily',
      periodKey: '2026-12-23',
      mitTaskIds: [],
      reflectionMd: 'Shipped Review OS.',
      dayRating: 5,
      energyRating: 4,
      moodRating: 5,
      linkedNoteId: null,
      metricsSnapshot: { completedTasks: 4, completedHabits: 3, netFocusSec: 5400, totalPauseSec: 300, estimateAccuracyPct: 92 },
    };
    const digest = formatDailyReviewDigest(review, { completedTaskTitles: ['Build T7.1'], mitTitles: ['Start T7.2'] });
    expect(digest).toContain('## Daily Shutdown — 2026-12-23');
    expect(digest).toContain('1h 30m');
    expect(digest).toContain('- [x] Build T7.1');
    expect(digest).toContain('- [ ] Start T7.2');
    expect(digest).toContain('Shipped Review OS.');
  });

  it('detects open tasks untouched >= 14 days sorted oldest-first', () => {
    const now = 20 * 86_400_000;
    const make = (id: `tsk_${string}`, status: Task['status'], daysAgo: number): Task => ({
      id,
      schemaVersion: 1,
      createdAt: 0,
      updatedAt: now - daysAgo * 86_400_000,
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
      blockedBy: [],
      tagIds: [],
      recurrence: null,
      missedDates: [],
      completedAt: null,
      sortOrder: 0,
    });

    const stale = findStaleTasks([make('tsk_fresh', 'todo', 5), make('tsk_done', 'done', 19), make('tsk_14', 'todo', 14), make('tsk_19', 'in_progress', 19)], now, 14);
    expect(stale.map((s) => s.task.id)).toEqual(['tsk_19', 'tsk_14']);
    expect(stale[0].daysUntouched).toBe(19);
  });
});
