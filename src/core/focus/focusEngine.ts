import type {
  BreakEvent,
  BreakType,
  DistractionTag,
  FocusMode,
  PauseEvent,
} from '../db/types';

export const ACTIVE_FOCUS_STORAGE_KEY = 'lifelog_active_focus_v1';
export const SHORT_SESSION_GUARD_SEC = 120;
export const RECOVERY_BANNER_THRESHOLD_MS = 4 * 60 * 60 * 1000;

export type ActiveFocusPhase = 'running' | 'paused' | 'break' | 'overtime';

export interface ActiveFocusRuntimeState {
  sessionId: `foc_${string}`;
  mode: FocusMode;
  phase: ActiveFocusPhase;
  startedAt: number;
  dateKey: string;
  targetWorkSec: number | null;
  linkedTaskId: `tsk_${string}` | null;
  linkedProjectId: `prj_${string}` | null;
  linkedHabitId: `hab_${string}` | null;
  taskSnapshotTitle: string | null;
  projectSnapshotName: string | null;
  tagIds: `tag_${string}`[];
  pauseEvents: PauseEvent[];
  breakEvents: BreakEvent[];
  pauseLimitAlertMinutes: number;
  overtimeEnteredAt: number | null;
  afkIdleStartedAt?: number | null;
  lastSavedAt: number;
}

export interface LiveFocusMetrics {
  totalElapsedSec: number;
  netWorkSec: number;
  totalPauseSec: number;
  totalBreakSec: number;
  currentPauseSec: number;
  remainingSec: number | null;
  overtimeSec: number;
  pauseLimitBreached: boolean;
}

function clampSeconds(deltaMs: number): number {
  return Math.max(0, Math.floor(deltaMs / 1000));
}

function findOpenPauseIndex(events: PauseEvent[]): number {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].endedAt === null) return i;
  }
  return -1;
}

function findOpenBreakIndex(events: BreakEvent[]): number {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].endedAt === null) return i;
  }
  return -1;
}

/**
 * Computes exact wall-clock metrics from timestamps and strictly separated
 * pauseEvents[] and breakEvents[] arrays.
 * Invariant: netWorkSec + totalPauseSec + totalBreakSec === totalElapsedSec.
 */
export function computeLiveFocusMetrics(
  state: ActiveFocusRuntimeState,
  nowMs: number,
): LiveFocusMetrics {
  const totalElapsedSec = clampSeconds(nowMs - state.startedAt);
  const pauseLimitSec =
    state.pauseLimitAlertMinutes > 0 ? state.pauseLimitAlertMinutes * 60 : Number.POSITIVE_INFINITY;

  let totalPauseSec = 0;
  let currentPauseSec = 0;
  for (const ev of state.pauseEvents) {
    if (ev.endedAt === null) {
      const openSec = clampSeconds(nowMs - ev.startedAt);
      totalPauseSec += openSec;
      currentPauseSec = openSec;
    } else {
      totalPauseSec += Math.max(0, ev.durationSec);
    }
  }

  let totalBreakSec = 0;
  for (const ev of state.breakEvents) {
    if (ev.endedAt === null) {
      totalBreakSec += clampSeconds(nowMs - ev.startedAt);
    } else {
      totalBreakSec += Math.max(0, ev.durationSec);
    }
  }

  const nonWorkSec = Math.min(totalElapsedSec, totalPauseSec + totalBreakSec);
  const netWorkSec = Math.max(0, totalElapsedSec - nonWorkSec);

  let remainingSec: number | null = null;
  let overtimeSec = 0;
  if (state.mode !== 'flow' && state.targetWorkSec !== null) {
    if (netWorkSec <= state.targetWorkSec) {
      remainingSec = state.targetWorkSec - netWorkSec;
      overtimeSec = 0;
    } else {
      remainingSec = 0;
      overtimeSec = netWorkSec - state.targetWorkSec;
    }
  }

  const openPauseIdx = findOpenPauseIndex(state.pauseEvents);
  const pauseLimitBreached = openPauseIdx !== -1 && currentPauseSec >= pauseLimitSec;

  return {
    totalElapsedSec,
    netWorkSec,
    totalPauseSec,
    totalBreakSec,
    currentPauseSec,
    remainingSec,
    overtimeSec,
    pauseLimitBreached,
  };
}

export function suggestFlowBreakMinutes(netWorkSec: number): number {
  return Math.max(3, Math.round(netWorkSec / 60 / 5));
}

export function formatTimerClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function closeOpenFocusEvents(
  state: ActiveFocusRuntimeState,
  nowMs: number,
): ActiveFocusRuntimeState {
  const limitSec =
    state.pauseLimitAlertMinutes > 0 ? state.pauseLimitAlertMinutes * 60 : Number.POSITIVE_INFINITY;
  const pauseEvents = state.pauseEvents.map((ev) => {
    if (ev.endedAt !== null) return ev;
    const durationSec = clampSeconds(nowMs - ev.startedAt);
    return {
      ...ev,
      endedAt: nowMs,
      durationSec,
      breachedPauseLimit: ev.breachedPauseLimit || durationSec >= limitSec,
    };
  });
  const breakEvents = state.breakEvents.map((ev) => {
    if (ev.endedAt !== null) return ev;
    return { ...ev, endedAt: nowMs, durationSec: clampSeconds(nowMs - ev.startedAt) };
  });
  return { ...state, pauseEvents, breakEvents, lastSavedAt: nowMs };
}

