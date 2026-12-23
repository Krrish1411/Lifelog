import { create } from 'zustand';
import type { BreakType, DistractionTag, FlowRating, FocusMode, FocusSession } from '../core/db/types';
import { getAllEncrypted, putEncrypted } from '../core/db/vaultDb';
import { eventBus } from '../core/events/eventBus';
import {
  clearActiveFocusState,
  closeOpenFocusEvents,
  computeLiveFocusMetrics,
  convertActivePauseToBreak,
  loadActiveFocusState,
  moveIdleWindowToPause,
  RECOVERY_BANNER_THRESHOLD_MS,
  saveActiveFocusState,
  SHORT_SESSION_GUARD_SEC,
  transitionEndBreak,
  transitionEnterOvertime,
  transitionPause,
  transitionResume,
  transitionStartBreak,
  transitionTagCurrentPause,
  type ActiveFocusRuntimeState,
} from '../core/focus/focusEngine';
import { toLocalDateKey } from '../core/utils/dateKeys';
import { createEntityId } from '../core/utils/ids';
import {
  buildFocusSessionRecord,
  buildManualFocusRecord,
  snapshotFocusTarget,
  type FinishFocusOptions,
  type ManualFocusInput,
  type StartFocusInput,
} from './focusStoreHelpers';
import { useSettingsStore } from './useSettingsStore';
import { useTaskStore } from './useTaskStore';
import { useVaultStore } from './useVaultStore';

export type { StartFocusInput, FinishFocusOptions, ManualFocusInput };

interface FocusState {
  sessions: FocusSession[];
  active: ActiveFocusRuntimeState | null;
  hydrated: boolean;
  recoveryBanner: boolean;
  lastFinished: { sessionId: `foc_${string}`; netWorkSec: number; mode: FocusMode } | null;
  afkPrompt: { idleStartedAt: number; detectedAt: number } | null;
  hydrate: (dek: CryptoKey) => Promise<void>;
  resetInMemory: () => void;
  startSession: (input: StartFocusInput) => void;
  pauseSession: () => void;
  tagCurrentPause: (reason: DistractionTag | null) => void;
  resumeSession: () => void;
  convertLongPauseToBreak: () => void;
  startBreak: (type: BreakType) => void;
  endBreak: () => void;
  continueCountdownOvertime: () => void;
  dismissRecoveryBanner: () => void;
  discardActiveSession: () => void;
  finishSession: (options?: FinishFocusOptions) => Promise<{
    needsShortConfirm?: boolean;
    netWorkSec: number;
    session?: FocusSession;
  }>;
  rateSession: (sessionId: `foc_${string}`, flowRating: FlowRating, sessionNote?: string) => Promise<void>;
  clearLastFinished: () => void;
  addManualSession: (input: ManualFocusInput) => Promise<FocusSession>;
  trimSession: (sessionId: `foc_${string}`, newNetWorkSec: number, note?: string) => Promise<void>;
  attachTargetToFreeSession: (
    sessionId: `foc_${string}`,
    linkedTaskId?: `tsk_${string}` | null,
    linkedProjectId?: `prj_${string}` | null,
    linkedHabitId?: `hab_${string}` | null,
  ) => Promise<void>;
  flagAfkIdle: (idleStartedAt: number) => void;
  resolveAfkPrompt: (action: 'keep_work' | 'move_to_pause') => void;
}

const getDek = () => useVaultStore.getState().dek;

function persistRuntime(next: ActiveFocusRuntimeState): ActiveFocusRuntimeState {
  saveActiveFocusState(next);
  return next;
}

