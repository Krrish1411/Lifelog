import { useEffect, useRef, useState } from 'react';
import type { Task } from '../../../core/db/types';
import { TaskRow } from './TaskRow';

interface VirtualizedTaskListProps {
  tasks: Task[];
  allTasks: Task[];
  onSelect: (taskId: `tsk_${string}`) => void;
  emptyMessage?: string;
  mitIds?: Set<string>;
  pageSize?: number;
}

/** Progressive windowing (100 rows per slice) for smooth scrolling across 10,000+ tasks. */
export function VirtualizedTaskList({
  tasks,
  allTasks,
  onSelect,
  emptyMessage = 'No tasks here yet.',
  mitIds,
  pageSize = 100,
}: VirtualizedTaskListProps) {
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const effectiveCount = Math.min(tasks.length, Math.max(pageSize, visibleCount));

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || effectiveCount >= tasks.length || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) => Math.min(tasks.length, prev + pageSize));
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [effectiveCount, tasks.length, pageSize]);

  if (tasks.length === 0) {
    return (
      <div className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--ink-muted)]">
        {emptyMessage}
      </div>
    );
  }

  const sliced = tasks.slice(0, effectiveCount);

  return (
    <div className="space-y-2">
      {sliced.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          allTasks={allTasks}
          onSelect={onSelect}
          isMit={mitIds?.has(task.id) ?? false}
        />
      ))}

      {effectiveCount < tasks.length && (
        <div ref={sentinelRef} className="pt-2 text-center">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => Math.min(tasks.length, prev + pageSize))}
            className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]"
          >
            Show more ({tasks.length - effectiveCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
