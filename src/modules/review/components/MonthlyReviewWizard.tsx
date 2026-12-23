import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useContainerWidth } from '../../../components/charts/useContainerWidth';
import { computeMonthlyRecap, formatDurationShort } from '../../../core/review/reviewMetrics';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useReviewStore } from '../../../stores/useReviewStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useUiStore } from '../../../stores/useUiStore';

function formatDelta(current: number, prev: number, suffix = ''): string {
  const diff = current - prev;
  if (diff === 0) return `0${suffix} vs last month`;
  return `${diff > 0 ? '+' : ''}${diff}${suffix} vs last month`;
}

export function MonthlyReviewWizard() {
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const habitLogs = useHabitStore((s) => s.logs);
  const sessions = useFocusStore((s) => s.sessions);
  const submitReview = useReviewStore((s) => s.submitReview);
  const pushToast = useUiStore((s) => s.pushToast);

  const now = useMemo(() => new Date(), []);
  const recap = useMemo(
    () => computeMonthlyRecap(now, tasks, projects, habitLogs, sessions),
    [now, tasks, projects, habitLogs, sessions],
  );
  const existing = useReviewStore((s) =>
    s.reviews.find((r) => r.deletedAt === null && r.periodType === 'monthly' && r.periodKey === recap.monthKey),
  );

  const [winsMd, setWinsMd] = useState(() => existing?.winsMd ?? '');
  const [lessonsMd, setLessonsMd] = useState(() => existing?.lessonsMd ?? '');
  const [reflectionMd, setReflectionMd] = useState(() => existing?.reflectionMd ?? '');
  const [saving, setSaving] = useState(false);

  const { ref: chartRef, width: chartWidth } = useContainerWidth(260);
  const cols = 10;
  const rows = 3;
  const gap = 6;
  const cellSize = Math.max(16, Math.min(34, Math.floor((chartWidth - gap * (cols - 1)) / cols)));
  const svgWidth = cols * cellSize + (cols - 1) * gap;
  const svgHeight = rows * cellSize + (rows - 1) * gap;

  const focusHoursNow = Math.round((recap.netFocusSec / 3600) * 10) / 10;
  const focusHoursPrev = Math.round((recap.prevNetFocusSec / 3600) * 10) / 10;

  const levelOpacity = [0.1, 0.3, 0.55, 0.78, 1];

  const handleSave = async () => {
    setSaving(true);
    try {
      await submitReview({
        periodType: 'monthly',
        periodKey: recap.monthKey,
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
      pushToast({ message: `Saved to Reviews/Monthly/${recap.monthKey}.md.`, tone: 'success' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-5">
      <div>
        <h2 className="text-base font-semibold">Monthly Review — {recap.monthKey}</h2>
        <p className="text-xs text-[var(--ink-muted)]">Compared against {recap.prevMonthKey}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5">
          <p className="text-[11px] text-[var(--ink-muted)]">Net Focus</p>
          <p className="text-xl font-bold tabular-nums mt-1">{formatDurationShort(recap.netFocusSec)}</p>
          <p className="text-[11px] text-[var(--ink-muted)] tabular-nums mt-0.5">
            {formatDelta(Math.round((focusHoursNow - focusHoursPrev) * 10) / 10, 0, 'h')}
          </p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5">
          <p className="text-[11px] text-[var(--ink-muted)]">Tasks Completed</p>
          <p className="text-xl font-bold tabular-nums mt-1">{recap.completedTasksCount}</p>
          <p className="text-[11px] text-[var(--ink-muted)] tabular-nums mt-0.5">
            {formatDelta(recap.completedTasksCount, recap.prevCompletedTasksCount)}
          </p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5">
          <p className="text-[11px] text-[var(--ink-muted)]">Habit Check-ins</p>
          <p className="text-xl font-bold tabular-nums mt-1">{recap.completedHabitsCount}</p>
          <p className="text-[11px] text-[var(--ink-muted)] tabular-nums mt-0.5">
            {formatDelta(recap.completedHabitsCount, recap.prevCompletedHabitsCount)}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-[var(--ink-secondary)]">Last 30 Days Focus Heatmap</p>
        <div ref={chartRef} className="w-full overflow-x-auto">
          <svg
            width={svgWidth}
            height={svgHeight}
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            role="img"
            aria-label="30-day focus heatmap"
            className="block"
          >
            {recap.heatmapCells.map((cell, idx) => {
              const col = idx % cols;
              const row = Math.floor(idx / cols);
              return (
                <rect
                  key={cell.dateKey}
                  x={col * (cellSize + gap)}
                  y={row * (cellSize + gap)}
                  width={cellSize}
                  height={cellSize}
                  rx={5}
                  fill="var(--accent)"
                  fillOpacity={levelOpacity[cell.level]}
                >
                  <title>{`${cell.dateKey}: ${cell.focusMinutes}m focus`}</title>
                </rect>
              );
            })}
          </svg>
        </div>
      </div>

      {recap.projectShares.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--ink-secondary)]">Project Time Share</p>
          {recap.projectShares.map((p) => (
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
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-subtle)]">
        <label className="space-y-1">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">Month Wins</span>
          <textarea rows={2} value={winsMd} onChange={(e) => setWinsMd(e.target.value)} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2 text-xs resize-none" />
        </label>
        <label className="space-y-1">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">Lessons for Next Month</span>
          <textarea rows={2} value={lessonsMd} onChange={(e) => setLessonsMd(e.target.value)} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2 text-xs resize-none" />
        </label>
      </div>
      <label className="block space-y-1">
        <span className="text-xs font-medium text-[var(--ink-secondary)]">Monthly Reflection</span>
        <textarea rows={2} value={reflectionMd} onChange={(e) => setReflectionMd(e.target.value)} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2 text-xs resize-none" />
      </label>

      <div className="flex justify-end">
        <button type="button" disabled={saving} onClick={() => void handleSave()} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold tactile-press disabled:opacity-60 min-h-[40px]">
          <Check className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving...' : 'Save Monthly Review'}</span>
        </button>
      </div>
    </div>
  );
}