export const useFocusStore = create<FocusState>((set, get) => ({
  sessions: [],
  active: null,
  hydrated: false,
  recoveryBanner: false,
  lastFinished: null,
  afkPrompt: null,

  async hydrate(dek) {
    const sessions = await getAllEncrypted<FocusSession>(dek, 'focus_sessions', false);
    sessions.sort((a, b) => b.startedAt - a.startedAt);
    const recovered = loadActiveFocusState();
    const recoveryBanner =
      recovered !== null && Date.now() - recovered.lastSavedAt > RECOVERY_BANNER_THRESHOLD_MS;
    set({ sessions, active: recovered, hydrated: true, recoveryBanner });
  },

  resetInMemory() {
    set({
      sessions: [],
      active: null,
      hydrated: false,
      recoveryBanner: false,
      lastFinished: null,
      afkPrompt: null,
    });
  },

  startSession(input) {
    const now = Date.now();
    const settings = useSettingsStore.getState().settings;
    const preset = settings.focusPresets.find((p) => p.id === settings.activeFocusPresetId);
    const defaultTargetSec =
      input.mode === 'flow' ? null : (input.targetWorkSec ?? (preset?.workMinutes ?? 25) * 60);
    const linkedTaskId = input.linkedTaskId ?? null;
    const snap = snapshotFocusTarget(linkedTaskId, input.linkedProjectId ?? null);

    const active = persistRuntime({
      sessionId: createEntityId('foc'),
      mode: input.mode,
      phase: 'running',
      startedAt: now,
      dateKey: toLocalDateKey(new Date(now)),
      targetWorkSec: defaultTargetSec,
      linkedTaskId,
      linkedProjectId: snap.linkedProjectId,
      linkedHabitId: input.linkedHabitId ?? null,
      taskSnapshotTitle: snap.taskSnapshotTitle,
      projectSnapshotName: snap.projectSnapshotName,
      tagIds: snap.tagIds,
      pauseEvents: [],
      breakEvents: [],
      pauseLimitAlertMinutes: settings.pauseLimitAlertMinutes || 10,
      overtimeEnteredAt: null,
      afkIdleStartedAt: null,
      lastSavedAt: now,
    });
    set({ active, recoveryBanner: false, afkPrompt: null });
    eventBus.emit('focus:started', { sessionId: active.sessionId, mode: active.mode });
  },

  pauseSession() {
    const cur = get().active;
    if (!cur || cur.phase === 'paused') return;
    const now = Date.now();
    const next = persistRuntime(transitionPause(cur, now));
    set({ active: next });
    eventBus.emit('focus:paused', { sessionId: next.sessionId, startedAt: now });
  },

  tagCurrentPause(reason) {
    const cur = get().active;
    if (!cur) return;
    set({ active: persistRuntime(transitionTagCurrentPause(cur, reason)) });
  },

  resumeSession() {
    const cur = get().active;
    if (!cur || (cur.phase !== 'paused' && cur.phase !== 'break')) return;
    const next = persistRuntime(transitionResume(cur, Date.now()));
    set({ active: next, afkPrompt: null });
    eventBus.emit('focus:resumed', { sessionId: next.sessionId });
  },

  convertLongPauseToBreak() {
    const cur = get().active;
    if (!cur || cur.phase !== 'paused') return;
    set({ active: persistRuntime(convertActivePauseToBreak(cur, Date.now())) });
  },

  startBreak(type) {
    const cur = get().active;
    if (!cur) return;
    set({ active: persistRuntime(transitionStartBreak(cur, type, Date.now())) });
  },

  endBreak() {
    const cur = get().active;
    if (!cur || cur.phase !== 'break') return;
    const next = persistRuntime(transitionEndBreak(cur, Date.now()));
    set({ active: next });
    eventBus.emit('focus:resumed', { sessionId: next.sessionId });
  },

  continueCountdownOvertime() {
    const cur = get().active;
    if (!cur) return;
    set({ active: persistRuntime(transitionEnterOvertime(cur, Date.now())) });
  },

  dismissRecoveryBanner: () => set({ recoveryBanner: false }),

  discardActiveSession() {
    clearActiveFocusState();
    set({ active: null, recoveryBanner: false, afkPrompt: null });
  },

  async finishSession(options = {}) {
    const cur = get().active;
    if (!cur) return { netWorkSec: 0 };
    const now = Date.now();
    const closed = closeOpenFocusEvents(cur, now);
    const metrics = computeLiveFocusMetrics(closed, now);
    const isShort = metrics.netWorkSec < SHORT_SESSION_GUARD_SEC;
    if (isShort && !options.forceSaveShort) {
      return { needsShortConfirm: true, netWorkSec: metrics.netWorkSec };
    }

    const session = buildFocusSessionRecord(closed, metrics, now, isShort, options);
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'focus_sessions', session);
    clearActiveFocusState();
    set((s) => ({
      active: null,
      recoveryBanner: false,
      afkPrompt: null,
      sessions: [session, ...s.sessions.filter((x) => x.id !== session.id)],
      lastFinished: isShort ? null : { sessionId: session.id, netWorkSec: session.netWorkSec, mode: session.mode },
    }));
    eventBus.emit('data:mutated', { storeName: 'focus_sessions', entityId: session.id, action: 'upsert' });
    if (!isShort && session.netWorkSec > 0) {
      eventBus.emit('focus:completed', {
        sessionId: session.id,
        linkedTaskId: session.linkedTaskId,
        linkedHabitId: session.linkedHabitId,
        netWorkSec: session.netWorkSec,
        dateKey: session.dateKey,
      });
    }
    return { netWorkSec: metrics.netWorkSec, session };
  },

  async rateSession(sessionId, flowRating, sessionNote) {
    const existing = get().sessions.find((s) => s.id === sessionId);
    if (!existing) return;
    const next: FocusSession = {
      ...existing,
      flowRating,
      sessionNote: sessionNote?.trim() || existing.sessionNote,
      updatedAt: Date.now(),
    };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'focus_sessions', next);
    set((s) => ({ sessions: s.sessions.map((x) => (x.id === sessionId ? next : x)), lastFinished: null }));
  },

  clearLastFinished: () => set({ lastFinished: null }),

  async addManualSession(input) {
    const session = buildManualFocusRecord(input, Date.now());
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'focus_sessions', session);
    set((s) => ({ sessions: [session, ...s.sessions] }));
    eventBus.emit('focus:completed', {
      sessionId: session.id,
      linkedTaskId: session.linkedTaskId,
      linkedHabitId: session.linkedHabitId,
      netWorkSec: session.netWorkSec,
      dateKey: session.dateKey,
    });
    return session;
  },

  async trimSession(sessionId, newNetWorkSec, note) {
    const existing = get().sessions.find((s) => s.id === sessionId);
    if (!existing) return;
    const safeSec = Math.max(60, Math.floor(newNetWorkSec));
    const next: FocusSession = {
      ...existing,
      netWorkSec: safeSec,
      manualEntry: true,
      sessionNote: note?.trim() || existing.sessionNote,
      updatedAt: Date.now(),
    };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'focus_sessions', next);
    set((s) => ({ sessions: s.sessions.map((x) => (x.id === sessionId ? next : x)) }));
    const delta = safeSec - existing.netWorkSec;
    if (existing.linkedTaskId && delta !== 0) {
      const task = useTaskStore.getState().tasks.find((t) => t.id === existing.linkedTaskId);
      if (task) {
        await useTaskStore
          .getState()
          .updateTask(task.id, { actualFocusSeconds: Math.max(0, task.actualFocusSeconds + delta) }, false);
      }
    }
  },

  async attachTargetToFreeSession(sessionId, linkedTaskId = null, linkedProjectId = null, linkedHabitId = null) {
    const existing = get().sessions.find((s) => s.id === sessionId);
    if (!existing) return;
    const snap = snapshotFocusTarget(linkedTaskId, linkedProjectId);
    const next: FocusSession = {
      ...existing,
      linkedTaskId,
      linkedProjectId: snap.linkedProjectId,
      linkedHabitId,
      taskSnapshotTitle: snap.taskSnapshotTitle,
      projectSnapshotName: snap.projectSnapshotName,
      tagIds: snap.tagIds.length > 0 ? snap.tagIds : existing.tagIds,
      updatedAt: Date.now(),
    };
    const dek = getDek();
    if (dek) await putEncrypted(dek, 'focus_sessions', next);
    set((s) => ({ sessions: s.sessions.map((x) => (x.id === sessionId ? next : x)) }));
    if (linkedTaskId && existing.netWorkSec > 0) {
      const task = useTaskStore.getState().tasks.find((t) => t.id === linkedTaskId);
      if (task) {
        await useTaskStore
          .getState()
          .updateTask(task.id, { actualFocusSeconds: task.actualFocusSeconds + existing.netWorkSec }, false);
      }
    }
  },

  flagAfkIdle(idleStartedAt) {
    const cur = get().active;
    if (!cur || cur.phase !== 'running') return;
    const updated = persistRuntime({ ...cur, afkIdleStartedAt: idleStartedAt, lastSavedAt: Date.now() });
    set({ active: updated, afkPrompt: { idleStartedAt, detectedAt: Date.now() } });
  },

  resolveAfkPrompt(action) {
    const { active, afkPrompt } = get();
    if (!active || !afkPrompt) {
      set({ afkPrompt: null });
      return;
    }
    const next =
      action === 'move_to_pause'
        ? moveIdleWindowToPause(active, afkPrompt.idleStartedAt, Date.now())
        : { ...active, afkIdleStartedAt: null, lastSavedAt: Date.now() };
    set({ active: persistRuntime(next), afkPrompt: null });
  },
}));