export function transitionPause(
  state: ActiveFocusRuntimeState,
  nowMs: number,
): ActiveFocusRuntimeState {
  if (state.phase === 'paused') return state;
  const closed = closeOpenFocusEvents(state, nowMs);
  return {
    ...closed,
    phase: 'paused',
    pauseEvents: [
      ...closed.pauseEvents,
      {
        startedAt: nowMs,
        endedAt: null,
        durationSec: 0,
        distractionTag: null,
        breachedPauseLimit: false,
      },
    ],
    lastSavedAt: nowMs,
  };
}

export function transitionTagCurrentPause(
  state: ActiveFocusRuntimeState,
  reason: DistractionTag | null,
): ActiveFocusRuntimeState {
  const idx = findOpenPauseIndex(state.pauseEvents);
  if (idx === -1) return state;
  const pauseEvents = state.pauseEvents.map((ev, i) =>
    i === idx ? { ...ev, distractionTag: reason } : ev,
  );
  return { ...state, pauseEvents };
}

export function transitionResume(
  state: ActiveFocusRuntimeState,
  nowMs: number,
): ActiveFocusRuntimeState {
  const closed = closeOpenFocusEvents(state, nowMs);
  return {
    ...closed,
    phase: closed.overtimeEnteredAt !== null ? 'overtime' : 'running',
    afkIdleStartedAt: null,
    lastSavedAt: nowMs,
  };
}

export function transitionStartBreak(
  state: ActiveFocusRuntimeState,
  breakType: BreakType,
  nowMs: number,
): ActiveFocusRuntimeState {
  if (findOpenBreakIndex(state.breakEvents) !== -1 && state.phase === 'break') return state;
  const closed = closeOpenFocusEvents(state, nowMs);
  return {
    ...closed,
    phase: 'break',
    breakEvents: [
      ...closed.breakEvents,
      { startedAt: nowMs, endedAt: null, durationSec: 0, breakType },
    ],
    lastSavedAt: nowMs,
  };
}

export function transitionEndBreak(
  state: ActiveFocusRuntimeState,
  nowMs: number,
): ActiveFocusRuntimeState {
  return transitionResume(state, nowMs);
}

/** Moves the active open pause out of pauseEvents into breakEvents as 'converted_pause'. */
export function convertActivePauseToBreak(
  state: ActiveFocusRuntimeState,
  nowMs: number,
): ActiveFocusRuntimeState {
  const idx = findOpenPauseIndex(state.pauseEvents);
  if (idx === -1) return state;
  const openPause = state.pauseEvents[idx];
  const pauseEvents = state.pauseEvents.filter((_, i) => i !== idx);
  const converted: BreakEvent = {
    startedAt: openPause.startedAt,
    endedAt: null,
    durationSec: 0,
    breakType: 'converted_pause',
  };
  return {
    ...state,
    phase: 'break',
    pauseEvents,
    breakEvents: [...state.breakEvents, converted],
    lastSavedAt: nowMs,
  };
}

export function transitionEnterOvertime(
  state: ActiveFocusRuntimeState,
  nowMs: number,
): ActiveFocusRuntimeState {
  return {
    ...state,
    phase: 'overtime',
    overtimeEnteredAt: state.overtimeEnteredAt ?? nowMs,
    lastSavedAt: nowMs,
  };
}

export function moveIdleWindowToPause(
  state: ActiveFocusRuntimeState,
  idleStartedAt: number,
  nowMs: number,
): ActiveFocusRuntimeState {
  const safeStart = Math.max(state.startedAt, Math.min(idleStartedAt, nowMs));
  const durationSec = clampSeconds(nowMs - safeStart);
  const limitSec =
    state.pauseLimitAlertMinutes > 0 ? state.pauseLimitAlertMinutes * 60 : Number.POSITIVE_INFINITY;
  return {
    ...state,
    afkIdleStartedAt: null,
    pauseEvents: [
      ...state.pauseEvents,
      {
        startedAt: safeStart,
        endedAt: nowMs,
        durationSec,
        distractionTag: 'other',
        breachedPauseLimit: durationSec >= limitSec,
      },
    ],
    lastSavedAt: nowMs,
  };
}

export function saveActiveFocusState(state: ActiveFocusRuntimeState): void {
  try {
    localStorage.setItem(ACTIVE_FOCUS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function loadActiveFocusState(): ActiveFocusRuntimeState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_FOCUS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveFocusRuntimeState>;
    if (!parsed || typeof parsed.startedAt !== 'number' || typeof parsed.sessionId !== 'string') {
      return null;
    }
    return parsed as ActiveFocusRuntimeState;
  } catch {
    return null;
  }
}

export function clearActiveFocusState(): void {
  try {
    localStorage.removeItem(ACTIVE_FOCUS_STORAGE_KEY);
  } catch {
    // Ignore storage access errors cleanly.
  }
}
