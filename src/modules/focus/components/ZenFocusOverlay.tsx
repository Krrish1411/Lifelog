import { useEffect } from 'react';
import { Minimize2, Pause, Play, Square, Volume2, VolumeX } from 'lucide-react';
import { formatTimerClock } from '../../../core/focus/focusEngine';
import type { AmbientSoundType } from '../../../core/focus/ambientSynth';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useLiveFocusMetrics } from '../useLiveFocusTick';

interface ZenFocusOverlayProps {
  open: boolean;
  sound: AmbientSoundType;
  onToggleSound: () => void;
  onStop: () => void;
  onClose: () => void;
}

export function ZenFocusOverlay({ open, sound, onToggleSound, onStop, onClose }: ZenFocusOverlayProps) {
  const active = useFocusStore((s) => s.active);
  const pauseSession = useFocusStore((s) => s.pauseSession);
  const resumeSession = useFocusStore((s) => s.resumeSession);
  const endBreak = useFocusStore((s) => s.endBreak);
  const metrics = useLiveFocusMetrics(open ? active : null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !active) return null;

  const isFlow = active.mode === 'flow';
  const displaySec = isFlow
    ? metrics.netWorkSec
    : active.phase === 'overtime' || metrics.overtimeSec > 0
      ? metrics.overtimeSec
      : (metrics.remainingSec ?? metrics.netWorkSec);
  const targetSec = active.targetWorkSec ?? 1500;
  const progress = isFlow ? 1 : Math.max(0, Math.min(1, metrics.netWorkSec / Math.max(1, targetSec)));
  const r = 104;
  const c = 2 * Math.PI * r;

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--canvas)] p-6">
      <button
        type="button"
        onClick={onClose}
        aria-label="Exit Zen mode"
        className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
      >
        <Minimize2 className="w-3.5 h-3.5" />
        <span>Exit Zen (Esc)</span>
      </button>

      <div className="flex flex-col items-center gap-6 max-w-sm w-full text-center">
        <p className="text-xs uppercase tracking-widest text-[var(--ink-muted)]">
          {active.phase === 'overtime' ? 'Flow Overtime' : active.phase === 'break' ? 'Break' : active.phase === 'paused' ? 'Paused' : active.mode}
        </p>

        <div className="relative flex items-center justify-center">
          <svg width="240" height="240" viewBox="0 0 240 240" aria-label="Zen focus timer">
            <circle cx="120" cy="120" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="8" />
            <circle
              cx="120"
              cy="120"
              r={r}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - progress)}
              transform="rotate(-90 120 120)"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-4xl font-semibold tabular-nums tracking-tight">
              {metrics.overtimeSec > 0 ? '+' : ''}
              {formatTimerClock(displaySec)}
            </span>
            <span className="text-xs text-[var(--ink-muted)] mt-1 truncate max-w-[160px]">
              {active.taskSnapshotTitle ?? (active.linkedHabitId ? 'Linked Habit' : 'Free Focus')}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label="Toggle ambient sound"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--ink-secondary)] tactile-press"
          >
            {sound === 'off' ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[var(--accent)]" />}
          </button>

          {active.phase === 'paused' ? (
            <button
              type="button"
              onClick={resumeSession}
              className="min-w-[56px] min-h-[56px] flex items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] tactile-press"
              aria-label="Resume focus"
            >
              <Play className="w-5 h-5" />
            </button>
          ) : active.phase === 'break' ? (
            <button
              type="button"
              onClick={endBreak}
              className="min-w-[56px] min-h-[56px] flex items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] tactile-press"
              aria-label="End break"
            >
              <Play className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={pauseSession}
              className="min-w-[56px] min-h-[56px] flex items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] tactile-press"
              aria-label="Pause focus"
            >
              <Pause className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={onStop}
            aria-label="Finish focus"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--status-danger)] tactile-press"
          >
            <Square className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
