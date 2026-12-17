import { memo, useState } from "react";
import { ExternalLink, Maximize2, Minimize2, Pause, Play, Square, Timer } from "lucide-react";
import { useApp } from "../../store";
import { useTimerTick } from "../../context/TimerTickContext";
import { fmtDur, fmtHMS, sessionSeconds } from "../../utils/core";
import { playTimerStopSound, playTimerToggleSound } from "../../utils/audio";
import {
  dismissRunningTimerNotification,
  openTimerPopout,
  showRunningTimerNotification,
  triggerHaptic,
} from "../../utils/native";
import { Btn, cn } from "../ui";

export const MiniTimerPill = memo(function MiniTimerPill() {
  const { state, set, view, setView, toast } = useApp();
  const timerTick = useTimerTick();
  const [minimized, setMinimized] = useState(() => {
    try {
      return localStorage.getItem("lifelog.minitimer.minimized") === "1";
    } catch {
      return false;
    }
  });

  void timerTick;
  const running = state.sessions.find((s) => s.status === "running");

  const toggleMinimize = () => {
    setMinimized((m) => {
      const next = !m;
      try {
        localStorage.setItem("lifelog.minitimer.minimized", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  if (view === "focus" || !running) return null;

  const openPause =
    running.pauses.length > 0 && running.pauses[running.pauses.length - 1].resumeAt === null;
  const elapsedSec = sessionSeconds(running);
  const remainingSec = running.plannedMin ? Math.max(0, running.plannedMin * 60 - elapsedSec) : null;
  const task = state.tasks.find((t) => t.id === running.taskId);
  const label = running.mode === "break" ? "Break" : task?.title ?? "Focus session";
  const pct =
    remainingSec !== null ? Math.min(100, (elapsedSec / (running.plannedMin! * 60)) * 100) : null;

  const togglePause = () => {
    playTimerToggleSound(openPause ? false : true);
    triggerHaptic("light");
    const ts = Date.now();
    const taskTitle = state.tasks.find((t) => t.id === running.taskId)?.title || "Focus Session";
    const nextPaused = !openPause;
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) => {
        if (x.id !== running.id) return x;
        if (openPause) {
          return {
            ...x,
            updatedAt: ts,
            pauses: x.pauses.map((p, i) => (i === x.pauses.length - 1 ? { ...p, resumeAt: ts } : p)),
          };
        }
        return { ...x, updatedAt: ts, pauses: [...x.pauses, { at: ts, resumeAt: null }] };
      }),
    }));
    toast(openPause ? "Resumed" : "Paused — timestamps kept", "ok");
    const totalSec = running.plannedMin ? running.plannedMin * 60 : undefined;
    showRunningTimerNotification(taskTitle, running.mode, remainingSec ?? undefined, nextPaused, totalSec);
  };

  const stop = () => {
    playTimerStopSound();
    triggerHaptic("medium");
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) =>
        x.id === running.id
          ? {
              ...x,
              endedAt: ts,
              status: "stopped",
              updatedAt: ts,
              pauses: x.pauses.map((p) => (p.resumeAt ? p : { ...p, resumeAt: ts })),
            }
          : x
      ),
    }));
    toast(`Stopped — ${fmtDur(Math.max(1, Math.round(elapsedSec / 60)))} saved to your log`, "ok");
    dismissRunningTimerNotification();
  };

  const big = remainingSec !== null ? fmtHMS(remainingSec) : fmtHMS(elapsedSec);

  return (
    <div
      className={cn(
        "mini-timer fixed z-[60] right-3.5 sm:right-4 rounded-xl border transition-all duration-200 select-none overflow-hidden",
        minimized ? "w-[168px] px-3 py-2" : "w-[calc(100%-28px)] sm:w-[292px] p-3"
      )}
      style={{
        bottom: "calc(74px + var(--safe-bottom, 12px))",
        background: "var(--panel)",
        borderColor: "var(--accent)",
        boxShadow: "0 14px 32px rgba(0, 0, 0, 0.28)",
      }}
      title={minimized ? `${label} · Click to expand` : undefined}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn("h-[8px] w-[8px] rounded-full shrink-0", !openPause && "ring-pulse")}
          style={{ background: openPause ? "var(--warn)" : "var(--ok)" }}
        />

        {!minimized && (
          <span
            className="text-[10px] font-bold uppercase tracking-[0.14em] truncate"
            style={{ color: "var(--accent)" }}
          >
            {openPause ? "Paused" : running.mode === "break" ? "Break" : running.mode}
          </span>
        )}

        <span
          className={cn(
            "font-mono font-bold tnum cursor-pointer",
            minimized ? "text-[13.5px]" : "ml-auto text-[18px]"
          )}
          onClick={toggleMinimize}
          style={{ color: "var(--text)" }}
        >
          {big}
        </span>

        {minimized && (
          <button
            type="button"
            onClick={togglePause}
            className="p-1 text-[var(--accent)] hover:opacity-75 transition-opacity cursor-pointer ml-0.5"
            title={openPause ? "Resume" : "Pause"}
            aria-label={openPause ? "Resume" : "Pause"}
          >
            {openPause ? <Play size={12} /> : <Pause size={12} />}
          </button>
        )}

        <div className="flex items-center gap-0.5 ml-auto sm:ml-1">
          {!minimized && (
            <button
              type="button"
              onClick={() => openTimerPopout()}
              className="p-1 rounded text-[var(--mut)] hover:text-[var(--accent)] hover:bg-[var(--panel2)] transition-colors cursor-pointer"
              title="Pop out desktop timer window"
              aria-label="Desktop popout"
            >
              <ExternalLink size={12} />
            </button>
          )}
          <button
            type="button"
            onClick={toggleMinimize}
            className="p-1 rounded text-[var(--mut)] hover:text-[var(--text)] hover:bg-[var(--panel2)] transition-colors cursor-pointer"
            title={minimized ? "Expand mini timer" : "Minimize mini timer"}
            aria-label={minimized ? "Expand mini timer" : "Minimize mini timer"}
          >
            {minimized ? <Maximize2 size={12} /> : <Minimize2 size={12} />}
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="mt-1">
          <div className="truncate text-[12px] font-bold" title={label}>
            {label}
          </div>
          {pct !== null && (
            <div className="mt-1.5 h-[5px] overflow-hidden rounded-full" style={{ background: "var(--bg)" }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${pct}%`, background: "var(--accent)" }}
              />
            </div>
          )}
          <div className="mt-2 flex gap-1.5">
            <Btn size="sm" variant="soft" className="flex-1" onClick={togglePause}>
              {openPause ? <Play size={12} /> : <Pause size={12} />} {openPause ? "Resume" : "Pause"}
            </Btn>
            <Btn size="sm" variant="danger" onClick={stop}>
              <Square size={11} /> Stop
            </Btn>
            <Btn size="sm" variant="ghost" onClick={() => setView("focus")} title="Open full counter">
              <Timer size={12} />
            </Btn>
          </div>
        </div>
      )}
    </div>
  );
});
