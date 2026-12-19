import { memo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Pause, Play, Square, Timer, Volume2, VolumeX } from "lucide-react";
import { useApp } from "../../store";
import { useTimerTick } from "../../context/TimerTickContext";
import { fmtHMS, sessionSeconds } from "../../utils/core";
import { playTimerStopSound, playTimerToggleSound } from "../../utils/audio";
import { dismissRunningTimerNotification, triggerHaptic } from "../../utils/native";
import { resolveUiEngine } from "../../utils/useApplyTheme";
import { SPRING_SNAPPY } from "../../utils/motion";
import { cn } from "../ui";

export const DynamicIslandPill = memo(function DynamicIslandPill() {
  const { state, set, view, setView, toast } = useApp();
  const tick = useTimerTick();
  void tick;
  const [expanded, setExpanded] = useState(false);

  const running = state.sessions.find((s) => s.status === "running");
  if (!running || view === "focus") return null;

  const engine = resolveUiEngine(state.settings.uiEngine);
  const isPaused =
    running.pauses.length > 0 && running.pauses[running.pauses.length - 1].resumeAt === null;
  const elapsedSec = sessionSeconds(running);
  const remainingSec = running.plannedMin
    ? Math.max(0, running.plannedMin * 60 - elapsedSec)
    : null;
  const display = remainingSec !== null ? fmtHMS(remainingSec) : fmtHMS(elapsedSec);
  const task = state.tasks.find((t) => t.id === running.taskId);
  const label = running.mode === "break" ? "Break" : task?.title ?? "Deep Focus";
  const soundOn = state.settings.soundscape && state.settings.soundscape !== "none";

  const togglePause = () => {
    playTimerToggleSound(!isPaused);
    triggerHaptic("light");
    const ts = Date.now();
    set((s) => ({
      ...s,
      sessions: s.sessions.map((x) => {
        if (x.id !== running.id) return x;
        if (isPaused) {
          return {
            ...x,
            updatedAt: ts,
            pauses: x.pauses.map((p, i) =>
              i === x.pauses.length - 1 ? { ...p, resumeAt: ts } : p
            ),
          };
        }
        return { ...x, updatedAt: ts, pauses: [...x.pauses, { at: ts, resumeAt: null }] };
      }),
    }));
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
    dismissRunningTimerNotification();
    setExpanded(false);
    toast("Focus session saved", "ok");
  };

  return (
    <div
      className="hidden lg:block fixed left-1/2 z-[65] -translate-x-1/2 select-none"
      style={{
        top:
          engine === "swiss"
            ? "calc(62px + var(--safe-top, 0px))"
            : "calc(12px + var(--safe-top, 0px))",
      }}
    >
      <motion.div
        layout
        transition={SPRING_SNAPPY}
        className={cn(
          "ll-dynamic-island overflow-hidden text-[var(--text)]",
          expanded ? "w-[310px] rounded-[24px] p-3.5" : "rounded-full px-3.5 py-1.5"
        )}
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setExpanded((v) => !v);
            }}
            className="flex flex-1 min-w-0 items-center gap-2 text-left cursor-pointer"
          >
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: isPaused ? "var(--warn)" : "var(--ok)" }}
            />
            <span className="truncate text-[12px] font-semibold">{label}</span>
            <span className="ml-auto font-mono text-[12.5px] font-bold tabular-nums text-[var(--accent)]">
              {display}
            </span>
          </button>
          {!expanded && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePause();
                }}
                aria-label={isPaused ? "Resume focus" : "Pause focus"}
                className="rounded-full p-1 text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                {isPaused ? <Play size={12} /> : <Pause size={12} />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stop();
                }}
                aria-label="Stop focus timer"
                title="Stop focus timer"
                className="rounded-full p-1 text-[var(--danger)] hover:bg-[var(--danger)]/15 cursor-pointer"
              >
                <Square size={11} />
              </button>
            </div>
          )}
        </div>

        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="mt-3 flex items-center gap-1.5 border-t border-[var(--line)] pt-2.5"
            >
              <button
                type="button"
                onClick={togglePause}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[var(--accent-soft)] py-1.5 text-[12px] font-semibold text-[var(--accent)] cursor-pointer"
              >
                {isPaused ? <Play size={13} /> : <Pause size={13} />}
                {isPaused ? "Resume" : "Pause"}
              </button>
              <button
                type="button"
                onClick={stop}
                className="flex items-center justify-center gap-1 rounded-[12px] border border-[var(--danger)]/40 px-3 py-1.5 text-[12px] font-semibold text-[var(--danger)] cursor-pointer"
              >
                <Square size={11} /> Stop
              </button>
              <button
                type="button"
                onClick={() =>
                  set((s) => ({
                    ...s,
                    settings: {
                      ...s.settings,
                      soundscape: soundOn ? "none" : "rain",
                    },
                  }))
                }
                aria-label="Toggle ambient soundscape"
                className="rounded-[12px] border border-[var(--line)] p-1.5 text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
              >
                {soundOn ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  setView("focus");
                }}
                aria-label="Open full Focus view"
                className="rounded-[12px] border border-[var(--line)] p-1.5 text-[var(--mut)] hover:text-[var(--text)] cursor-pointer"
              >
                <Timer size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
});
