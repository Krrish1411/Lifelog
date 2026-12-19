import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import type { State, Task, ViewId } from "./types";
import { DEFAULT_SETTINGS, DEFAULT_SHORTCUTS, LIFE_LOG_PROJECT_ID, STATE_VERSION } from "./types";
import {
  decryptEnvelope,
  encryptEnvelope,
} from "./utils/crypto";
import {
  VaultLockedError,
  clearCachedMasterKey,
  getActiveVaultKey,
} from "./security/masterKey";
import { buildSeedState } from "./data/seed";
import { loadStoredFont } from "./utils/fonts";
import { fmtClock, todayIso } from "./utils/core";
import {
  loadStateFromIDB,
  saveStateToIDB,
  loadErasuredFlag,
} from "./utils/idb";
import { deleteFromDb, loadFullStateFromDb, saveFullStateToDb, unlockVaultWithPassword } from "./db/database";
import { onWebSqliteCorrupt } from "./db/webSqlite";
import { runOneTimeLegacyMigration } from "./db/migrateLegacy";
import {
  cancelTaskDueNotification,
  isNative,
  scheduleTaskDueNotification,
  triggerHaptic,
} from "./utils/native";
import { playNotificationAlarmSound, playTaskDoneSound, playTimerToggleSound } from "./utils/audio";
import { syncEngine } from "./sync/syncEngine";
import { flushPendingAutoBackup, stageAutoBackup } from "./utils/autoBackup";
import { App as CapApp } from "@capacitor/app";
import type { PartialStateDelta } from "./sync/syncTypes";
import { broadcastWindowState, onWindowStateSync, requestLatestState } from "./utils/windowSync";
import { TimerTickProvider } from "./context/TimerTickContext";
import { completeRecurringTask } from "./utils/taskRecurrence";
import { applyCascadeCleanup } from "./utils/cascadeDelete";
import { Eye, EyeOff, Lock, ShieldAlert, X } from "lucide-react";
import { cn } from "./components/ui";

const LS_KEY = "lifelog.state.v1";
/** When set, a missing state file boots into a blank app instead of demo data. */
export const ERASED_KEY = "lifelog.erased.v1";

function emptyState(): State {
  return {
    version: STATE_VERSION,
    projects: [],
    tasks: [],
    habits: [],
    folders: [{ id: "f-daily", name: "Daily" }],
    notes: [],
    sessions: [],
    dayLogs: {},
    tagColors: {},
    settings: {
      ...DEFAULT_SETTINGS,
      reportWidgets: { ...DEFAULT_SETTINGS.reportWidgets },
      shortcuts: { ...DEFAULT_SETTINGS.shortcuts },
      tokens: {},
      customQuotes: [],
      zenPanels: { ...DEFAULT_SETTINGS.zenPanels },
    },
    meta: { createdAt: Date.now(), lastGreetingDay: null },
  };
}

/* ------------------------------------------------------------------ */
export interface ToastItem {
  id: number;
  msg: string;
  kind: "ok" | "warn" | "err";
}
export interface ConfirmOpts {
  title: string;
  body: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  compact?: boolean;
  requireText?: string;
}
export interface TaskDialogState {
  open: boolean;
  taskId: string | null;
  projectId?: string;
  presetDate?: string | null;
  presetTime?: string | null;
  initialTitle?: string;
}

interface AppCtx {
  state: State;
  set: (fn: (s: State) => State) => void;
  toast: (msg: string, kind?: ToastItem["kind"]) => void;
  view: ViewId;
  setView: (v: ViewId) => void;
  focusTaskId: string | null;
  focusSubtaskId: string | null;
  requestFocus: (taskId?: string | null, subtaskId?: string | null) => void;
  clearFocusRequest: () => void;
  pendingProjectFilterId: string | null;
  setPendingProjectFilterId: (id: string | null) => void;
  pendingTagFilter: string | null;
  setPendingTagFilter: (tag: string | null) => void;
  pendingNoteId: string | null;
  setPendingNoteId: (id: string | null) => void;
  taskDialog: TaskDialogState;
  openTaskDialog: (o?: Partial<TaskDialogState>) => void;
  closeTaskDialog: () => void;
  syncDialogOpen: boolean;
  openSyncDialog: () => void;
  closeSyncDialog: () => void;
  confirm: (o: ConfirmOpts) => Promise<boolean>;
  confirmReq: (ConfirmOpts & { open: boolean }) | null;
  resolveConfirm: (v: boolean) => void;
  toggleDone: (taskId: string) => void;
  lockVault: () => void;
}


