import { useState } from 'react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { isHabitDueOnDate } from '../../../core/habits/habitMath';
import { toLocalDateKey } from '../../../core/utils/dateKeys';
import { useHabitStore } from '../../../stores/useHabitStore';

export function TodayHabitStrip() {
  const [open, setOpen] = useState(true);
  const habits = useHabitStore((s) => s.habits);
  const logs = useHabitStore((s) => s.logs);
  const toggleBinary = useHabitStore((s) => s.toggleBinaryHabit);
  const incrementNumeric = useHabitStore((s) => s.incrementNumericHabit);

  const todayKey = toLocalDateKey();
  const dueHabits = habits.filter(
    (h) => !h.archived && h.deletedAt === null && isHabitDueOnDate(h, todayKey, toLocalDateKey(new Date(h.createdAt)), logs),
  );

  if (dueHabits.length === 0) return null;

  const isDone = (habitId: string) => {
    const log = logs.find((l) => l.habitId === habitId && l.dateKey === todayKey && l.deletedAt === null);
    return log?.status === 'completed' || log?.status === 'partial';
  };

  const completedCount = dueHabits.filter((h) => h.archetype === 'quit' || isDone(h.id)).length;

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-4 py-2.5 space-y-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between text-xs font-medium text-[var(--ink-secondary)]"
      >
        <span className="tabular-nums">Today&apos;s Habits: {completedCount}/{dueHabits.length}</span>
        {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
      </button>

      {open && (
        <div className="flex flex-wrap gap-1.5">
          {dueHabits.map((habit) => {
            const done = habit.archetype === 'quit' ? true : isDone(habit.id);
            return (
              <button
                key={habit.id}
                type="button"
                onClick={() => {
                  if (habit.archetype === 'binary') {
                    void toggleBinary(habit.id, todayKey);
                  } else if (habit.archetype === 'numeric') {
                    void incrementNumeric(habit.id, todayKey, 1);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11px] font-medium tactile-press ${
                  done
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-secondary)]'
                }`}
              >
                {done && <Check className="w-3 h-3" />}
                <span>{habit.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
