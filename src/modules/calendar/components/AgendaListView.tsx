import { Calendar, CheckSquare, Flame } from 'lucide-react';
import type { CalendarEvent, Habit, Task } from '../../../core/db/types';
import { toLocalDateKey } from '../../../core/utils/dateKeys';

interface AgendaListViewProps {
  events: CalendarEvent[];
  tasks: Task[];
  habits: Habit[];
  showHabits: boolean;
  onEditEvent: (event: CalendarEvent) => void;
  onSelectTask: (taskId: `tsk_${string}`) => void;
}

interface AgendaRow {
  key: string;
  sortMs: number;
  dateKey: string;
  kind: 'event' | 'task' | 'habit';
  title: string;
  timeLabel: string;
  onClick?: () => void;
}

function fmtTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function AgendaListView({
  events,
  tasks,
  habits,
  showHabits,
  onEditEvent,
  onSelectTask,
}: AgendaListViewProps) {
  const rows: AgendaRow[] = [];
  const todayKey = toLocalDateKey();

  for (const ev of events) {
    if (ev.deletedAt !== null) continue;
    rows.push({
      key: ev.id,
      sortMs: ev.startAt,
      dateKey: toLocalDateKey(new Date(ev.startAt)),
      kind: 'event',
      title: ev.title,
      timeLabel: ev.allDay ? 'All day' : `${fmtTime(ev.startAt)}–${fmtTime(ev.endAt)}`,
      onClick: () => onEditEvent(ev),
    });
  }

  for (const task of tasks) {
    if (task.deletedAt !== null || task.scheduledStart === null) continue;
    const endAt = task.scheduledEnd ?? task.scheduledStart + (task.estimatedMinutes ?? 30) * 60_000;
    rows.push({
      key: task.id,
      sortMs: task.scheduledStart,
      dateKey: toLocalDateKey(new Date(task.scheduledStart)),
      kind: 'task',
      title: task.title,
      timeLabel: `${fmtTime(task.scheduledStart)}–${fmtTime(endAt)}`,
      onClick: () => onSelectTask(task.id),
    });
  }

  if (showHabits) {
    for (const habit of habits) {
      if (habit.deletedAt !== null || habit.archived || habit.calendarStartMinutes == null) continue;
      const d = new Date();
      d.setHours(0, habit.calendarStartMinutes, 0, 0);
      rows.push({
        key: `hab_${habit.id}`,
        sortMs: d.getTime(),
        dateKey: todayKey,
        kind: 'habit',
        title: habit.name,
        timeLabel: fmtTime(d.getTime()),
      });
    }
  }

  rows.sort((a, b) => a.sortMs - b.sortMs);

  if (rows.length === 0) {
    return (
      <div className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-subtle)] bg-[var(--surface-1)] p-8 text-center text-xs text-[var(--ink-muted)]">
        No scheduled items yet. Schedule a task or add a calendar event.
      </div>
    );
  }

  const groups = new Map<string, AgendaRow[]>();
  for (const row of rows) {
    const list = groups.get(row.dateKey) ?? [];
    list.push(row);
    groups.set(row.dateKey, list);
  }

  return (
    <div className="space-y-4">
      {[...groups.entries()].map(([dateKey, items]) => (
        <section key={dateKey} className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] overflow-hidden">
          <div className="bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold tabular-nums">
            {dateKey === todayKey ? `Today • ${dateKey}` : dateKey}
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {items.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[var(--surface-2)]"
              >
                <span className="flex items-center gap-2 min-w-0 text-xs font-medium">
                  {item.kind === 'event' && <Calendar className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />}
                  {item.kind === 'task' && <CheckSquare className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                  {item.kind === 'habit' && <Flame className="w-3.5 h-3.5 text-[var(--status-warning)] shrink-0" />}
                  <span className="truncate">{item.title}</span>
                </span>
                <span className="text-[11px] text-[var(--ink-muted)] tabular-nums shrink-0">{item.timeLabel}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
