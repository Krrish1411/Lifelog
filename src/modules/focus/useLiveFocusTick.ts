import { useEffect, useState } from 'react';
import { computeLiveFocusMetrics, type ActiveFocusRuntimeState, type LiveFocusMetrics } from '../../core/focus/focusEngine';
import { getPlatformBridge } from '../../platform/PlatformBridge';
import { useFeatureFlag, useSettingsStore } from '../../stores/useSettingsStore';
import { useFocusStore } from '../../stores/useFocusStore';

const EMPTY_METRICS: LiveFocusMetrics = {
  totalElapsedSec: 0,
  netWorkSec: 0,
  totalPauseSec: 0,
  totalBreakSec: 0,
  currentPauseSec: 0,
  remainingSec: null,
  overtimeSec: 0,
  pauseLimitBreached: false,
};

/** Drives wall-clock timer updates without counter drift, plus optional Desktop AFK idle polling. */
export function useLiveFocusMetrics(active: ActiveFocusRuntimeState | null): LiveFocusMetrics {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const afkEnabled = useFeatureFlag('focus.afkIdleDetection');
  const afkMinutes = useSettingsStore((s) => s.settings.afkIdleMinutes);

  useEffect(() => {
    if (!active) return;
    const tick = () => setNowMs(Date.now());
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [active]);

  useEffect(() => {
    if (!active || active.phase !== 'running' || !afkEnabled || afkMinutes <= 0) return;
    let cancelled = false;
    const thresholdSec = afkMinutes * 60;
    const poll = async () => {
      const bridge = await getPlatformBridge();
      if (cancelled || bridge.runtime !== 'tauri') return;
      const idleSec = await bridge.getSystemIdleSeconds();
      if (cancelled) return;
      const state = useFocusStore.getState();
      if (idleSec >= thresholdSec && !state.afkPrompt) {
        state.flagAfkIdle(Date.now() - idleSec * 1000);
      }
    };
    const id = window.setInterval(() => void poll(), 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [active, afkEnabled, afkMinutes]);

  if (!active) return EMPTY_METRICS;
  return computeLiveFocusMetrics(active, Math.max(nowMs, active.startedAt));
}
