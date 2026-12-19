import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Expand, ExternalLink, Headphones, Pause, Play, Plus, Square } from "lucide-react";
import type { Session, TimerMode } from "../types";
import { LIFE_LOG_PROJECT_ID } from "../types";
import { useApp } from "../store";
import { useTimerTick } from "../context/TimerTickContext";
import { fmtDur, isoDate, isSleepTask, sessionMinutes, todayIso, uid } from "../utils/core";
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
import { EditSessionModal } from "../components/EditSessionModal";
import { ScheduleConflictModal, type ConflictData } from "../components/ScheduleConflictModal";
import { autoBlockUnscheduledSession, detectScheduleConflict, resolveScheduleConflict } from "../utils/calendarSync";
import { cancelTimerEndNotification, openTimerPopout, scheduleTimerEndNotification, triggerHaptic } from "../utils/native";
import { FocusFullStage } from "../components/focus/FocusFullStage";
import { FocusBanners, FocusSupportPanels } from "../components/focus/FocusSupportCards";
import { ActionButton, PageHeader, PillTabs, Surface } from "../ui/primitives";
import { cn } from "../components/ui";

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

const SOUNDSCAPE_PILLS: { id: SoundscapeType; label: string }[] = [
  { id: "none", label: "Silent" },
  { id: "rain", label: "Rain" },
  { id: "cafe", label: "Lo-Fi" },
  { id: "brown", label: "Brown Noise" },
];

