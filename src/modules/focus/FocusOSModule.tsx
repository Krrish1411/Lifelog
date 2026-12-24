import { useEffect, useRef, useState } from 'react';
import { Coffee, Maximize2, Pause, Play, Plus, Square, Timer } from 'lucide-react';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { PageHeader } from '../../components/ui/PageHeader';
import { useSlidingPill } from '../../components/common/useSlidingPill';
import type { FocusMode, FocusSession } from '../../core/db/types';
import { formatTimerClock, suggestFlowBreakMinutes } from '../../core/focus/focusEngine';
import { ambientSynth, type AmbientSoundType } from '../../core/focus/ambientSynth';
import { useFocusStore } from '../../stores/useFocusStore';
import { useHabitStore } from '../../stores/useHabitStore';
import { useFeatureFlag, useSettingsStore } from '../../stores/useSettingsStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { MODULE_TINT_HEX } from '../../ui/accents/moduleTints';
import { useLiveFocusMetrics } from './useLiveFocusTick';
import { AmbientMixerBar } from './components/AmbientMixerBar';
import { FocusBanners } from './components/FocusBanners';
import { ManualFocusLogModal } from './components/ManualFocusLogModal';
import { PauseDistractionBar } from './components/PauseDistractionBar';
import { PauseLimitAlertModal } from './components/PauseLimitAlertModal';
import { PostSessionRatingToast } from './components/PostSessionRatingToast';
import { RecentFocusList } from './components/RecentFocusList';
import { ZenFocusOverlay } from './components/ZenFocusOverlay';

const ALL_MODES: { id: FocusMode; label: string }[] = [
  { id: 'pomodoro', label: 'Pomodoro' },
  { id: 'countdown', label: 'Countdown' },
  { id: 'flow', label: 'Flow' },
];