const APP_CTX_SYMBOL = Symbol.for("lifelog.app.context.v1");
const globalStore = globalThis as unknown as Record<symbol, ReturnType<typeof createContext<AppCtx | null>> | undefined>;
const Ctx = (globalStore[APP_CTX_SYMBOL] ??= createContext<AppCtx | null>(null));

export function useApp(): AppCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside provider");
  return v;
}

/* ---------------- state loading / merging ---------------- */
function mergeState(raw: Partial<State>): State {
  const base = raw as State;
  const rawProjects = base.projects ? [...base.projects] : [];
  if (!rawProjects.some((p) => p.id === LIFE_LOG_PROJECT_ID)) {
    rawProjects.push({
      id: LIFE_LOG_PROJECT_ID,
      name: "Life Log",
      emoji: "🌊",
      color: "#38bdf8",
      createdAt: Date.now(),
      order: 9999,
    });
  }

  const initialLayout = base.settings?.layout ?? DEFAULT_SETTINGS.layout;

  return {
    version: STATE_VERSION,
    projects: rawProjects,
    tasks: base.tasks ?? [],
    habits: base.habits ?? [],
    folders: base.folders ?? [],
    notes: base.notes ?? [],
    sessions: base.sessions ?? [],
    dayLogs: base.dayLogs ?? {},
    tagColors: base.tagColors ?? {},
    settings: {
      ...DEFAULT_SETTINGS,
      ...(base.settings ?? {}),
      layout: initialLayout,
      fontPair:
        !base.settings?.fontPair || base.settings.fontPair === "manrope"
          ? "inter"
          : base.settings.fontPair,
      accent:
        !base.settings?.accent || base.settings.accent.toLowerCase() === "#d97706"
          ? DEFAULT_SETTINGS.accent
          : base.settings.accent,
      reportWidgets: {
        ...DEFAULT_SETTINGS.reportWidgets,
        ...(base.settings?.reportWidgets ?? {}),
      },
      shortcuts: {
        ...DEFAULT_SHORTCUTS,
        ...(base.settings?.shortcuts ?? {}),
      },
      tokens: base.settings?.tokens ?? {},
      customQuotes: base.settings?.customQuotes ?? [],
      zenPanels: {
        ...DEFAULT_SETTINGS.zenPanels,
        ...(base.settings?.zenPanels ?? {}),
      },
      customLifeLogCategories: base.settings?.customLifeLogCategories ?? [],
    },
    meta: {
      createdAt: base.meta?.createdAt ?? Date.now(),
      lastGreetingDay: base.meta?.lastGreetingDay ?? null,
      hasSeenWelcome: base.meta?.hasSeenWelcome ?? false,
      hasCompletedNamePrompt: base.meta?.hasCompletedNamePrompt ?? false,
      sundayResetFocus: base.meta?.sundayResetFocus ?? null,
    },
  };
}

