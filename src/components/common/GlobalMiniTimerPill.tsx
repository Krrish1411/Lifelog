import { useState } from 'react';
import { ArrowUpRight, Pause, Pin, Play, Square } from 'lucide-react';
import { formatTimerClock } from '../../core/focus/focusEngine';
import { ambientSynth } from '../../core/focus/ambientSynth';
import { detectRuntimePlatform, getPlatformBridge } from '../../platform/PlatformBridge';
import { useFocusStore } from '../../stores/useFocusStore';
import { useFeatureFlag } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useLiveFocusMetrics } from '../../modules/focus/useLiveFocusTick';

export function GlobalMiniTimerPill() {
  const showPill = useFeatureFlag('focus.zenModeAndMiniPill');
  const activeRoute = useUiStore((s) => s.activeRoute);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const active = useFocusStore((s) => s.active);
  const pauseSession = useFocusStore((s) => s.pauseSession);
  const resumeSession = useFocusStore((s) => s.resumeSession);
  const endBreak = useFocusStore((s) => s.endBreak);
  const finishSession = useFocusStore((s) => s.finishSession);

  const [expanded, setExpanded] = useState(false);
  const [pinnedTop, setPinnedTop] = useState(false);
  const isTauri = detectRuntimePlatform() === 'tauri';
  const metrics = useLiveFocusMetrics(showPill && activeRoute !== 'focus' ? active : null);

  if (!showPill || !active || activeRoute === 'focus') return null;

  const displaySec =
    active.mode === 'flow'
      ? metrics.netWorkSec
      : metrics.overtimeSec > 0
        ? metrics.overtimeSec
        : (metrics.remainingSec ?? metrics.netWorkSec);

  const handleToggleTop = async () => {
    const next = !pinnedTop;
    setPinnedTop(next);
    const bridge = await getPlatformBridge();
    await bridge.toggleAlwaysOnTopMiniTimer(next);
  };

  const handleStop = async () => {
    const res = await finishSession();
    if (res.needsShortConfirm) {
      setActiveRoute('focus');
    } else if (res.session) {
      ambientSynth.stop();
    }
    setExpanded(false);
  };

  return (
    <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-40 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] glass-chrome shadow-lg px-3 py-1.5 flex items-center gap-2">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-2 text-xs font-semibold tabular-nums"
      >
        <span
          className={`w-2 h-2 rounded-full ${
            active.phase === 'paused' ? 'bg-[var(--status-warning)]' : 'bg-[var(--accent)]'
          }`}
        />
        <span>
          {metrics.overtimeSec > 0 ? '+' : ''}
          {formatTimerClock(displaySec)}
        </span>
      </button>

      {expanded && (
        <div className="flex items-center gap-1 border-l border-[var(--border-subtle)] pl-2">
          {active.phase === 'paused' ? (
            <button type="button" aria-label="Resume timer" onClick={resumeSession} className="p-1.5 rounded-full hover:bg-[var(--surface-2)] text-[var(--accent)]">
              <Play className="w-3.5 h-3.5" />
            </button>
          ) : active.phase === 'break' ? (
            <button type="button" aria-label="End break" onClick={endBreak} className="p-1.5 rounded-full hover:bg-[var(--surface-2)] text-[var(--accent)]">
              <Play className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button type="button" aria-label="Pause timer" onClick={pauseSession} className="p-1.5 rounded-full hover:bg-[var(--surface-2)]">
              <Pause className="w-3.5 h-3.5" />
            </button>
          )}
          <button type="button" aria-label="Stop timer" onClick={() => void handleStop()} className="p-1.5 rounded-full hover:bg-[var(--surface-2)] text-[var(--status-danger)]">
            <Square className="w-3.5 h-3.5" />
          </button>
          {isTauri && (
            <button
              type="button"
              aria-label="Toggle always on top"
              onClick={() => void handleToggleTop()}
              className={`p-1.5 rounded-full hover:bg-[var(--surface-2)] ${pinnedTop ? 'text-[var(--accent)]' : ''}`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          )}
          <button type="button" aria-label="Open Focus OS" onClick={() => { setExpanded(false); setActiveRoute('focus'); }} className="p-1.5 rounded-full hover:bg-[var(--surface-2)]">
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
