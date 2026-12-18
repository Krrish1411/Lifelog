import { useState } from "react";
import { Clock } from "lucide-react";
import type { Project, Session, Task } from "../../types";
import { LIFE_LOG_CATEGORIES } from "../../types";
import { fmtDur, sessionMinutes } from "../../utils/core";
import { Surface } from "../../ui/primitives";
import { SessionTimelineBranch } from "../SessionTimelineBranch";
import { cn } from "../ui";
export { GlowingAreaChart, HabitHeatmap28 } from "../charts/LuminousCharts";

export function DeltaChip({
  label,
  value,
  prev,
  fmt,
}: {
  label: string;
  value: number;
  prev: number;
  fmt: (n: number) => string;
}) {
  const pct = prev > 0 ? Math.round(((value - prev) / prev) * 100) : value > 0 ? 100 : 0;
  const flat = value === prev;
  const up = pct >= 0;
  return (
    <span
      className="rounded-[8px] border px-2 py-0.5 text-[11px] font-mono tabular-nums"
      style={{
        borderColor: "var(--line)",
        background: "var(--bg)",
        color: flat ? "var(--mut)" : up ? "var(--ok)" : "var(--danger)",
      }}
      title={`Last week: ${fmt(prev)}`}
    >
      {label} {fmt(value)} ({flat ? "0%" : `${up ? "+" : "-"}${Math.abs(pct)}%`})
    </span>
  );
}

