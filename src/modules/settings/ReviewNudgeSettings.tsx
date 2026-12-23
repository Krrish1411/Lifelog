import { useState } from 'react';
import { CalendarClock, Check } from 'lucide-react';
import {
  loadReviewNudgePrefs,
  saveReviewNudgePrefs,
  syncReviewNudgeReminders,
  type ReviewNudgePrefs,
} from '../../core/review/reviewNudgePrefs';
import { useFeatureFlag } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function ReviewNudgeSettings() {
  const enabled = useFeatureFlag('review.nudgeNotifications');
  const pushToast = useUiStore((s) => s.pushToast);

  const [prefs, setPrefs] = useState<ReviewNudgePrefs>(() => loadReviewNudgePrefs());
  const [saving, setSaving] = useState(false);

  if (!enabled) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      saveReviewNudgePrefs(prefs);
      await syncReviewNudgeReminders(prefs, true);
      pushToast({ message: 'Review nudge schedule synced into 14-day window.', tone: 'success' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
      <div className="flex items-start justify-between flex-wrap gap-2">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <CalendarClock className="w-4 h-4 text-[var(--accent)]" />
            <span>Review Nudge Schedule</span>
          </h3>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Syncs Daily Shutdown and Weekly Review reminders into the 14-day rolling scheduler.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 py-1.5 text-xs font-semibold tactile-press disabled:opacity-60 min-h-[36px]"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{saving ? 'Syncing...' : 'Apply Schedule'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 space-y-2 text-xs">
          <label className="flex items-center justify-between gap-2 font-medium">
            <span>Daily Shutdown Nudge</span>
            <input
              type="checkbox"
              checked={prefs.dailyEnabled}
              onChange={(e) => setPrefs((p) => ({ ...p, dailyEnabled: e.target.checked }))}
              className="accent-[var(--accent)] w-4 h-4"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-[var(--ink-secondary)]">
            <span>Reminder time</span>
            <input
              type="time"
              value={prefs.dailyTime}
              disabled={!prefs.dailyEnabled}
              onChange={(e) => setPrefs((p) => ({ ...p, dailyTime: e.target.value }))}
              className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2 py-1 text-xs tabular-nums disabled:opacity-50"
            />
          </label>
        </div>

        <div className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 space-y-2 text-xs">
          <label className="flex items-center justify-between gap-2 font-medium">
            <span>Weekly Review Nudge</span>
            <input
              type="checkbox"
              checked={prefs.weeklyEnabled}
              onChange={(e) => setPrefs((p) => ({ ...p, weeklyEnabled: e.target.checked }))}
              className="accent-[var(--accent)] w-4 h-4"
            />
          </label>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={prefs.weeklyDay}
              disabled={!prefs.weeklyEnabled}
              onChange={(e) => setPrefs((p) => ({ ...p, weeklyDay: Number(e.target.value) }))}
              aria-label="Weekly review day"
              className="flex-1 min-w-[110px] rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2 py-1 text-xs disabled:opacity-50"
            >
              {WEEKDAYS.map((day, idx) => (
                <option key={day} value={idx}>{day}</option>
              ))}
            </select>
            <input
              type="time"
              value={prefs.weeklyTime}
              disabled={!prefs.weeklyEnabled}
              onChange={(e) => setPrefs((p) => ({ ...p, weeklyTime: e.target.value }))}
              aria-label="Weekly review time"
              className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2 py-1 text-xs tabular-nums disabled:opacity-50"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