let toastSeq = 1;

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [view, setView] = useState<ViewId>("dashboard");
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [focusSubtaskId, setFocusSubtaskId] = useState<string | null>(null);
  const [pendingProjectFilterId, setPendingProjectFilterId] = useState<string | null>(null);
  const [pendingTagFilter, setPendingTagFilter] = useState<string | null>(null);
  const [pendingNoteId, setPendingNoteId] = useState<string | null>(null);
  const [taskDialog, setTaskDialog] = useState<TaskDialogState>({ open: false, taskId: null });
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);
  const openSyncDialog = useCallback(() => setSyncDialogOpen(true), []);
  const closeSyncDialog = useCallback(() => setSyncDialogOpen(false), []);
  const [confirmReq, setConfirmReq] = useState<(ConfirmOpts & { open: boolean }) | null>(null);
  const confirmResolve = useRef<((v: boolean) => void) | null>(null);
  const [vaultLocked, setVaultLocked] = useState(false);
  const [dbLoadFailed, setDbLoadFailed] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);

  const isRemoteSyncRef = useRef(false);
  const isWindowSyncRef = useRef(false);
  const stateRef = useRef<State | null>(null);
  stateRef.current = state;
  const prevStateRef = useRef<State | null>(null);
  const firedRemindersRef = useRef<Set<string>>(new Set());
  const lastSavedStateRef = useRef<State | null>(null);
  const scheduledNativeAlarmsRef = useRef<Map<string, string>>(new Map());

  const hasRunningTimer = !!state?.sessions.some(
    (s) => s.status === "running" && (s.pauses.length === 0 || s.pauses[s.pauses.length - 1].resumeAt !== null)
  );

  /* ----- sync engine listener for incoming remote changes ----- */
  useEffect(() => {
    return syncEngine.onStateApply((updater) => {
      isRemoteSyncRef.current = true;
      setState((prev) => (prev ? updater(prev) : prev));
    });
  }, []);

  /* ----- real-time cross-window synchronization (Popout <-> Main window) ----- */
  useEffect(() => {
    const unsub = onWindowStateSync(
      (incomingState) => {
        isWindowSyncRef.current = true;
        setState(incomingState);
      },
      () => stateRef.current
    );
    requestLatestState();
    return unsub;
  }, []);

  /* ----- register local state getter for sync engine ----- */
  useEffect(() => {
    syncEngine.registerLocalStateGetter(() => state);
  }, [state]);

  /* ----- boot: decrypt at-rest state, or seed on first run ----- */
  useEffect(() => {
    loadStoredFont();
    let cancelled = false;
    (async () => {
      let next: State | null = null;
      let locked = false;
      let loadErr: string | null = null;

      // 1. One-time legacy migration to unified SQLite engine
      try {
        const migrated = await runOneTimeLegacyMigration();
        if (migrated) next = mergeState(migrated);
      } catch (e) {
        if (e instanceof VaultLockedError || (e instanceof Error && e.name === "VaultLockedError")) {
          locked = true;
        } else {
          console.warn("[LifeLog] SQLite migration check:", e);
        }
      }

      // 2. Load from unified SQLite database
      if (!next && !locked) {
        try {
          const dbState = await loadFullStateFromDb();
          if (dbState) next = mergeState(dbState);
        } catch (e) {
          if (e instanceof VaultLockedError || (e instanceof Error && e.name === "VaultLockedError")) {
            locked = true;
          } else {
            console.error("[LifeLog] SQLite loadState failed:", e);
            loadErr = e instanceof Error ? e.message : String(e);
          }
        }
      }

      if (locked) {
        if (!cancelled) {
          setVaultLocked(true);
          setDbLoadFailed(null);
        }
        return;
      }

      if (loadErr) {
        if (!cancelled) {
          setDbLoadFailed(loadErr);
        }
        return;
      }

      // 3. Fallback to legacy IndexedDB if SQLite empty
      if (!next) {
        try {
          const idbState = await loadStateFromIDB();
          if (idbState) next = mergeState(idbState);
        } catch (e) {
          if (e instanceof VaultLockedError || (e instanceof Error && e.name === "VaultLockedError")) {
            if (!cancelled) setVaultLocked(true);
            return;
          }
          next = null;
        }
      }

      // 4. Fallback to localStorage if IDB failed
      if (!next) {
        try {
          const key = await getActiveVaultKey();
          const raw = localStorage.getItem(LS_KEY);
          if (raw) next = mergeState(await decryptEnvelope<State>(key, raw));
        } catch (e) {
          if (e instanceof VaultLockedError || (e instanceof Error && e.name === "VaultLockedError")) {
            if (!cancelled) setVaultLocked(true);
            return;
          }
          next = null;
        }
      }

      if (!next) {
        const erased = await loadErasuredFlag();
        next = erased ? emptyState() : mergeState(await buildSeedState());
      }

      if (!cancelled) {
        setVaultLocked(false);
        setDbLoadFailed(null);
        setState(next);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootAttempt]);

  /* ----- surface corrupt web sqlite backup notifications ----- */
  useEffect(() => {
    return onWebSqliteCorrupt((message) => {
      setToasts((t) => [...t.slice(-3), { id: toastSeq++, msg: message, kind: "err" }]);
    });
  }, []);

  /* ----- persist (debounced, dirty-table row-level encrypted to SQLite) ----- */
  useEffect(() => {
    if (!state || vaultLocked || dbLoadFailed) {
      lastSavedStateRef.current = null;
      return;
    }
    const t = setTimeout(async () => {
      // 1. Persist only modified tables to unified SQLite database
      try {
        await saveFullStateToDb(state, lastSavedStateRef.current);
        lastSavedStateRef.current = state;
      } catch (e) {
        console.error("[LifeLog] SQLite save error:", e);
      }

      // 2. Mirror to IDB / localStorage as passive backup
      try {
        await saveStateToIDB(state);
      } catch {
        try {
          const key = await getActiveVaultKey();
          localStorage.setItem(LS_KEY, await encryptEnvelope(key, state));
        } catch {
          /* storage full / private mode */
        }
      }
    }, 400);
    return () => clearTimeout(t);
  }, [state, vaultLocked, dbLoadFailed]);

  /* ----- live broadcast to connected peer ("Always Sync") ----- */
  useEffect(() => {
    if (!state) return;
    if (isRemoteSyncRef.current) {
      isRemoteSyncRef.current = false;
      prevStateRef.current = state;
      return;
    }

    const prevState = prevStateRef.current;
    prevStateRef.current = state;

    if (syncEngine.getStatus() === "connected") {
      // 1. Compute instant delta for urgent real-time actions (0ms debounce)
      if (prevState) {
        const urgentDelta: PartialStateDelta = {};

        // Detect session changes (timer start, pause, resume, stop, extend)
        if (prevState.sessions !== state.sessions) {
          const prevMap = new Map(prevState.sessions.map((s) => [s.id, s]));
          const changedSessions = state.sessions.filter((s) => {
            const p = prevMap.get(s.id);
            return !p || p !== s;
          });
          if (changedSessions.length > 0) {
            urgentDelta.sessions = changedSessions;
          }
        }

        // Detect task changes (done, dueTime, durationMin, timeBlocks, subtasks, linkedNoteIds, priority)
        if (prevState.tasks !== state.tasks) {
          const prevMap = new Map(prevState.tasks.map((t) => [t.id, t]));
          const changedTasks = state.tasks.filter((t) => {
            const p = prevMap.get(t.id);
            return !p || p !== t;
          });
          if (changedTasks.length > 0) {
            urgentDelta.tasks = changedTasks;
          }
          // Detect deleted tasks
          const currIds = new Set(state.tasks.map((t) => t.id));
          const deletedTaskIds = prevState.tasks.filter((t) => !currIds.has(t.id)).map((t) => t.id);
          if (deletedTaskIds.length > 0) {
            urgentDelta.deletedTaskIds = deletedTaskIds;
          }
        }

        // Detect habit completion/count toggles
        if (prevState.habits !== state.habits) {
          const prevMap = new Map(prevState.habits.map((h) => [h.id, h]));
          const changedHabits = state.habits.filter((h) => {
            const p = prevMap.get(h.id);
            return !p || p !== h;
          });
          if (changedHabits.length > 0) {
            urgentDelta.habits = changedHabits;
          }
        }

        // If any urgent changes are detected, broadcast immediately with 0ms delay!
        if (
          urgentDelta.sessions?.length ||
          urgentDelta.tasks?.length ||
          urgentDelta.deletedTaskIds?.length ||
          urgentDelta.habits?.length
        ) {
          syncEngine.broadcastDelta(urgentDelta).catch(console.error);
        }
      }

      // 2. Debounced full-state sync as background eventual consistency
      const delay = syncEngine.getTransportType() === "webrtc" ? 300 : 800;
      const t = setTimeout(() => {
        syncEngine.broadcastFullState(state).catch(console.error);
      }, delay);
      return () => clearTimeout(t);
    }
  }, [state]);

  /* ----- broadcast local changes to other windows immediately ----- */
  useEffect(() => {
    if (!state) return;
    if (isWindowSyncRef.current) {
      isWindowSyncRef.current = false;
      return;
    }
    broadcastWindowState(state);
  }, [state]);

  const set = useCallback((fn: (s: State) => State) => {
    let removedAttIds: string[] = [];
    setState((s) => {
      if (!s) return s;
      const next = fn(s);
      const res = applyCascadeCleanup(s, next, Date.now());
      removedAttIds = res.removedAttachmentIds;
      return res.state;
    });
    queueMicrotask(() => {
      if (removedAttIds.length === 0) return;
      for (const attId of removedAttIds) {
        deleteFromDb("attachments", attId).catch((err) =>
          console.warn("[LifeLog] Failed deleting orphaned attachment row:", err)
        );
        window.electronAPI?.deleteAttachment(attId).catch((err) =>
          console.warn("[LifeLog] Failed deleting orphaned Electron attachment:", err)
        );
      }
    });
  }, []);

  const pushToast = useCallback((msg: string, kind: ToastItem["kind"] = "ok") => {
    const id = toastSeq++;
    setToasts((t) => [...t.slice(-3), { id, msg, kind }]);
  }, []);
  const toast = pushToast;

  /* ----- confirmation dialog (promise based) ----- */
  const confirm = useCallback((o: ConfirmOpts) => {
    setConfirmReq({ ...o, open: true });
    return new Promise<boolean>((res) => {
      confirmResolve.current = res;
    });
  }, []);
  const resolveConfirm = useCallback((v: boolean) => {
    confirmResolve.current?.(v);
    confirmResolve.current = null;
    setConfirmReq(null);
  }, []);

  /* ----- focus hand-off (never auto-starts) ----- */
  const requestFocus = useCallback((taskId?: string | null, subtaskId?: string | null) => {
    setFocusTaskId(taskId ?? null);
    setFocusSubtaskId(subtaskId ?? null);
    setView("focus");
  }, []);
  const clearFocusRequest = useCallback(() => {
    setFocusTaskId(null);
    setFocusSubtaskId(null);
  }, []);

  const openTaskDialog = useCallback((o?: Partial<TaskDialogState>) => {
    setTaskDialog({
      open: true,
      taskId: o?.taskId ?? null,
      projectId: o?.projectId,
      presetDate: o?.presetDate ?? null,
      presetTime: o?.presetTime ?? null,
      initialTitle: o?.initialTitle ?? undefined,
    });
  }, []);
  const closeTaskDialog = useCallback(() => setTaskDialog((d) => ({ ...d, open: false })), []);

  /* ----- recurring-aware task completion ----- */
  const toggleDone = useCallback(
    (taskId: string) => {
      setState((s) => {
        if (!s) return s;
        const task = s.tasks.find((t) => t.id === taskId);
        if (!task) return s;
        if (task.recurrence) {
          if (task.done) return s; // recurring tasks are never "permanently" done
          const updated = completeRecurringTask(task);
          if (isNative) {
            cancelTaskDueNotification(taskId);
            scheduledNativeAlarmsRef.current.delete(taskId);
            if (task.timeBlocks) {
              for (const b of task.timeBlocks) {
                const bid = `${taskId}-${b.id}`;
                cancelTaskDueNotification(bid);
                scheduledNativeAlarmsRef.current.delete(bid);
              }
            }
          }
          if (s.settings.soundFeedback !== false) {
            playTaskDoneSound();
          }
          triggerHaptic("success");
          pushToast(`Done — next occurrence ${updated.due ?? todayIso()}`, "ok");
          return {
            ...s,
            tasks: s.tasks.map((t) => (t.id === taskId ? updated : t)),
          };
        }
        const nowDone = !task.done;
        if (nowDone) {
          if (s.settings.soundFeedback !== false) {
            playTaskDoneSound();
          }
          if (isNative) {
            cancelTaskDueNotification(taskId);
            scheduledNativeAlarmsRef.current.delete(taskId);
            if (task.timeBlocks) {
              for (const b of task.timeBlocks) {
                const bid = `${taskId}-${b.id}`;
                cancelTaskDueNotification(bid);
                scheduledNativeAlarmsRef.current.delete(bid);
              }
            }
          }
        } else {
          if (s.settings.soundFeedback !== false) {
            playTimerToggleSound(true);
          }
        }
        triggerHaptic(nowDone ? "success" : "light");
        return {
          ...s,
          tasks: s.tasks.map((t) =>
            t.id === taskId ? { ...t, done: nowDone, doneAt: nowDone ? Date.now() : null } : t,
          ),
        };
      });
    },
    [pushToast],
  );

  /* ----- reminder scheduler (blocks + multi-blocks + snoozes + Android AlarmManager exact alarms) ----- */
  useEffect(() => {
    if (!state) return;
    let activeTimers: number[] = [];
    const leadMin = state.settings.reminderLeadMin;
    const lead = leadMin * 60000;

    const notify = (title: string, body: string) => {
      pushToast(`${title} — ${body}`, "warn");
      triggerHaptic("warning");
      if (state.settings.soundEnabled) {
        playNotificationAlarmSound();
      }
      const hasPerm = typeof Notification !== "undefined" && Notification.permission === "granted";
      if (hasPerm) {
        try {
          if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
            navigator.serviceWorker.ready
              .then((reg) => {
                reg.showNotification(title, {
                  body,
                  icon: `${import.meta.env.BASE_URL}icon-192.png`,
                  badge: `${import.meta.env.BASE_URL}icon-192.png`,
                  vibrate: [250, 100, 250],
                  tag: `lifelog-${Date.now()}`,
                } as NotificationOptions);
              })
              .catch(() => {
                new Notification(title, { body, icon: `${import.meta.env.BASE_URL}icon-192.png` });
              });
          } else {
            new Notification(title, { body, icon: `${import.meta.env.BASE_URL}icon-192.png` });
          }
        } catch {
          /* ignore */
        }
      }
    };

    const syncNativeAlarm = (
      alarmId: string,
      payload: { id: string; title: string; due?: string | null; dueTime?: string | null },
      sig: string,
      seenNativeIds: Set<string>
    ) => {
      seenNativeIds.add(alarmId);
      if (scheduledNativeAlarmsRef.current.get(alarmId) !== sig) {
        scheduledNativeAlarmsRef.current.set(alarmId, sig);
        scheduleTaskDueNotification(payload, leadMin);
      }
    };

    const checkReminders = () => {
      activeTimers.forEach((t) => clearTimeout(t));
      activeTimers = [];

      const now = Date.now();
      const seenNativeIds = new Set<string>();

      for (const t of state.tasks) {
        if (t.done) continue;

        if (state.settings.notifyEnabled && isNative && t.due && t.dueTime) {
          syncNativeAlarm(t.id, t, `${t.due}|${t.dueTime}|${leadMin}`, seenNativeIds);
        }

        const targets: { key: string; at: number; what: string }[] = [];
        if (t.due && t.dueTime) {
          targets.push({
            key: `task-due-${t.due}-${t.dueTime}`,
            at: new Date(`${t.due}T${t.dueTime}:00`).getTime(),
            what: leadMin > 0 ? `Upcoming: ${t.title}` : `Time block starting: ${t.title}`,
          });
        }
        if (t.timeBlocks && t.timeBlocks.length > 0) {
          for (const b of t.timeBlocks) {
            if (!b.done && b.date && b.time) {
              targets.push({
                key: `block-${b.id}-${b.date}-${b.time}`,
                at: new Date(`${b.date}T${b.time}:00`).getTime(),
                what: `Time block starting (${b.label || "Scheduled"})`,
              });
              if (state.settings.notifyEnabled && isNative) {
                const bid = `${t.id}-${b.id}`;
                syncNativeAlarm(
                  bid,
                  { id: bid, title: `${t.title} [${b.label || "Block"}]`, due: b.date, dueTime: b.time },
                  `${b.date}|${b.time}|${leadMin}`,
                  seenNativeIds
                );
              }
            }
          }
        }
        if (t.snoozedUntil) {
          targets.push({
            key: `snooze-${t.snoozedUntil}`,
            at: t.snoozedUntil,
            what: "Snoozed task is back",
          });
        }

        for (const tg of targets) {
          const fire = tg.at - lead;
          const reminderId = `${t.id}-${tg.key}-${fire}`;

          if (fire <= now && now - fire < 60000) {
            if (!firedRemindersRef.current.has(reminderId)) {
              firedRemindersRef.current.add(reminderId);
              notify(tg.what, `${t.title} · ${fmtClock(tg.at)}`);
            }
          } else if (fire > now && fire < now + 24 * 3600000) {
            activeTimers.push(
              window.setTimeout(() => {
                if (!firedRemindersRef.current.has(reminderId)) {
                  firedRemindersRef.current.add(reminderId);
                  notify(tg.what, `${t.title} · ${fmtClock(tg.at)}`);
                }
              }, fire - now),
            );
          }
        }
      }

      if (isNative) {
        for (const alarmId of Array.from(scheduledNativeAlarmsRef.current.keys())) {
          if (!seenNativeIds.has(alarmId)) {
            cancelTaskDueNotification(alarmId);
            scheduledNativeAlarmsRef.current.delete(alarmId);
          }
        }
      }
    };

    checkReminders();
    const interval = window.setInterval(checkReminders, 25000);
    const onVis = () => {
      if (document.visibilityState === "visible") checkReminders();
    };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      activeTimers.forEach((t) => clearTimeout(t));
      activeTimers = [];
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [state, pushToast]);

  /* ----- 7-day rolling auto-backup lifecycle triggers ----- */
  useEffect(() => {
    if (!state) return;
    const stageTimer = window.setTimeout(() => {
      stageAutoBackup(state).catch(() => {});
    }, 3000);
    const flushTimer = window.setTimeout(() => {
      flushPendingAutoBackup("debounced").catch(() => {});
    }, 30000);
    return () => {
      window.clearTimeout(stageTimer);
      window.clearTimeout(flushTimer);
    };
  }, [state]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        flushPendingAutoBackup("background").catch(() => {});
      }
    };
    const onPageHide = () => {
      flushPendingAutoBackup("close").catch(() => {});
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onPageHide);

    let capRemove: (() => void) | null = null;
    if (isNative) {
      CapApp.addListener("appStateChange", ({ isActive }) => {
        if (!isActive) {
          flushPendingAutoBackup("background").catch(() => {});
        }
      })
        .then((handle) => {
          capRemove = () => {
            handle.remove().catch(() => {});
          };
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onPageHide);
      if (capRemove) capRemove();
    };
  }, []);

  /* ----- toast host auto-dismiss ----- */
  useEffect(() => {
    if (toasts.length === 0) return;
    const t = setTimeout(() => setToasts((ts) => ts.slice(1)), 3400);
    return () => clearTimeout(t);
  }, [toasts]);

  const dismissToast = useCallback((id: number) => {
    setToasts((ts) => ts.filter((t) => t.id !== id));
  }, []);

  const lockVault = useCallback(() => {
    clearCachedMasterKey();
    lastSavedStateRef.current = null;
    setState(null);
    setVaultLocked(true);
  }, []);

  const value = useMemo<AppCtx | null>(
    () =>
      state
        ? {
            state,
            set,
            toast,
            view,
            setView,
            focusTaskId,
            focusSubtaskId,
            requestFocus,
            clearFocusRequest,
            pendingProjectFilterId,
            setPendingProjectFilterId,
            pendingTagFilter,
            setPendingTagFilter,
            pendingNoteId,
            setPendingNoteId,
            taskDialog,
            openTaskDialog,
            closeTaskDialog,
            syncDialogOpen,
            openSyncDialog,
            closeSyncDialog,
            confirm,
            confirmReq,
            resolveConfirm,
            toggleDone,
            lockVault,
          }
        : null,
    [state, set, toast, view, focusTaskId, focusSubtaskId, pendingProjectFilterId, pendingTagFilter, pendingNoteId, taskDialog, syncDialogOpen, confirmReq, requestFocus, clearFocusRequest, openTaskDialog, closeTaskDialog, openSyncDialog, closeSyncDialog, confirm, resolveConfirm, toggleDone, lockVault],
  );

  if (vaultLocked) {
    return (
      <VaultUnlockScreen
        onUnlocked={() => {
          setVaultLocked(false);
          setDbLoadFailed(null);
          setBootAttempt((n) => n + 1);
        }}
      />
    );
  }

  if (dbLoadFailed) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center" style={{ background: "var(--bg)", color: "var(--text)" }}>
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border" style={{ borderColor: "var(--danger)", background: "color-mix(in srgb, var(--danger) 12%, transparent)", color: "var(--danger)" }}>
          <ShieldAlert size={22} />
        </div>
        <div className="max-w-md space-y-1.5">
          <h1 className="font-display text-lg font-bold">Vault Load Aborted Safely</h1>
          <p className="text-[13px]" style={{ color: "var(--mut)" }}>
            Existing encrypted records could not be decrypted with the current key. LifeLog stopped loading to prevent overwriting your data.
          </p>
          <p className="text-[11px] font-mono opacity-80 break-words">{dbLoadFailed}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setDbLoadFailed(null);
            setBootAttempt((n) => n + 1);
          }}
          className="rounded-xl px-4 py-2 text-[13px] font-bold cursor-pointer"
          style={{ background: "var(--accent)", color: "#fff" }}
        >
          Retry Unlock
        </button>
      </div>
    );
  }

  if (!value) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-5" style={{ background: "var(--bg)" }}>
        <div className="relative h-14 w-14">
          <div
            className="h-14 w-14 rounded-full border-[3px] border-[var(--line)] border-t-[var(--accent)]"
            style={{ animation: "spin 0.9s linear infinite" }}
          />
        </div>
        <div className="text-center">
          <div className="font-display text-xl font-700 font-bold tracking-tight">LifeLog</div>
          <div className="mt-1 text-[12.5px]" style={{ color: "var(--mut)" }}>
            Decrypting your local log…
          </div>
        </div>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    );
  }

  return (
    <Ctx.Provider value={value}>
      <TimerTickProvider hasRunningTimer={hasRunningTimer}>
        {children}
        {/* toast host: bottom-right (lifted above Liquid Glass dock) and swipeable on touch screens */}
        <div className="ll-toast-host pointer-events-none fixed bottom-6 right-4 z-[90] left-4 sm:left-auto sm:w-[350px] flex flex-col gap-2">
          {toasts.map((t) => (
            <SwipeableToast key={t.id} item={t} onDismiss={dismissToast} />
          ))}
        </div>
      </TimerTickProvider>
    </Ctx.Provider>
  );
}

