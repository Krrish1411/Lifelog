import { ArrowLeft, Check, ExternalLink, Headphones, Pause, Play, Plus, Square } from "lucide-react";
import type { Project, Session, Task } from "../../types";
import type { SoundscapeType } from "../../utils/audio";
import { fmtClock, fmtDur } from "../../utils/core";
import { openTimerPopout } from "../../utils/native";
import { ActionButton, Surface } from "../../ui/primitives";
import { cn } from "../ui";

const SOUNDSCAPE_PILLS: { id: SoundscapeType; label: string }[] = [
  { id: "none", label: "Silent" },
  { id: "rain", label: "Rain" },
  { id: "cafe", label: "Lo-Fi" },
  { id: "brown", label: "Brown Noise" },
];

export function FocusFullStage({
  live,
  paused,
  isOvertime,
  remainingMs,
  plannedMs,
  progress,
  activeRingStroke,
  timeString,
  reduceMotion,
  task,
  proj,
  activeStepIdx,
  doneTodayCount,
  todayTotal,
  soundscape,
  onPickSoundscape,
  onExitStage,
  onPause,
  onResume,
  onExtend,
  onFinalize,
  onToggleSubtask,
}: {
  live: Session;
  paused: boolean;
  isOvertime: boolean;
  remainingMs: number | null;
  plannedMs: number | null;
  progress: number;
  activeRingStroke: string;
  timeString: string;
  reduceMotion: boolean;
  task: Task | undefined;
  proj: Project | null | undefined;
  activeStepIdx: number;
  doneTodayCount: number;
  todayTotal: number;
  soundscape: SoundscapeType;
  onPickSoundscape: (id: SoundscapeType) => void;
  onExitStage: () => void;
  onPause: () => void;
  onResume: () => void;
  onExtend: (min: number) => void;
  onFinalize: (kind: "done" | "stopped") => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
}) {
  const R = 118;
  const C = 2 * Math.PI * R;

  return (
    <div className="fixed inset-0 z-[85] flex flex-col overflow-y-auto bg-[var(--bg)]">
      <div
        className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[var(--line)]"
        style={{ paddingTop: "max(var(--safe-top, 16px), 16px)" }}
      >
        <ActionButton
          variant="secondary"
          size="sm"
          onClick={onExitStage}
          title="Return to main app — timer keeps running"
        >
          <ArrowLeft size={14} /> Back
        </ActionButton>
        <div className="flex items-center gap-2">
          <span className="rounded-[8px] border border-[var(--line)] bg-[var(--panel)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--accent)]">
            {live.mode === "break"
              ? "Break"
              : live.mode === "pomodoro"
              ? "Pomodoro"
              : live.mode === "countdown"
              ? "Countdown"
              : "Flow"}
          </span>
          <ActionButton variant="secondary" size="sm" onClick={() => openTimerPopout()}>
            <ExternalLink size={13} /> Popout
          </ActionButton>
        </div>
        <span className="font-mono tabular-nums text-[12.5px] text-[var(--mut)]">
          {fmtClock(Date.now())}
        </span>
      </div>

      <div className="mx-auto flex w-full max-w-[520px] flex-1 flex-col items-center justify-center gap-6 px-4 py-8 min-w-0">
        <div className="relative flex items-center justify-center w-[210px] h-[210px] sm:w-[260px] sm:h-[260px]">
          {!reduceMotion && (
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
                "font-mono tabular-nums font-semibold tracking-[-0.03em] text-[34px] sm:text-[48px] leading-none",
                paused && "opacity-60"
              )}
              style={{ color: isOvertime ? "var(--warn)" : "var(--text)" }}
            >
              {timeString}
            </div>
            <div className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--mut)]">
              {paused ? "Paused" : isOvertime ? "Overtime" : remainingMs !== null ? "Remaining" : "Flowing"}
            </div>
          </div>
        </div>

        <div className="w-full text-center">
          <div className="sf-serif text-[24px] leading-tight text-[var(--text)] truncate">
            {live.mode === "break" ? "Break — stretch & hydrate" : task?.title ?? "Open Flow Session"}
          </div>
          {(proj || (task && activeStepIdx > 0)) && (
            <div className="mt-1.5 flex items-center justify-center gap-2 font-mono text-[12px] text-[var(--mut)]">
              {proj && <span>{proj.name}</span>}
              {task && activeStepIdx > 0 && (
                <span className="rounded-[6px] border border-[var(--line)] bg-[var(--panel)] px-2 py-0.5 text-[11px] text-[var(--accent)]">
                  Step {activeStepIdx} of {task.subtasks.length}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <ActionButton variant="primary" size="lg" onClick={paused ? onResume : onPause}>
            {paused ? <Play size={15} /> : <Pause size={15} />}
            {paused ? "Resume" : "Pause"}
          </ActionButton>
          {plannedMs !== null && (
            <ActionButton variant="secondary" size="lg" onClick={() => onExtend(5)}>
              <Plus size={14} /> 5m
            </ActionButton>
          )}
          <ActionButton
            variant="danger"
            size="lg"
            onClick={() => onFinalize(isOvertime ? "done" : "stopped")}
          >
            <Square size={13} /> Stop & Log
          </ActionButton>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-1 rounded-[12px] bg-[var(--panel)] border border-[var(--line)] p-1.5">
          <span className="px-2 text-[11.5px] text-[var(--mut)] flex items-center gap-1.5">
            <Headphones size={13} /> Sound
          </span>
          {SOUNDSCAPE_PILLS.map((s) => {
            const active = soundscape === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onPickSoundscape(s.id)}
                className={cn(
                  "rounded-[8px] px-3 py-1.5 text-[12px] font-medium cursor-pointer transition-colors min-h-[34px]",
                  active
                    ? "bg-[var(--panel2)] text-[var(--text)] border border-[var(--line)]"
                    : "text-[var(--mut)] hover:text-[var(--text)]"
                )}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        {task && task.subtasks.length > 0 && (
          <Surface padding="sm" className="w-full">
            <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-[var(--mut)]">
              <span>
                Steps {task.subtasks.filter((st) => st.done).length}/{task.subtasks.length}
              </span>
              <span>Space Pause · Shift+S Stop</span>
            </div>
            <div className="flex max-h-36 flex-col gap-1 overflow-y-auto">
              {task.subtasks.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onToggleSubtask(task.id, st.id)}
                  className="flex items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[12.5px] hover:bg-[var(--panel2)] cursor-pointer"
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
          </Surface>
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
