import type { ReminderTrigger } from '../db/types';
import { getPlatformBridge, type ScheduledNotificationPayload } from '../../platform/PlatformBridge';

export const ROLLING_WINDOW_DAYS = 14;
export const ROLLING_WINDOW_MS = ROLLING_WINDOW_DAYS * 86_400_000;
export const MAX_SCHEDULED_NOTIFICATIONS = 400;

/** Deterministic positive 32-bit integer hash (FNV-1a) for Android LocalNotifications IDs. */
export function hashReminderIdToInt32(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const positive = hash & 0x7fffffff;
  return positive === 0 ? 1 : positive;
}

/**
 * Selects up to `maxCount` (default 400) non-dismissed, unfired reminders
 * falling strictly within the next 14 days (protecting Android's 500-alarm cap).
 */
export function selectRolling14DayWindow(
  reminders: ReminderTrigger[],
  nowMs: number,
  maxCount = MAX_SCHEDULED_NOTIFICATIONS,
): ReminderTrigger[] {
  const windowEnd = nowMs + ROLLING_WINDOW_MS;
  return reminders
    .filter((r) => {
      if (r.deletedAt !== null || r.dismissed || r.firedAt !== null) return false;
      const fireAt = r.snoozedUntil ?? r.triggerAt;
      return fireAt > nowMs && fireAt <= windowEnd;
    })
    .sort((a, b) => (a.snoozedUntil ?? a.triggerAt) - (b.snoozedUntil ?? b.triggerAt))
    .slice(0, maxCount);
}

function channelForEntity(
  entityType: ReminderTrigger['entityType'],
): ScheduledNotificationPayload['channelId'] {
  switch (entityType) {
    case 'habit':
      return 'habit_reminders';
    case 'review':
      return 'review_nudges';
    default:
      return 'task_reminders';
  }
}

export function buildNotificationPayloads(
  reminders: ReminderTrigger[],
  nowMs: number,
  maxCount = MAX_SCHEDULED_NOTIFICATIONS,
): ScheduledNotificationPayload[] {
  return selectRolling14DayWindow(reminders, nowMs, maxCount).map((r) => ({
    id: hashReminderIdToInt32(r.id),
    reminderId: r.id,
    channelId: channelForEntity(r.entityType),
    title: r.label?.trim() || 'LifeLog OS Reminder',
    body: `Scheduled ${r.entityType.replace('_', ' ')} reminder`,
    triggerAtMs: r.snoozedUntil ?? r.triggerAt,
    entityType: r.entityType,
    entityId: r.entityId,
    actions:
      r.entityType === 'task' || r.entityType === 'habit'
        ? ['complete', 'snooze_15m', 'start_focus']
        : ['snooze_15m'],
  }));
}

/** Coordinates pushing the rolling 14-day window (max 400) to the active PlatformBridge. */
export async function syncRollingNotifications(
  reminders: ReminderTrigger[],
  nowMs = Date.now(),
): Promise<number> {
  const payloads = buildNotificationPayloads(reminders, nowMs, MAX_SCHEDULED_NOTIFICATIONS);
  const bridge = await getPlatformBridge();
  await bridge.notifications.syncScheduled(payloads);
  return payloads.length;
}
