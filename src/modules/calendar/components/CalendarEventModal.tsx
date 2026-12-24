import { useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import type { CalendarEvent } from '../../../core/db/types';
import { useCalendarStore } from '../../../stores/useCalendarStore';
import { RemindersListEditor } from './RemindersListEditor';

interface CalendarEventModalProps {
  open: boolean;
  event?: CalendarEvent | null;
  defaultStartMs: number;
  onClose: () => void;
}

function toLocalInputValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CalendarEventModal({ open, event, defaultStartMs, onClose }: CalendarEventModalProps) {
  const addEvent = useCalendarStore((s) => s.addEvent);
  const updateEvent = useCalendarStore((s) => s.updateEvent);
  const deleteEvent = useCalendarStore((s) => s.deleteEvent);

  const [title, setTitle] = useState(event?.title ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [location, setLocation] = useState(event?.location ?? '');
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [colorHex, setColorHex] = useState(event?.colorHex ?? '#6366F1');
  const [startStr, setStartStr] = useState(() => toLocalInputValue(event?.startAt ?? defaultStartMs));
  const [endStr, setEndStr] = useState(() => toLocalInputValue(event?.endAt ?? defaultStartMs + 60 * 60_000));

  if (!open) return null;

  const startMs = new Date(startStr).getTime();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const parsedStart = Number.isFinite(startMs) ? startMs : defaultStartMs;
    const endMsRaw = new Date(endStr).getTime();
    const parsedEnd = Number.isFinite(endMsRaw) && endMsRaw > parsedStart ? endMsRaw : parsedStart + 60 * 60_000;
    if (event) {
      await updateEvent(event.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        location: location.trim() || undefined,
        allDay,
        colorHex,
        startAt: parsedStart,
        endAt: parsedEnd,
      });
    } else {
      await addEvent({
        title: title.trim(),
        description: description.trim() || undefined,
        location: location.trim() || undefined,
        allDay,
        colorHex,
        startAt: parsedStart,
        endAt: parsedEnd,
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={onClose}>
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[96%] overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] glass-chrome shadow-[var(--shadow-modal)] animate-modal-enter p-5 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{event ? 'Edit Event' : 'New Calendar Event'}</h2>
          <div className="flex items-center gap-1">
            {event && (
              <button
                type="button"
                aria-label="Delete event"
                onClick={() => {
                  void deleteEvent(event.id);
                  onClose();
                }}
                className="p-1.5 text-[var(--status-danger)] hover:bg-[var(--surface-2)] rounded"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button type="button" aria-label="Close modal" onClick={onClose} className="p-1.5 text-[var(--ink-muted)]">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <input
          type="text"
          autoFocus
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Event title..."
          className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm font-medium outline-none focus:border-[var(--accent)]"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Start</span>
            <input
              type="datetime-local"
              value={startStr}
              onChange={(e) => setStartStr(e.target.value)}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">End</span>
            <input
              type="datetime-local"
              value={endStr}
              onChange={(e) => setEndStr(e.target.value)}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="accent-[var(--accent)]" />
            <span>All-day event</span>
          </label>
          <label className="inline-flex items-center gap-2">
            <span className="text-[var(--ink-muted)]">Color</span>
            <input type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent" />
          </label>
        </div>

        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Location (optional)"
          className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
        />

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description (optional)"
          className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
        />

        {event && (
          <RemindersListEditor
            entityType="calendar_event"
            entityId={event.id}
            anchorMs={Number.isFinite(startMs) ? startMs : event.startAt}
            defaultLabel={event.title}
          />
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium">
            Cancel
          </button>
          <button type="submit" className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold">
            {event ? 'Save Changes' : 'Create Event'}
          </button>
        </div>
      </form>
    </div>
  );
}
