import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Coffee,
  Expand,
  ExternalLink,
  Headphones,
  Layers,
  Pause,
  Pencil,
  Play,
  Plus,
  Sparkles,
  Square,
  Target,
  Activity,
  Zap,
} from "lucide-react";
import type { Session, TimerMode } from "../types";
import { LIFE_LOG_PROJECT_ID } from "../types";
import { useApp } from "../store";
import { useTimerTick } from "../context/TimerTickContext";
import { fmtClock, fmtDur, isoDate, sessionMinutes, todayIso, uid, isSleepTask } from "../utils/core";
import {
  getCurrentSoundscape,
  playTimerFinishSound,
  playTimerStartSound,
  playTimerStopSound,
  playTimerToggleSound,
  startSoundscape,
  stopSoundscape,
  subscribeAmbientMixer,
  unlockAudioContext,
  type SoundscapeType,
} from "../utils/audio";
import { Btn, EmptyState, SearchInput, cn } from "../components/ui";
import { SessionTimelineBranch } from "../components/SessionTimelineBranch";
import { EditSessionModal } from "../components/EditSessionModal";
import { ScheduleConflictModal, type ConflictData } from "../components/ScheduleConflictModal";
import {
  detectScheduleConflict,
  autoBlockUnscheduledSession,
  resolveScheduleConflict,
} from "../utils/calendarSync";
import {
  cancelTimerEndNotification,
  scheduleTimerEndNotification,
  triggerHaptic,
  openTimerPopout,
} from "../utils/native";

function elapsedMsOf(s: Session, now: number): number {
  let ms = now - s.startedAt;
  for (const p of s.pauses) {
    const r = p.resumeAt ?? now;
    ms -= Math.max(0, Math.min(r, now) - p.at);
  }
  return Math.max(0, ms);
}

function fmtMs(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}

const STRETCH_STEPS = [
  { title: "Neck & Shoulders", desc: "Roll shoulders backwards slowly, gently tilt head ear-to-shoulder on both sides.", durSec: 60 },
  { title: "Chest & Breath", desc: "Clasp hands behind your back, open your chest, and take deep diaphragmatic breaths.", durSec: 60 },
  { title: "Spinal Twist", desc: "Gently twist your torso to the right holding chair, then smoothly twist to the left.", durSec: 60 },
  { title: "Wrists & Forearms", desc: "Extend arms forward, gently pull fingers backward, and rotate wrists in circles.", durSec: 60 },
  { title: "20-20-20 Eye Reset", desc: "Look at an object 20 feet away for 20 seconds, blink slowly, and sip fresh water.", durSec: 60 },
];

const SOUNDSCAPE_PILLS: { id: SoundscapeType; label: string }[] = [
  { id: "none", label: "Silent" },
  { id: "rain", label: "Rain" },
  { id: "cafe", label: "Lo-Fi" },
  { id: "brown", label: "Brown Noise" },
];

