import { useMemo } from "react";
import { RollingNumber } from "../../ui/MotionPrimitives";

export function CircadianBudgetBar({
  focusMin,
  scheduledMin,
  habitsDone,
  habitsTotal,
}: {
  focusMin: number;
  scheduledMin: number;
  habitsDone: number;
  habitsTotal: number;
}) {
  const segments = useMemo(() => {
    const awakeMin = 16 * 60; // 16h awake budget
    const focusPct = Math.min(55, (focusMin / awakeMin) * 100);
    const schedPct = Math.min(45, (Math.max(0, scheduledMin - focusMin) / awakeMin) * 100);
    const habitPct = habitsTotal > 0 ? Math.min(20, (habitsDone / habitsTotal) * 15) : 0;
    const freePct = Math.max(0, 100 - focusPct - schedPct - habitPct);
    return { focusPct, schedPct, habitPct, freePct };
  }, [focusMin, scheduledMin, habitsDone, habitsTotal]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="font-semibold text-[var(--text)]">16h Awake Energy Budget</span>
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11.5px] tabular-nums text-[var(--mut)]">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
            Focus <strong className="text-[var(--text)]"><RollingNumber value={`${focusMin}m`} /></strong>
          </span>
          {scheduledMin > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--ring-mind)] opacity-75" />
              Planned <strong className="text-[var(--text)]"><RollingNumber value={`${scheduledMin}m`} /></strong>
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--ring-life)]" />
            Habits <strong className="text-[var(--text)]"><RollingNumber value={`${habitsDone}/${habitsTotal}`} /></strong>
          </span>
        </div>
      </div>

      <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--panel2)] border border-[var(--line)]">
        <div
          style={{ width: `${segments.focusPct}%`, background: "var(--accent)" }}
          className="h-full transition-[width] duration-500 ease-out"
          title={`Focused: ${focusMin} min`}
        />
        <div
          style={{ width: `${segments.schedPct}%`, background: "var(--ring-mind)" }}
          className="h-full opacity-65 transition-[width] duration-500 ease-out"
          title={`Scheduled: ${scheduledMin} min`}
        />
        <div
          style={{ width: `${segments.habitPct}%`, background: "var(--ring-life)" }}
          className="h-full transition-[width] duration-500 ease-out"
          title={`Habits: ${habitsDone}/${habitsTotal}`}
        />
      </div>
    </div>
  );
}
