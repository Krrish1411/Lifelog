import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Flame, Timer } from 'lucide-react';
import { toLocalDateKey } from '../../../core/utils/dateKeys';
import { computeDailyRecap, formatDurationShort, shiftDateKey } from '../../../core/review/reviewMetrics';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useReviewStore } from '../../../stores/useReviewStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useUiStore } from '../../../stores/useUiStore';

const STEPS = ['Auto-Recap', 'Triage', 'Reflect', 'Tomorrow'] as const;

export function DailyShutdownWizard() {
  const [todayKey] = useState(() => toLocalDateKey());
  const tomorrowKey = shiftDateKey(todayKey, 1);

  const tasks = useTaskStore((s) => s.tasks);
  const updateTask = useTaskStore((s) => s.updateTask);
  const softDeleteTask = useTaskStore((s) => s.softDeleteTask);
  const habits = useHabitStore((s) => s.habits);
  const habitLogs = useHabitStore((s) => s.logs);
  const toggleBinaryHabit = useHabitStore((s) => s.toggleBinaryHabit);
  const sessions = useFocusStore((s) => s.sessions);
  const existing = useReviewStore((s) =>
    s.reviews.find((r) => r.deletedAt === null && r.periodType === 'daily' && r.periodKey === todayKey),
  );
  const submitReview = useReviewStore((s) => s.submitReview);
  const pushToast = useUiStore((s) => s.pushToast);

  const [step, setStep] = useState(0);
  const [reflectionMd, setReflectionMd] = useState(() => existing?.reflectionMd ?? '');
  const [dayRating, setDayRating] = useState<1 | 2 | 3 | 4 | 5 | null>(() => existing?.dayRating ?? 4);
  const [moodRating, setMoodRating] = useState<1 | 2 | 3 | 4 | 5 | null>(() => existing?.moodRating ?? null);
  const [energyRating, setEnergyRating] = useState<1 | 2 | 3 | 4 | 5 | null>(() => existing?.energyRating ?? null);
  const [mitIds, setMitIds] = useState<`tsk_${string}`[]>(() => existing?.mitTaskIds ?? []);
  const [saving, setSaving] = useState(false);

  const recap = useMemo(
    () => computeDailyRecap(todayKey, tasks, habits, habitLogs, sessions),
    [todayKey, tasks, habits, habitLogs, sessions],
  );

  const activeHabits = useMemo(() => habits.filter((h) => h.deletedAt === null && !h.archived), [habits]);
  const doneHabitIds = useMemo(
    () =>
      new Set(
        habitLogs
          .filter((l) => l.deletedAt === null && l.dateKey === todayKey && (l.status === 'completed' || l.status === 'partial'))
          .map((l) => l.habitId),
      ),
    [habitLogs, todayKey],
  );

  const pendingHabits = activeHabits.filter((h) => !doneHabitIds.has(h.id));
  const tomorrowCandidates = tasks
    .filter((t) => t.deletedAt === null && t.parentId === null && t.status !== 'done' && t.status !== 'cancelled')
    .slice(0, 12);

  const toggleMit = (id: `tsk_${string}`) => {
    setMitIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev));
  };

  const handleTriage = async (taskId: `tsk_${string}`, action: 'tomorrow' | 'backlog' | 'drop') => {
    if (action === 'tomorrow') {
      await updateTask(taskId, { dueDate: tomorrowKey, doToday: false });
      pushToast({ message: 'Moved to Tomorrow.', tone: 'info' });
    } else if (action === 'backlog') {
      await updateTask(taskId, { dueDate: null, doToday: false, status: 'todo' });
      pushToast({ message: 'Moved to Backlog.', tone: 'info' });
    } else {
      await softDeleteTask(taskId);
      pushToast({ message: 'Task moved to Trash.', tone: 'info' });
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    try {
      for (const taskId of mitIds) {
        await updateTask(taskId, { dueDate: tomorrowKey });
      }
      await submitReview({
        periodType: 'daily',
        periodKey: todayKey,
        mitTaskIds: mitIds,
        reflectionMd,
        dayRating,
        moodRating,
        energyRating,
        metricsSnapshot: {
          completedTasks: recap.completedTasks.length,
          completedHabits: recap.completedHabitsCount,
          netFocusSec: recap.netFocusSec,
          totalPauseSec: recap.totalPauseSec,
          estimateAccuracyPct: null,
        },
      });
      pushToast({ message: `Daily Shutdown saved to Daily Notes/${todayKey}.md.`, tone: 'success' });
      setStep(0);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-base font-semibold">Daily Shutdown — {todayKey}</h2>
          <p className="text-xs text-[var(--ink-muted)]">
            {existing ? 'Submitted today — re-submitting updates only the review block in your Daily Note.' : 'Guided 4-step wrap-up under 2 minutes.'}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {STEPS.map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(i)}
              className={`rounded-[var(--radius-pill)] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                step === i
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : i < step
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'bg-[var(--surface-2)] text-[var(--ink-muted)]'
              }`}
            >
              {i + 1}. {label}
            </button>
          ))}
        </div>
      </div>

      {step === 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-4">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <CheckCircle2 className="w-4 h-4 text-[var(--status-success)]" />
                <span>Tasks Completed</span>
              </div>
              <p className="text-2xl font-bold mt-1 tabular-nums">{recap.completedTasks.length}</p>
            </div>
            <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-4">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <Flame className="w-4 h-4 text-[var(--status-warning)]" />
                <span>Habits Done / Pending</span>
              </div>
              <p className="text-2xl font-bold mt-1 tabular-nums">
                {recap.completedHabitsCount} <span className="text-sm font-normal text-[var(--ink-muted)]">/ {recap.pendingHabitsCount} left</span>
              </p>
            </div>
            <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-4">
              <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
                <Timer className="w-4 h-4 text-[var(--accent)]" />
                <span>Net Focus / Pause</span>
              </div>
              <p className="text-2xl font-bold mt-1 tabular-nums">
                {formatDurationShort(recap.netFocusSec)}{' '}
                <span className="text-xs font-normal text-[var(--ink-muted)]">({formatDurationShort(recap.totalPauseSec)} pause)</span>
              </p>
            </div>
          </div>

          {recap.completedTasks.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--ink-secondary)]">Done Today</p>
              <ul className="space-y-1 text-xs text-[var(--ink-secondary)]">
                {recap.completedTasks.slice(0, 8).map((t) => (
                  <li key={t.id} className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[var(--status-success)] shrink-0" />
                    <span className="truncate">{t.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--ink-secondary)]">
              Incomplete Today Tasks ({recap.incompleteTodayTasks.length})
            </p>
            {recap.incompleteTodayTasks.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">All Today tasks are cleared. Nice finish!</p>
            ) : (
              <div className="space-y-2">
                {recap.incompleteTodayTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between flex-wrap gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs"
                  >
                    <span className="font-medium truncate max-w-[240px]">{t.title}</span>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => void handleTriage(t.id, 'tomorrow')} className="rounded-[var(--radius-input)] bg-[var(--accent-soft)] text-[var(--accent)] px-2.5 py-1.5 font-medium min-h-[34px]">
                        Tomorrow
                      </button>
                      <button type="button" onClick={() => void handleTriage(t.id, 'backlog')} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 min-h-[34px]">
                        Backlog
                      </button>
                      <button type="button" onClick={() => void handleTriage(t.id, 'drop')} className="rounded-[var(--radius-input)] border border-[var(--status-danger)]/40 text-[var(--status-danger)] px-2.5 py-1.5 min-h-[34px]">
                        Drop
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {pendingHabits.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <p className="text-xs font-semibold text-[var(--ink-secondary)]">Last-Chance Habit Check-Ins</p>
              <div className="flex flex-wrap gap-2">
                {pendingHabits.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => void toggleBinaryHabit(h.id, todayKey)}
                    className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent)] min-h-[36px]"
                  >
                    + {h.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">Quick Reflection (1–2 lines)</span>
            <textarea
              rows={3}
              value={reflectionMd}
              onChange={(e) => setReflectionMd(e.target.value)}
              placeholder="What went well today? What's one thing to adjust tomorrow?"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2 text-sm resize-none"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { label: 'Day Rating', value: dayRating, set: setDayRating },
              { label: 'Mood (optional)', value: moodRating, set: setMoodRating },
              { label: 'Energy (optional)', value: energyRating, set: setEnergyRating },
            ].map((row) => (
              <div key={row.label} className="space-y-1.5">
                <p className="text-xs font-medium text-[var(--ink-secondary)]">{row.label}</p>
                <div className="flex gap-1">
                  {([1, 2, 3, 4, 5] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => row.set(row.value === n ? null : n)}
                      className={`flex-1 min-h-[38px] rounded-[var(--radius-input)] border text-xs font-semibold tabular-nums ${
                        row.value === n
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-[var(--ink-secondary)]">
            Pick Tomorrow&apos;s Top 3 MITs ({mitIds.length}/3)
          </p>
          {tomorrowCandidates.length === 0 ? (
            <p className="text-xs text-[var(--ink-muted)]">No open tasks yet. You can still submit your Daily Shutdown.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {tomorrowCandidates.map((t) => {
                const selected = mitIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleMit(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 py-1.5 text-xs font-medium min-h-[36px] ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                    <span className="truncate max-w-[200px]">{t.title}</span>
                  </button>
                );
              })}
            </div>
          )}
          <p className="text-[11px] text-[var(--ink-muted)]">
            Submitting writes safely inside markers in Daily Notes/{todayKey}.md without touching your manual text.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-medium disabled:opacity-40 min-h-[40px]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back</span>
        </button>

        {step < 3 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(3, s + 1))}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold tactile-press min-h-[40px]"
          >
            <span>Next</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSubmit()}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold tactile-press disabled:opacity-60 min-h-[40px]"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Complete Daily Shutdown'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
