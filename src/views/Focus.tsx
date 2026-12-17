import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Coffee,
  Expand,
  ExternalLink,
  Pause,
  Play,
  Plus,
  Square,
  Target,
  Zap,
  Layers,
  Sparkles,
  Activity,
  Check,
} from "lucide-react";
import type { Session, TimerMode, TaskTimeBlock } from "../types";
import { LIFE_LOG_PROJECT_ID } from "../types";
import { useApp } from "../store";
import { useTimerTick } from "../context/TimerTickContext";
import { fmtClock, fmtDur, isoDate, sessionMinutes, todayIso, uid, isSleepTask } from "../utils/core";
import {
  playTimerFinishSound,
  playTimerStartSound,
  playTimerStopSound,
  playTimerToggleSound,
  unlockAudioContext,
} from "../utils/audio";
import { Btn, EmptyState, SearchInput, Seg, cn } from "../components/ui";
import { SessionTimelineBranch } from "../components/SessionTimelineBranch";
import { EditSessionModal } from "../components/EditSessionModal";
import { ScheduleConflictModal, type ConflictData } from "../components/ScheduleConflictModal";
import {
  detectScheduleConflict,
  autoBlockUnscheduledSession,
  resolveScheduleConflict,
} from "../utils/calendarSync";
import { Pencil } from "lucide-react";
import {
  cancelTimerEndNotification,
  playChimeSound,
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

export function FocusView() {
  const app = useApp();
  const { state, set, toast, focusTaskId, focusSubtaskId, clearFocusRequest } = app;
  const settings = state.settings;
  const [selTaskId, setSelTaskId] = useState<string | null>(null);
  const [selSubtaskId, setSelSubtaskId] = useState<string | null>(null);
  const [selBlockId, setSelBlockId] = useState<string | null>(null);
  const [mode, setMode] = useState<TimerMode | null>(null);
  const timerTick = useTimerTick();
  const [stage, setStage] = useState(false); // full-screen counter
  const [query, setQuery] = useState("");
  const [cdMin, setCdMin] = useState(String(settings.countdownMin));
  const [breakOffer, setBreakOffer] = useState(false);
  const [reflectionSessionId, setReflectionSessionId] = useState<string | null>(null);
  const [reflectionDraft, setReflectionDraft] = useState("");
  const [showStretchRoutine, setShowStretchRoutine] = useState(false);
  const [stretchStep, setStretchStep] = useState(0);

  const finishing = useRef(false);
  const hasAlarmedRef = useRef<Set<string>>(new Set());
  const [editingSession, setEditingSession] = useState<Session | null>(null);
  const [pendingConflict, setPendingConflict] = useState<ConflictData | null>(null);

  const live = state.sessions.find((s) => s.status === "running") ?? null;
  const paused = useMemo(() => {
    if (!live || live.pauses.length === 0) return false;
    const lp = live.pauses[live.pauses.length - 1];
    return !!lp && lp.resumeAt === null;
  }, [live]);

  // Arriving from elsewhere: pre-select task & subtask, never auto-start
  useEffect(() => {
    if (focusTaskId) {
      setSelTaskId(focusTaskId);
      setSelSubtaskId(focusSubtaskId ?? null);
      setSelBlockId(null);
      setMode(null);
      setBreakOffer(false);
      setReflectionSessionId(null);
      clearFocusRequest();
    }
  }, [focusTaskId, focusSubtaskId, clearFocusRequest]);

  // Pre-select live session task
  useEffect(() => {
    if (live?.taskId) setSelTaskId(live.taskId);
    if (live?.subtaskId) setSelSubtaskId(live.subtaskId);
    if (live && live.mode !== "break") setMode(live.mode as TimerMode);
  }, [live?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Close stage when session ends; open stage when new session begins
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

    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) =>
        x.id === live.id ? finishedSession : x
      ),
    }));

    cancelTimerEndNotification();
    triggerHaptic(kind === "done" ? "heavy" : "medium");

    // Detect calendar conflict or auto-block unscheduled session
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
                : `${live.mode === "pomodoro" ? "Pomodoro" : "Timer"} finished (${fmtDur(
                    mins
                  )}). Great work!`,
          });
        } catch {}
      }
      if (live.mode === "break") {
        toast("Break over — feeling refreshed!", "ok");
        setShowStretchRoutine(false);
      } else {
        toast(
          `${
            live.mode === "pomodoro"
              ? "Pomodoro"
              : live.mode === "flow"
              ? "Flow session"
              : "Countdown"
          } complete — ${fmtDur(mins)} logged`,
          "ok"
        );
        setReflectionSessionId(live.id);
        setReflectionDraft("");
        setBreakOffer(true);
      }
    } else {
      playTimerStopSound();
      toast(`Stopped — ${fmtDur(Math.max(1, mins))} saved to the log`, "warn");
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
      toast(`Pushed ${pendingConflict.conflictingTask.title} forward & aligned calendar`, "ok");
    } else if (action.type === "move_to_tray") {
      toast(`Moved ${pendingConflict.conflictingTask.title} to Unscheduled Tray`, "ok");
    } else if (action.type === "keep_both") {
      toast("Kept both tasks side-by-side in calendar", "ok");
    } else if (action.type === "custom_time") {
      toast(`Rescheduled ${pendingConflict.conflictingTask.title} to ${action.customTime}`, "ok");
    }
  };

  // Auto-complete breaks; notify on focus goal reached without truncating session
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
            new Notification("Goal Reached! Great job!", {
              body: `${live.mode === "pomodoro" ? "Pomodoro" : "Timer"} target completed. Keep flowing or tap Finish when done.`,
            });
          } catch {}
        }
        toast("Goal reached! Keep going or tap Finish to log.", "ok");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, live?.id, paused]);

  const popOutDesktopTimer = () => {
    openTimerPopout();
  };

  const start = (m: TimerMode | "break") => {
    const isBreak = m === "break";
    if (!isBreak && !selTaskId) return toast("Pick a task first", "err");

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
            newBlocks = t.timeBlocks?.map((b) =>
              b.id === selBlockId ? { ...b, date: todayStr, time: nowTime } : b
            );
            changed = true;
          } else if (t.dueTime && t.dueTime !== nowTime) {
            newDueTime = nowTime;
            newDue = todayStr;
            changed = true;
          }

          if (changed) {
            return {
              ...t,
              due: newDue,
              dueTime: newDueTime,
              timeBlocks: newBlocks,
            };
          }
          return t;
        });
      }

      return {
        ...s,
        tasks: updatedTasks,
        sessions: [
          ...s.sessions.map((x) =>
            x.status === "running" ? { ...x, status: "stopped" as const, endedAt: ts, updatedAt: ts } : x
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
        m
      );
    }

    toast(
      isBreak
        ? "Break started"
        : `${
            m === "pomodoro" ? "Pomodoro" : m === "countdown" ? "Countdown" : "Flow"
          } started — Back button keeps it running`,
      "ok"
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
        x.id === live.id ? { ...x, pauses: [...x.pauses, { at: ts, resumeAt: null }], updatedAt: ts } : x
      ),
    }));
  };

  const resume = () => {
    if (!live || !paused) return;
    playTimerToggleSound(false);
    if (live.plannedMin) {
      const remainingMs = Math.max(0, live.plannedMin * 60 * 1000 - elapsedMs);
      if (remainingMs > 0) {
        const task = state.tasks.find((t) => t.id === live.taskId);
        scheduleTimerEndNotification(
          remainingMs,
          live.mode === "break" ? "Break" : task?.title || "Focus Session",
          live.mode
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
              pauses: x.pauses.map((p, i) =>
                i === x.pauses.length - 1 && !p.resumeAt ? { ...p, resumeAt: ts } : p
              ),
              updatedAt: ts,
            }
          : x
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
        x.id === live.id ? { ...x, plannedMin: newPlanned, status: "running", endedAt: null, updatedAt: ts } : x
      ),
    }));
    const remainingMs = Math.max(0, newPlanned * 60 * 1000 - elapsedMs);
    if (remainingMs > 0) {
      const task = state.tasks.find((t) => t.id === live.taskId);
      scheduleTimerEndNotification(
        remainingMs,
        live.mode === "break" ? "Break" : task?.title || "Focus Session",
        live.mode
      );
    }
    toast(`+${min} min added`, "ok");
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
                st.id === subtaskId
                  ? { ...st, done: !st.done, doneAt: !st.done ? ts : null }
                  : st
              ),
            }
          : t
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
          x.id === reflectionSessionId ? { ...x, note, updatedAt: Date.now() } : x
        ),
      }));
      toast("Session reflection saved", "ok");
    }
    setReflectionSessionId(null);
    setReflectionDraft("");
  };

  // Focus-specific keyboard shortcuts: Space = Pause/Resume, Shift+S = Stop/Finish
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
            (!query.trim() || t.title.toLowerCase().includes(query.trim().toLowerCase()))
        )
        .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999")),
    [state.tasks, query]
  );
  const selTask = state.tasks.find((t) => t.id === selTaskId);
  const today = todayIso();
  const todaySessions = useMemo(
    () =>
      state.sessions
        .filter((s) => isoDate(new Date(s.startedAt)) === today)
        .sort((a, b) => b.startedAt - a.startedAt),
    [state.sessions, today]
  );
  const todayTotal = todaySessions.reduce((a, s) => (s.mode !== "break" ? a + sessionMinutes(s) : a), 0);
  const progress =
    plannedMs !== null
      ? Math.min(1, elapsedMs / plannedMs)
      : live
      ? (elapsedMs % 3600000) / 3600000
      : 0;

  /* ================= FULL-SCREEN SESSION STAGE ================= */
  if (stage && live) {
    const task = state.tasks.find((t) => t.id === live.taskId);
    const proj = task ? state.projects.find((p) => p.id === task.projectId) : null;
    const big =
      plannedMs !== null
        ? isOvertime
          ? `+${fmtMs(elapsedMs - plannedMs)}`
          : fmtMs(remainingMs ?? 0)
        : fmtMs(elapsedMs);
    const R = 132;
    const C = 2 * Math.PI * R;
    const doneToday = todaySessions.filter(
      (s) => s.mode !== "break" && s.endedAt
    ).length;

    return (
      <div
        className="fadein fixed inset-0 z-[85] flex flex-col overflow-y-auto"
        style={{ background: "var(--bg)" }}
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 65% 45% at 50% 30%, var(--accent-soft), transparent 70%)",
          }}
        />
        {/* top bar */}
        <div
          className="relative flex items-center justify-between px-4 sm:px-6 py-4"
          style={{ paddingTop: "max(var(--safe-top, 44px), 16px)" }}
        >
          <Btn
            variant="outline"
            onClick={() => setStage(false)}
            title="Back to the app — the timer keeps running"
          >
            <ArrowLeft size={14} /> Back
          </Btn>
          <div className="flex items-center gap-2">
            <Btn
              variant="outline"
              size="sm"
              onClick={popOutDesktopTimer}
              title="Open desktop timer window to pin on desktop"
            >
              <ExternalLink size={13} /> Pop-out
            </Btn>
            <span className="chip" style={{ color: "var(--accent)" }}>
              <Target size={12} />{" "}
              {live.mode === "break"
                ? "Break"
                : live.mode === "pomodoro"
                ? "Pomodoro"
                : live.mode === "countdown"
                ? "Countdown"
                : "Flow"}
            </span>

          </div>
          <span className="font-mono text-[13px] font-semibold tnum" style={{ color: "var(--mut)" }}>
            {fmtClock(Date.now())}
          </span>
        </div>

        <div className="relative mx-auto flex w-full max-w-[620px] flex-1 flex-col items-center justify-center gap-6 px-4 sm:px-6 pb-10 min-w-0">
          {/* task card */}
          {task ? (
            <div
              className="pop flex w-full items-center gap-3 rounded-2xl border px-4 py-3 min-w-0"
              style={{ borderColor: "var(--line)", background: "var(--panel)" }}
            >
              <span className="text-[24px] shrink-0">{task.emoji ?? "▸"}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[16px] font-bold">{task.title}</div>
                <div
                  className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold"
                  style={{ color: "var(--mut)" }}
                >
                  <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                    <span
                      className="h-[8px] w-[8px] rounded-full shrink-0"
                      style={{ background: proj?.color }}
                    />
                    <span className="truncate">{proj?.name}</span>
                  </span>
                  {live.subtaskId && (
                    <span className="truncate max-w-[120px]">
                      step: {task.subtasks.find((s) => s.id === live.subtaskId)?.title}
                    </span>
                  )}
                  {task.estimateMin > 0 && <span>est {fmtDur(task.estimateMin)}</span>}
                </div>
              </div>
            </div>
          ) : live.mode === "break" ? (
            <div className="chip" style={{ color: "var(--mut)" }}>
              <Coffee size={13} /> Break — stretch, hydrate, breathe
            </div>
          ) : (
            <div
              className="pop flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 min-w-0"
              style={{ borderColor: "var(--line)", background: "var(--panel)" }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-[20px] shrink-0">⚡</span>
                <div className="min-w-0">
                  <div className="truncate text-[16px] font-bold">Focus Session</div>
                  <div className="text-[11px] text-[var(--mut)]">Active session</div>
                </div>
              </div>
            </div>
          )}

          {/* ring + digits */}
          <div className="relative flex items-center justify-center max-w-[75vw] max-h-[75vw]">
            <svg width={300} height={300} viewBox="0 0 300 300" className="rotate-[-90deg] w-full h-full max-w-[280px] max-h-[280px]">
              <circle cx="150" cy="150" r={R} fill="none" stroke="var(--line)" strokeWidth="10" />
              <circle
                cx="150"
                cy="150"
                r={R}
                fill="none"
                stroke={paused ? "var(--warn)" : isOvertime ? "var(--ok)" : "var(--accent)"}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - progress)}
                style={{ transition: "stroke-dashoffset 0.4s linear, stroke 0.3s ease" }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div
                className={cn("stage-num font-mono font-bold", paused && "opacity-60")}
                style={{ fontSize: 54, color: isOvertime ? "var(--ok)" : "var(--text)" }}
              >
                {big}
              </div>
              <div
                className="mt-1 text-[11.5px] font-bold uppercase tracking-[0.16em]"
                style={{ color: paused ? "var(--warn)" : isOvertime ? "var(--ok)" : "var(--mut)" }}
              >
                {paused ? "Paused" : isOvertime ? "Goal reached · Overtime" : remainingMs !== null ? "remaining" : "flowing"}
              </div>
            </div>
          </div>

          {/* Live Subtask Checklist inside Stage */}
          {task && task.subtasks.length > 0 && (
            <div
              className="w-full max-w-[460px] rounded-2xl border p-3"
              style={{ borderColor: "var(--line)", background: "var(--panel)" }}
            >
              <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider" style={{ color: "var(--mut)" }}>
                <span>Steps ({task.subtasks.filter((st) => st.done).length}/{task.subtasks.length})</span>
                <span>Space: Pause/Resume · Shift+S: Finish</span>
              </div>
              <div className="flex max-h-32 flex-col gap-1 overflow-y-auto">
                {task.subtasks.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => toggleActiveSubtask(task.id, st.id)}
                    className="flex items-center gap-2 rounded-lg px-2 py-1 text-left text-[12px] font-semibold transition-colors hover:bg-[var(--panel2)] cursor-pointer"
                  >
                    <span
                      className="flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px]"
                      style={
                        st.done
                          ? { background: "var(--ok)", borderColor: "var(--ok)", color: "#fff" }
                          : { borderColor: live.subtaskId === st.id ? "var(--accent)" : "var(--line)" }
                      }
                    >
                      {st.done ? "✓" : ""}
                    </span>
                    <span className={cn("min-w-0 flex-1 truncate", st.done && "line-through opacity-60")}>
                      {st.title}
                    </span>
                    {live.subtaskId === st.id && (
                      <span className="chip !py-0 !text-[9px] text-[var(--accent)]">focusing</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* controls */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Btn
              variant={paused ? "primary" : "soft"}
              size="lg"
              onClick={paused ? resume : pause}
              className="!px-7 !py-3"
            >
              {paused ? <Play size={17} /> : <Pause size={17} />} {paused ? "Resume" : "Pause"}
            </Btn>
            {plannedMs !== null && (
              <>
                <Btn
                  variant="soft"
                  size="lg"
                  onClick={() => extend(5)}
                  title="Add 5 minutes"
                >
                  <Plus size={15} /> 5m
                </Btn>
                <Btn
                  variant="soft"
                  size="lg"
                  onClick={() => extend(15)}
                  title="Add 15 minutes"
                >
                  <Plus size={15} /> 15m
                </Btn>
              </>
            )}
            {isOvertime ? (
              <Btn
                variant="primary"
                size="lg"
                onClick={() => finalize("done")}
                className="!px-6 !py-3"
              >
                <Check size={16} /> Finish
              </Btn>
            ) : null}
            <Btn
              variant={isOvertime ? "soft" : "danger"}
              size="lg"
              onClick={() => finalize(isOvertime ? "done" : "stopped")}
              className="!px-6 !py-3"
              style={
                isOvertime
                  ? undefined
                  : {
                      background: "var(--danger)",
                      color: "#fff",
                      borderColor: "var(--danger)",
                    }
              }
            >
              <Square size={15} /> {isOvertime ? "Stop & Log" : "Stop"}
            </Btn>
          </div>

          <div
            className="flex items-center gap-4 text-[12px] font-semibold"
            style={{ color: "var(--mut)" }}
          >
            <span className="tnum">
              {doneToday} session{doneToday === 1 ? "" : "s"} today
            </span>
            <span>·</span>
            <span className="tnum">{fmtDur(todayTotal)} tracked today</span>
            <span>·</span>
            <span>
              {live.pauses.length} pause{live.pauses.length === 1 ? "" : "s"}
            </span>
          </div>
        </div>
      </div>
    );
  }

  /* ================= normal focus view ================= */
  return (
    <div className="flex flex-col gap-4 w-full min-h-full pb-16 lg:pb-0 lg:h-[calc(100dvh-140px)] touch-pan-y" style={{ touchAction: "pan-y" }}>
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="font-display text-[24px] font-bold tracking-tight">Focus</h1>
          <p className="text-[13px] font-semibold" style={{ color: "var(--mut)" }}>
            Pomodoro, countdown or open flow with smart recovery.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {live && (
            <Btn
              variant="outline"
              onClick={popOutDesktopTimer}
              title="Pop out desktop timer window"
            >
              <ExternalLink size={14} /> Pop-out
            </Btn>
          )}
          {live && (
            <Btn
              variant="primary"
              size="lg"
              onClick={() => setStage(true)}
              className="ring-pulse"
            >
              <Expand size={15} /> Session running — open full counter
            </Btn>
          )}
        </div>
      </div>

      {/* Post-session Reflection + Break Offer & Stretch Routine */}
      {reflectionSessionId && !live && (
        <div
          className="pop flex flex-col gap-2 rounded-2xl border p-4 shadow-sm"
          style={{ borderColor: "var(--ok)", background: "color-mix(in srgb, var(--ok) 10%, var(--panel))" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-bold flex items-center gap-1.5">
              <Sparkles size={15} style={{ color: "var(--ok)" }} /> What did you accomplish in this session?
            </span>
            <Btn variant="ghost" size="sm" onClick={() => setReflectionSessionId(null)}>
              Skip
            </Btn>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              className="inp flex-1 min-w-[200px] text-[13px]"
              value={reflectionDraft}
              onChange={(e) => setReflectionDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveReflection();
              }}
              placeholder="1-line note on progress, blockers, or key takeaway..."
            />
            <Btn variant="primary" size="sm" onClick={saveReflection}>
              <Check size={13} /> Save Note
            </Btn>
          </div>
        </div>
      )}

      {breakOffer && !live && (
        <div
          className="pop flex flex-col gap-3 rounded-2xl border p-4 shadow-sm"
          style={{ borderColor: "var(--accent)", background: "var(--accent-soft)" }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coffee size={18} className="text-accent" />
              <span className="text-[14px] font-bold">
                Pomodoro complete! Take a {settings.breakMin}-minute break?
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Btn
                variant="outline"
                size="sm"
                onClick={() => setShowStretchRoutine((prev) => !prev)}
              >
                <Activity size={13} /> {showStretchRoutine ? "Hide" : "5-Min Stretch Routine"}
              </Btn>
              <Btn variant="primary" size="sm" onClick={() => start("break")}>
                Start break
              </Btn>
              <Btn variant="ghost" size="sm" onClick={() => setBreakOffer(false)}>
                Skip
              </Btn>
            </div>
          </div>

          {showStretchRoutine && (
            <div className="mt-2 p-3.5 rounded-xl border border-[var(--line)] bg-[var(--panel)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-accent uppercase tracking-wider">
                  Step {stretchStep + 1} of {STRETCH_STEPS.length}: {STRETCH_STEPS[stretchStep].title}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setStretchStep((prev) => Math.max(0, prev - 1))}
                    disabled={stretchStep === 0}
                    className="chip !py-0.5 text-xs disabled:opacity-30 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    onClick={() =>
                      setStretchStep((prev) =>
                        Math.min(STRETCH_STEPS.length - 1, prev + 1)
                      )
                    }
                    disabled={stretchStep === STRETCH_STEPS.length - 1}
                    className="chip !py-0.5 text-xs disabled:opacity-30 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
              <p className="text-xs text-[var(--color-text)]">
                {STRETCH_STEPS[stretchStep].desc}
              </p>
            </div>
          )}
        </div>
      )}

      <div className="grid flex-1 gap-4 lg:grid-cols-[310px_1fr_290px] min-h-0 items-stretch touch-pan-y" style={{ touchAction: "pan-y" }}>
        {/* task picker */}
        <div
          className="order-2 lg:order-1 card engine-panel flex flex-col p-3 overflow-visible lg:overflow-hidden h-auto lg:h-full max-h-none lg:max-h-none min-h-[260px] lg:min-h-[420px] touch-pan-y"
          style={{ touchAction: "pan-y" }}
        >
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Find a task…"
            width="100%"
          />
          <div
            className="mt-2 flex flex-1 min-h-0 flex-col gap-1 overflow-y-auto max-h-[300px] lg:max-h-none pr-1 touch-pan-y"
            style={{ touchAction: "pan-y", overscrollBehaviorY: "auto" }}
          >
            {tasks.length === 0 && (
              <div className="px-2 py-4 text-center text-[12px]" style={{ color: "var(--mut)" }}>
                No open tasks match.
              </div>
            )}
            {tasks.map((t) => {
              const p = state.projects.find((x) => x.id === t.projectId);
              const active = t.id === selTaskId;
              return (
                <button
                  key={t.id}
                  disabled={!!live && live.mode !== "break"}
                  onClick={() => {
                    setSelTaskId(t.id);
                    setSelSubtaskId(null);
                    setSelBlockId(null);
                  }}
                  className="flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all disabled:opacity-50 touch-pan-y"
                  style={
                    active
                      ? { borderColor: "var(--accent)", background: "var(--accent-soft)", touchAction: "pan-y" }
                      : { borderColor: "var(--line)", cursor: "pointer", touchAction: "pan-y" }
                  }
                >
                  <span
                    className="h-[9px] w-[9px] shrink-0 rounded-full"
                    style={{ background: p?.color }}
                  />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold">
                    {t.emoji ? `${t.emoji} ` : ""}
                    {t.title}
                  </span>
                  {t.priority === "urgent" && (
                    <Zap size={11} style={{ color: "var(--danger)" }} />
                  )}
                </button>
              );
            })}
          </div>

          {/* Time Blocks Picker for large tasks */}
          {selTask && selTask.timeBlocks && selTask.timeBlocks.length > 0 && (
            <div className="mt-2 border-t pt-2" style={{ borderColor: "var(--line)" }}>
              <div
                className="mb-1 text-[10.5px] font-bold uppercase tracking-wider flex items-center gap-1"
                style={{ color: "var(--mut)" }}
              >
                <Layers size={11} className="text-accent" /> Time Blocks
              </div>
              <div className="flex flex-col gap-1 max-h-32 overflow-y-auto">
                <button
                  onClick={() => setSelBlockId(null)}
                  className="rounded-lg px-2 py-1 text-left text-[12px] font-semibold"
                  style={
                    !selBlockId
                      ? { background: "var(--accent-soft)", color: "var(--accent)" }
                      : { color: "var(--mut)", cursor: "pointer" }
                  }
                >
                  All Blocks
                </button>
                {selTask.timeBlocks.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => {
                      setSelBlockId(b.id);
                      setCdMin(String(b.durationMin));
                    }}
                    className="rounded-lg px-2 py-1 text-left text-[12px] font-semibold truncate flex items-center justify-between"
                    style={
                      selBlockId === b.id
                        ? { background: "var(--accent-soft)", color: "var(--accent)" }
                        : { color: "var(--mut)", cursor: "pointer" }
                    }
                  >
                    <span>↳ {b.label || "Block"}</span>
                    <span className="text-[10px] opacity-75">{b.durationMin}m</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Subtasks Picker */}
          {selTask && selTask.subtasks.length > 0 && (
            <div className="mt-2 border-t pt-2" style={{ borderColor: "var(--line)" }}>
              <div
                className="mb-1 text-[10.5px] font-bold uppercase tracking-wider"
                style={{ color: "var(--mut)" }}
              >
                Track a step
              </div>
              <div className="flex flex-col gap-1">
                <button
                  onClick={() => setSelSubtaskId(null)}
                  className="rounded-lg px-2 py-1 text-left text-[12px] font-semibold"
                  style={
                    !selSubtaskId
                      ? { background: "var(--accent-soft)", color: "var(--accent)" }
                      : { color: "var(--mut)", cursor: "pointer" }
                  }
                >
                  Whole task
                </button>
                {selTask.subtasks
                  .filter((s) => !s.done)
                  .map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setSelSubtaskId(s.id)}
                      className="rounded-lg px-2 py-1 text-left text-[12px] font-semibold"
                      style={
                        selSubtaskId === s.id
                          ? { background: "var(--accent-soft)", color: "var(--accent)" }
                          : { color: "var(--mut)", cursor: "pointer" }
                      }
                    >
                      ↳ {s.title}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* timer main card */}
        <div
          className="order-1 lg:order-2 card engine-panel relative flex flex-col items-center justify-center p-5 sm:p-6 lg:p-8 min-h-[380px] lg:min-h-[420px] lg:h-full lg:overflow-y-auto touch-pan-y"
          style={{ touchAction: "pan-y" }}
        >
          <Seg
            options={[
              { value: "pomodoro", label: `Pomodoro · ${settings.pomodoroMin}m` },
              { value: "countdown", label: "Countdown" },
              { value: "flow", label: "Flow" },
            ]}
            value={mode}
            onChange={(m) => {
              if (!live) setMode(m);
            }}
          />

          {mode === "countdown" && !live && (
            <div className="mt-3 flex items-center gap-2">
              <input
                className="inp w-[110px] text-center font-mono"
                type="number"
                min={1}
                max={480}
                value={cdMin}
                onChange={(e) => setCdMin(e.target.value)}
              />
              <span className="text-[12px] font-bold" style={{ color: "var(--mut)" }}>
                minutes
              </span>
            </div>
          )}

          {selTask && !live && (
            <div className="mt-3 flex items-center gap-2 max-w-[340px] truncate px-3 py-1.5 rounded-full border border-[var(--line)] bg-[var(--panel2)] text-xs font-bold text-[var(--text)]">
              <span>{selTask.emoji ?? "🎯"}</span>
              <span className="truncate">{selTask.title}</span>
            </div>
          )}

          <div className="relative mt-6 touch-pan-y" style={{ touchAction: "pan-y" }}>
            <svg
              width={240}
              height={240}
              viewBox="0 0 240 240"
              className="rotate-[-90deg] pointer-events-none select-none touch-pan-y"
              style={{ pointerEvents: "none", touchAction: "pan-y" }}
            >
              <circle cx="120" cy="120" r="104" fill="none" stroke="var(--line)" strokeWidth="12" />
              <circle
                cx="120"
                cy="120"
                r="104"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 104}
                strokeDashoffset={2 * Math.PI * 104 * (1 - progress)}
                style={{ transition: "stroke-dashoffset 0.4s linear" }}
              />
            </svg>
            <div
              className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none"
              style={{ pointerEvents: "none" }}
            >
              <div
                className="stage-num font-mono text-[42px] font-bold"
                style={{ color: live ? "var(--text)" : "var(--mut)" }}
              >
                {live
                  ? remainingMs !== null
                    ? fmtMs(remainingMs)
                    : fmtMs(elapsedMs)
                  : mode === "pomodoro"
                  ? `${settings.pomodoroMin}:00`
                  : mode === "countdown"
                  ? `${cdMin || settings.countdownMin}:00`
                  : "0:00"}
              </div>
              <div
                className="text-[11px] font-bold uppercase tracking-[0.15em]"
                style={{ color: "var(--mut)" }}
              >
                {live ? (paused ? "paused" : "running") : selTask ? "ready" : "pick a task"}
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2.5">
            {!live ? (
              <Btn
                variant="primary"
                size="lg"
                disabled={!selTaskId && mode !== "flow"}
                onClick={() => mode && start(mode)}
                className="!px-8"
              >
                <Play size={16} /> Start{" "}
                {mode === "pomodoro"
                  ? "pomodoro"
                  : mode === "countdown"
                  ? "countdown"
                  : mode === "flow"
                  ? "flow"
                  : ""}
              </Btn>
            ) : (
              <>
                <Btn variant="soft" size="lg" onClick={paused ? resume : pause}>
                  {paused ? <Play size={15} /> : <Pause size={15} />} {paused ? "Resume" : "Pause"}
                </Btn>
                {plannedMs !== null && (
                  <Btn variant="soft" size="lg" onClick={() => extend(5)}>
                    <Plus size={14} /> 5m
                  </Btn>
                )}
                <Btn
                  variant="danger"
                  size="lg"
                  onClick={() => finalize("stopped")}
                  style={{
                    background: "var(--danger)",
                    color: "#fff",
                    borderColor: "var(--danger)",
                  }}
                >
                  <Square size={14} /> Stop
                </Btn>
                <Btn variant="outline" size="lg" onClick={() => setStage(true)}>
                  <Expand size={14} /> Full screen
                </Btn>
              </>
            )}
          </div>
          {live && (() => {
            const activeTask = state.tasks.find((t) => t.id === live.taskId);
            if (!activeTask || activeTask.subtasks.length === 0) return null;
            return (
              <div
                className="mt-4 w-full max-w-[380px] rounded-2xl border p-3 text-left"
                style={{ borderColor: "var(--line)", background: "var(--bg)" }}
              >
                <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--mut)" }}>
                  Steps ({activeTask.subtasks.filter((st) => st.done).length}/{activeTask.subtasks.length})
                </div>
                <div className="flex max-h-28 flex-col gap-1 overflow-y-auto">
                  {activeTask.subtasks.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleActiveSubtask(activeTask.id, st.id)}
                      className="flex items-center gap-2 rounded-lg px-2 py-1 text-left text-[12px] font-semibold hover:bg-[var(--panel2)] cursor-pointer"
                    >
                      <span
                        className="flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px]"
                        style={
                          st.done
                            ? { background: "var(--ok)", borderColor: "var(--ok)", color: "#fff" }
                            : { borderColor: live.subtaskId === st.id ? "var(--accent)" : "var(--line)" }
                        }
                      >
                        {st.done ? "✓" : ""}
                      </span>
                      <span className={cn("min-w-0 flex-1 truncate", st.done && "line-through opacity-60")}>
                        {st.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
          <p
            className="mt-3 max-w-[420px] text-center text-[11.5px] font-semibold"
            style={{ color: "var(--mut)" }}
          >
            Nothing auto-starts. Space pauses/resumes; Shift+S finishes while active.
          </p>
        </div>

        {/* today history */}
        <div
          className="order-3 lg:order-3 card engine-panel flex flex-col p-4 overflow-visible lg:overflow-hidden h-auto lg:h-full max-h-none lg:max-h-none min-h-[220px] lg:min-h-[420px] touch-pan-y"
          style={{ touchAction: "pan-y" }}
        >
          <div className="flex items-baseline justify-between shrink-0">
            <span className="font-display text-[14.5px] font-bold">Today</span>
            <span className="font-mono text-[15px] font-bold tnum" style={{ color: "var(--accent)" }}>
              {fmtDur(todayTotal)}
            </span>
          </div>
          <div
            className="mt-2 flex flex-1 min-h-0 flex-col gap-1.5 overflow-y-auto max-h-[300px] lg:max-h-none pr-1 touch-pan-y"
            style={{ touchAction: "pan-y", overscrollBehaviorY: "auto" }}
          >
            {todaySessions.length === 0 && (
              <EmptyState
                icon={Target}
                title="No sessions yet"
                body="Your sessions will appear here with their exact times."
              />
            )}
            {todaySessions.map((s) => {
              const t = state.tasks.find((x) => x.id === s.taskId);
              return (
                <div
                  key={s.id}
                  className="flex flex-col gap-1.5 rounded-xl border p-2.5 transition-all"
                  style={{ borderColor: "var(--line)", background: "var(--bg)" }}
                >
                  <div className="flex items-center gap-2 text-[12px] font-bold">
                    <span
                      className={cn("h-[7px] w-[7px] rounded-full shrink-0")}
                      style={{
                        background:
                          s.status === "running"
                            ? "var(--ok)"
                            : s.mode === "break"
                            ? "var(--mut)"
                            : "var(--accent)",
                      }}
                    />
                    <span className="truncate">
                      {s.mode === "break" ? "Break" : t?.title ?? "⚡ Quick Focus (No Task)"}
                    </span>
                    {s.status !== "running" && s.mode !== "break" && (
                      <button
                        type="button"
                        onClick={() => setEditingSession(s)}
                        className="p-1 rounded hover:bg-[var(--line)]/50 text-[var(--mut)] hover:text-[var(--text)] transition-colors cursor-pointer shrink-0"
                        title="Edit session details & time"
                      >
                        <Pencil size={11} />
                      </button>
                    )}
                    <span className="ml-auto font-mono tnum shrink-0" style={{ color: "var(--accent)" }}>
                      {fmtDur(sessionMinutes(s))}
                    </span>
                  </div>
                  {/* Visual Branch & Interval Segmented Timeline */}
                  <div className="border-t border-[var(--line)]/50 pt-1.5">
                    <SessionTimelineBranch session={s} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 text-[10.5px] font-semibold" style={{ color: "var(--mut)" }}>
            Every start, pause and stop is timestamped — see the Day Log.
          </div>
        </div>
      </div>

      {editingSession && (
        <EditSessionModal
          session={editingSession}
          tasks={state.tasks}
          projects={state.projects}
          onSave={(updated) => {
            set((st) => ({
              ...st,
              sessions: st.sessions.map((x) => (x.id === updated.id ? updated : x)),
            }));
            toast("Focus session updated", "ok");
          }}
          onDelete={(sessionId) => {
            set((st) => ({
              ...st,
              sessions: st.sessions.filter((x) => x.id !== sessionId),
            }));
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