export function TimeOfDayChart({
  hourBuckets,
  peakHour,
  maxHour,
}: {
  hourBuckets: number[];
  peakHour: number;
  maxHour: number;
}) {
  const [hoveredH, setHoveredH] = useState<number | null>(null);
  const hasData = hourBuckets.some((v) => v > 0);
  const activeHours = hourBuckets.filter((v) => v > 0).length;

  const fmtH12 = (h: number) => {
    const ampm = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12} ${ampm}`;
  };

  if (!hasData) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <Clock size={26} strokeWidth={1.75} className="text-[var(--mut)] mb-2" />
        <div className="text-[13px] font-semibold text-[var(--text)]">
          No focus activity in this time range
        </div>
        <div className="text-[12px] text-[var(--mut)] mt-0.5 max-w-sm">
          Sessions appear across the 24-hour day to highlight your natural peak focus hours.
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 w-full select-none">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
        <div className="flex items-center gap-2">
          <span className="rounded-[8px] border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
            {hoveredH !== null
              ? `${String(hoveredH).padStart(2, "0")}:00 (${fmtH12(hoveredH)}): ${fmtDur(hourBuckets[hoveredH])}`
              : `Peak: ${fmtH12(peakHour)} (${fmtDur(hourBuckets[peakHour])})`}
          </span>
          <span className="text-[11px] text-[var(--mut)]">{activeHours}/24 hours active</span>
        </div>
      </div>

      <div className="relative flex h-[100px] w-full items-end gap-[2px] sm:gap-1.5 border-b border-[var(--line)] pb-1 pt-4">
        {hourBuckets.map((v, h) => {
          const isPeak = h === peakHour && v > 0;
          const isHovered = hoveredH === h;
          const heightPct = v > 0 ? Math.max(8, Math.round((v / maxHour) * 100)) : 3;

          return (
            <button
              key={h}
              type="button"
              onMouseEnter={() => setHoveredH(h)}
              onMouseLeave={() => setHoveredH(null)}
              onClick={() => setHoveredH(h === hoveredH ? null : h)}
              aria-label={`${String(h).padStart(2, "0")}:00, ${fmtDur(v)} focused`}
              className="relative flex h-full flex-1 items-end justify-center cursor-pointer bg-transparent border-0 p-0"
              title={`${String(h).padStart(2, "0")}:00 — ${fmtDur(v)}`}
            >
              <div
                className="w-full rounded-t-[3px] transition-colors"
                style={{
                  height: `${heightPct}%`,
                  background:
                    v > 0
                      ? isPeak
                        ? "var(--accent)"
                        : isHovered
                        ? "var(--text)"
                        : "var(--info)"
                      : "var(--panel2)",
                  opacity: v > 0 ? (isHovered || isPeak ? 1 : 0.72) : 0.5,
                }}
              />
            </button>
          );
        })}
      </div>

      <div className="flex w-full items-start gap-[2px] sm:gap-1.5 font-mono tabular-nums text-[9.5px] text-[var(--mut)]">
        {hourBuckets.map((_, h) => {
          const showLabel =
            h === 0 || h === 4 || h === 8 || h === 12 || h === 16 || h === 20 || h === 23;
          const labelText =
            h === 0 ? "12a" : h === 12 ? "12p" : `${h % 12 || 12}${h >= 12 ? "p" : "a"}`;
          return (
            <div
              key={h}
              className={cn(
                "flex-1 text-center truncate",
                hoveredH === h && "text-[var(--accent)] font-semibold"
              )}
            >
              {showLabel ? labelText : ""}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LifeBalanceCard({
  totalMin,
  lifeMin,
  workPct,
  lifePct,
  lifeCategoryBreakdown,
}: {
  totalMin: number;
  lifeMin: number;
  workPct: number;
  lifePct: number;
  lifeCategoryBreakdown: { label: string; emoji: string; min: number }[];
}) {
  return (
    <Surface className="w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--line)]">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)]">
            Life balance · Work vs Routine
          </h2>
          <p className="text-[12px] text-[var(--mut)]">
            Deep work sessions compared with routine &amp; lifestyle blocks ({LIFE_LOG_CATEGORIES.length} tracked pillars)
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap font-mono tabular-nums text-[11.5px]">
          <span className="rounded-[8px] border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)]">
            Work {fmtDur(totalMin)} ({workPct}%)
          </span>
          <span className="rounded-[8px] border border-[var(--line)] bg-[var(--panel2)] px-2.5 py-0.5 font-semibold text-[var(--info)]">
            Life {fmtDur(lifeMin)} ({lifePct}%)
          </span>
        </div>
      </div>

      <div className="mt-3.5 space-y-2">
        <div className="h-2.5 w-full rounded-[6px] overflow-hidden flex bg-[var(--panel2)] border border-[var(--line)]">
          <div
            className="h-full bg-[var(--accent)] transition-all"
            style={{ width: `${workPct}%` }}
            title={`Work: ${workPct}% (${fmtDur(totalMin)})`}
          />
          <div
            className="h-full bg-[var(--info)] transition-all"
            style={{ width: `${lifePct}%` }}
            title={`Life Log: ${lifePct}% (${fmtDur(lifeMin)})`}
          />
        </div>
        {lifeCategoryBreakdown.length > 0 && (
          <div className="pt-2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {lifeCategoryBreakdown.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between p-2.5 rounded-[10px] border border-[var(--line)] bg-[var(--bg)]"
              >
                <span className="text-[12px] font-medium truncate text-[var(--text)]">
                  {item.label}
                </span>
                <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--text)] shrink-0 pl-2">
                  {fmtDur(item.min)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Surface>
  );
}

export function PauseAuditPanel({
  workSessions,
  tasks,
  projects,
  pauseStats,
}: {
  workSessions: Session[];
  tasks: Task[];
  projects: Project[];
  pauseStats: {
    avgPauseSec: number;
    focusIntegrityPct: number;
    shortestPauseSec: number;
    zeroPauseSessions: number;
  };
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
        <div className="p-3 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
          <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[var(--mut)]">
            Avg pause
          </span>
          <span className="text-[15px] font-semibold text-[var(--accent)]">
            {pauseStats.avgPauseSec >= 60
              ? `${Math.floor(pauseStats.avgPauseSec / 60)}m ${pauseStats.avgPauseSec % 60}s`
              : `${pauseStats.avgPauseSec}s`}
          </span>
        </div>
        <div className="p-3 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
          <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[var(--mut)]">
            Focus integrity
          </span>
          <span className="text-[15px] font-semibold text-[var(--ok)]">
            {pauseStats.focusIntegrityPct}%
          </span>
        </div>
        <div className="p-3 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
          <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[var(--mut)]">
            Shortest pause
          </span>
          <span className="text-[15px] font-semibold text-[var(--text)]">
            {pauseStats.shortestPauseSec >= 60
              ? `${Math.floor(pauseStats.shortestPauseSec / 60)}m ${pauseStats.shortestPauseSec % 60}s`
              : `${pauseStats.shortestPauseSec}s`}
          </span>
        </div>
        <div className="p-3 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] flex flex-col gap-1">
          <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-[var(--mut)]">
            Zero-pause runs
          </span>
          <span className="text-[15px] font-semibold text-[var(--ok)]">
            {pauseStats.zeroPauseSessions}/{workSessions.length}
          </span>
        </div>
      </div>

      {workSessions.length === 0 ? (
        <div className="py-6 text-center text-[12.5px] text-[var(--mut)]">
          No focus sessions logged in this range.
        </div>
      ) : (
        <div className="flex flex-col gap-2 max-h-[360px] overflow-y-auto pr-1">
          {[...workSessions].reverse().map((s) => {
            const t = tasks.find((x) => x.id === s.taskId);
            const p = t ? projects.find((pr) => pr.id === t.projectId) : null;
            return (
              <div
                key={s.id}
                className="flex flex-col gap-1.5 rounded-[10px] border border-[var(--line)] bg-[var(--bg)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ background: p?.color ?? "var(--accent)" }}
                    />
                    <span className="font-semibold text-[12.5px] truncate text-[var(--text)]">
                      {t?.title ?? "Quick Focus (No Task)"}
                    </span>
                    {p && (
                      <span
                        className="rounded-[6px] border border-[var(--line)] px-1.5 py-0.5 text-[10px] shrink-0"
                        style={{ color: p.color }}
                      >
                        {p.name}
                      </span>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-[12px] font-semibold text-[var(--accent)] shrink-0">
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
      )}
    </div>
  );
}
