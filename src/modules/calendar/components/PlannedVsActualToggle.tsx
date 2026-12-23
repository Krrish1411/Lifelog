import { Columns2 } from 'lucide-react';
import { useFeatureFlag } from '../../../stores/useSettingsStore';

interface PlannedVsActualToggleProps {
  enabled: boolean;
  onToggle: () => void;
}

export function PlannedVsActualToggle({ enabled, onToggle }: PlannedVsActualToggleProps) {
  const allowed = useFeatureFlag('calendar.plannedVsActual');
  if (!allowed) return null;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={enabled}
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border px-2.5 py-1.5 text-xs font-medium tactile-press ${
        enabled
          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
          : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--ink-secondary)]'
      }`}
    >
      <Columns2 className="w-3.5 h-3.5" />
      <span>Planned vs Actual</span>
    </button>
  );
}
