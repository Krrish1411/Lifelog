import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { FlowRating } from '../../../core/db/types';
import { formatTimerClock } from '../../../core/focus/focusEngine';
import { useFeatureFlag } from '../../../stores/useSettingsStore';
import { useFocusStore } from '../../../stores/useFocusStore';

const RATINGS: { value: FlowRating; label: string }[] = [
  { value: 'distracted', label: 'Distracted' },
  { value: 'normal', label: 'Normal' },
  { value: 'deep_flow', label: 'Deep Flow' },
];

export function PostSessionRatingToast() {
  const showRating = useFeatureFlag('focus.postSessionRating');
  const lastFinished = useFocusStore((s) => s.lastFinished);
  const rateSession = useFocusStore((s) => s.rateSession);
  const clearLastFinished = useFocusStore((s) => s.clearLastFinished);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!lastFinished || !showRating) return;
    const id = window.setTimeout(() => clearLastFinished(), 5000);
    return () => window.clearTimeout(id);
  }, [lastFinished, showRating, clearLastFinished]);

  if (!showRating || !lastFinished) return null;

  const handleRate = async (rating: FlowRating) => {
    await rateSession(lastFinished.sessionId, rating, note);
    setNote('');
  };

  return (
    <div className="fixed bottom-20 right-4 left-4 sm:left-auto sm:w-80 z-40 rounded-[var(--radius-modal)] border border-[var(--border-subtle)] glass-chrome p-3.5 space-y-2.5 shadow-lg">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold tabular-nums">
          Session saved ({formatTimerClock(lastFinished.netWorkSec)})
        </p>
        <button type="button" aria-label="Dismiss rating" onClick={clearLastFinished} className="p-1 text-[var(--ink-muted)]">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {RATINGS.map((r) => (
          <button
            key={r.value}
            type="button"
            onClick={() => void handleRate(r.value)}
            className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2 py-1.5 text-[11px] font-medium hover:border-[var(--accent)] hover:text-[var(--accent)] tactile-press"
          >
            {r.label}
          </button>
        ))}
      </div>
      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Optional 1-line note..."
        className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs outline-none focus:border-[var(--accent)]"
      />
    </div>
  );
}
