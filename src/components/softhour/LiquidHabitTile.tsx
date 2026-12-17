import { useEffect, useState, type CSSProperties } from "react";
import { Check } from "lucide-react";
import type { Habit } from "../../types";
import { isHabitScheduledOnDay, streakStats, todayIso } from "../../utils/core";
import { cn } from "../ui";

interface LiquidHabitTileProps {
  habit: Habit;
  dayIso?: string;
  onToggle: (habit: Habit) => void;
}

export function LiquidHabitTile({
  habit,
  dayIso = todayIso(),
  onToggle,
}: LiquidHabitTileProps) {
  const [splashKey, setSplashKey] = useState(0);
  const doneToday = habit.completions.includes(dayIso);
  const scheduled = isHabitScheduledOnDay(habit, dayIso);
  const target = Math.max(1, habit.targetCount ?? 1);
  const todayCount = habit.dailyCounts?.[dayIso] ?? (doneToday ? target : 0);
  const fillPct =
    target > 1
      ? Math.min(100, Math.round((todayCount / target) * 100))
      : doneToday
      ? 100
      : 0;

  const stats = streakStats(habit.completions, habit);
  const tileColor = habit.color || "var(--ok)";

  useEffect(() => {
    if (splashKey === 0) return;
    const t = window.setTimeout(() => setSplashKey(0), 1350);
    return () => clearTimeout(t);
  }, [splashKey]);

  const handleClick = () => {
    if (!doneToday || target > 1) {
      setSplashKey((k) => k + 1);
    }
    onToggle(habit);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={doneToday}
      data-testid={`liquid-habit-${habit.id}`}
      style={{ ["--c" as string]: tileColor } as CSSProperties}
      className={cn(
        "habit-tile group relative flex flex-col justify-between rounded-[12px] bg-[var(--panel2)] p-3.5 text-left min-h-[96px] w-full cursor-pointer select-none",
        doneToday && "ring-1 ring-[var(--c)]"
      )}
    >
      {/* Rising Liquid Fill Layer */}
      <div
        aria-hidden="true"
        className="habit-fill pointer-events-none absolute inset-x-0 bottom-0"
        style={{ height: `${fillPct}%` }}
      >
        {fillPct > 0 && fillPct < 100 && (
          <svg
            viewBox="0 0 240 10"
            preserveAspectRatio="none"
            className="habit-wave"
          >
            <path d="M0,5 Q30,0 60,5 T120,5 T180,5 T240,5 L240,10 L0,10 Z" />
          </svg>
        )}
      </div>

      {/* Transient Ripple + XP */}
      {splashKey > 0 && (
        <>
          <span
            key={`sp-${splashKey}`}
            aria-hidden="true"
            className="habit-splash pointer-events-none absolute inset-0 m-auto h-28 w-28 rounded-full"
          />
          <span
            key={`xp-${splashKey}`}
            aria-hidden="true"
            className="habit-xp pointer-events-none absolute right-3 top-2 font-mono text-[11px] font-bold"
          >
            +10 XP
          </span>
        </>
      )}

      {/* Foreground Content */}
      <div className="relative z-10 flex items-start justify-between gap-2 w-full">
        <span className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--line)] bg-[var(--surface-solid)] text-[15px] shrink-0">
          {doneToday ? (
            <svg viewBox="0 0 24 24" className="tree-sway h-4 w-4" aria-hidden="true">
              <path
                d="M12 20V9M12 13c0-3.5 3-5.5 6-5.5 0 3.5-2.5 5.5-6 5.5zM12 11c0-3-2.5-5-5.5-5 0 3 2 5 5.5 5z"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          ) : (
            <span>{habit.emoji}</span>
          )}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-[6px] border px-1.5 py-0.5 font-mono tabular-nums text-[10.5px] font-semibold",
            doneToday
              ? "border-[var(--c)] bg-[var(--surface-solid)] text-[var(--text)]"
              : "border-[var(--line)] bg-[var(--panel)] text-[var(--mut)]"
          )}
        >
          {doneToday && <Check size={10} strokeWidth={2.5} />}
          <span>{stats.current}d</span>
        </span>
      </div>

      <div className="relative z-10 mt-2.5 w-full min-w-0">
        <div className="truncate text-[13.5px] font-semibold text-[var(--text)]">
          {habit.name}
        </div>
        <div className="mt-0.5 font-mono tabular-nums text-[11px] text-[var(--mut)]">
          {target > 1
            ? `${todayCount}/${target} today`
            : doneToday
            ? "Done today"
            : scheduled
            ? "Tap to log"
            : "Rest day (+bonus)"}
        </div>
      </div>
    </button>
  );
}