export function FocusOSModule() {
  const showExtraModes = useFeatureFlag('focus.countdownAndFlowModes');
  const showPauseLimit = useFeatureFlag('focus.pauseLimitAlert');
  const showAmbient = useFeatureFlag('focus.ambientSounds');
  const showZen = useFeatureFlag('focus.zenModeAndMiniPill');
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);

  const active = useFocusStore((s) => s.active);
  const recoveryBanner = useFocusStore((s) => s.recoveryBanner);
  const afkPrompt = useFocusStore((s) => s.afkPrompt);
  const startSession = useFocusStore((s) => s.startSession);
  const pauseSession = useFocusStore((s) => s.pauseSession);
  const resumeSession = useFocusStore((s) => s.resumeSession);
  const convertLongPauseToBreak = useFocusStore((s) => s.convertLongPauseToBreak);
  const startBreak = useFocusStore((s) => s.startBreak);
  const endBreak = useFocusStore((s) => s.endBreak);
  const continueOvertime = useFocusStore((s) => s.continueCountdownOvertime);
  const finishSession = useFocusStore((s) => s.finishSession);
  const discardActive = useFocusStore((s) => s.discardActiveSession);
  const dismissRecovery = useFocusStore((s) => s.dismissRecoveryBanner);
  const resolveAfk = useFocusStore((s) => s.resolveAfkPrompt);

  const tasks = useTaskStore((s) => s.tasks);
  const habits = useHabitStore((s) => s.habits);

  const [selectedMode, setSelectedMode] = useState<FocusMode>('pomodoro');
  const [targetKey, setTargetKey] = useState('');
  const [sound, setSound] = useState<AmbientSoundType>(() => ambientSynth.getSound());
  const [volume, setVolume] = useState<number>(() => ambientSynth.getVolume());
  const [zenOpen, setZenOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [trimTarget, setTrimTarget] = useState<FocusSession | null>(null);
  const [shortConfirmSec, setShortConfirmSec] = useState<number | null>(null);
  const chimedSessionRef = useRef<string | null>(null);

  const modes = showExtraModes ? ALL_MODES : ALL_MODES.slice(0, 1);
  const effectiveMode: FocusMode = active?.mode ?? (showExtraModes ? selectedMode : 'pomodoro');
  const { containerRef, registerItem, pillStyle } = useSlidingPill(effectiveMode);
  const metrics = useLiveFocusMetrics(active);

  const activePreset = settings.focusPresets.find((p) => p.id === settings.activeFocusPresetId) ?? settings.focusPresets[0];
  const targetHit = Boolean(active && active.mode !== 'flow' && metrics.remainingSec === 0 && active.phase === 'running');

  useEffect(() => {
    if (targetHit && active && chimedSessionRef.current !== active.sessionId) {
      chimedSessionRef.current = active.sessionId;
      ambientSynth.playCompletionChime();
    }
  }, [targetHit, active]);

  const handleSelectSound = (next: AmbientSoundType) => {
    setSound(next);
    ambientSynth.setVolume(volume);
    ambientSynth.start(next);
  };

  const handleVolume = (v: number) => {
    setVolume(v);
    ambientSynth.setVolume(v);
  };

  const handleStart = () => {
    const linkedTaskId = targetKey.startsWith('tsk_') ? (targetKey as `tsk_${string}`) : null;
    const linkedHabitId = targetKey.startsWith('hab_') ? (targetKey as `hab_${string}`) : null;
    startSession({
      mode: effectiveMode,
      linkedTaskId,
      linkedHabitId,
      targetWorkSec: effectiveMode === 'flow' ? null : (activePreset?.workMinutes ?? 25) * 60,
    });
  };

  const handleFinish = async (forceSaveShort = false) => {
    const res = await finishSession({ forceSaveShort });
    if (res.needsShortConfirm) {
      setShortConfirmSec(res.netWorkSec);
      return;
    }
    setShortConfirmSec(null);
    setZenOpen(false);
    if (sound !== 'off') {
      setSound('off');
      ambientSynth.stop();
    }
  };

  const displaySec = !active
    ? effectiveMode === 'flow'
      ? 0
      : (activePreset?.workMinutes ?? 25) * 60
    : active.mode === 'flow'
      ? metrics.netWorkSec
      : metrics.overtimeSec > 0
        ? metrics.overtimeSec
        : (metrics.remainingSec ?? 0);

  const ringTotal = active?.targetWorkSec ?? (activePreset?.workMinutes ?? 25) * 60;
  const ringProgress = !active
    ? 0
    : active.mode === 'flow'
      ? 1
      : Math.max(0, Math.min(1, metrics.netWorkSec / Math.max(1, ringTotal)));
  const r = 92;
  const c = 2 * Math.PI * r;

  const openTasks = tasks.filter((t) => t.deletedAt === null && t.status !== 'done' && t.status !== 'cancelled');
  const openHabits = habits.filter((h) => h.deletedAt === null && !h.archived);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Focus OS"
        subtitle="Wall-clock timer with strict Pause vs Break separation."
        icon={<Timer className="w-5 h-5" />}
        tintHex={MODULE_TINT_HEX.focus}
        actions={
          <>
            {showZen && active && (
              <button
                type="button"
                onClick={() => setZenOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] tactile-press"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Zen</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTrimTarget(null);
                setManualOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] tactile-press"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Manual Log</span>
            </button>
          </>
        }
      />

      <FocusBanners
        recoveryVisible={Boolean(recoveryBanner && active)}
        netWorkSec={metrics.netWorkSec}
        afkVisible={Boolean(afkPrompt)}
        shortConfirmSec={shortConfirmSec}
        onDismissRecovery={dismissRecovery}
        onDiscardActive={discardActive}
        onResolveAfk={resolveAfk}
        onDiscardShort={() => {
          setShortConfirmSec(null);
          discardActive();
        }}
        onSaveShortAttempt={() => void handleFinish(true)}
      />

      <section className="surface-card p-6 sm:p-7 flex flex-col items-center gap-5">
        <div ref={containerRef} className="relative inline-flex rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-1">
          <div className="absolute top-0 left-0 rounded-[var(--radius-pill)] bg-[var(--surface-1)] shadow-[var(--shadow-xs)] pointer-events-none" style={pillStyle} />
          {modes.map((m) => (
            <button
              key={m.id}
              ref={registerItem(m.id)}
              type="button"
              disabled={Boolean(active)}
              onClick={() => setSelectedMode(m.id)}
              className={`relative z-10 px-3.5 py-1.5 text-xs font-medium rounded-[var(--radius-pill)] ${
                effectiveMode === m.id ? 'text-[var(--ink-primary)] font-semibold' : 'text-[var(--ink-muted)]'
              } disabled:opacity-60`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="relative flex items-center justify-center">
          {active && (
            <div
              aria-hidden="true"
              className="absolute inset-4 rounded-full blur-2xl opacity-35 pointer-events-none transition-opacity"
              style={{ backgroundColor: active.phase === 'paused' ? 'var(--status-warning)' : 'var(--accent)' }}
            />
          )}
          <svg width="212" height="212" viewBox="0 0 212 212" aria-label="Focus session timer" className="relative">
            <circle cx="106" cy="106" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="8" />
            <circle
              cx="106"
              cy="106"
              r={r}
              fill="none"
              stroke={active?.phase === 'paused' ? 'var(--status-warning)' : 'var(--accent)'}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - ringProgress)}
              transform="rotate(-90 106 106)"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <span className="text-4xl font-semibold tabular-nums tracking-tight">
              {metrics.overtimeSec > 0 ? '+' : ''}
              {formatTimerClock(displaySec)}
            </span>
            <span className="text-[11px] text-[var(--ink-muted)] mt-1 capitalize">
              {active ? (active.phase === 'overtime' ? 'Flow Overtime' : active.phase) : 'Ready'}
            </span>
          </div>
        </div>

        {active && (
          <div className="flex flex-wrap justify-center gap-3 text-[11px] tabular-nums">
            <span className="text-[var(--accent)] font-medium">Work {formatTimerClock(metrics.netWorkSec)}</span>
            <span className="text-[var(--status-warning)]">Pause {formatTimerClock(metrics.totalPauseSec)}</span>
            <span className="text-[var(--ink-muted)]">Break {formatTimerClock(metrics.totalBreakSec)}</span>
          </div>
        )}

        {targetHit && (
          <div className="rounded-[var(--radius-input)] bg-[var(--accent-soft)] px-3 py-2 flex items-center flex-wrap justify-center gap-2 text-xs">
            <span className="font-semibold text-[var(--accent)]">Target reached!</span>
            <button type="button" onClick={continueOvertime} className="underline font-medium">Keep going in Flow</button>
            <button type="button" onClick={() => startBreak('short')} className="underline font-medium">Start Break</button>
          </div>
        )}

        {!active ? (
          <div className="w-full max-w-md space-y-2.5">
            <CustomSelect
              ariaLabel="Focus target"
              value={targetKey}
              onChange={setTargetKey}
              options={[
                { value: '', label: 'Free Focus (unlinked)' },
                ...openTasks.map((t) => ({ value: t.id, label: `${t.depth > 0 ? '↳ ' : ''}Task: ${t.title}` })),
                ...openHabits.map((h) => ({ value: h.id, label: `Habit: ${h.name}` })),
              ]}
            />

            {effectiveMode !== 'flow' && settings.focusPresets.length > 0 && (
              <CustomSelect
                ariaLabel="Focus preset"
                value={settings.activeFocusPresetId}
                onChange={(val) => void updateSettings({ activeFocusPresetId: val }, useVaultStore.getState().dek)}
                options={settings.focusPresets.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.workMinutes}m / ${p.shortBreakMinutes}m)`,
                }))}
              />
            )}

            <button
              type="button"
              onClick={handleStart}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] py-3 text-sm font-semibold tactile-press"
            >
              <Play className="w-4 h-4" />
              <span>Start Focus</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {active.phase === 'paused' ? (
              <button type="button" onClick={resumeSession} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-5 py-2.5 text-xs font-semibold tactile-press">
                <Play className="w-3.5 h-3.5" /> Resume
              </button>
            ) : active.phase === 'break' ? (
              <button type="button" onClick={endBreak} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-5 py-2.5 text-xs font-semibold tactile-press">
                <Play className="w-3.5 h-3.5" /> End Break
              </button>
            ) : (
              <>
                <button type="button" onClick={pauseSession} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-4 py-2.5 text-xs font-medium hover:border-[var(--border-strong)] tactile-press">
                  <Pause className="w-3.5 h-3.5" /> Pause
                </button>
                <button
                  type="button"
                  onClick={() => startBreak(active.mode === 'flow' ? 'flow_recovery' : 'short')}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-4 py-2.5 text-xs font-medium hover:border-[var(--border-strong)] tactile-press"
                >
                  <Coffee className="w-3.5 h-3.5" /> Break ({suggestFlowBreakMinutes(metrics.netWorkSec)}m)
                </button>
              </>
            )}
            <button type="button" onClick={() => void handleFinish(false)} className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--status-danger)] text-[var(--status-danger)] px-4 py-2.5 text-xs font-semibold tactile-press">
              <Square className="w-3.5 h-3.5" /> Finish
            </button>
          </div>
        )}
      </section>

      <PauseDistractionBar />

      {showAmbient && (
        <AmbientMixerBar sound={sound} volume={volume} onSelectSound={handleSelectSound} onChangeVolume={handleVolume} />
      )}

      <RecentFocusList onTrim={(session) => { setTrimTarget(session); setManualOpen(true); }} />

      <PauseLimitAlertModal
        open={Boolean(showPauseLimit && active?.phase === 'paused' && metrics.pauseLimitBreached)}
        currentPauseSec={metrics.currentPauseSec}
        limitMinutes={active?.pauseLimitAlertMinutes ?? settings.pauseLimitAlertMinutes}
        onConvertToBreak={convertLongPauseToBreak}
        onResume={resumeSession}
        onEndSession={() => void handleFinish(false)}
      />

      <ManualFocusLogModal key={trimTarget?.id ?? (manualOpen ? 'new' : 'closed')} open={manualOpen} editingSession={trimTarget} onClose={() => { setManualOpen(false); setTrimTarget(null); }} />
      <ZenFocusOverlay open={zenOpen} sound={sound} onToggleSound={() => handleSelectSound(sound === 'off' ? 'brown_noise' : 'off')} onStop={() => void handleFinish(false)} onClose={() => setZenOpen(false)} />
      <PostSessionRatingToast />
    </div>
  );
}
