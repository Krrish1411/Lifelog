import type { DistractionTag } from '../../../core/db/types';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { useFocusStore } from '../../../stores/useFocusStore';

const CHIPS: { tag: DistractionTag | null; label: string }[] = [
  { tag: 'phone', label: 'Phone' },
  { tag: 'people', label: 'People' },
  { tag: 'fatigue', label: 'Fatigue' },
  { tag: 'bio', label: 'Water/Bio' },
  { tag: 'context_switch', label: 'Context Switch' },
  { tag: 'urgent', label: 'Urgent' },
  { tag: null, label: 'Skip' },
];

export function PauseDistractionBar() {
  const showChips = useFeatureFlag('focus.pauseDistractionChips');
  const active = useFocusStore((s) => s.active);
  const tagCurrentPause = useFocusStore((s) => s.tagCurrentPause);

  if (!showChips || !active || active.phase !== 'paused') return null;

  const openPause = [...active.pauseEvents].reverse().find((ev) => ev.endedAt === null);
  const selected = openPause?.distractionTag ?? null;

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-3 space-y-2">
      <p className="text-[11px] font-medium text-[var(--ink-secondary)]">
        Quick tag this interruption (optional):
      </p>
      <div className="flex flex-wrap gap-1.5">
        {CHIPS.map((chip) => {
          const isActive = chip.tag !== null && selected === chip.tag;
          return (
            <button
              key={chip.label}
              type="button"
              onClick={() => tagCurrentPause(chip.tag)}
              className={`rounded-[var(--radius-pill)] border px-2.5 py-1 text-xs font-medium tactile-press ${
                isActive
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
