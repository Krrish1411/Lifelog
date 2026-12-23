import { useState, type FormEvent } from 'react';
import { Check, Coffee, Flame, Minus, Play, Plus } from 'lucide-react';
import type { Habit, HabitLogEntry, VacationWindow } from '../../../core/db/types';
import { computeHabitStreaks, computeLoopStrengthScore, isDateInVacation } from '../../../core/habits/habitMath';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useUiStore } from '../../../stores/useUiStore';

interface HabitCardProps {
  habit: Habit;
  logs: HabitLogEntry[];
  vacationWindows: VacationWindow[];
  todayKey: string;
  onOpenDetail: (habitId: `hab_${string}`) => void;
}

export function HabitCard({ habit, logs, vacationWindows, todayKey, onOpenDetail }: HabitCardProps) {
  const [slipOpen, setSlipOpen] = useState(false);
  const [slipNote, setSlipNote] = useState('');

  const showStrength = useFeatureFlag('habits.strengthScore');
  const toggleBinary = useHabitStore((s) => s.toggleBinaryHabit);
  const incrementNumeric = useHabitStore((s) => s.incrementNumericHabit);
  const logQuitRelapse = useHabitStore((s) => s.logQuitRelapse);
  const markRestDay = useHabitStore((s) => s.markRestDay);
  const requestFocus = useHabitStore((s) => s.requestFocusForHabit);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);

  const todayLog = logs.find((l) => l.habitId === habit.id && l.dateKey === todayKey && l.deletedAt === null);
  const inVacation = isDateInVacation(todayKey, vacationWindows);
  const isRest = todayLog?.status === 'skipped_rest' || todayLog?.status === 'vacation_freeze';
  const { currentStreak } = computeHabitStreaks(habit, logs, vacationWindows, todayKey);
  const strength = showStrength ? computeLoopStrengthScore(habit, logs, vacationWindows, todayKey) : 0;

  const progressValue = todayLog?.value ?? 0;
  const pct = Math.min(100, Math.round((progressValue / Math.max(1, habit.targetValue)) * 100));

  const submitSlip = async (e: FormEvent) => {
    e.preventDefault();
    await logQuitRelapse(habit.id, todayKey, slipNote);
    setSlipNote('');
    setSlipOpen(false);
  };

  return (
    <article className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={() => onOpenDetail(habit.id)} className="text-left min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: habit.colorHex }} />
            <h3 className="text-sm font-semibold truncate">{habit.name}</h3>
          </div>
          <div className="flex items-center flex-wrap gap-2 text-[11px] text-[var(--ink-muted)] tabular-nums">
            <span className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)]">
              <Flame className="w-3.5 h-3.5 text-[var(--status-warning)]" />
              {currentStreak}d {habit.archetype === 'quit' ? 'clean' : 'streak'}
            </span>
            {showStrength && <span>Strength {strength}%</span>}
            <span className="capitalize">{habit.routine}</span>
            {inVacation && <span className="text-[var(--accent)] font-medium">Vacation freeze</span>}
            {isRest && !inVacation && <span className="text-[var(--accent)] font-medium">Rest day</span>}
          </div>
        </button>

        {habit.archetype !== 'quit' && (
          <button
            type="button"
            onClick={() => void markRestDay(habit.id, todayKey)}
            aria-label="Toggle rest day"
            title="Rest day (keeps streak safe)"
            className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] border text-xs tactile-press ${
              isRest ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-subtle)] text-[var(--ink-muted)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Coffee className="w-4 h-4" />
          </button>
        )}
      </div>

      {habit.archetype === 'binary' && (
        <button
          type="button"
          onClick={() => void toggleBinary(habit.id, todayKey)}
          className={`w-full min-h-[40px] flex items-center justify-center gap-2 rounded-[var(--radius-input)] border text-sm font-medium tactile-press ${
            todayLog?.status === 'completed'
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-primary)]'
          }`}
        >
          <Check className="w-4 h-4" />
          <span>{todayLog?.status === 'completed' ? 'Completed Today' : 'Mark Done'}</span>
        </button>
      )}

      {habit.archetype === 'numeric' && (
        <div className="space-y-2">
          <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
            <div className="h-full rounded-full transition-[width] duration-150" style={{ width: `${pct}%`, backgroundColor: habit.colorHex }} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Decrease"
              onClick={() => void incrementNumeric(habit.id, todayKey, -1)}
              className="min-w-[40px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] border border-[var(--border-subtle)] hover:bg-[var(--surface-2)]"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold tabular-nums">
              {progressValue} / {habit.targetValue} {habit.unitLabel ?? ''}
            </span>
            <button
              type="button"
              aria-label="Increase"
              onClick={() => void incrementNumeric(habit.id, todayKey, 1)}
              className="min-w-[40px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)]"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {habit.archetype === 'duration' && (
        <div className="space-y-2">
          <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
            <div className="h-full rounded-full transition-[width] duration-150" style={{ width: `${pct}%`, backgroundColor: habit.colorHex }} />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium tabular-nums text-[var(--ink-secondary)]">
              {progressValue} / {habit.targetValue} min
            </span>
            <button
              type="button"
              onClick={() => {
                requestFocus(habit.id);
                setActiveRoute('focus');
              }}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 py-1.5 text-xs font-medium tactile-press"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Timer ({habit.targetValue}m)</span>
            </button>
          </div>
        </div>
      )}

      {habit.archetype === 'quit' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--ink-secondary)]">
              {todayLog?.status === 'relapsed' ? 'Slip logged today — restart gently.' : 'Stay steady — clean day active.'}
            </span>
            <button
              type="button"
              onClick={() => setSlipOpen((v) => !v)}
              className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]"
            >
              Log Slip
            </button>
          </div>
          {slipOpen && (
            <form onSubmit={(e) => void submitSlip(e)} className="flex gap-1.5">
              <input
                type="text"
                value={slipNote}
                onChange={(e) => setSlipNote(e.target.value)}
                placeholder="Optional trigger note (no judgment)..."
                className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
              />
              <button type="submit" className="rounded-[var(--radius-input)] border border-[var(--status-danger)] text-[var(--status-danger)] px-2.5 py-1.5 text-xs font-medium">
                Save
              </button>
            </form>
          )}
        </div>
      )}
    </article>
  );
}
