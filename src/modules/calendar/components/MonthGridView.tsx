import type { CalendarEvent, Task } from '../../../core/db/types';
import { toLocalDateKey } from '../../../core/utils/dateKeys';

interface MonthGridViewProps {
  anchorDate: Date;
  todayKey: string;
  events: CalendarEvent[];
  tasks: Task[];
  onSelectDay: (date: Date) => void;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function MonthGridView({ anchorDate, todayKey, events, tasks, onSelectDay }: MonthGridViewProps) {
  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const offset = (firstOfMonth.getDay() + 6) % 7;
  const startDay = new Date(year, month, 1 - offset);

  const cells: Date[] = [];
  for (let i = 0; i < 42; i++) {
    cells.push(new Date(startDay.getFullYear(), startDay.getMonth(), startDay.getDate() + i));
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] overflow-hidden">
      <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-[var(--surface-2)] text-center text-[11px] font-medium text-[var(--ink-secondary)]">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-2">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((day) => {
          const key = toLocalDateKey(day);
          const inMonth = day.getMonth() === month;
          const isToday = key === todayKey;
          const dayEvents = events.filter((e) => e.deletedAt === null && toLocalDateKey(new Date(e.startAt)) === key);
          const dayTasks = tasks.filter(
            (t) =>
              t.deletedAt === null &&
              t.scheduledStart !== null &&
              toLocalDateKey(new Date(t.scheduledStart)) === key,
          );
          const count = dayEvents.length + dayTasks.length;
          const shownCount = Math.min(2, dayEvents.length) + Math.min(2, dayTasks.length);

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDay(day)}
              className={`min-h-[68px] sm:min-h-[84px] border-b border-r border-[var(--border-subtle)] p-1.5 text-left flex flex-col gap-1 hover:bg-[var(--surface-2)] ${
                inMonth ? 'bg-[var(--surface-1)]' : 'bg-[var(--canvas)] opacity-60'
              }`}
            >
              <span
                className={`w-6 h-6 inline-flex items-center justify-center rounded-full text-[11px] font-medium tabular-nums ${
                  isToday ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : ''
                }`}
              >
                {day.getDate()}
              </span>
              <div className="flex flex-wrap gap-1">
                {dayEvents.slice(0, 2).map((ev) => (
                  <span key={ev.id} className="truncate max-w-full rounded px-1 py-0.5 text-[9px] bg-[var(--surface-2)] text-[var(--ink-primary)] hidden sm:inline">
                    {ev.title}
                  </span>
                ))}
                {dayTasks.slice(0, 2).map((t) => (
                  <span key={t.id} className="truncate max-w-full rounded px-1 py-0.5 text-[9px] bg-[var(--accent-soft)] text-[var(--accent)] hidden sm:inline">
                    {t.title}
                  </span>
                ))}
                {count > 0 && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] sm:hidden" />}
              </div>
              {count > shownCount && <span className="text-[9px] text-[var(--ink-muted)] hidden sm:inline">+{count - shownCount} more</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
