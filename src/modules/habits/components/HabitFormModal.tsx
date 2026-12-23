import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { HabitArchetype, HabitFrequency, HabitRoutine } from '../../../core/db/types';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { useHabitStore } from '../../../stores/useHabitStore';

interface HabitFormModalProps {
  open: boolean;
  onClose: () => void;
}

const COLORS = ['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#EC4899', '#14B8A6'];

export function HabitFormModal({ open, onClose }: HabitFormModalProps) {
  const createHabit = useHabitStore((s) => s.createHabit);
  const allowMiniTargets = useFeatureFlag('habits.miniTargets');
  const allowQuit = useFeatureFlag('habits.quitArchetype');

  const [name, setName] = useState('');
  const [archetype, setArchetype] = useState<HabitArchetype>('binary');
  const [routine, setRoutine] = useState<HabitRoutine>('morning');
  const [freqType, setFreqType] = useState<HabitFrequency['type']>('daily');
  const [timesPerWeek, setTimesPerWeek] = useState(3);
  const [everyNDays, setEveryNDays] = useState(2);
  const [targetValue, setTargetValue] = useState(1);
  const [miniTarget, setMiniTarget] = useState('');
  const [unitLabel, setUnitLabel] = useState('');
  const [colorHex, setColorHex] = useState(COLORS[0]);
  const [startTime, setStartTime] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const frequency: HabitFrequency =
      freqType === 'times_per_week'
        ? { type: 'times_per_week', timesPerWeek }
        : freqType === 'every_n_days'
          ? { type: 'every_n_days', everyNDays }
          : { type: freqType === 'weekdays' ? 'weekdays' : 'daily', weekdays: freqType === 'weekdays' ? [1, 2, 3, 4, 5] : undefined };

    let calendarStartMinutes: number | null = null;
    if (startTime.includes(':')) {
      const [h, m] = startTime.split(':').map(Number);
      calendarStartMinutes = h * 60 + m;
    }

    await createHabit({
      name,
      archetype: archetype === 'quit' && !allowQuit ? 'binary' : archetype,
      routine,
      colorHex,
      frequency,
      targetValue: archetype === 'binary' || archetype === 'quit' ? 1 : Math.max(1, targetValue),
      miniTargetValue: allowMiniTargets && miniTarget ? Number(miniTarget) : null,
      unitLabel,
      calendarStartMinutes,
      calendarDurationMinutes: calendarStartMinutes !== null ? (archetype === 'duration' ? targetValue : 30) : null,
    });
    setName('');
    setMiniTarget('');
    setUnitLabel('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" onClick={onClose}>
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[96%] overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">New Habit</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          type="text"
          required
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Habit name (e.g. Read 20 pages)"
          className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
        />

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Type</span>
            <select
              value={archetype}
              onChange={(e) => {
                const next = e.target.value as HabitArchetype;
                setArchetype(next);
                if (next === 'duration') setTargetValue(30);
                if (next === 'numeric') setTargetValue(8);
              }}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            >
              <option value="binary">Checkmark (Binary)</option>
              <option value="numeric">Counter (+1 Numeric)</option>
              <option value="duration">Timed (Focus-linked)</option>
              {allowQuit && <option value="quit">Quit / Avoid</option>}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Routine</span>
            <select
              value={routine}
              onChange={(e) => setRoutine(e.target.value as HabitRoutine)}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            >
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
              <option value="evening">Evening</option>
              <option value="anytime">Anytime</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[var(--ink-muted)]">Frequency</span>
            <select
              value={freqType}
              onChange={(e) => setFreqType(e.target.value as HabitFrequency['type'])}
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2"
            >
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays (Mon–Fri)</option>
              <option value="times_per_week">Times per week</option>
              <option value="every_n_days">Every N days</option>
            </select>
          </label>
          {freqType === 'times_per_week' && (
            <label className="space-y-1">
              <span className="text-[var(--ink-muted)]">Days / week</span>
              <input type="number" min={1} max={7} value={timesPerWeek} onChange={(e) => setTimesPerWeek(Number(e.target.value))} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 tabular-nums" />
            </label>
          )}
          {freqType === 'every_n_days' && (
            <label className="space-y-1">
              <span className="text-[var(--ink-muted)]">Interval (days)</span>
              <input type="number" min={2} max={30} value={everyNDays} onChange={(e) => setEveryNDays(Number(e.target.value))} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 tabular-nums" />
            </label>
          )}
        </div>

        {(archetype === 'numeric' || archetype === 'duration') && (
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1">
              <span className="text-[var(--ink-muted)]">{archetype === 'duration' ? 'Target (min)' : 'Daily target'}</span>
              <input type="number" min={1} value={targetValue} onChange={(e) => setTargetValue(Number(e.target.value))} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 tabular-nums" />
            </label>
            {archetype === 'numeric' && (
              <label className="space-y-1">
                <span className="text-[var(--ink-muted)]">Unit (optional)</span>
                <input type="text" value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} placeholder="pages, cups..." className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2" />
              </label>
            )}
            {allowMiniTargets && (
              <label className="space-y-1 col-span-2">
                <span className="text-[var(--ink-muted)]">Mini-target (partial credit keeps streak alive)</span>
                <input type="number" min={1} value={miniTarget} onChange={(e) => setMiniTarget(e.target.value)} placeholder="Optional minimum" className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 tabular-nums" />
              </label>
            )}
          </div>
        )}

        <label className="block space-y-1 text-xs">
          <span className="text-[var(--ink-muted)]">Calendar overlay time (optional)</span>
          <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2" />
        </label>

        <div className="flex items-center gap-2">
          {COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`Color ${hex}`}
              onClick={() => setColorHex(hex)}
              className={`w-6 h-6 rounded-full border-2 ${colorHex === hex ? 'border-[var(--ink-primary)] scale-110' : 'border-transparent'}`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>

        <button type="submit" className="w-full rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] py-2.5 text-sm font-medium tactile-press">
          Create Habit
        </button>
      </form>
    </div>
  );
}
