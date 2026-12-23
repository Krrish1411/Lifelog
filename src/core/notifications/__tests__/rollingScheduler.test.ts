import { describe, expect, it } from 'vitest';
import type { ReminderTrigger } from '../../db/types';
import {
  buildNotificationPayloads,
  hashReminderIdToInt32,
  MAX_SCHEDULED_NOTIFICATIONS,
  selectRolling14DayWindow,
} from '../rollingNotificationScheduler';

const NOW = 1_750_000_000_000;
const DAY_MS = 86_400_000;

function makeReminder(id: string, offsetMs: number, overrides: Partial<ReminderTrigger> = {}): ReminderTrigger {
  return {
    id: `rem_${id}`,
    schemaVersion: 1,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    entityType: 'task',
    entityId: `tsk_${id}`,
    triggerAt: NOW + offsetMs,
    offsetMinutes: null,
    label: `Reminder ${id}`,
    firedAt: null,
    snoozedUntil: null,
    dismissed: false,
    ...overrides,
  };
}

describe('rollingNotificationScheduler', () => {
  it('caps 600 reminders across 30 days to earliest <= 400 inside 14 days and excludes past/dismissed', () => {
    const all: ReminderTrigger[] = [];
    // 500 future reminders spaced 30 min inside ~10.4 days + 100 beyond 14 days
    for (let i = 1; i <= 500; i++) {
      all.push(makeReminder(`in_${i}`, i * 30 * 60_000));
    }
    for (let i = 1; i <= 100; i++) {
      all.push(makeReminder(`far_${i}`, (15 + i * 0.1) * DAY_MS));
    }
    // Excluded: past, dismissed, already fired, deleted
    all.push(makeReminder('past', -60_000));
    all.push(makeReminder('dismissed', 60_000, { dismissed: true }));
    all.push(makeReminder('fired', 120_000, { firedAt: NOW - 1000 }));
    all.push(makeReminder('deleted', 180_000, { deletedAt: NOW - 1000 }));

    const selected = selectRolling14DayWindow(all, NOW, MAX_SCHEDULED_NOTIFICATIONS);
    expect(selected).toHaveLength(400);
    expect(selected[0].id).toBe('rem_in_1');
    expect(selected[399].id).toBe('rem_in_400');

    const ids = new Set(selected.map((r) => r.id));
    expect(ids.has('rem_past')).toBe(false);
    expect(ids.has('rem_dismissed')).toBe(false);
    expect(ids.has('rem_fired')).toBe(false);
    expect(ids.has('rem_deleted')).toBe(false);
    expect(selected.every((r) => (r.snoozedUntil ?? r.triggerAt) <= NOW + 14 * DAY_MS)).toBe(true);
  });

  it('uses snoozedUntil as effectiveFireAt when sorting', () => {
    const r1 = makeReminder('a', 10 * 60_000, { snoozedUntil: NOW + 60 * 60_000 });
    const r2 = makeReminder('b', 30 * 60_000);
    const ordered = selectRolling14DayWindow([r1, r2], NOW);
    expect(ordered.map((r) => r.id)).toEqual(['rem_b', 'rem_a']);
  });

  it('produces deterministic positive 32-bit hashes and action sets', () => {
    const h1 = hashReminderIdToInt32('rem_abc');
    const h2 = hashReminderIdToInt32('rem_abc');
    expect(h1).toBe(h2);
    expect(h1).toBeGreaterThan(0);
    expect(h1).toBeLessThanOrEqual(0x7fffffff);

    const payloads = buildNotificationPayloads([makeReminder('task1', 60_000)], NOW);
    expect(payloads[0].actions).toEqual(['complete', 'snooze_15m', 'start_focus']);
  });
});
