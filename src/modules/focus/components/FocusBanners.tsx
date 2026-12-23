import { formatTimerClock } from '../../../core/focus/focusEngine';

interface FocusBannersProps {
  recoveryVisible: boolean;
  netWorkSec: number;
  afkVisible: boolean;
  shortConfirmSec: number | null;
  onDismissRecovery: () => void;
  onDiscardActive: () => void;
  onResolveAfk: (action: 'keep_work' | 'move_to_pause') => void;
  onDiscardShort: () => void;
  onSaveShortAttempt: () => void;
}

export function FocusBanners({
  recoveryVisible,
  netWorkSec,
  afkVisible,
  shortConfirmSec,
  onDismissRecovery,
  onDiscardActive,
  onResolveAfk,
  onDiscardShort,
  onSaveShortAttempt,
}: FocusBannersProps) {
  return (
    <>
      {recoveryVisible && (
        <div className="rounded-[var(--radius-card)] border border-[var(--status-warning)] bg-[var(--surface-1)] px-4 py-2.5 flex items-center justify-between flex-wrap gap-2 text-xs">
          <span className="tabular-nums">
            Recovered an older active session ({formatTimerClock(netWorkSec)} elapsed).
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onDismissRecovery} className="font-semibold text-[var(--accent)]">
              Keep
            </button>
            <button type="button" onClick={onDiscardActive} className="text-[var(--status-danger)]">
              Discard
            </button>
          </div>
        </div>
      )}

      {afkVisible && (
        <div className="rounded-[var(--radius-card)] border border-[var(--accent)] bg-[var(--surface-1)] px-4 py-2.5 flex items-center justify-between flex-wrap gap-2 text-xs">
          <span>Welcome back! Idle period detected during your session.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onResolveAfk('keep_work')}
              className="font-semibold text-[var(--accent)]"
            >
              Keep as offline work
            </button>
            <button
              type="button"
              onClick={() => onResolveAfk('move_to_pause')}
              className="text-[var(--status-warning)] font-medium"
            >
              Move idle to Pause
            </button>
          </div>
        </div>
      )}

      {shortConfirmSec !== null && (
        <div className="rounded-[var(--radius-card)] border border-[var(--status-warning)] bg-[var(--surface-1)] p-3.5 flex items-center justify-between flex-wrap gap-2 text-xs">
          <span className="tabular-nums">
            Session is under 2 min ({formatTimerClock(shortConfirmSec)}). Discard or save as an attempt?
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onDiscardShort} className="text-[var(--status-danger)] font-semibold">
              Discard
            </button>
            <button type="button" onClick={onSaveShortAttempt} className="text-[var(--accent)] font-semibold">
              Save as Attempt
            </button>
          </div>
        </div>
      )}
    </>
  );
}
