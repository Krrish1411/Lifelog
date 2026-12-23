import { useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { toLocalDateKey } from '../../../core/utils/dateKeys';
import { computeDailyRecap } from '../../../core/review/reviewMetrics';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useReviewStore } from '../../../stores/useReviewStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useUiStore } from '../../../stores/useUiStore';

const ENERGY_CHIPS: { value: 1 | 2 | 3 | 4 | 5; label: string }[] = [
  { value: 1, label: 'Low 1' },
  { value: 2, label: '2' },
  { value: 3, label: 'Steady 3' },
  { value: 4, label: '4' },
  { value: 5, label: 'Peak 5' },
];

export function MorningStartupBanner() {
  const todayKey = toLocalDateKey();
  const tasks = useTaskStore((s) => s.tasks);
  const updateTask = useTaskStore((s) => s.updateTask);
  const habits = useHabitStore((s) => s.habits);
  const habitLogs = useHabitStore((s) => s.logs);
  const sessions = useFocusStore((s) => s.sessions);
  const existingMorning = useReviewStore((s) =>
    s.reviews.find((r) => r.deletedAt === null && r.periodType === 'morning' && r.periodKey === todayKey),
  );
  const submitReview = useReviewStore((s) => s.submitReview);
  const pushToast = useUiStore((s) => s.pushToast);

  const [dismissed, setDismissed] = useState(false);
  const [selectedMits, setSelectedMits] = useState<`tsk_${string}`[]>(() => existingMorning?.mitTaskIds ?? []);
  const [energy, setEnergy] = useState<1 | 2 | 3 | 4 | 5 | null>(existingMorning?.energyRating ?? 3);
  const [saving, setSaving] = useState(false);

  if (dismissed || existingMorning) return null;

  const candidates = tasks.filter(
    (t) => t.deletedAt === null && t.parentId === null && t.status !== 'done' && t.status !== 'cancelled',
  );
  const orderedCandidates = [
    ...candidates.filter((t) => t.doToday || t.dueDate === todayKey),
    ...candidates.filter((t) => !t.doToday && t.dueDate !== todayKey),
  ].slice(0, 6);

  const toggleMit = (id: `tsk_${string}`) => {
    setSelectedMits((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const handleLockMits = async () => {
    setSaving(true);
    try {
      for (const taskId of selectedMits) {
        await updateTask(taskId, { doToday: true, dueDate: todayKey });
      }
      const recap = computeDailyRecap(todayKey, tasks, habits, habitLogs, sessions);
      await submitReview({
        periodType: 'morning',
        periodKey: todayKey,
        mitTaskIds: selectedMits,
        reflectionMd: '',
        energyRating: energy,
        metricsSnapshot: {
          completedTasks: recap.completedTasks.length,
          completedHabits: recap.completedHabitsCount,
          netFocusSec: recap.netFocusSec,
          totalPauseSec: recap.totalPauseSec,
          estimateAccuracyPct: null,
        },
      });
      pushToast({ message: `Morning MITs locked (${selectedMits.length}/3).`, tone: 'success' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold flex items-center gap-1.5 text-[var(--ink-primary)]">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <span>60-Second Morning Startup</span>
          </h3>
          <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
            Pick up to 3 Most Important Tasks and tap your starting energy.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss morning startup"
          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-muted)] hover:bg-[var(--surface-1)]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {orderedCandidates.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {orderedCandidates.map((task) => {
            const active = selectedMits.includes(task.id);
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => toggleMit(task.id)}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 py-1.5 text-xs font-medium transition-colors tactile-press ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]'
                }`}
              >
                {active && <Check className="w-3 h-3" />}
                <span className="truncate max-w-[180px]">{task.title}</span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-[11px] font-medium text-[var(--ink-muted)] mr-1">Energy:</span>
          {ENERGY_CHIPS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              onClick={() => setEnergy(chip.value)}
              className={`rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                energy === chip.value
                  ? 'border-[var(--accent)] bg-[var(--surface-1)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-1)]/60 text-[var(--ink-muted)]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleLockMits()}
          className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3.5 py-2 text-xs font-semibold tactile-press disabled:opacity-60 min-h-[38px]"
        >
          {saving ? 'Locking...' : `Lock Today (${selectedMits.length}/3)`}
        </button>
      </div>
    </section>
  );
}
