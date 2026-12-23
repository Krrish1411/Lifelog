import { useState } from 'react';
import { Bell, Plus, X } from 'lucide-react';
import type { ReminderTrigger } from '../../../core/db/types';
import { useCalendarStore } from '../../../stores/useCalendarStore';

interface RemindersListEditorProps {
  entityType: ReminderTrigger['entityType'];
  entityId: string;
  anchorMs: number | null;
  defaultLabel?: string;
}

const PRESET_OFFSETS = [
  { label: 'At time', minutes: 0 },
  { label: '-10m', minutes: -10 },
  { label: '-30m', minutes: -30 },
  { label: '-1h', minutes: -60 },
  { label: '-1d', minutes: -1440 },
];

export function RemindersListEditor({
  entityType,
  entityId,
  anchorMs,
  defaultLabel,
}: RemindersListEditorProps) {
  const reminders = useCalendarStore((s) => s.reminders);
  const addReminder = useCalendarStore((s) => s.addReminder);
  const deleteReminder = useCalendarStore((s) => s.deleteReminder);
  const [customDateTime, setCustomDateTime] = useState('');

  const items = reminders
    .filter((r) => r.deletedAt === null && r.entityType === entityType && r.entityId === entityId)
    .sort((a, b) => a.triggerAt - b.triggerAt);

  const handleAddOffset = (offsetMinutes: number) => {
    if (!anchorMs) return;
    void addReminder({
      entityType,
      entityId,
      triggerAt: anchorMs + offsetMinutes * 60_000,
      offsetMinutes,
      label: defaultLabel,
    });
  };

  const handleAddExact = () => {
    if (!customDateTime) return;
    const ms = new Date(customDateTime).getTime();
    if (!Number.isFinite(ms)) return;
    void addReminder({
      entityType,
      entityId,
      triggerAt: ms,
      offsetMinutes: null,
      label: defaultLabel,
    });
    setCustomDateTime('');
  };

  return (
    <div className="space-y-2 text-xs border-t border-[var(--border-subtle)] pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ink-secondary)]">
          <Bell className="w-3.5 h-3.5" />
          <span>Reminders ({items.length})</span>
        </span>
        <span className="text-[10px] text-[var(--ink-muted)]">Unlimited • 14d OS window</span>
      </div>

      {anchorMs !== null && (
        <div className="flex flex-wrap gap-1">
          {PRESET_OFFSETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handleAddOffset(preset.minutes)}
              className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2 py-1 text-[10px] font-medium hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              +{preset.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-1.5">
        <input
          type="datetime-local"
          value={customDateTime}
          onChange={(e) => setCustomDateTime(e.target.value)}
          className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2 py-1.5 text-[11px]"
        />
        <button
          type="button"
          onClick={handleAddExact}
          className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2.5 py-1.5 font-medium"
        >
          <Plus className="w-3 h-3" />
          <span>Add</span>
        </button>
      </div>

      {items.length > 0 && (
        <div className="space-y-1">
          {items.map((rem) => {
            const label =
              rem.offsetMinutes !== null
                ? rem.offsetMinutes === 0
                  ? 'At scheduled time'
                  : `${rem.offsetMinutes}m relative`
                : new Date(rem.snoozedUntil ?? rem.triggerAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
            return (
              <div
                key={rem.id}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-input)] bg-[var(--surface-2)] px-2.5 py-1.5"
              >
                <span className="truncate tabular-nums">
                  {label}
                  {rem.dismissed ? ' (dismissed)' : ''}
                </span>
                <button
                  type="button"
                  aria-label="Remove reminder"
                  onClick={() => void deleteReminder(rem.id)}
                  className="text-[var(--ink-muted)] hover:text-[var(--status-danger)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
