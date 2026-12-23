import { CalendarPlus, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import type { Task } from '../../../core/db/types';

interface UnscheduledTaskDrawerProps {
  tasks: Task[];
  onQuickSchedule: (task: Task) => void;
}

export function UnscheduledTaskDrawer({ tasks, onQuickSchedule }: UnscheduledTaskDrawerProps) {
  const [open, setOpen] = useState(true);
  const unscheduled = tasks.filter(
    (t) =>
      t.deletedAt === null &&
      t.scheduledStart === null &&
      t.status !== 'done' &&
      t.status !== 'cancelled' &&
      (t.status === 'inbox' || t.doToday || t.status === 'todo'),
  );

  return (
    <aside className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 space-y-2 lg:w-64 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between text-xs font-semibold"
      >
        <span className="tabular-nums">Unscheduled ({unscheduled.length})</span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {open && (
        <div className="space-y-1.5 max-h-56 lg:max-h-[540px] overflow-y-auto">
          {unscheduled.length === 0 ? (
            <p className="text-[11px] text-[var(--ink-muted)] py-2">All open tasks are scheduled.</p>
          ) : (
            unscheduled.map((task) => (
              <div
                key={task.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/lifelog-task-id', task.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-2.5 py-2 cursor-grab active:cursor-grabbing"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{task.title}</p>
                  <p className="text-[10px] text-[var(--ink-muted)] tabular-nums">
                    {task.estimatedMinutes ?? 30}m • P{task.priority}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onQuickSchedule(task)}
                  aria-label={`Schedule "${task.title}"`}
                  title="Schedule next available slot"
                  className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--accent)] hover:bg-[var(--accent-soft)] shrink-0"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </aside>
  );
}
