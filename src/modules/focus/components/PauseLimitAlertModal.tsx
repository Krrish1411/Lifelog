import { AlertTriangle } from 'lucide-react';
import { formatTimerClock } from '../../../core/focus/focusEngine';

interface PauseLimitAlertModalProps {
  open: boolean;
  currentPauseSec: number;
  limitMinutes: number;
  onConvertToBreak: () => void;
  onResume: () => void;
  onEndSession: () => void;
}

export function PauseLimitAlertModal({
  open,
  currentPauseSec,
  limitMinutes,
  onConvertToBreak,
  onResume,
  onEndSession,
}: PauseLimitAlertModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-md max-h-[96%] overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] glass-chrome shadow-[var(--shadow-modal)] animate-modal-enter p-5 space-y-4">
        <div className="flex items-start gap-3">
          <span className="p-2 rounded-[var(--radius-input)] bg-[var(--surface-2)] text-[var(--status-warning)]">
            <AlertTriangle className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold">Pause exceeded {limitMinutes}m</h2>
            <p className="text-xs text-[var(--ink-secondary)] mt-1 tabular-nums">
              You have been paused for {formatTimerClock(currentPauseSec)}. Convert it into a planned break or resume focus?
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onConvertToBreak}
            className="flex-1 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 py-2.5 text-xs font-semibold tactile-press"
          >
            Convert to Break
          </button>
          <button
            type="button"
            onClick={onResume}
            className="flex-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2.5 text-xs font-medium tactile-press"
          >
            Resume Work
          </button>
          <button
            type="button"
            onClick={onEndSession}
            className="rounded-[var(--radius-input)] border border-[var(--status-danger)] text-[var(--status-danger)] px-3 py-2.5 text-xs font-medium tactile-press"
          >
            End Session
          </button>
        </div>
      </div>
    </div>
  );
}
