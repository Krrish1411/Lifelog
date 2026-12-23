import type { Task } from '../../../core/db/types';
import { useTaskStore } from '../../../stores/useTaskStore';

interface EisenhowerMatrixViewProps {
  tasks: Task[];
  onSelect: (taskId: `tsk_${string}`) => void;
}

const QUADRANTS = [
  { key: 'do', title: 'Do First', subtitle: 'Urgent + Important', urgent: true, important: true, accent: 'border-[var(--status-danger)]/50' },
  { key: 'schedule', title: 'Schedule', subtitle: 'Not Urgent + Important', urgent: false, important: true, accent: 'border-[var(--accent)]/50' },
  { key: 'delegate', title: 'Delegate', subtitle: 'Urgent + Not Important', urgent: true, important: false, accent: 'border-[var(--status-warning)]/50' },
  { key: 'drop', title: 'Delegate / Drop', subtitle: 'Not Urgent + Not Important', urgent: false, important: false, accent: 'border-[var(--border-subtle)]' },
] as const;

export function EisenhowerMatrixView({ tasks, onSelect }: EisenhowerMatrixViewProps) {
  const updateTask = useTaskStore((s) => s.updateTask);
  const active = tasks.filter(
    (t) => t.deletedAt === null && t.parentId === null && t.status !== 'done' && t.status !== 'cancelled',
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {QUADRANTS.map((q) => {
        const items = active.filter((t) => Boolean(t.urgent) === q.urgent && Boolean(t.important) === q.important);
        return (
          <section key={q.key} className={`rounded-[var(--radius-card)] border ${q.accent} bg-[var(--surface-1)] p-3.5 space-y-2.5 min-h-[160px]`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">{q.title}</h3>
                <p className="text-[11px] text-[var(--ink-muted)]">{q.subtitle}</p>
              </div>
              <span className="text-xs font-semibold tabular-nums text-[var(--ink-muted)]">{items.length}</span>
            </div>

            <div className="space-y-1.5">
              {items.map((task) => (
                <div key={task.id} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-2.5 py-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(task.id)}
                    className="flex-1 min-w-0 text-left text-xs font-medium truncate"
                  >
                    {task.title}
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void updateTask(task.id, { urgent: !task.urgent })}
                      className={`rounded px-1.5 py-1 text-[10px] font-semibold border ${task.urgent ? 'bg-[var(--status-danger)]/15 border-[var(--status-danger)] text-[var(--status-danger)]' : 'border-[var(--border-subtle)] text-[var(--ink-muted)]'}`}
                    >
                      U
                    </button>
                    <button
                      type="button"
                      onClick={() => void updateTask(task.id, { important: !task.important })}
                      className={`rounded px-1.5 py-1 text-[10px] font-semibold border ${task.important ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]' : 'border-[var(--border-subtle)] text-[var(--ink-muted)]'}`}
                    >
                      I
                    </button>
                  </div>
                </div>
              ))}
              {items.length === 0 && (
                <p className="text-[11px] text-[var(--ink-muted)] py-4 text-center">No tasks in this quadrant.</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