export function FocusView() {
  const app = useApp();
  const { state, set, toast, focusTaskId, focusSubtaskId, clearFocusRequest } = app;
  const settings = state.settings;
  const [selTaskId, setSelTaskId] = useState<string | null>(null);
  const [selSubtaskId, setSelSubtaskId] = useState<string | null>(null);
  const [selBlockId, setSelBlockId] = useState<string | null>(null);
  const [mode, setMode] = useState<TimerMode>("pomodoro");
  const timerTick = useTimerTick();
  const [stage, setStage] = useState(false);
  const [query, setQuery] = useState("");
  const [cdMin, setCdMin] = useState(String(settings.countdownMin));
  const [breakOffer, setBreakOffer] = useState(false);
  const [reflectionSessionId, setReflectionSessionId] = useState<string | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState("");
  const [showStretchRoutine, setShowStretchRoutine] = useState(false);
  const [stretchStep, setStretchStep] = useState(0);
  const [soundscape, setSoundscape] = useState<SoundscapeType>(() => getCurrentSoundscape());

  const finishing = useRef(false);
  const hasAlarmedRef = useRef<Set<string>>(new Set());
  const [editingSession, setEditingSession] = useState<Session | null>(null);
  const [pendingConflict, setPendingConflict] = useState<ConflictData | null>(null);

  useEffect(() => {
    return subscribeAmbientMixer(() => {
      setSoundscape(getCurrentSoundscape());
    });
  }, []);

  const live = state.sessions.find((s) => s.status === "running") ?? null;
  const paused = useMemo(() => {
    if (!live || live.pauses.length === 0) return false;
    const lp = live.pauses[live.pauses.length - 1];
    return !!lp && lp.resumeAt === null;
  }, [live]);

  useEffect(() => {
    if (focusTaskId) {
      setSelTaskId(focusTaskId);
      setSelSubtaskId(focusSubtaskId ?? null);
      setSelBlockId(null);
      setMode("pomodoro");
      setBreakOffer(false);
      setReflectionSessionId(null);
      clearFocusRequest();
    }
  }, [focusTaskId, focusSubtaskId, clearFocusRequest]);

  useEffect(() => {
    if (live?.taskId) setSelTaskId(live.taskId);
    if (live?.subtaskId) setSelSubtaskId(live.subtaskId);
    if (live && live.mode !== "break") setMode(live.mode as TimerMode);
  }, [live?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const prevLiveIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!live) {
      setStage(false);
      setBreakOffer(false);
    } else if (prevLiveIdRef.current !== live.id) {
      setStage(true);
    }
    prevLiveIdRef.current = live ? live.id : null;
  }, [live?.id]);

  void timerTick;
  const now = Date.now();

  const elapsedMs = live ? elapsedMsOf(live, now) : 0;
  const plannedMs = live?.plannedMin ? live.plannedMin * 60000 : null;
  const remainingMs = plannedMs !== null ? Math.max(0, plannedMs - elapsedMs) : null;
  const isOvertime = live?.mode !== "break" && plannedMs !== null && elapsedMs >= plannedMs;
  const nearCompletion = plannedMs !== null && remainingMs !== null && remainingMs <= 60000 && !isOvertime;

  const finalize = (kind: "done" | "stopped") => {
    if (!live || finishing.current) return;
    finishing.current = true;
    const ts = Date.now();
    const mins = sessionMinutes(live, ts);

    const finishedSession: Session = {
      ...live,
      endedAt: ts,
      status: kind,
      updatedAt: ts,
      pauses: live.pauses.map((p) => (p.resumeAt ? p : { ...p, resumeAt: ts })),
    };

    set((s) => {
      const nextSessions = s.sessions.map((x) => (x.id === live.id ? finishedSession : x));
      if (live.mode === "break" || mins < 1) {
        return { ...s, sessions: nextSessions };
      }
      const focusTask = live.taskId ? s.tasks.find((t) => t.id === live.taskId) : null;
      const focusLine = `⚡ Focused ${fmtDur(mins)} on ${focusTask?.title ?? "Open Flow"}`;
      const dayKey = todayIso();
      const prevLog = s.dayLogs[dayKey] ?? {
        energy: null,
        moodEmoji: null,
        mood: "",
        updatedAt: null,
      };
      const nextMood = prevLog.mood?.includes(focusLine)
        ? prevLog.mood
        : prevLog.mood?.trim()
        ? `${prevLog.mood.trim()}\n${focusLine}`
        : focusLine;
      return {
        ...s,
        sessions: nextSessions,
        dayLogs: {
          ...s.dayLogs,
          [dayKey]: {
            ...prevLog,
            mood: nextMood,
            updatedAt: ts,
          },
        },
      };
    });

    cancelTimerEndNotification();
    triggerHaptic(kind === "done" ? "heavy" : "medium");

    if (live.mode !== "break" && live.taskId) {
      const conflict = detectScheduleConflict(finishedSession, state.tasks);
      if (conflict) {
        setPendingConflict(conflict);
      } else {
        set((s) => ({
          ...s,
          tasks: autoBlockUnscheduledSession(finishedSession, s.tasks),
        }));
      }
    }

    if (kind === "done") {
      playTimerFinishSound(live.mode === "break" ? "break" : "complete");
      const hasPerm = typeof Notification !== "undefined" && Notification.permission === "granted";
      if (hasPerm || settings.notifyEnabled) {
        try {
          new Notification(live.mode === "break" ? "Break Finished" : "Focus Session Complete", {
            body:
              live.mode === "break"
                ? "Break is over — ready to focus again."
                : `${live.mode === "pomodoro" ? "Pomodoro" : "Timer"} finished (${fmtDur(mins)}). Great work!`,
          });
        } catch {}
      }
      if (live.mode === "break") {
        toast("Break finished — ready to resume.", "ok");
        setShowStretchRoutine(false);
      } else {
        toast(
          `${live.mode === "pomodoro" ? "Pomodoro" : live.mode === "flow" ? "Flow session" : "Countdown"} complete — ${fmtDur(mins)} logged`,
          "ok",
        );
        setReflectionSessionId(live.id);
        setReflectionDraft("");
        setBreakOffer(true);
      }
    } else {
      playTimerStopSound();
      toast(`Stopped — ${fmtDur(Math.max(1, mins))} saved to log`, "warn");
      if (live.mode !== "break") {
        setReflectionSessionId(live.id);
        setReflectionDraft("");
      }
      setBreakOffer(true);
    }
    finishing.current = false;
  };

  const handleResolveConflict = (action: {
    type: "push_forward" | "move_to_tray" | "custom_time" | "keep_both" | "dismiss";
    customTime?: string;
  }) => {
    if (!pendingConflict) return;
    const updatedTasks = resolveScheduleConflict(pendingConflict, state.tasks, action);
    set((s) => ({ ...s, tasks: updatedTasks }));
    setPendingConflict(null);
    if (action.type === "push_forward") {
      toast(`Pushed ${pendingConflict.conflictingTask.title} forward`, "ok");
    } else if (action.type === "move_to_tray") {
      toast(`Moved ${pendingConflict.conflictingTask.title} to Unscheduled Tray`, "ok");
    } else if (action.type === "keep_both") {
      toast("Kept both blocks in calendar", "ok");
    } else if (action.type === "custom_time") {
      toast(`Rescheduled ${pendingConflict.conflictingTask.title} to ${action.customTime}`, "ok");
    }
  };

  useEffect(() => {
    if (live && plannedMs !== null && !paused && elapsedMs >= plannedMs) {
      if (live.mode === "break") {
        finalize("done");
      } else if (!hasAlarmedRef.current.has(live.id)) {
        hasAlarmedRef.current.add(live.id);
        playTimerFinishSound("complete");
        triggerHaptic("heavy");
        const hasPerm = typeof Notification !== "undefined" && Notification.permission === "granted";
        if (hasPerm || settings.notifyEnabled) {
          try {
            new Notification("Goal Reached", {
              body: `${live.mode === "pomodoro" ? "Pomodoro" : "Timer"} target completed. Keep flowing or tap Finish when done.`,
            });
          } catch {}
        }
        toast("Goal reached. Keep flowing or tap Stop & Log.", "ok");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, live?.id, paused]);

  const start = (m: TimerMode | "break") => {
    const isBreak = m === "break";
    if (!isBreak && !selTaskId && m !== "flow") return toast("Pick a task first", "err");

    const selTask = state.tasks.find((t) => t.id === selTaskId);
    const chosenBlock = selTask?.timeBlocks?.find((b) => b.id === selBlockId);

    const plannedMin =
      m === "pomodoro"
        ? settings.pomodoroMin
        : m === "countdown"
          ? chosenBlock
            ? chosenBlock.durationMin
            : Math.max(1, parseInt(cdMin, 10) || settings.countdownMin)
          : m === "break"
            ? settings.breakMin
            : null;

    const id = uid();
    const ts = Date.now();
    const nowTime = `${String(new Date(ts).getHours()).padStart(2, "0")}:${String(new Date(ts).getMinutes()).padStart(2, "0")}`;
    const todayStr = todayIso();

    set((s) => {
      let updatedTasks = s.tasks;
      if (!isBreak && selTaskId) {
        updatedTasks = s.tasks.map((t) => {
          if (t.id !== selTaskId) return t;
          let changed = false;
          let newBlocks = t.timeBlocks;
          let newDueTime = t.dueTime;
          let newDue = t.due;

          if (chosenBlock && chosenBlock.time !== nowTime) {
            newBlocks = t.timeBlocks?.map((b) => (b.id === selBlockId ? { ...b, date: todayStr, time: nowTime } : b));
            changed = true;
          } else if (t.dueTime && t.dueTime !== nowTime) {
            newDueTime = nowTime;
            newDue = todayStr;
            changed = true;
          }
          if (changed) return { ...t, due: newDue, dueTime: newDueTime, timeBlocks: newBlocks };
          return t;
        });
      }

      return {
        ...s,
        tasks: updatedTasks,
        sessions: [
          ...s.sessions.map((x) =>
            x.status === "running" ? { ...x, status: "stopped" as const, endedAt: ts, updatedAt: ts } : x,
          ),
          {
            id,
            taskId: isBreak ? null : selTaskId,
            subtaskId: isBreak ? null : selSubtaskId,
            timeBlockId: isBreak ? null : selBlockId ?? null,
            mode: m,
            startedAt: ts,
            endedAt: null,
            plannedMin,
            pauses: [],
            status: "running" as const,
            updatedAt: ts,
          },
        ],
      };
    });

    setBreakOffer(false);
    setReflectionSessionId(null);
    setReflectionDraft("");
    setStage(true);
    triggerHaptic("medium");
    unlockAudioContext();
    playTimerStartSound();

    if (plannedMin && plannedMin > 0) {
      scheduleTimerEndNotification(
        plannedMin * 60 * 1000,
        isBreak ? "Break" : selTask?.title || "Focus Session",
        m,
      );
    }

    toast(
      isBreak ? "Break started" : `${m === "pomodoro" ? "Pomodoro" : m === "countdown" ? "Countdown" : "Flow"} started`,
      "ok",
    );
  };

  const pause = () => {
    if (!live || paused) return;
    playTimerToggleSound(true);
    cancelTimerEndNotification();
    triggerHaptic("light");
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) =>
        x.id === live.id ? { ...x, pauses: [...x.pauses, { at: ts, resumeAt: null }], updatedAt: ts } : x,
      ),
    }));
  };

  const resume = () => {
    if (!live || !paused) return;
    playTimerToggleSound(false);
    if (live.plannedMin) {
      const rem = Math.max(0, live.plannedMin * 60 * 1000 - elapsedMs);
      if (rem > 0) {
        const task = state.tasks.find((t) => t.id === live.taskId);
        scheduleTimerEndNotification(
          rem,
          live.mode === "break" ? "Break" : task?.title || "Focus Session",
          live.mode,
        );
      }
    }
    triggerHaptic("light");
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) =>
        x.id === live.id
          ? {
              ...x,
              pauses: x.pauses.map((p, i) => (i === x.pauses.length - 1 && !p.resumeAt ? { ...p, resumeAt: ts } : p)),
              updatedAt: ts,
            }
          : x,
      ),
    }));
  };

  const extend = (min: number) => {
    if (!live) return;
    const currentPlanned = live.plannedMin ?? Math.ceil(elapsedMs / 60000);
    const newPlanned = currentPlanned + min;
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) =>
        x.id === live.id ? { ...x, plannedMin: newPlanned, status: "running", endedAt: null, updatedAt: ts } : x,
      ),
    }));
    const rem = Math.max(0, newPlanned * 60 * 1000 - elapsedMs);
    if (rem > 0) {
      const task = state.tasks.find((t) => t.id === live.taskId);
      scheduleTimerEndNotification(
        rem,
        live.mode === "break" ? "Break" : task?.title || "Focus Session",
        live.mode,
      );
    }
    toast(`+${min}m added`, "ok");
  };

  const toggleActiveSubtask = (taskId: string, subtaskId: string) => {
    const ts = Date.now();
    triggerHaptic("light");
    set((s) => ({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((st) =>
                st.id === subtaskId ? { ...st, done: !st.done, doneAt: !st.done ? ts : null } : st,
              ),
            }
          : t,
      ),
    }));
  };

  const saveReflection = () => {
    if (!reflectionSessionId) return;
    const note = reflectionDraft.trim();
    if (note) {
      set((s) => ({
        ...s,
        sessions: s.sessions.map((x) =>
          x.id === reflectionSessionId ? { ...x, note, updatedAt: Date.now() } : x,
        ),
      }));
      toast("Session reflection saved", "ok");
    }
    setReflectionSessionId(null);
    setReflectionDraft("");
  };

  const pickSoundscape = (id: SoundscapeType) => {
    unlockAudioContext();
    if (id === "none" || soundscape === id) {
      stopSoundscape();
      setSoundscape("none");
    } else {
      startSoundscape(id, 0.5);
      setSoundscape(id);
    }
  };

  useEffect(() => {
    if (!live) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.code === "Space" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (paused) resume();
        else pause();
      } else if (e.shiftKey && e.key.toLowerCase() === "s" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        finalize(isOvertime ? "done" : "stopped");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const tasks = useMemo(
    () =>
      state.tasks
        .filter(
          (t) =>
            !t.done &&
            t.projectId !== LIFE_LOG_PROJECT_ID &&
            !t.tags.includes("sleep") &&
            !t.tags.includes("routine") &&
            !isSleepTask(t) &&
            (!query.trim() || t.title.toLowerCase().includes(query.trim().toLowerCase())),
        )
        .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999")),
    [state.tasks, query],
  );
  const selTask = state.tasks.find((t) => t.id === selTaskId);
  const today = todayIso();
  const todaySessions = useMemo(
    () =>
      state.sessions
        .filter((s) => isoDate(new Date(s.startedAt)) === today)
        .sort((a, b) => b.startedAt - a.startedAt),
    [state.sessions, today],
  );
  const todayTotal = todaySessions.reduce((a, s) => (s.mode !== "break" ? a + sessionMinutes(s) : a), 0);
  const progress =
    plannedMs !== null
      ? Math.min(1, elapsedMs / plannedMs)
      : live
        ? (elapsedMs % 3600000) / 3600000
        : 0;

  const activeRingStroke = paused ? "var(--warn)" : isOvertime || nearCompletion ? "#F59E0B" : "#FF4D3D";

  const activeTask = live ? state.tasks.find((t) => t.id === live.taskId) : selTask;
  const activeStepIdx = activeTask && live?.subtaskId
    ? activeTask.subtasks.findIndex((st) => st.id === live.subtaskId) + 1
    : activeTask && selSubtaskId
      ? activeTask.subtasks.findIndex((st) => st.id === selSubtaskId) + 1
      : 0;

  const timeString = live
    ? plannedMs !== null
      ? isOvertime
        ? `+${fmtMs(elapsedMs - plannedMs)}`
        : fmtMs(remainingMs ?? 0)
      : fmtMs(elapsedMs)
    : mode === "pomodoro"
      ? `${String(settings.pomodoroMin).padStart(2, "0")}:00`
      : mode === "countdown"
        ? `${String(Math.max(1, parseInt(cdMin, 10) || settings.countdownMin)).padStart(2, "0")}:00`
        : "00:00";

  /* ================= FULL-SCREEN STAGE (Solid Matte) ================= */
  if (stage && live) {
    const task = state.tasks.find((t) => t.id === live.taskId);
    const proj = task ? state.projects.find((p) => p.id === task.projectId) : null;
    const R = 118;
    const C = 2 * Math.PI * R;
    const doneTodayCount = todaySessions.filter((s) => s.mode !== "break" && s.endedAt).length;

    return (
      <div className="fixed inset-0 z-[85] flex flex-col overflow-y-auto bg-[var(--bg)]">
        <div
          className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[var(--line)]"
          style={{ paddingTop: "max(var(--safe-top, 16px), 16px)" }}
        >
          <Btn variant="outline" onClick={() => setStage(false)} title="Return to main app — timer keeps running">
            <ArrowLeft size={14} /> Back
          </Btn>
          <div className="flex items-center gap-2">
            <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--accent)]">
              {live.mode === "break" ? "Break" : live.mode === "pomodoro" ? "Pomodoro" : live.mode === "countdown" ? "Countdown" : "Flow"}
            </span>
            <Btn variant="outline" size="sm" onClick={() => openTimerPopout()}>
              <ExternalLink size={13} /> Popout
            </Btn>
          </div>
          <span className="font-mono tabular-nums text-[12.5px] text-[var(--mut)]">{fmtClock(Date.now())}</span>
        </div>

        <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col items-center justify-center gap-6 px-4 py-8 min-w-0">
          {/* Precision Ring */}
          <div className="relative flex items-center justify-center w-[210px] h-[210px] sm:w-[260px] sm:h-[260px]">
            {settings.uiMode !== "classic" && !settings.reduceMotion && (
              <div
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute inset-3 rounded-full border-2 border-[var(--accent)] opacity-35",
                  paused ? "sf-breathe-idle" : "sf-timer-pulse"
                )}
              />
            )}
            <svg viewBox="0 0 260 260" className="rotate-[-90deg] w-full h-full">
              <circle cx="130" cy="130" r={R} fill="none" stroke="var(--line)" strokeWidth="6" />
              <circle
                cx="130"
                cy="130"
                r={R}
                fill="none"
                stroke={activeRingStroke}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - progress)}
                style={{ transition: "stroke-dashoffset 0.4s linear, stroke 0.25s ease" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              <div
                className={cn(
                  "font-mono tabular-nums font-medium tracking-[-0.03em] text-[34px] sm:text-[48px] leading-none",
                  paused && "opacity-60",
                )}
                style={{ color: isOvertime ? "#F59E0B" : "var(--text)" }}
              >
                {timeString}
              </div>
              <div className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--mut)]">
                {paused ? "Paused" : isOvertime ? "Overtime" : remainingMs !== null ? "Remaining" : "Flowing"}
              </div>
            </div>
          </div>

          {/* Active Task Title + Step Badge */}
          <div className="w-full text-center">
            <div className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--text)] truncate">
              {live.mode === "break" ? "Break — stretch & hydrate" : task?.title ?? "Open Flow Session"}
            </div>
            {(proj || (activeTask && activeStepIdx > 0)) && (
              <div className="mt-1 flex items-center justify-center gap-2 font-mono text-[12px] text-[var(--mut)]">
                {proj && <span>{proj.name}</span>}
                {activeTask && activeStepIdx > 0 && (
                  <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel)] px-2 py-0.5 text-[11px] text-[var(--accent)]">
                    Step {activeStepIdx} of {activeTask.subtasks.length}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Controls Bar */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={paused ? resume : pause}
              className="inline-flex items-center gap-2 rounded-[8px] bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-[13px] px-6 py-2.5 cursor-pointer hover:opacity-90"
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
              {paused ? "Resume" : "Pause"}
            </button>
            {plannedMs !== null && (
              <Btn variant="outline" onClick={() => extend(5)} className="rounded-[8px] py-2.5">
                <Plus size={14} /> 5m
              </Btn>
            )}
            <Btn
              variant="outline"
              onClick={() => finalize(isOvertime ? "done" : "stopped")}
              className="rounded-[8px] py-2.5 border-[var(--danger)] text-[var(--danger)] hover:bg-[var(--panel2)]"
            >
              <Square size={13} /> Stop & Log
            </Btn>
          </div>

          {/* Ambient Soundscape Pill */}
          <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-[8px] bg-[var(--panel)] border border-[var(--line)] p-1">
            <span className="px-2 text-[11.5px] text-[var(--mut)] flex items-center gap-1.5">
              <Headphones size={13} /> Sound
            </span>
            {SOUNDSCAPE_PILLS.map((s) => {
              const active = soundscape === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => pickSoundscape(s.id)}
                  className={cn(
                    "rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium cursor-pointer transition-colors",
                    active ? "bg-[var(--panel2)] text-[var(--text)] border border-[var(--line)]" : "text-[var(--mut)] hover:text-[var(--text)]",
                  )}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          {/* Live Subtask Strip */}
          {task && task.subtasks.length > 0 && (
            <div className="w-full rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-3">
              <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-[var(--mut)]">
                <span>Steps {task.subtasks.filter((st) => st.done).length}/{task.subtasks.length}</span>
                <span>Space Pause · Shift+S Stop</span>
              </div>
              <div className="flex max-h-32 flex-col gap-1 overflow-y-auto">
                {task.subtasks.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => toggleActiveSubtask(task.id, st.id)}
                    className="flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[12.5px] hover:bg-[var(--panel2)] cursor-pointer"
                  >
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border"
                      style={
                        st.done
                          ? { background: "#10B981", borderColor: "#10B981", color: "#090A0E" }
                          : { borderColor: live.subtaskId === st.id ? "var(--accent)" : "var(--line)" }
                      }
                    >
                      {st.done && <Check size={10} strokeWidth={2.5} />}
                    </span>
                    <span className={cn("min-w-0 flex-1 truncate", st.done && "line-through text-[var(--mut)]")}>
                      {st.title}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-4 font-mono tabular-nums text-[12px] text-[var(--mut)]">
            <span>{doneTodayCount} sessions</span>
            <span>·</span>
            <span>{fmtDur(todayTotal)} today</span>
            <span>·</span>
            <span>{live.pauses.length} pauses</span>
          </div>
        </div>
      </div>
    );
  }

  /* ================= NORMAL FOCUS VIEW (Calm Centered Stage + Picker & Log) ================= */
  const R = 118;
  const C = 2 * Math.PI * R;

  return (
    <div className="flex flex-col gap-6 w-full max-w-full min-w-0 pb-12">
      {/* Reflection Banner */}
      {reflectionSessionId && !live && (
        <div className="max-w-[680px] mx-auto w-full rounded-[12px] border border-[var(--ok)] bg-[var(--panel)] p-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-semibold flex items-center gap-2 text-[var(--text)]">
              <Sparkles size={14} className="text-[var(--ok)]" /> What did you finish?
            </span>
            <Btn variant="ghost" size="sm" onClick={() => setReflectionSessionId(null)}>
              Skip
            </Btn>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              className="inp flex-1 min-w-[200px] text-[13px] rounded-[6px]"
              value={reflectionDraft}
              onChange={(e) => setReflectionDraft(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveReflection()}
              placeholder="1-line note saved to this session…"
            />
            <Btn variant="primary" size="sm" onClick={saveReflection}>
              <Check size={13} /> Save note
            </Btn>
          </div>
        </div>
      )}

      {/* Break Offer + Stretch Routine */}
      {breakOffer && !live && (
        <div className="max-w-[680px] mx-auto w-full rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--text)]">
              <Coffee size={16} className="text-[var(--accent)]" />
              <span>Take a {settings.breakMin}-minute break?</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Btn variant="outline" size="sm" onClick={() => setShowStretchRoutine((prev) => !prev)}>
                <Activity size={13} /> {showStretchRoutine ? "Hide stretch" : "5m Stretch"}
              </Btn>
              <Btn variant="primary" size="sm" onClick={() => start("break")}>
                Start break
              </Btn>
              <Btn variant="ghost" size="sm" onClick={() => setBreakOffer(false)}>
                Dismiss
              </Btn>
            </div>
          </div>

          {showStretchRoutine && (
            <div className="p-3 rounded-[8px] border border-[var(--line)] bg-[var(--bg)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11.5px] text-[var(--accent)]">
                  Step {stretchStep + 1}/{STRETCH_STEPS.length} · {STRETCH_STEPS[stretchStep].title}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStretchStep((prev) => Math.max(0, prev - 1))}
                    disabled={stretchStep === 0}
                    className="rounded-[6px] border border-[var(--line)] px-2 py-0.5 text-[11px] disabled:opacity-30 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setStretchStep((prev) => Math.min(STRETCH_STEPS.length - 1, prev + 1))}
                    disabled={stretchStep === STRETCH_STEPS.length - 1}
                    className="rounded-[6px] border border-[var(--line)] px-2 py-0.5 text-[11px] disabled:opacity-30 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
              <p className="text-[12.5px] text-[var(--text)]">{STRETCH_STEPS[stretchStep].desc}</p>
            </div>
          )}
        </div>
      )}

      {/* Calm Centered Stage Container (max-w-[520px]) */}
      <div className="max-w-[520px] mx-auto w-full py-4 sm:py-6 flex flex-col items-center gap-6">
        {/* Top Mode Pill + Popout */}
        <div className="flex items-center justify-between gap-3 w-full">
          <div className="flex items-center bg-[var(--panel)] border border-[var(--line)] rounded-[8px] p-1">
            {([
              { id: "pomodoro", label: `Pomodoro ${settings.pomodoroMin}m` },
              { id: "countdown", label: "Countdown" },
              { id: "flow", label: "Flow" },
            ] as const).map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={!!live}
                  onClick={() => !live && setMode(item.id)}
                  className={cn(
                    "rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer disabled:cursor-default",
                    active
                      ? "bg-[var(--panel2)] text-[var(--text)] border border-[var(--line)]"
                      : "text-[var(--mut)] hover:text-[var(--text)]",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <Btn variant="outline" size="sm" onClick={() => openTimerPopout()} title="Popout timer window">
            <ExternalLink size={14} strokeWidth={1.75} />
            <span className="hidden sm:inline">Popout</span>
          </Btn>
        </div>

        {mode === "countdown" && !live && (
          <div className="flex items-center gap-2">
            <input
              className="inp w-[96px] text-center font-mono tabular-nums rounded-[6px]"
              type="number"
              min={1}
              max={480}
              value={cdMin}
              onChange={(e) => setCdMin(e.target.value)}
            />
            <span className="text-[12.5px] text-[var(--mut)]">minutes</span>
          </div>
        )}

        {/* Precision SVG Progress Ring (260px desktop / 210px mobile) */}
        <div className="relative flex items-center justify-center w-[210px] h-[210px] sm:w-[260px] sm:h-[260px]">
          {settings.uiMode !== "classic" && !settings.reduceMotion && (
            <div
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-3 rounded-full border-2 border-[var(--accent)] opacity-30",
                live && !paused ? "sf-timer-pulse" : "sf-breathe-idle"
              )}
            />
          )}
          <svg viewBox="0 0 260 260" className="rotate-[-90deg] w-full h-full pointer-events-none select-none">
            <circle cx="130" cy="130" r={R} fill="none" stroke="var(--line)" strokeWidth="6" />
            <circle
              cx="130"
              cy="130"
              r={R}
              fill="none"
              stroke={activeRingStroke}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - progress)}
              style={{ transition: "stroke-dashoffset 0.4s linear, stroke 0.25s ease" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <div
              className={cn(
                "font-mono tabular-nums font-medium tracking-[-0.03em] text-[32px] sm:text-[48px] leading-none",
                paused && "opacity-60",
              )}
              style={{ color: live ? "var(--text)" : "var(--mut)" }}
            >
              {timeString}
            </div>
            <div className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--mut)]">
              {live ? (paused ? "Paused" : isOvertime ? "Overtime" : "Running") : selTask || mode === "flow" ? "Ready" : "Select task below"}
            </div>
          </div>
        </div>

        {/* Active Task Title + Subtask Badge */}
        <div className="text-center w-full max-w-[440px]">
          <div className="text-[15px] font-semibold text-[var(--text)] truncate">
            {activeTask ? activeTask.title : mode === "flow" ? "Open Flow Session" : "No task selected"}
          </div>
          {activeTask && activeStepIdx > 0 && (
            <span className="mt-1 inline-block rounded-[6px] border border-[var(--line)] bg-[var(--panel)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent)]">
              Step {activeStepIdx} of {activeTask.subtasks.length}
            </span>
          )}
        </div>

        {/* Controls Bar */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {!live ? (
            <button
              type="button"
              disabled={!selTaskId && mode !== "flow"}
              onClick={() => start(mode)}
              className={cn(
                "inline-flex items-center gap-2 rounded-[8px] font-semibold text-[13.5px] px-6 py-2.5 transition-colors",
                !selTaskId && mode !== "flow"
                  ? "border border-[var(--line)] bg-[var(--panel2)] text-[var(--mut)] cursor-not-allowed"
                  : "bg-[var(--accent)] text-[var(--on-accent)] cursor-pointer hover:opacity-90",
              )}
            >
              <Play size={15} fill="currentColor" />
              {!selTaskId && mode !== "flow"
                ? "Select a task below"
                : `Start ${mode === "pomodoro" ? "Pomodoro" : mode === "countdown" ? "Countdown" : "Flow"}`}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={paused ? resume : pause}
                className="inline-flex items-center gap-2 rounded-[8px] bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-[13.5px] px-6 py-2.5 cursor-pointer hover:opacity-90"
              >
                {paused ? <Play size={15} /> : <Pause size={15} />}
                {paused ? "Resume" : "Pause"}
              </button>
              {plannedMs !== null && (
                <Btn variant="outline" onClick={() => extend(5)} className="rounded-[8px] py-2.5">
                  <Plus size={14} /> 5m
                </Btn>
              )}
              <Btn
                variant="outline"
                onClick={() => finalize(isOvertime ? "done" : "stopped")}
                className="rounded-[8px] py-2.5 border-[var(--danger)] text-[var(--danger)]"
              >
                <Square size={13} /> Stop & Log
              </Btn>
              <Btn variant="outline" onClick={() => setStage(true)} className="rounded-[8px] py-2.5">
                <Expand size={14} /> Full stage
              </Btn>
            </>
          )}
        </div>

        {/* Compact Ambient Soundscape Pill */}
        <div className="flex flex-wrap items-center justify-center gap-1 rounded-[8px] bg-[var(--panel)] border border-[var(--line)] p-1">
          <span className="px-2 text-[11.5px] text-[var(--mut)] flex items-center gap-1.5">
            <Headphones size={13} /> Sound
          </span>
          {SOUNDSCAPE_PILLS.map((s) => {
            const active = soundscape === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => pickSoundscape(s.id)}
                className={cn(
                  "rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium cursor-pointer transition-colors",
                  active ? "bg-[var(--panel2)] text-[var(--text)] border border-[var(--line)]" : "text-[var(--mut)] hover:text-[var(--text)]",
                )}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        {/* Live Subtask Strip during active session */}
        {live && activeTask && activeTask.subtasks.length > 0 && (
          <div className="w-full rounded-[12px] border border-[var(--line)] bg-[var(--panel)] p-3.5">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-[var(--mut)]">
              <span>Live steps ({activeTask.subtasks.filter((st) => st.done).length}/{activeTask.subtasks.length})</span>
              <span>Space Pause · Shift+S Stop</span>
            </div>
            <div className="flex max-h-32 flex-col gap-1 overflow-y-auto">
              {activeTask.subtasks.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => toggleActiveSubtask(activeTask.id, st.id)}
                  className="flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[12.5px] hover:bg-[var(--panel2)] cursor-pointer"
                >
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border"
                    style={
                      st.done
                        ? { background: "#10B981", borderColor: "#10B981", color: "#090A0E" }
                        : { borderColor: live.subtaskId === st.id ? "var(--accent)" : "var(--line)" }
                    }
                  >
                    {st.done && <Check size={10} strokeWidth={2.5} />}
                  </span>
                  <span className={cn("min-w-0 flex-1 truncate", st.done && "line-through text-[var(--mut)]")}>
                    {st.title}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Supporting Task Queue & Today's Session Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-[920px] mx-auto w-full">
        {/* Task Picker */}
        <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[14px] font-semibold text-[var(--text)]">Select task</h2>
            <span className="font-mono text-[11px] text-[var(--mut)]">{tasks.length} open</span>
          </div>
          <SearchInput value={query} onChange={setQuery} placeholder="Find a task…" width="100%" />
          <div className="flex flex-col gap-1 max-h-[240px] overflow-y-auto pr-1">
            {tasks.length === 0 && (
              <div className="py-4 text-center text-[12.5px] text-[var(--mut)]">No open tasks match.</div>
            )}
            {tasks.map((t) => {
              const p = state.projects.find((x) => x.id === t.projectId);
              const active = t.id === selTaskId;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={!!live && live.mode !== "break"}
                  onClick={() => {
                    setSelTaskId(t.id);
                    setSelSubtaskId(null);
                    setSelBlockId(null);
                  }}
                  className={cn(
                    "flex items-center gap-2.5 rounded-[8px] border px-3 py-2 text-left transition-colors disabled:opacity-50 cursor-pointer",
                    active ? "border-[var(--accent)] bg-[var(--panel2)]" : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--panel2)]",
                  )}
                >
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ background: p?.color ?? "var(--mut)" }} />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text)]">{t.title}</span>
                  {t.priority === "urgent" && <Zap size={12} className="text-[var(--danger)] shrink-0" />}
                </button>
              );
            })}
          </div>

          {selTask && selTask.timeBlocks && selTask.timeBlocks.length > 0 && (
            <div className="border-t border-[var(--line)] pt-2.5">
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-[var(--mut)]">
                <Layers size={12} /> Time blocks
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelBlockId(null)}
                  className={cn(
                    "rounded-[6px] border px-2 py-1 text-[11.5px] cursor-pointer",
                    !selBlockId ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--mut)]",
                  )}
                >
                  All
                </button>
                {selTask.timeBlocks.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelBlockId(b.id);
                      setCdMin(String(b.durationMin));
                    }}
                    className={cn(
                      "rounded-[6px] border px-2 py-1 font-mono text-[11.5px] cursor-pointer",
                      selBlockId === b.id ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--mut)]",
                    )}
                  >
                    {b.label || "Block"} · {b.durationMin}m
                  </button>
                ))}
              </div>
            </div>
          )}

          {selTask && selTask.subtasks.length > 0 && (
            <div className="border-t border-[var(--line)] pt-2.5">
              <div className="mb-1.5 text-[11px] font-medium text-[var(--mut)]">Track step</div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelSubtaskId(null)}
                  className={cn(
                    "rounded-[6px] border px-2 py-1 text-[11.5px] cursor-pointer",
                    !selSubtaskId ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--mut)]",
                  )}
                >
                  Whole task
                </button>
                {selTask.subtasks
                  .filter((s) => !s.done)
                  .map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelSubtaskId(s.id)}
                      className={cn(
                        "rounded-[6px] border px-2 py-1 text-[11.5px] cursor-pointer truncate max-w-[180px]",
                        selSubtaskId === s.id ? "border-[var(--accent)] bg-[var(--panel2)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--mut)]",
                      )}
                    >
                      {s.title}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* Today's Session Log */}
        <div className="rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-4 flex flex-col gap-3 min-w-0">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[14px] font-semibold text-[var(--text)]">Today's log</h2>
            <span className="font-mono tabular-nums text-[13px] font-medium text-[var(--accent)]">{fmtDur(todayTotal)}</span>
          </div>
          <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1">
            {todaySessions.length === 0 && (
              <EmptyState icon={Target} title="No sessions yet" body="Completed focus intervals appear here." />
            )}
            {todaySessions.map((s) => {
              const t = state.tasks.find((x) => x.id === s.taskId);
              return (
                <div key={s.id} className="rounded-[8px] border border-[var(--line)] bg-[var(--bg)] p-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 text-[12.5px]">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{
                        background: s.status === "running" ? "var(--ok)" : s.mode === "break" ? "var(--mut)" : "var(--accent)",
                      }}
                    />
                    <span className="truncate flex-1 font-medium text-[var(--text)]">
                      {s.mode === "break" ? "Break" : t?.title ?? "Quick Flow"}
                    </span>
                    {s.status !== "running" && s.mode !== "break" && (
                      <button
                        type="button"
                        onClick={() => setEditingSession(s)}
                        className="p-1 rounded-[6px] text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel2)] cursor-pointer shrink-0"
                        title="Edit session"
                      >
                        <Pencil size={12} />
                      </button>
                    )}
                    <span className="font-mono tabular-nums text-[12px] text-[var(--accent)] shrink-0">
                      {fmtDur(sessionMinutes(s))}
                    </span>
                  </div>
                  <div className="border-t border-[var(--line)] pt-1.5">
                    <SessionTimelineBranch session={s} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {editingSession && (
        <EditSessionModal
          session={editingSession}
          tasks={state.tasks}
          projects={state.projects}
          onSave={(updated) => {
            set((st) => ({ ...st, sessions: st.sessions.map((x) => (x.id === updated.id ? updated : x)) }));
            toast("Focus session updated", "ok");
          }}
          onDelete={(sessionId) => {
            set((st) => ({ ...st, sessions: st.sessions.filter((x) => x.id !== sessionId) }));
            toast("Focus session deleted", "ok");
          }}
          onClose={() => setEditingSession(null)}
        />
      )}

      {pendingConflict && (
        <ScheduleConflictModal
          conflict={pendingConflict}
          projects={state.projects}
          onResolve={handleResolveConflict}
          onClose={() => setPendingConflict(null)}
        />
      )}
    </div>
  );
}
