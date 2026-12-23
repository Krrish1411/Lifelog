import { Bell, RefreshCw, Volume2 } from 'lucide-react';
import { getPlatformBridge, type ScheduledNotificationPayload } from '../../platform/PlatformBridge';
import { MAX_SCHEDULED_NOTIFICATIONS } from '../../core/notifications/rollingNotificationScheduler';
import { useCalendarStore } from '../../stores/useCalendarStore';
import { useUiStore } from '../../stores/useUiStore';
import { ReviewNudgeSettings } from './ReviewNudgeSettings';

const CHANNELS: { id: ScheduledNotificationPayload['channelId']; label: string; desc: string }[] = [
  { id: 'task_reminders', label: 'Task & Calendar Reminders', desc: 'Scheduled blocks and deadlines' },
  { id: 'habit_reminders', label: 'Habit Reminders', desc: 'Daily routine nudges' },
  { id: 'focus_timer', label: 'Focus Timer', desc: 'Session and break completion alerts' },
  { id: 'review_nudges', label: 'Review Nudges', desc: 'Daily, weekly, and monthly reflections' },
];

export function NotificationSettingsTab() {
  const reminders = useCalendarStore((s) => s.reminders);
  const scheduledCount = useCalendarStore((s) => s.scheduledCount);
  const resync = useCalendarStore((s) => s.resyncNotifications);
  const pushToast = useUiStore((s) => s.pushToast);

  const handleRequestPermission = async () => {
    const bridge = await getPlatformBridge();
    const granted = await bridge.notifications.requestPermission();
    pushToast({
      message: granted ? 'Notifications enabled.' : 'Notification permission was denied.',
      tone: granted ? 'success' : 'info',
    });
  };

  const handleResync = async () => {
    const count = await resync();
    pushToast({ message: `Synced ${count} upcoming reminder${count === 1 ? '' : 's'} (14-day window).`, tone: 'success' });
  };

  const handleOpenChannel = async (channelId: ScheduledNotificationPayload['channelId']) => {
    const bridge = await getPlatformBridge();
    await bridge.notifications.openAndroidChannelSettings(channelId);
    if (bridge.runtime !== 'capacitor') {
      pushToast({ message: 'Per-channel ringtones open Android system settings on mobile.', tone: 'info' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-sm font-semibold flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-[var(--accent)]" />
              <span>Notifications & 14-Day Rolling Scheduler</span>
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-1 tabular-nums">
              {reminders.filter((r) => r.deletedAt === null && !r.dismissed).length} total reminders in vault •{' '}
              <strong>{scheduledCount}/{MAX_SCHEDULED_NOTIFICATIONS}</strong> scheduled in the next 14 days.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRequestPermission()}
              className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 py-1.5 text-xs font-semibold tactile-press"
            >
              Allow Notifications
            </button>
            <button
              type="button"
              onClick={() => void handleResync()}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Resync</span>
            </button>
          </div>
        </div>

        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
          {CHANNELS.map((ch) => (
            <div key={ch.id} className="flex items-center justify-between gap-3 py-3 text-xs">
              <div>
                <p className="font-medium text-[var(--ink-primary)]">{ch.label}</p>
                <p className="text-[var(--ink-muted)]">{ch.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => void handleOpenChannel(ch.id)}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 font-medium shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Sound</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      <ReviewNudgeSettings />
    </div>
  );
}