export function FocusView() {
  const { state, set, toast, focusTaskId, focusSubtaskId, clearFocusRequest } = useApp();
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
  const [soundscape, setSoundscape] = useState<SoundscapeType>(() => getCurrentSoundscape());
  const [editingSession, setEditingSession] = useState<Session | null>(null);
  const [pendingConflict, setPendingConflict] = useState<ConflictData | null>(null);

  const finishing = useRef(false);
  const hasAlarmedRef = useRef<Set<string>>(new Set());

  useEffect(() => subscribeAmbientMixer(() => setSoundscape(getCurrentSoundscape())), []);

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
      if (live.mode === "break" || mins < 1) return { ...s, sessions: nextSessions };
      const focusTask = live.taskId ? s.tasks.find((t) => t.id === live.taskId) : null;
      const focusLine = `⚡ Focused ${fmtDur(mins)} on ${focusTask?.title ?? "Open Flow"}`;
      const dayKey = todayIso();
      const prevLog = s.dayLogs[dayKey] ?? { energy: null, moodEmoji: null, mood: "", updatedAt: null };
      const nextMood = prevLog.mood?.includes(focusLine)
        ? prevLog.mood
        : prevLog.mood?.trim()
        ? `${prevLog.mood.trim()}\n${focusLine}`
        : focusLine;
      return {
        ...s,
        sessions: nextSessions,
        dayLogs: { ...s.dayLogs, [dayKey]: { ...prevLog, mood: nextMood, updatedAt: ts } },
      };
    });

    cancelTimerEndNotification();
    triggerHaptic(kind === "done" ? "heavy" : "medium");

    if (live.mode !== "break" && live.taskId) {
      const conflict = detectScheduleConflict(finishedSession, state.tasks);
      if (conflict) setPendingConflict(conflict);
      else set((s) => ({ ...s, tasks: autoBlockUnscheduledSession(finishedSession, s.tasks) }));
    }

    if (kind === "done") {
      playTimerFinishSound(live.mode === "break" ? "break" : "complete");
      if ((typeof Notification !== "undefined" && Notification.permission === "granted") || settings.notifyEnabled) {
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
      } else {
        toast(
          `${live.mode === "pomodoro" ? "Pomodoro" : live.mode === "flow" ? "Flow session" : "Countdown"} complete — ${fmtDur(mins)} logged`,
          "ok"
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

  useEffect(() => {
    if (live && plannedMs !== null && !paused && elapsedMs >= plannedMs) {
      if (live.mode === "break") {
        finalize("done");
      } else if (!hasAlarmedRef.current.has(live.id)) {
        hasAlarmedRef.current.add(live.id);
        playTimerFinishSound("complete");
        triggerHaptic("heavy");
        if ((typeof Notification !== "undefined" && Notification.permission === "granted") || settings.notifyEnabled) {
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
          if (chosenBlock && chosenBlock.time !== nowTime) {
            return {
              ...t,
              due: todayStr,
              timeBlocks: t.timeBlocks?.map((b) => (b.id === selBlockId ? { ...b, date: todayStr, time: nowTime } : b)),
            };
          }
          if (t.dueTime && t.dueTime !== nowTime) {
            return { ...t, due: todayStr, dueTime: nowTime };
          }
          return t;
        });
      }
      return {
        ...s,
        tasks: updatedTasks,
        sessions: [
          ...s.sessions.map((x) => (x.status === "running" ? { ...x, status: "stopped" as const, endedAt: ts, updatedAt: ts } : x)),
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
      scheduleTimerEndNotification(plannedMin * 60 * 1000, isBreak ? "Break" : selTask?.title || "Focus Session", m);
    }
    toast(isBreak ? "Break started" : `${m === "pomodoro" ? "Pomodoro" : m === "countdown" ? "Countdown" : "Flow"} started`, "ok");
  };

  const pause = () => {
    if (!live || paused) return;
    playTimerToggleSound(true);
    cancelTimerEndNotification();
    triggerHaptic("light");
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) => (x.id === live.id ? { ...x, pauses: [...x.pauses, { at: ts, resumeAt: null }], updatedAt: ts } : x)),
    }));
  };

  const resume = () => {
    if (!live || !paused) return;
    playTimerToggleSound(false);
    if (live.plannedMin) {
      const rem = Math.max(0, live.plannedMin * 60 * 1000 - elapsedMs);
      if (rem > 0) {
        const task = state.tasks.find((t) => t.id === live.taskId);
        scheduleTimerEndNotification(rem, live.mode === "break" ? "Break" : task?.title || "Focus Session", live.mode);
      }
    }
    triggerHaptic("light");
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) =>
        x.id === live.id
          ? { ...x, pauses: x.pauses.map((p, i) => (i === x.pauses.length - 1 && !p.resumeAt ? { ...p, resumeAt: ts } : p)), updatedAt: ts }
          : x
      ),
    }));
  };

  const extend = (min: number) => {
    if (!live) return;
    const newPlanned = (live.plannedMin ?? Math.ceil(elapsedMs / 60000)) + min;
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) => (x.id === live.id ? { ...x, plannedMin: newPlanned, status: "running", endedAt: null, updatedAt: ts } : x)),
    }));
    const rem = Math.max(0, newPlanned * 60 * 1000 - elapsedMs);
    if (rem > 0) {
      const task = state.tasks.find((t) => t.id === live.taskId);
      scheduleTimerEndNotification(rem, live.mode === "break" ? "Break" : task?.title || "Focus Session", live.mode);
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
          ? { ...t, subtasks: t.subtasks.map((st) => (st.id === subtaskId ? { ...st, done: !st.done, doneAt: !st.done ? ts : null } : st)) }
          : t
      ),
    }));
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
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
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
    () => state.sessions.filter((s) => isoDate(new Date(s.startedAt)) === today).sort((a, b) => b.startedAt - a.startedAt),
    [state.sessions, today]
  );
  const todayTotal = todaySessions.reduce((a, s) => (s.mode !== "break" ? a + sessionMinutes(s) : a), 0);
  const progress = plannedMs !== null ? Math.min(1, elapsedMs / plannedMs) : live ? (elapsedMs % 3600000) / 3600000 : 0;
  const activeRingStroke = paused ? "var(--warn)" : isOvertime || nearCompletion ? "var(--warn)" : "var(--accent)";
  const activeTask = live ? state.tasks.find((t) => t.id === live.taskId) : selTask;
  const activeStepIdx =
    activeTask && live?.subtaskId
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

  if (stage && live) {
    const task = state.tasks.find((t) => t.id === live.taskId);
    const proj = task ? state.projects.find((p) => p.id === task.projectId) : null;
    return (
      <FocusFullStage
        live={live}
        paused={paused}
        isOvertime={isOvertime}
        remainingMs={remainingMs}
        plannedMs={plannedMs}
        progress={progress}
        activeRingStroke={activeRingStroke}
        timeString={timeString}
        reduceMotion={!!settings.reduceMotion}
        task={task}
        proj={proj}
        activeStepIdx={activeStepIdx}
        doneTodayCount={todaySessions.filter((s) => s.mode !== "break" && s.endedAt).length}
        todayTotal={todayTotal}
        soundscape={soundscape}
        onPickSoundscape={pickSoundscape}
        onExitStage={() => setStage(false)}
        onPause={pause}
        onResume={resume}
        onExtend={extend}
        onFinalize={finalize}
        onToggleSubtask={toggleActiveSubtask}
      />
    );
  }

  const R = 118;
  const C = 2 * Math.PI * R;

  return (
    <div className="flex flex-col gap-6 w-full max-w-full min-w-0 pb-8">
      <PageHeader
        eyebrow="Deep work studio"
        title="Focus"
        subtitle="Pick a task, pick a cadence, and log honest focus blocks with zero clutter."
        actions={
          <ActionButton variant="secondary" size="sm" onClick={() => openTimerPopout()} title="Popout timer window">
            <ExternalLink size={14} strokeWidth={1.75} /> Popout
          </ActionButton>
        }
      />

      {!live && (
        <FocusBanners
          reflectionSessionId={reflectionSessionId}
          reflectionDraft={reflectionDraft}
          onChangeReflection={setReflectionDraft}
          onSaveReflection={() => {
            if (!reflectionSessionId) return;
            const note = reflectionDraft.trim();
            if (note) {
              set((s) => ({
                ...s,
                sessions: s.sessions.map((x) => (x.id === reflectionSessionId ? { ...x, note, updatedAt: Date.now() } : x)),
              }));
              toast("Session reflection saved", "ok");
            }
            setReflectionSessionId(null);
            setReflectionDraft("");
          }}
          onSkipReflection={() => setReflectionSessionId(null)}
          breakOffer={breakOffer}
          breakMin={settings.breakMin}
          onStartBreak={() => start("break")}
          onDismissBreak={() => setBreakOffer(false)}
        />
      )}

      <Surface padding="lg" className="max-w-[540px] mx-auto w-full flex flex-col items-center gap-5">
        <PillTabs
          value={mode}
          onChange={(next) => !live && setMode(next)}
          ariaLabel="Focus timer mode"
          tabs={[
            { id: "pomodoro", label: `Pomodoro ${settings.pomodoroMin}m` },
            { id: "countdown", label: "Countdown" },
            { id: "flow", label: "Flow" },
          ]}
        />

        {mode === "countdown" && !live && (
          <div className="flex items-center gap-2">
            <input
              className="inp w-[96px] text-center font-mono tabular-nums rounded-[8px]"
              type="number"
              min={1}
              max={480}
              value={cdMin}
              onChange={(e) => setCdMin(e.target.value)}
            />
            <span className="text-[12.5px] text-[var(--mut)]">minutes</span>
          </div>
        )}

        <div className="relative flex items-center justify-center w-[210px] h-[210px] sm:w-[260px] sm:h-[260px]">
          {live && !paused && !settings.reduceMotion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-4 rounded-full blur-2xl opacity-30 transition-opacity"
              style={{ background: "radial-gradient(circle, var(--accent) 0%, transparent 68%)" }}
            />
          )}
          {!settings.reduceMotion && (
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
              className={cn("font-mono tabular-nums font-semibold tracking-[-0.03em] text-[34px] sm:text-[48px] leading-none", paused && "opacity-60")}
              style={{ color: live ? "var(--text)" : "var(--mut)" }}
            >
              {timeString}
            </div>
            <div className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--mut)]">
              {live ? (paused ? "Paused" : isOvertime ? "Overtime" : "Running") : selTask || mode === "flow" ? "Ready" : "Select task below"}
            </div>
          </div>
        </div>

        <div className="text-center w-full max-w-[440px]">
          <div className="text-[15.5px] font-semibold text-[var(--text)] truncate">
            {activeTask ? activeTask.title : mode === "flow" ? "Open Flow Session" : "No task selected"}
          </div>
          {activeTask && activeStepIdx > 0 && (
            <span className="mt-1 inline-block rounded-[6px] border border-[var(--line)] bg-[var(--panel2)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent)]">
              Step {activeStepIdx} of {activeTask.subtasks.length}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {!live ? (
            <ActionButton
              variant="primary"
              size="lg"
              disabled={!selTaskId && mode !== "flow"}
              onClick={() => start(mode)}
            >
              <Play size={15} fill="currentColor" />
              {!selTaskId && mode !== "flow"
                ? "Select a task below"
                : `Start ${mode === "pomodoro" ? "Pomodoro" : mode === "countdown" ? "Countdown" : "Flow"}`}
            </ActionButton>
          ) : (
            <>
              <ActionButton variant="primary" size="lg" onClick={paused ? resume : pause}>
                {paused ? <Play size={15} /> : <Pause size={15} />}
                {paused ? "Resume" : "Pause"}
              </ActionButton>
              {plannedMs !== null && (
                <ActionButton variant="secondary" size="lg" onClick={() => extend(5)}>
                  <Plus size={14} /> 5m
                </ActionButton>
              )}
              <ActionButton variant="danger" size="lg" onClick={() => finalize(isOvertime ? "done" : "stopped")}>
                <Square size={13} /> Stop & Log
              </ActionButton>
              <ActionButton variant="secondary" size="lg" onClick={() => setStage(true)}>
                <Expand size={14} /> Full stage
              </ActionButton>
            </>
          )}
        </div>

        <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--panel2)] p-1">
          <span className="px-2.5 text-[11.5px] font-medium text-[var(--mut)] flex items-center gap-1.5">
            <Headphones size={13} /> Sound
          </span>
          {SOUNDSCAPE_PILLS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => pickSoundscape(s.id)}
              className={cn(
                "rounded-full px-3 py-1 text-[11.5px] font-semibold cursor-pointer transition-colors min-h-[30px]",
                soundscape === s.id
                  ? "bg-[var(--surface-solid)] text-[var(--text)] border border-[var(--line)] shadow-xs"
                  : "text-[var(--mut)] hover:text-[var(--text)]"
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        {live && activeTask && activeTask.subtasks.length > 0 && (
          <div className="w-full rounded-[12px] border border-[var(--line)] bg-[var(--bg)] p-3.5">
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
                        ? { background: "var(--ok)", borderColor: "var(--ok)", color: "var(--on-accent)" }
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
      </Surface>

      <FocusSupportPanels
        tasks={tasks}
        allTasks={state.tasks}
        projects={state.projects}
        query={query}
        onQuery={setQuery}
        selTaskId={selTaskId}
        selSubtaskId={selSubtaskId}
        selBlockId={selBlockId}
        live={live}
        onSelectTask={(id) => {
          setSelTaskId(id);
          setSelSubtaskId(null);
          setSelBlockId(null);
        }}
        onSelectSubtask={setSelSubtaskId}
        onSelectBlock={(id, dur) => {
          setSelBlockId(id);
          if (dur) setCdMin(String(dur));
        }}
        todaySessions={todaySessions}
        todayTotal={todayTotal}
        onEditSession={setEditingSession}
      />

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
          onResolve={(action) => {
            if (!pendingConflict) return;
            set((s) => ({ ...s, tasks: resolveScheduleConflict(pendingConflict, s.tasks, action) }));
            setPendingConflict(null);
            if (action.type === "push_forward") toast(`Pushed ${pendingConflict.conflictingTask.title} forward`, "ok");
            else if (action.type === "move_to_tray") toast(`Moved ${pendingConflict.conflictingTask.title} to Unscheduled Tray`, "ok");
            else if (action.type === "keep_both") toast("Kept both blocks in calendar", "ok");
            else if (action.type === "custom_time") toast(`Rescheduled ${pendingConflict.conflictingTask.title} to ${action.customTime}`, "ok");
          }}
          onClose={() => setPendingConflict(null)}
        />
      )}
    </div>
  );
}
