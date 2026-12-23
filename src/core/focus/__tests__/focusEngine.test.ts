import { describe, expect, it } from 'vitest';
import {
  clearActiveFocusState,
  computeLiveFocusMetrics,
  convertActivePauseToBreak,
  formatTimerClock,
  loadActiveFocusState,
  moveIdleWindowToPause,
  saveActiveFocusState,
  suggestFlowBreakMinutes,
  transitionEndBreak,
  transitionEnterOvertime,
  transitionPause,
  transitionResume,
  transitionStartBreak,
  transitionTagCurrentPause,
  type ActiveFocusRuntimeState,
} from '../focusEngine';

const T0 = 1_700_000_000_000;

function makeState(overrides: Partial<ActiveFocusRuntimeState> = {}): ActiveFocusRuntimeState {
  return {
    sessionId: 'foc_test_1',
    mode: 'countdown',
    phase: 'running',
    startedAt: T0,
    dateKey: '2026-12-23',
    targetWorkSec: 25 * 60,
    linkedTaskId: null,
    linkedProjectId: null,
    linkedHabitId: null,
    taskSnapshotTitle: null,
    projectSnapshotName: null,
    tagIds: [],
    pauseEvents: [],
    breakEvents: [],
    pauseLimitAlertMinutes: 10,
    overtimeEnteredAt: null,
    lastSavedAt: T0,
    ...overrides,
  };
}

describe('focusEngine', () => {
  it('calculates exact elapsed seconds after a +45 minute wall-clock sleep jump', () => {
    const state = makeState({ mode: 'flow', targetWorkSec: null });
    const nowMs = T0 + 45 * 60 * 1000;
    const metrics = computeLiveFocusMetrics(state, nowMs);

    expect(metrics.totalElapsedSec).toBe(2700);
    expect(metrics.netWorkSec).toBe(2700);
    expect(metrics.totalPauseSec).toBe(0);
    expect(metrics.totalBreakSec).toBe(0);
    expect(metrics.netWorkSec + metrics.totalPauseSec + metrics.totalBreakSec).toBe(metrics.totalElapsedSec);
  });

  it('keeps multiple pauses and breaks strictly separated and preserves sum invariant', () => {
    let state = makeState({ mode: 'flow', targetWorkSec: null });
    // Work 10m -> Pause 3m -> Work 15m -> Break 5m -> Work 5m -> Pause 2m (closed at +40m)
    state = transitionPause(state, T0 + 10 * 60_000);
    state = transitionTagCurrentPause(state, 'phone');
    state = transitionResume(state, T0 + 13 * 60_000);
    state = transitionStartBreak(state, 'short', T0 + 28 * 60_000);
    state = transitionEndBreak(state, T0 + 33 * 60_000);
    state = transitionPause(state, T0 + 38 * 60_000);
    state = transitionTagCurrentPause(state, 'people');
    const nowMs = T0 + 40 * 60_000;

    const metrics = computeLiveFocusMetrics(state, nowMs);
    expect(state.pauseEvents).toHaveLength(2);
    expect(state.pauseEvents[0].distractionTag).toBe('phone');
    expect(state.pauseEvents[1].distractionTag).toBe('people');
    expect(state.breakEvents).toHaveLength(1);
    expect(state.breakEvents[0].breakType).toBe('short');

    expect(metrics.totalPauseSec).toBe(5 * 60);
    expect(metrics.totalBreakSec).toBe(5 * 60);
    expect(metrics.netWorkSec).toBe(30 * 60);
    expect(metrics.netWorkSec + metrics.totalPauseSec + metrics.totalBreakSec).toBe(metrics.totalElapsedSec);
  });

  it('triggers pause limit breach precisely at threshold and converts cleanly to converted_pause break', () => {
    let state = makeState({ pauseLimitAlertMinutes: 10 });
    state = transitionPause(state, T0 + 5 * 60_000);

    const beforeLimit = computeLiveFocusMetrics(state, T0 + 14 * 60_000 + 59_000);
    expect(beforeLimit.pauseLimitBreached).toBe(false);

    const atLimit = computeLiveFocusMetrics(state, T0 + 15 * 60_000);
    expect(atLimit.pauseLimitBreached).toBe(true);
    expect(atLimit.currentPauseSec).toBe(600);

    const converted = convertActivePauseToBreak(state, T0 + 15 * 60_000);
    expect(converted.phase).toBe('break');
    expect(converted.pauseEvents).toHaveLength(0);
    expect(converted.breakEvents).toHaveLength(1);
    expect(converted.breakEvents[0].breakType).toBe('converted_pause');
    expect(converted.breakEvents[0].startedAt).toBe(T0 + 5 * 60_000);

    const afterConvert = computeLiveFocusMetrics(converted, T0 + 20 * 60_000);
    expect(afterConvert.totalBreakSec).toBe(15 * 60);
    expect(afterConvert.totalPauseSec).toBe(0);
    expect(afterConvert.netWorkSec).toBe(5 * 60);
    expect(afterConvert.pauseLimitBreached).toBe(false);
  });

  it('transitions countdown seamlessly into overtimeSec when continuing in Flow', () => {
    let state = makeState({ mode: 'countdown', targetWorkSec: 25 * 60 });
    state = transitionEnterOvertime(state, T0 + 25 * 60_000);

    const metrics = computeLiveFocusMetrics(state, T0 + 32 * 60_000);
    expect(state.phase).toBe('overtime');
    expect(metrics.remainingSec).toBe(0);
    expect(metrics.overtimeSec).toBe(7 * 60);
    expect(metrics.netWorkSec).toBe(32 * 60);
  });

  it('suggests flow recovery breaks, formats clock, moves idle window, and round-trips localStorage', () => {
    expect(suggestFlowBreakMinutes(180)).toBe(3);
    expect(suggestFlowBreakMinutes(50 * 60)).toBe(10);
    expect(formatTimerClock(125)).toBe('02:05');
    expect(formatTimerClock(3665)).toBe('01:01:05');

    const base = makeState({ mode: 'flow', targetWorkSec: null });
    const adjusted = moveIdleWindowToPause(base, T0 + 10 * 60_000, T0 + 22 * 60_000);
    expect(adjusted.pauseEvents[0].durationSec).toBe(12 * 60);
    expect(adjusted.pauseEvents[0].breachedPauseLimit).toBe(true);

    saveActiveFocusState(adjusted);
    expect(loadActiveFocusState()?.sessionId).toBe('foc_test_1');
    clearActiveFocusState();
    expect(loadActiveFocusState()).toBeNull();
  });
});
