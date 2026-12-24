import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import type { FocusMode, FocusSession } from '../../../core/db/types';
import { toLocalDateKey } from '../../../core/utils/dateKeys';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useHabitStore } from '../../../stores/useHabitStore';

interface ManualFocusLogModalProps {
  open: boolean;
  editingSession?: FocusSession | null;
  onClose: () => void;
}

export function ManualFocusLogModal({ open, editingSession, onClose }: ManualFocusLogModalProps) {
  const addManualSession = useFocusStore((s) => s.addManualSession);
  const trimSession = useFocusStore((s) => s.trimSession);
  const tasks = useTaskStore((s) => s.tasks);
  const habits = useHabitStore((s) => s.habits);

  const [minutes, setMinutes] = useState(() =>
    editingSession ? String(Math.max(1, Math.round(editingSession.netWorkSec / 60))) : '25',
  );
  const [mode, setMode] = useState<FocusMode>(editingSession?.mode ?? 'pomodoro');
  const [dateKey, setDateKey] = useState(editingSession?.dateKey ?? toLocalDateKey());
  const [targetValue, setTargetValue] = useState('');
  const [note, setNote] = useState(editingSession?.sessionNote ?? '');

  if (!open) return null;

  const activeTasks = tasks.filter((t) => t.deletedAt === null && t.status !== 'cancelled');
  const activeHabits = habits.filter((h) => h.deletedAt === null && !h.archived);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const mins = Math.max(1, Math.min(720, Number(minutes) || 25));
    if (editingSession) {
      await trimSession(editingSession.id, mins * 60, note);
    } else {
      const linkedTaskId = targetValue.startsWith('tsk_') ? (targetValue as `tsk_${string}`) : null;
      const linkedHabitId = targetValue.startsWith('hab_') ? (targetValue as `hab_${string}`) : null;
      await addManualSession({
        mode,
        dateKey,
        netWorkSec: mins * 60,
        linkedTaskId,
        linkedHabitId,
        sessionNote: note,
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-xs bg-black/45 p-4" onClick={onClose}>
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-enter w-full max-w-md max-h-[96%] overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] glass-chrome shadow-[var(--shadow-modal)] p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {editingSession ? 'Trim Focus Session' : 'Log Manual Focus Session'}
          </h2>
          <button type="button" aria-label="Close modal" onClick={onClose} className="p-1 text-[var(--ink-muted)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">Net Work Minutes</span>
          <input
            type="number"
            min={1}
            max={720}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-sm tabular-nums outline-none focus:border-[var(--accent)]"
          />
        </label>

        {!editingSession && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="block space-y-1">
                <span className="text-xs font-medium text-[var(--ink-secondary)] block">Mode</span>
                <CustomSelect
                  ariaLabel="Focus mode"
                  value={mode}
                  onChange={(val) => setMode(val as FocusMode)}
                  options={[
                    { value: 'pomodoro', label: 'Pomodoro' },
                    { value: 'countdown', label: 'Countdown' },
                    { value: 'flow', label: 'Flow' },
                  ]}
                />
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--ink-secondary)]">Date</span>
                <input
                  type="date"
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                  className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 text-xs min-h-[38px]"
                />
              </label>
            </div>

            <div className="block space-y-1">
              <span className="text-xs font-medium text-[var(--ink-secondary)] block">Link Target (optional)</span>
              <CustomSelect
                ariaLabel="Link target"
                value={targetValue}
                onChange={setTargetValue}
                options={[
                  { value: '', label: 'Free Focus (unlinked)' },
                  ...activeTasks.map((t) => ({ value: t.id, label: `Task: ${t.title}` })),
                  ...activeHabits.map((h) => ({ value: h.id, label: `Habit: ${h.name}` })),
                ]}
              />
            </div>
          </>
        )}

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[var(--ink-secondary)]">Note (optional)</span>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What did you finish?"
            className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
          />
        </label>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium">
            Cancel
          </button>
          <button type="submit" className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-xs font-semibold">
            {editingSession ? 'Save Trim' : 'Save Log'}
          </button>
        </div>
      </form>
    </div>
  );
}