function VaultUnlockScreen({ onUnlocked }: { onUnlocked: () => void }) {
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError("Enter your Master Password.");
      return;
    }
    setUnlocking(true);
    setError(null);
    const res = await unlockVaultWithPassword(password);
    setUnlocking(false);
    if (res.success) {
      setPassword("");
      onUnlocked();
    } else {
      setError(res.error || "Incorrect Master Password.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center p-5"
      style={{ background: "var(--bg)", color: "var(--text)" }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border p-6 shadow-2xl space-y-4"
        style={{ borderColor: "var(--line)", background: "var(--panel)" }}
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border"
            style={{
              borderColor: "color-mix(in srgb, var(--accent) 40%, var(--line))",
              background: "color-mix(in srgb, var(--accent) 14%, transparent)",
              color: "var(--accent)",
            }}
          >
            <Lock size={20} />
          </div>
          <div>
            <h1 className="font-display text-[17px] font-bold tracking-tight">Vault Locked</h1>
            <p className="text-[12px]" style={{ color: "var(--mut)" }}>
              Enter your Master Password to decrypt LifeLog in memory.
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="vault-unlock-pw" className="sr-only">
            Master Password
          </label>
          <div className="relative">
            <input
              id="vault-unlock-pw"
              type={showPw ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Master password"
              autoFocus
              disabled={unlocking}
              className="w-full rounded-xl border px-3.5 py-2.5 pr-10 text-[13.5px] font-medium outline-none"
              style={{
                borderColor: error ? "var(--danger)" : "var(--line)",
                background: "var(--bg)",
                color: "var(--text)",
              }}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
            >
              {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          {error && (
            <p role="alert" className="text-[12px] font-semibold" style={{ color: "var(--danger)" }}>
              {error}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={unlocking}
          className="w-full rounded-xl py-2.5 text-[13.5px] font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
          style={{ background: "var(--accent)" }}
        >
          {unlocking ? "Deriving key & decrypting…" : "Unlock Vault"}
        </button>
      </form>
    </div>
  );
}

function SwipeableToast({
  item,
  onDismiss,
}: {
  item: ToastItem;
  onDismiss: (id: number) => void;
}) {
  const [offsetX, setOffsetX] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const startXRef = useRef(0);
  const currentXRef = useRef(0);
  const isDraggingRef = useRef(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    startXRef.current = e.touches[0].clientX;
    currentXRef.current = e.touches[0].clientX;
    setSwiping(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!swiping) return;
    currentXRef.current = e.touches[0].clientX;
    const diff = currentXRef.current - startXRef.current;
    setOffsetX(diff);
  };

  const handleTouchEnd = () => {
    if (!swiping) return;
    setSwiping(false);
    const diff = currentXRef.current - startXRef.current;
    if (Math.abs(diff) > 55) {
      setDismissing(true);
      setOffsetX(diff > 0 ? 380 : -380);
      triggerHaptic("light");
      setTimeout(() => onDismiss(item.id), 160);
    } else {
      setOffsetX(0);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    startXRef.current = e.clientX;
    currentXRef.current = e.clientX;
    isDraggingRef.current = true;
    setSwiping(true);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingRef.current) return;
    currentXRef.current = e.clientX;
    setOffsetX(currentXRef.current - startXRef.current);
  };

  const handleMouseUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setSwiping(false);
    const diff = currentXRef.current - startXRef.current;
    if (Math.abs(diff) > 55) {
      setDismissing(true);
      setOffsetX(diff > 0 ? 380 : -380);
      triggerHaptic("light");
      setTimeout(() => onDismiss(item.id), 160);
    } else {
      setOffsetX(0);
    }
  };

  const opacity = Math.max(0, 1 - Math.abs(offsetX) / 200);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      className={cn(
        "pop pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-[13px] font-semibold shadow-xl select-none cursor-grab active:cursor-grabbing",
        !swiping && "transition-all duration-200 ease-out"
      )}
      style={{
        transform: `translateX(${offsetX}px)`,
        opacity: dismissing ? 0 : opacity,
        background: "var(--surface-solid)",
        borderColor:
          item.kind === "err"
            ? "var(--danger)"
            : item.kind === "warn"
            ? "var(--warn)"
            : "color-mix(in srgb, var(--accent) 50%, var(--line))",
        color: "var(--text)",
        touchAction: "pan-y",
      }}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span
          className="h-2 w-2 shrink-0 rounded-full shadow-xs"
          style={{
            background:
              item.kind === "err"
                ? "var(--danger)"
                : item.kind === "warn"
                ? "var(--warn)"
                : "var(--ok)",
          }}
        />
        <span className="leading-snug break-words">{item.msg}</span>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setDismissing(true);
          setOffsetX(300);
          triggerHaptic("light");
          setTimeout(() => onDismiss(item.id), 140);
        }}
        className="p-1 -mr-1 rounded-lg text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel)] transition-colors shrink-0 cursor-pointer"
        title="Dismiss notification"
        aria-label="Dismiss notification"
      >
        <X size={13} />
      </button>
    </div>
  );
}

/* ---------------- shared selectors ---------------- */
export function taskById(s: State, id: string | null): Task | undefined {
  return s.tasks.find((t) => t.id === id);
}
export function projectColor(s: State, projectId: string): string {
  return s.projects.find((p) => p.id === projectId)?.color ?? "var(--accent)";
}
