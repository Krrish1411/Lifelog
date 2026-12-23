import { useState } from 'react';
import type { Task, TaskStatus } from '../../../core/db/types';
import { useTaskStore } from '../../../stores/useTaskStore';

interface KanbanBoardViewProps {
  tasks: Task[];
  onSelect: (taskId: `tsk_${string}`) => void;
}

const COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: 'inbox', label: 'Inbox' },
  { status: 'todo', label: 'To Do' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'waiting', label: 'Waiting' },
  { status: 'done', label: 'Done' },
];

function buildStatusPatch(status: TaskStatus) {
  return { status, completedAt: status === 'done' ? Date.now() : null };
}

export function KanbanBoardView({ tasks, onSelect }: KanbanBoardViewProps) {
  const updateTask = useTaskStore((s) => s.updateTask);
  const [draggingId, setDraggingId] = useState<`tsk_${string}` | null>(null);
  const [dropStatus, setDropStatus] = useState<TaskStatus | null>(null);

  const rootTasks = tasks.filter((t) => t.deletedAt === null && t.parentId === null && t.status !== 'cancelled');

  const moveToStatus = (taskId: `tsk_${string}`, status: TaskStatus) => {
    void updateTask(taskId, buildStatusPatch(status));
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {COLUMNS.map((col) => {
        const colTasks = rootTasks.filter((t) => t.status === col.status);
        const isOver = dropStatus === col.status;
        return (
          <section
            key={col.status}
            onDragOver={(e) => {
              e.preventDefault();
              setDropStatus(col.status);
            }}
            onDragLeave={() => setDropStatus((cur) => (cur === col.status ? null : cur))}
            onDrop={(e) => {
              e.preventDefault();
              setDropStatus(null);
              if (draggingId) {
                moveToStatus(draggingId, col.status);
                setDraggingId(null);
              }
            }}
            className={`rounded-[var(--radius-card)] border p-2.5 space-y-2 min-h-[160px] transition-colors ${
              isOver ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border-subtle)] bg-[var(--surface-1)]'
            }`}
          >
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-semibold text-[var(--ink-secondary)]">{col.label}</h3>
              <span className="text-[11px] tabular-nums text-[var(--ink-muted)]">{colTasks.length}</span>
            </div>

            <div className="space-y-2">
              {colTasks.map((task) => (
                <article
                  key={task.id}
                  draggable
                  onDragStart={() => setDraggingId(task.id)}
                  onDragEnd={() => {
                    setDraggingId(null);
                    setDropStatus(null);
                  }}
                  className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] p-2.5 space-y-2 cursor-grab active:cursor-grabbing"
                >
                  <button
                    type="button"
                    onClick={() => onSelect(task.id)}
                    className="w-full text-left text-xs font-medium text-[var(--ink-primary)] break-words"
                  >
                    {task.title}
                  </button>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-[var(--ink-muted)]">P{task.priority}</span>
                    <select
                      aria-label={`Move "${task.title}" status`}
                      value={task.status}
                      onChange={(e) => moveToStatus(task.id, e.target.value as TaskStatus)}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[10px] text-[var(--ink-secondary)]"
                    >
                      {COLUMNS.map((c) => (
                        <option key={c.status} value={c.status}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                </article>
              ))}
              {colTasks.length === 0 && (
                <p className="text-[11px] text-[var(--ink-muted)] px-1 py-4 text-center">Empty</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
