import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import type { Task } from '../../../core/db/types';
import { toLocalDateKey } from '../../../core/utils/dateKeys';
import { computeEffectiveEstimateMinutes, selectTodayTasks } from '../../../core/tasks/taskSelectors';
import { useFeatureFlag, useSettingsStore } from '../../../stores/useSettingsStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { QuickCaptureBar } from '../../../components/common/QuickCaptureBar';
import { VirtualizedTaskList } from './VirtualizedTaskList';

interface TodayViewProps {
  tasks: Task[];
  onSelect: (taskId: `tsk_${string}`) => void;
}

export function TodayView({ tasks, onSelect }: TodayViewProps) {
  const [overdueOpen, setOverdueOpen] = useState(true);
  const [habitStripOpen, setHabitStripOpen] = useState(false);

  const settings = useSettingsStore((s) => s.settings);
  const wipGuardOn = useFeatureFlag('tasks.wipLimitGuard');
  const showHabitStrip = useFeatureFlag('tasks.todayHabitStrip');
  const moveOverdue = useTaskStore((s) => s.moveOverdueTasks);

  const todayKey = toLocalDateKey();
  const { todayTasks, overdueTasks } = selectTodayTasks(tasks, todayKey);
  const topLevelToday = todayTasks.filter((t) => t.parentId === null);

  const totalMinutes = topLevelToday.reduce(
    (sum, t) => sum + (computeEffectiveEstimateMinutes(t, tasks) ?? 0),
    0,
  );
  const exceedsCount = wipGuardOn && topLevelToday.length > settings.dailyWipTaskLimit;
  const exceedsHours = wipGuardOn && totalMinutes > settings.dailyWipHoursLimit * 60;
  const mitIds = new Set(topLevelToday.filter((t) => t.priority === 1).slice(0, 3).map((t) => t.id));

  return (
    <div className="space-y-4">
      <QuickCaptureBar defaultDueDate={todayKey} defaultDoToday placeholder="Add task for Today..." />

      {showHabitStrip && (
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-4 py-2.5">
          <button
            type="button"
            onClick={() => setHabitStripOpen((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-medium text-[var(--ink-secondary)]"
          >
            <span>Today&apos;s Habits Strip</span>
            {habitStripOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
          {habitStripOpen && (
            <p className="mt-2 text-xs text-[var(--ink-muted)]">
              Habit OS quick-check strip activates in Phase 03.
            </p>
          )}
        </div>
      )}

      {(exceedsCount || exceedsHours) && (
        <div className="flex items-start gap-2.5 rounded-[var(--radius-card)] border border-[var(--status-warning)] bg-[var(--surface-1)] px-4 py-3 text-xs">
          <AlertTriangle className="w-4 h-4 text-[var(--status-warning)] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-[var(--ink-primary)]">WIP Soft Guard</p>
            <p className="text-[var(--ink-secondary)] tabular-nums">
              {topLevelToday.length} tasks ({(totalMinutes / 60).toFixed(1)}h planned) exceeds your limit of {settings.dailyWipTaskLimit} tasks / {settings.dailyWipHoursLimit}h.
            </p>
          </div>
        </div>
      )}

      {overdueTasks.length > 0 && (
        <div className="rounded-[var(--radius-card)] border border-[var(--status-danger)]/40 bg-[var(--surface-1)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setOverdueOpen((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--status-danger)]"
            >
              {overdueOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              <span>Overdue ({overdueTasks.length})</span>
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void moveOverdue('today', todayKey)}
                className="rounded-[var(--radius-input)] bg-[var(--accent-soft)] text-[var(--accent)] px-2.5 py-1 text-[11px] font-medium"
              >
                Move all overdue to Today
              </button>
              <button
                type="button"
                onClick={() => void moveOverdue('backlog', todayKey)}
                className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)]"
              >
                Move to Backlog
              </button>
            </div>
          </div>
          {overdueOpen && <VirtualizedTaskList tasks={overdueTasks} allTasks={tasks} onSelect={onSelect} />}
        </div>
      )}

      <VirtualizedTaskList
        tasks={topLevelToday}
        allTasks={tasks}
        onSelect={onSelect}
        mitIds={mitIds}
        emptyMessage="Clear skies today. Add a task above or pull one from Inbox."
      />
    </div>
  );
}
