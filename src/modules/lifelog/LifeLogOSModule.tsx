import { useMemo, useState } from 'react';
import {
  Activity,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Flame,
  MapPin,
  Moon,
  Smile,
  Timer,
  Trash2,
} from 'lucide-react';
import { PrivacyBlurText } from '../../components/common/PrivacyBlurText';
import { eventBus } from '../../core/events/eventBus';
import { shiftDateKey } from '../../core/review/reviewMetrics';
import { toLocalDateKey } from '../../core/utils/dateKeys';
import { useCalendarStore } from '../../stores/useCalendarStore';
import { useFocusStore } from '../../stores/useFocusStore';
import { useHabitStore } from '../../stores/useHabitStore';
import { useLifeLogStore } from '../../stores/useLifeLogStore';
import { useNoteStore } from '../../stores/useNoteStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { MicroLogBar } from './components/MicroLogBar';
import { buildDayTimeline, type TimelineItemKind } from './timelineBuilder';

type TimelineFilter = 'all' | 'passive' | 'manual';

const KIND_META: Record<TimelineItemKind, { label: string; Icon: typeof Activity }> = {
  task: { label: 'Task', Icon: CheckCircle2 },
  focus: { label: 'Focus', Icon: Timer },
  habit: { label: 'Habit', Icon: Flame },
  calendar: { label: 'Event', Icon: Calendar },
  note: { label: 'Note', Icon: FileText },
  sleep: { label: 'Sleep', Icon: Moon },
  mood_energy: { label: 'Check-In', Icon: Smile },
  quick_event: { label: 'Moment', Icon: Activity },
  context_tag: { label: 'Context', Icon: MapPin },
};

function fmtTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function LifeLogOSModule() {
  const [dateKey, setDateKey] = useState(() => toLocalDateKey());
  const [filter, setFilter] = useState<TimelineFilter>('all');

  const tasks = useTaskStore((s) => s.tasks);
  const focusSessions = useFocusStore((s) => s.sessions);
  const habits = useHabitStore((s) => s.habits);
  const habitLogs = useHabitStore((s) => s.logs);
  const calendarEvents = useCalendarStore((s) => s.events);
  const notes = useNoteStore((s) => s.notes);
  const lifeLogs = useLifeLogStore((s) => s.entries);
  const deleteEntry = useLifeLogStore((s) => s.deleteEntry);

  const todayKey = toLocalDateKey();

  const timeline = useMemo(
    () =>
      buildDayTimeline({
        dateKey,
        tasks,
        focusSessions,
        habits,
        habitLogs,
        calendarEvents,
        notes,
        lifeLogs,
      }),
    [dateKey, tasks, focusSessions, habits, habitLogs, calendarEvents, notes, lifeLogs],
  );

  const visible = useMemo(
    () => (filter === 'all' ? timeline : timeline.filter((item) => item.origin === filter)),
    [timeline, filter],
  );

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="w-5 h-5 text-[var(--accent)]" />
            <span>LifeLog OS</span>
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            Passive timeline stitched from your tasks, focus, habits, events & notes — zero GPS tracking.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-1">
          <button
            type="button"
            aria-label="Previous day"
            onClick={() => setDateKey((d) => shiftDateKey(d, -1))}
            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-[var(--radius-pill)] hover:bg-[var(--surface-2)]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2 text-xs font-semibold tabular-nums">{dateKey}</span>
          <button
            type="button"
            aria-label="Next day"
            onClick={() => setDateKey((d) => shiftDateKey(d, 1))}
            className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-[var(--radius-pill)] hover:bg-[var(--surface-2)]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {dateKey !== todayKey && (
            <button
              type="button"
              onClick={() => setDateKey(todayKey)}
              className="rounded-[var(--radius-pill)] bg-[var(--accent-soft)] text-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold"
            >
              Today
            </button>
          )}
        </div>
      </div>

      <MicroLogBar dateKey={dateKey} />

      <section className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-semibold tabular-nums">Timeline ({visible.length})</h2>
          <div className="flex items-center gap-1.5">
            {([
              { id: 'all', label: 'All' },
              { id: 'passive', label: 'Passive Auto' },
              { id: 'manual', label: 'Manual Logs' },
            ] as const).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`rounded-[var(--radius-pill)] border px-3 py-1 text-xs font-medium min-h-[32px] ${
                  filter === chip.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-muted)]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)] py-6 text-center">
            No timeline entries for {dateKey}. Complete a task, run a focus block, or add a quick moment above.
          </p>
        ) : (
          <ol className="relative border-l border-[var(--border-subtle)] ml-3 space-y-4 pl-5">
            {visible.map((item) => {
              const { label, Icon } = KIND_META[item.kind];
              const isManualLog = item.origin === 'manual';
              return (
                <li key={item.id} className="relative">
                  <span
                    className="absolute -left-[29px] top-1 w-4 h-4 rounded-full border-2 border-[var(--surface-1)] flex items-center justify-center"
                    style={{ backgroundColor: item.colorHex ?? 'var(--accent)' }}
                  />
                  <div className="flex items-start justify-between gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)]/60 p-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-secondary)]">
                          <Icon className="w-3.5 h-3.5" style={{ color: item.colorHex }} />
                          <span>{label}</span>
                        </span>
                        <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">{fmtTime(item.timestamp)}</span>
                      </div>

                      {item.sensitive ? (
                        <PrivacyBlurText className="text-sm font-medium text-[var(--ink-primary)] break-words">
                          {item.title}
                        </PrivacyBlurText>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (item.targetRoute === 'tasks' || item.targetRoute === 'habits' || item.targetRoute === 'focus' || item.targetRoute === 'calendar' || item.targetRoute === 'notes') {
                              eventBus.emit('nav:jump_to_entity', { entityType: item.targetRoute === 'tasks' ? 'task' : item.targetRoute === 'habits' ? 'habit' : item.targetRoute === 'notes' ? 'note' : item.targetRoute, entityId: item.entityId });
                            }
                          }}
                          className="text-left text-sm font-medium text-[var(--ink-primary)] hover:underline break-words"
                        >
                          {item.title}
                        </button>
                      )}

                      {item.subtitle && (
                        item.sensitive ? (
                          <PrivacyBlurText className="text-xs text-[var(--ink-muted)] break-words">
                            {item.subtitle}
                          </PrivacyBlurText>
                        ) : (
                          <p className="text-xs text-[var(--ink-muted)] break-words">{item.subtitle}</p>
                        )
                      )}
                    </div>

                    {isManualLog && (
                      <button
                        type="button"
                        aria-label="Delete log entry"
                        onClick={() => void deleteEntry(item.entityId as `log_${string}`)}
                        className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-muted)] hover:text-[var(--status-danger)] hover:bg-[var(--surface-1)] shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
