import { useState } from 'react';
import { Plane, Plus, Repeat } from 'lucide-react';
import type { HabitRoutine } from '../../core/db/types';
import { isDateInVacation } from '../../core/habits/habitMath';
import { addDaysToDateKey } from '../../core/tasks/recurrence';
import { toLocalDateKey } from '../../core/utils/dateKeys';
import { useSlidingPill } from '../../components/common/useSlidingPill';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useHabitStore } from '../../stores/useHabitStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { MODULE_TINT_HEX } from '../../ui/accents/moduleTints';
import { HabitCard } from './components/HabitCard';
import { HabitFormModal } from './components/HabitFormModal';
import { HabitDetailDrawer } from './components/HabitDetailDrawer';

type RoutineFilter = 'all' | HabitRoutine;

const TABS: { id: RoutineFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'anytime', label: 'Anytime' },
];

function createVacationWindow(startDate: string) {
  return {
    id: `vac_${Date.now()}`,
    startDate,
    endDate: addDaysToDateKey(startDate, 6),
    reason: 'Vacation / Recovery',
    active: true,
  };
}

export function HabitOSModule() {
  const [filter, setFilter] = useState<RoutineFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<`hab_${string}` | null>(null);

  const habits = useHabitStore((s) => s.habits);
  const logs = useHabitStore((s) => s.logs);
  const vacationWindows = useSettingsStore((s) => s.settings.vacationWindows);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const dek = useVaultStore((s) => s.dek);

  const todayKey = toLocalDateKey();
  const activeVacation = isDateInVacation(todayKey, vacationWindows);
  const { containerRef, registerItem, pillStyle } = useSlidingPill(filter);

  const visibleHabits = habits.filter((h) => !h.archived && h.deletedAt === null && (filter === 'all' || h.routine === filter));
  const detailHabit = detailId ? habits.find((h) => h.id === detailId) ?? null : null;

  const toggleVacationFreeze = async () => {
    if (activeVacation) {
      const next = vacationWindows.map((w) =>
        w.active && todayKey >= w.startDate && todayKey <= w.endDate ? { ...w, active: false } : w,
      );
      await updateSettings({ vacationWindows: next }, dek);
    } else {
      const next = [...vacationWindows, createVacationWindow(todayKey)];
      await updateSettings({ vacationWindows: next }, dek);
    }
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <PageHeader
        title="Habit OS"
        subtitle="Routines, streaks, loop strength & guilt-free vacation freeze."
        icon={<Repeat className="w-5 h-5" />}
        tintHex={MODULE_TINT_HEX.habits}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleVacationFreeze()}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border px-3 py-2 text-xs font-medium tactile-press min-h-[38px] ${
                activeVacation ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--ink-secondary)]'
              }`}
            >
              <Plane className="w-3.5 h-3.5" />
              <span>{activeVacation ? 'End Vacation Freeze' : 'Vacation Freeze'}</span>
            </button>
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3.5 py-2 text-xs font-semibold tactile-press min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Habit</span>
            </button>
          </div>
        }
      />

      {activeVacation && (
        <div className="rounded-[var(--radius-card)] border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--ink-primary)]">
          Global Vacation / Sick Freeze is active — all habit streaks and strength scores are paused safely.
        </div>
      )}

      <div ref={containerRef} className="relative inline-flex flex-wrap gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-1">
        <span aria-hidden="true" className="absolute top-0 left-0 rounded-[var(--radius-pill)] bg-[var(--accent)] pointer-events-none" style={pillStyle} />
        {TABS.map((tab) => (
          <button
            key={tab.id}
            ref={registerItem(tab.id)}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`relative z-10 rounded-[var(--radius-pill)] px-3 py-1.5 text-xs font-medium ${
              filter === tab.id ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleHabits.length === 0 ? (
        <EmptyState
          icon={<Repeat className="w-5 h-5" />}
          title="No habits in this routine yet"
          description="Build a binary check-in, quantitative target, or quit tracker."
          action={{ label: 'Create your first habit', onClick: () => setFormOpen(true) }}
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleHabits.map((habit) => (
            <HabitCard
              key={habit.id}
              habit={habit}
              logs={logs}
              vacationWindows={vacationWindows}
              todayKey={todayKey}
              onOpenDetail={setDetailId}
            />
          ))}
        </div>
      )}

      <HabitFormModal open={formOpen} onClose={() => setFormOpen(false)} />
      <HabitDetailDrawer
        habit={detailHabit}
        logs={logs}
        vacationWindows={vacationWindows}
        todayKey={todayKey}
        onClose={() => setDetailId(null)}
      />
    </div>
  );
}
