import { useCalendarStore } from '../../stores/useCalendarStore';

const STORAGE_KEY = 'lifelog_review_nudge_prefs_v1';

export interface ReviewNudgePrefs {
  dailyEnabled: boolean;
  dailyTime: string; // HH:MM
  weeklyEnabled: boolean;
  weeklyDay: number; // 0 = Sunday .. 6 = Saturday
  weeklyTime: string; // HH:MM
}

export const DEFAULT_REVIEW_NUDGE_PREFS: ReviewNudgePrefs = {
  dailyEnabled: true,
  dailyTime: '21:30',
  weeklyEnabled: true,
  weeklyDay: 0,
  weeklyTime: '19:00',
};

export function loadReviewNudgePrefs(): ReviewNudgePrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_REVIEW_NUDGE_PREFS };
    const parsed = JSON.parse(raw) as Partial<ReviewNudgePrefs>;
    return {
      dailyEnabled: typeof parsed.dailyEnabled === 'boolean' ? parsed.dailyEnabled : true,
      dailyTime: typeof parsed.dailyTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.dailyTime) ? parsed.dailyTime : '21:30',
      weeklyEnabled: typeof parsed.weeklyEnabled === 'boolean' ? parsed.weeklyEnabled : true,
      weeklyDay: typeof parsed.weeklyDay === 'number' && parsed.weeklyDay >= 0 && parsed.weeklyDay <= 6 ? parsed.weeklyDay : 0,
      weeklyTime: typeof parsed.weeklyTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.weeklyTime) ? parsed.weeklyTime : '19:00',
    };
  } catch {
    return { ...DEFAULT_REVIEW_NUDGE_PREFS };
  }
}

export function saveReviewNudgePrefs(prefs: ReviewNudgePrefs): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function nextDailyTimestamp(hhmm: string, nowMs: number): number {
  const [h, m] = hhmm.split(':').map(Number);
  const target = new Date(nowMs);
  target.setHours(h, m, 0, 0);
  if (target.getTime() <= nowMs) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

function nextWeeklyTimestamp(weekday: number, hhmm: string, nowMs: number): number {
  const [h, m] = hhmm.split(':').map(Number);
  const target = new Date(nowMs);
  const diff = (weekday - target.getDay() + 7) % 7;
  target.setDate(target.getDate() + diff);
  target.setHours(h, m, 0, 0);
  if (target.getTime() <= nowMs) {
    target.setDate(target.getDate() + 7);
  }
  return target.getTime();
}

/** Replaces review nudge ReminderTriggers and resyncs the 14-day rolling scheduler. */
export async function syncReviewNudgeReminders(
  prefs: ReviewNudgePrefs,
  featureEnabled: boolean,
): Promise<void> {
  const cal = useCalendarStore.getState();
  const existingReviewRems = cal.reminders.filter(
    (r) => r.deletedAt === null && r.entityType === 'review' && (r.entityId === 'review_daily' || r.entityId === 'review_weekly'),
  );
  for (const rem of existingReviewRems) {
    await cal.deleteReminder(rem.id);
  }

  if (!featureEnabled) {
    await cal.resyncNotifications();
    return;
  }

  const now = Date.now();
  if (prefs.dailyEnabled) {
    await cal.addReminder({
      entityType: 'review',
      entityId: 'review_daily',
      triggerAt: nextDailyTimestamp(prefs.dailyTime, now),
      label: 'Daily Shutdown Review (2 min)',
    });
  }
  if (prefs.weeklyEnabled) {
    await cal.addReminder({
      entityType: 'review',
      entityId: 'review_weekly',
      triggerAt: nextWeeklyTimestamp(prefs.weeklyDay, prefs.weeklyTime, now),
      label: 'Weekly Review & Stale Task Check',
    });
  }
  await cal.resyncNotifications();
}
