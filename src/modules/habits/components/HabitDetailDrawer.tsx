import { useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Habit, HabitLogEntry, VacationWindow } from '../../../core/db/types';
import { computeHabitStreaks, computeLoopStrengthScore, computeWeekdayDropoff } from '../../../core/habits/habitMath';
import { SvgHabitHeatmap } from '../../../components/charts/SvgHabitHeatmap';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { LinkedNotesSection } from '../../notes/components/LinkedNotesSection';

interface HabitDetailDrawerProps {
  habit: Habit | null;
  logs: HabitLogEntry[];
  vacationWindows: VacationWindow[];
  todayKey: string;
  onClose: () => void;
}

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function HabitDetailDrawer({ habit, logs, vacationWindows, todayKey, onClose }: HabitDetailDrawerProps) {
  const [note, setNote] = useState('');
  const addMicroNote = useHabitStore((s) => s.addMicroNote);
  const deleteHabit = useHabitStore((s) => s.deleteHabit);
  const showStrength = useFeatureFlag('habits.strengthScore');

  if (!habit) return null;

  const { currentStreak, bestStreak } = computeHabitStreaks(habit, logs, vacationWindows, todayKey);
  const strength = showStrength ? computeLoopStrengthScore(habit, logs, vacationWindows, todayKey) : 0;
  const dropoff = computeWeekdayDropoff(habit, logs, 90, todayKey);
  const weakest = [...dropoff].sort((a, b) => a.completionPct - b.completionPct)[0];
  const recentNotes = logs
    .filter((l) => l.habitId === habit.id && l.note && l.deletedAt === null)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
    .slice(0, 6);

  const handleNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    await addMicroNote(habit.id, todayKey, note);
    setNote('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-black/45 backdrop-blur-xs" onClick={onClose}>
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full md:w-[440px] max-h-[96%] md:max-h-full overflow-y-auto rounded-t-[var(--radius-modal)] md:rounded-none md:border-l border-[var(--border-subtle)] bg-[var(--surface-1)] shadow-[var(--shadow-modal)] animate-drawer-right p-5 space-y-5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold truncate">{habit.name}</h2>
            <p className="text-xs text-[var(--ink-muted)] capitalize">{habit.archetype} • {habit.routine}</p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Delete habit"
              onClick={() => {
                void deleteHabit(habit.id);
                onClose();
              }}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--status-danger)] hover:bg-[var(--surface-2)]"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Close drawer"
              onClick={onClose}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className={`grid ${showStrength ? 'grid-cols-3' : 'grid-cols-2'} gap-2 text-center`}>
          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--canvas)] p-2.5">
            <p className="text-lg font-semibold tabular-nums">{currentStreak}</p>
            <p className="text-[11px] text-[var(--ink-muted)]">Current</p>
          </div>
          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--canvas)] p-2.5">
            <p className="text-lg font-semibold tabular-nums">{bestStreak}</p>
            <p className="text-[11px] text-[var(--ink-muted)]">Best</p>
          </div>
          {showStrength && (
            <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--canvas)] p-2.5">
              <p className="text-lg font-semibold tabular-nums">{strength}%</p>
              <p className="text-[11px] text-[var(--ink-muted)]">Strength</p>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--ink-secondary)]">Consistency Heatmap</p>
          <SvgHabitHeatmap habit={habit} logs={logs} vacationWindows={vacationWindows} todayKey={todayKey} />
        </div>

        {weakest && weakest.missedCount > 0 && (
          <div className="rounded-[var(--radius-input)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--ink-secondary)]">
            Drop-off insight: <strong>{WEEKDAY_NAMES[weakest.weekday]}</strong> is lowest ({weakest.completionPct}% completion, {weakest.missedCount} missed).
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--ink-secondary)]">Today&apos;s Micro-Note</p>
          <form onSubmit={(e) => void handleNote(e)} className="flex gap-1.5">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add quick reflection..."
              className="flex-1 min-w-0 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
            />
            <button type="submit" className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 py-1.5 text-xs font-medium">
              Save
            </button>
          </form>
          {recentNotes.map((entry) => (
            <div key={entry.id} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2 text-xs">
              <span className="font-mono text-[10px] text-[var(--ink-muted)]">{entry.dateKey}</span>
              <p className="mt-0.5 text-[var(--ink-primary)]">{entry.note}</p>
            </div>
          ))}
        </div>

        <LinkedNotesSection entityType="habit" entityId={habit.id} suggestedTitle={habit.name} />
      </aside>
    </div>
  );
}
