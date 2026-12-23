import { useMemo, useState } from 'react';
import { AlertCircle, Check, Clock, Scissors, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { toLocalDateKey } from '../../../core/utils/dateKeys';
import { findStaleTasks } from '../../../core/review/staleTaskDetector';
import { computeWeeklyRecap, formatDurationShort, shiftDateKey } from '../../../core/review/reviewMetrics';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useReviewStore } from '../../../stores/useReviewStore';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useUiStore } from '../../../stores/useUiStore';

export function WeeklyReviewWizard() {
  const weekStartsOn = useSettingsStore((s) => s.settings.weekStartsOn);
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const addTask = useTaskStore((s) => s.addTask);
  const updateTask = useTaskStore((s) => s.updateTask);
  const softDeleteTask = useTaskStore((s) => s.softDeleteTask);
  const habits = useHabitStore((s) => s.habits);
  const habitLogs = useHabitStore((s) => s.logs);
  const sessions = useFocusStore((s) => s.sessions);
  const submitReview = useReviewStore((s) => s.submitReview);
  const pushToast = useUiStore((s) => s.pushToast);

  const [now] = useState(() => new Date());
  const recap = useMemo(
    () => computeWeeklyRecap(now, weekStartsOn, tasks, projects, habits, habitLogs, sessions),
    [now, weekStartsOn, tasks, projects, habits, habitLogs, sessions],
  );
  const existing = useReviewStore((s) =>
    s.reviews.find((r) => r.deletedAt === null && r.periodType === 'weekly' && r.periodKey === recap.periodKey),
  );
  const staleTasks = useMemo(() => findStaleTasks(tasks, now.getTime(), 14), [tasks, now]);

  const [winsMd, setWinsMd] = useState(() => existing?.winsMd ?? '');
  const [lessonsMd, setLessonsMd] = useState(() => existing?.lessonsMd ?? '');
  const [reflectionMd, setReflectionMd] = useState(() => existing?.reflectionMd ?? '');
  const [saving, setSaving] = useState(false);

  const focusDeltaSec = recap.netFocusSec - recap.prevNetFocusSec;
  const nextWeekDate = shiftDateKey(toLocalDateKey(now), 2);

  const handleBreakSubtask = async (taskId: `tsk_${string}`, title: string) => {
    await addTask({ title: `First tiny step: ${title}`, parentId: taskId, dueDate: nextWeekDate, doToday: false });
    await updateTask(taskId, { dueDate: nextWeekDate });
    pushToast({ message: 'Created first subtask and scheduled.', tone: 'success' });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await submitReview({
        periodType: 'weekly',
        periodKey: recap.periodKey,
        reflectionMd,
        winsMd,
        lessonsMd,
        metricsSnapshot: {
          completedTasks: recap.completedTasksCount,
          completedHabits: recap.completedHabitsCount,
          netFocusSec: recap.netFocusSec,
          totalPauseSec: recap.totalPauseSec,
          estimateAccuracyPct: recap.estimateAccuracyPct,
        },
      });
      pushToast({ message: `Saved to Reviews/Weekly/${recap.periodKey}.md.`, tone: 'success' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-5">
      <div>
        <h2 className="text-base font-semibold">Weekly Review — {recap.periodKey}</h2>
        <p className="text-xs text-[var(--ink-muted)] tabular-nums">
          {recap.startDateKey} to {recap.endDateKey} (week starts {weekStartsOn === 1 ? 'Monday' : 'Sunday'})
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5">
          <p className="text-[11px] text-[var(--ink-muted)]">Focus vs Last Week</p>
          <p className="text-xl font-bold tabular-nums mt-1">{formatDurationShort(recap.netFocusSec)}</p>
          <p className={`text-[11px] flex items-center gap-1 mt-0.5 tabular-nums ${focusDeltaSec >= 0 ? 'text-[var(--status-success)]' : 'text-[var(--status-warning)]'}`}>
            {focusDeltaSec >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            <span>{focusDeltaSec >= 0 ? '+' : '-'}{formatDurationShort(Math.abs(focusDeltaSec))}</span>
          </p>
        </div>

        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5">
          <p className="text-[11px] text-[var(--ink-muted)]">Estimate Accuracy</p>
          <p className="text-xl font-bold tabular-nums mt-1">
            {recap.estimateAccuracyPct !== null ? `${recap.estimateAccuracyPct}%` : '—'}
          </p>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">Est vs actual focus</p>
        </div>

        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5">
          <p className="text-[11px] text-[var(--ink-muted)]">Peak Focus Window</p>
          <p className="text-base font-bold tabular-nums mt-1.5">{recap.peakFocusWindow}</p>
        </div>

        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5">
          <p className="text-[11px] text-[var(--ink-muted)]">Habit Consistency</p>
          <p className="text-xl font-bold tabular-nums mt-1">{recap.habitConsistencyPct}%</p>
          <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 tabular-nums">{recap.completedHabitsCount} check-ins</p>
        </div>
      </div>

      {recap.topProjects.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--ink-secondary)]">Top 3 Projects</p>
          <div className="space-y-2">
            {recap.topProjects.map((p) => (
              <div key={p.projectId ?? p.name} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium">{p.name}</span>
                  <span className="text-[var(--ink-muted)] tabular-nums">{formatDurationShort(p.focusSec)} ({p.sharePct}%)</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${Math.max(4, p.sharePct)}%`, backgroundColor: p.colorHex }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
        <p className="text-xs font-semibold flex items-center gap-1.5 text-[var(--ink-secondary)]">
          <AlertCircle className="w-4 h-4 text-[var(--status-warning)]" />
          <span>Stale Tasks — Untouched 14+ Days ({staleTasks.length})</span>
        </p>
        {staleTasks.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">No stale tasks found. Your backlog is fresh.</p>
        ) : (
          <div className="space-y-2">
            {staleTasks.slice(0, 8).map((item) => (
              <div key={item.task.id} className="flex items-center justify-between flex-wrap gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs">
                <div className="min-w-0">
                  <p className="font-medium truncate max-w-[220px]">{item.task.title}</p>
                  <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">Idle {item.daysUntouched} days</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => void handleBreakSubtask(item.task.id, item.task.title)} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] bg-[var(--accent-soft)] text-[var(--accent)] px-2.5 py-1.5 font-medium min-h-[34px]">
                    <Scissors className="w-3 h-3" /><span>Break down</span>
                  </button>
                  <button type="button" onClick={() => void updateTask(item.task.id, { dueDate: nextWeekDate })} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 min-h-[34px]">
                    <Clock className="w-3 h-3" /><span>Reschedule</span>
                  </button>
                  <button type="button" onClick={() => void softDeleteTask(item.task.id)} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--status-danger)]/40 text-[var(--status-danger)] px-2.5 py-1.5 min-h-[34px]">
                    <Trash2 className="w-3 h-3" /><span>Drop</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-subtle)]">
        <label className="space-y-1">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">Wins this week</span>
          <textarea rows={2} value={winsMd} onChange={(e) => setWinsMd(e.target.value)} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2 text-xs resize-none" />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">Lessons & adjustments</span>
          <textarea rows={2} value={lessonsMd} onChange={(e) => setLessonsMd(e.target.value)} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2 text-xs resize-none" />
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-[var(--ink-secondary)]">Next week intention</span>
        <textarea rows={2} value={reflectionMd} onChange={(e) => setReflectionMd(e.target.value)} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2 text-xs resize-none" />
      </label>

      <div className="flex justify-end">
        <button type="button" disabled={saving} onClick={() => void handleSave()} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold tactile-press disabled:opacity-60 min-h-[40px]">
          <Check className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Weekly Review'}</span>
        </button>
      </div>
    </div>
  );
}
