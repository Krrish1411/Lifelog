import { useState } from "react";
import { useContainerWidth } from "../../hooks/useContainerWidth";

export interface SparklinePoint {
  label: string;
  pct: number;
}

/**
 * Responsive 14-day adherence sparkline rendered purely via crisp SVG.
 * Zero vendor charting libraries, dynamic viewBox via ResizeObserver.
 */
export function AdherenceSparklineSvg({
  data,
  height = 84,
}: {
  data: SparklinePoint[];
  height?: number;
}) {
  const { ref, width } = useContainerWidth(220);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const safeData = data.length > 0 ? data : [{ label: "Today", pct: 0 }];
  const padX = 12;
  const padTop = 14;
  const padBot = 20;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padTop - padBot);

  const points = safeData.map((d, i) => {
    const x = safeData.length === 1 ? padX + innerW / 2 : padX + (i / (safeData.length - 1)) * innerW;
    const clamped = Math.max(0, Math.min(100, d.pct));
    const y = padTop + innerH * (1 - clamped / 100);
    return { x, y, ...d, pct: clamped };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath =
    points.length > 0
      ? `${linePath} L${points[points.length - 1].x.toFixed(1)},${(padTop + innerH).toFixed(1)} L${points[0].x.toFixed(1)},${(padTop + innerH).toFixed(1)} Z`
      : "";

  const active = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];
  const labelEvery = width < 280 ? 4 : 3;

  return (
    <div ref={ref} className="w-full min-w-0">
      <div className="mb-1 flex items-center justify-between text-[11px] font-mono tabular-nums">
        <span className="text-[var(--mut)]">{active?.label ?? "—"}</span>
        <span className="font-semibold text-[var(--ok)]">{Math.round(active?.pct ?? 0)}%</span>
      </div>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full overflow-visible"
        role="img"
        aria-label="Habit adherence sparkline"
      >
        <defs>
          <linearGradient id="ll-adherence-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--ok)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--ok)" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        <line
          x1={padX}
          y1={padTop + innerH}
          x2={padX + innerW}
          y2={padTop + innerH}
          stroke="var(--line)"
          strokeWidth="1"
        />
        <line
          x1={padX}
          y1={padTop + innerH / 2}
          x2={padX + innerW}
          y2={padTop + innerH / 2}
          stroke="var(--line)"
          strokeWidth="1"
          strokeDasharray="3 3"
          opacity="0.55"
        />

        {areaPath && <path d={areaPath} fill="url(#ll-adherence-fill)" />}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--ok)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {points.map((p, i) => {
          const isHot = hoverIdx === i;
          return (
            <g key={`${p.label}-${i}`}>
              <circle
                cx={p.x}
                cy={p.y}
                r={isHot ? 4 : i === points.length - 1 ? 3 : 2}
                fill={isHot || i === points.length - 1 ? "var(--ok)" : "var(--surface-solid)"}
                stroke="var(--ok)"
                strokeWidth="1.5"
              />
              <rect
                x={p.x - innerW / Math.max(2, points.length * 2)}
                y={0}
                width={innerW / Math.max(1, points.length)}
                height={height}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
              {(i === points.length - 1 || (i % labelEvery === 0 && i < points.length - 2)) && (
                <text
                  x={p.x}
                  y={height - 4}
                  textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
                  fill="var(--mut)"
                  fontSize="9.5"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Compact 44x44 radial milestone arc for individual habit streaks.
 */
export function StreakMilestoneArcSvg({
  current,
  color = "var(--ok)",
}: {
  current: number;
  color?: string;
}) {
  const milestones = [7, 14, 30, 60, 90, 180, 365];
  const target = milestones.find((m) => current < m) ?? 365;
  const pct = current <= 0 ? 0 : Math.min(1, current / target);
  const r = 17;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - pct);

  return (
    <div
      className="relative flex h-[44px] w-[44px] shrink-0 items-center justify-center"
      title={`${current}d streak · next milestone ${target}d`}
    >
      <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="var(--line)" strokeWidth="3.5" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={current > 0 ? color : "var(--mut)"}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.35s ease" }}
        />
      </svg>
      <span
        className="absolute font-mono text-[10.5px] font-bold tabular-nums leading-none"
        style={{ color: current > 0 ? "var(--text)" : "var(--mut)" }}
      >
        {current}d
      </span>
    </div>
  );
}

export interface ComboDatum {
  label: string;
  planned: number;
  actual: number;
}

/**
 * Focus vs Planned weekly combo chart (rounded bars + actual line overlay).
 */
export function FocusVsPlannedComboSvg({
  data,
  height = 190,
}: {
  data: ComboDatum[];
  height?: number;
}) {
  const { ref, width } = useContainerWidth(260);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const safeData = data.length > 0 ? data : [{ label: "—", planned: 0, actual: 0 }];
  const padL = 34;
  const padR = 14;
  const padT = 18;
  const padB = 26;
  const innerW = Math.max(1, width - padL - padR);
  const innerH = Math.max(1, height - padT - padB);
  const maxVal = Math.max(60, ...safeData.flatMap((d) => [d.planned, d.actual]));
  const step = innerW / Math.max(1, safeData.length);
  const barW = Math.max(8, Math.min(26, step * 0.44));

  const actualPoints = safeData.map((d, i) => ({
    x: padL + step * i + step / 2,
    y: padT + innerH * (1 - Math.max(0, d.actual) / maxVal),
  }));
  const linePath = actualPoints.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const labelEvery = width < 380 ? 2 : 1;

  return (
    <div ref={ref} className="w-full min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
        <div className="flex items-center gap-3 text-[var(--mut)]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-[2px] bg-[var(--line)]" /> Planned
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[var(--accent)]" /> Actual Focus
          </span>
        </div>
        {hoverIdx !== null && safeData[hoverIdx] ? (
          <span className="text-[var(--text)]">
            {safeData[hoverIdx].label}: {Math.round(safeData[hoverIdx].actual)}m / {Math.round(safeData[hoverIdx].planned)}m
          </span>
        ) : (
          <span className="text-[var(--mut)]">Hover bars for totals</span>
        )}
      </div>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full"
        role="img"
        aria-label="Planned versus actual focus minutes"
      >
        {[0, 0.5, 1].map((t) => {
          const y = padT + innerH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={padL + innerW}
                y2={y}
                stroke="var(--line)"
                strokeWidth="1"
                strokeDasharray={t === 0 ? undefined : "3 3"}
                opacity={t === 0 ? 1 : 0.5}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="var(--mut)"
                fontSize="9.5"
                fontFamily="var(--font-mono, monospace)"
              >
                {Math.round(maxVal * t)}m
              </text>
            </g>
          );
        })}

        {safeData.map((d, i) => {
          const cx = padL + step * i + step / 2;
          const barH = d.planned > 0 ? Math.max(2, (d.planned / maxVal) * innerH) : 0;
          const y = padT + innerH - barH;
          return (
            <g
              key={`${d.label}-${i}`}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              <rect
                x={cx - step / 2}
                y={padT}
                width={step}
                height={innerH + padB}
                fill={hoverIdx === i ? "var(--accent-soft)" : "transparent"}
                opacity={hoverIdx === i ? 0.35 : 0}
              />
              {barH > 0 && (
                <rect
                  x={cx - barW / 2}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={4}
                  fill="var(--line)"
                  opacity={hoverIdx === i ? 0.95 : 0.72}
                />
              )}
              {i % labelEvery === 0 && (
                <text
                  x={cx}
                  y={height - 7}
                  textAnchor="middle"
                  fill="var(--mut)"
                  fontSize="9.5"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {d.label}
                </text>
              )}
            </g>
          );
        })}

        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {actualPoints.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={hoverIdx === i ? 4.5 : 3}
            fill="var(--accent)"
            stroke="var(--surface-solid)"
            strokeWidth="1.5"
          />
        ))}
      </svg>
    </div>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

/**
 * Clean executive SVG donut chart for Body / Mind / Life or Project distribution.
 */
export function PillarDonutSvg({
  slices,
  centerValue,
  centerLabel,
}: {
  slices: DonutSlice[];
  centerValue: string;
  centerLabel: string;
}) {
  const total = slices.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const r = 46;
  const c = 2 * Math.PI * r;
  let running = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 w-full min-w-0">
      <div className="relative flex h-[126px] w-[126px] shrink-0 items-center justify-center">
        <svg width="126" height="126" viewBox="0 0 126 126" className="-rotate-90" role="img" aria-label="Pillar breakdown donut">
          <circle cx="63" cy="63" r={r} fill="none" stroke="var(--panel2)" strokeWidth="14" />
          {total > 0 &&
            slices
              .filter((s) => s.value > 0)
              .map((s) => {
                const frac = Math.max(0, s.value) / total;
                const dash = frac * c;
                const offset = -running * c;
                running += frac;
                return (
                  <circle
                    key={s.label}
                    cx="63"
                    cy="63"
                    r={r}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="14"
                    strokeDasharray={`${Math.max(1, dash - 2)} ${c}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                  />
                );
              })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-mono text-[18px] font-bold tabular-nums leading-none text-[var(--text)]">
            {centerValue}
          </span>
          <span className="mt-1 text-[10px] font-mono uppercase tracking-wider text-[var(--mut)]">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 w-full min-w-0">
        {slices.map((s) => {
          const pct = total > 0 ? Math.round((Math.max(0, s.value) / total) * 100) : 0;
          return (
            <div key={s.label} className="flex items-center justify-between gap-2 text-[12px] min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: s.color }} />
                <span className="truncate font-medium text-[var(--text)]">{s.label}</span>
              </div>
              <span className="font-mono text-[11.5px] tabular-nums text-[var(--mut)] shrink-0">
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface MoodFocusPoint {
  date: string;
  energy: number;
  focusMin: number;
}

/**
 * Responsive scatter + average bar SVG linking daily energy (1..5) with focus minutes.
 */
export function MoodFocusCorrelationSvg({
  points,
  height = 180,
}: {
  points: MoodFocusPoint[];
  height?: number;
}) {
  const { ref, width } = useContainerWidth(260);
  const padL = 34;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const innerW = Math.max(1, width - padL - padR);
  const innerH = Math.max(1, height - padT - padB);
  const maxFocus = Math.max(60, ...points.map((p) => p.focusMin));

  const xForEnergy = (energy: number) => padL + ((Math.max(1, Math.min(5, energy)) - 0.5) / 5) * innerW;
  const yForFocus = (min: number) => padT + innerH * (1 - Math.max(0, min) / maxFocus);

  const avgByLevel = [1, 2, 3, 4, 5].map((lv) => {
    const bucket = points.filter((p) => Math.round(p.energy) === lv);
    const avg = bucket.length > 0 ? bucket.reduce((s, b) => s + b.focusMin, 0) / bucket.length : 0;
    return { lv, avg, count: bucket.length };
  });

  return (
    <div ref={ref} className="w-full min-w-0">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block w-full"
        role="img"
        aria-label="Energy versus focus minutes correlation"
      >
        {[0, 0.5, 1].map((t) => {
          const y = padT + innerH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={padL + innerW}
                y2={y}
                stroke="var(--line)"
                strokeWidth="1"
                strokeDasharray={t === 0 ? undefined : "3 3"}
                opacity={t === 0 ? 1 : 0.45}
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                fill="var(--mut)"
                fontSize="9.5"
                fontFamily="var(--font-mono, monospace)"
              >
                {Math.round(maxFocus * t)}m
              </text>
            </g>
          );
        })}

        {avgByLevel.map((b) => {
          const cx = xForEnergy(b.lv);
          const barW = Math.max(14, innerW / 9);
          const barH = b.avg > 0 ? Math.max(3, (b.avg / maxFocus) * innerH) : 0;
          return (
            <g key={b.lv}>
              {barH > 0 && (
                <rect
                  x={cx - barW / 2}
                  y={padT + innerH - barH}
                  width={barW}
                  height={barH}
                  rx={5}
                  fill="var(--accent-soft)"
                  stroke="var(--accent)"
                  strokeWidth="1"
                  opacity="0.7"
                />
              )}
              <text
                x={cx}
                y={height - 7}
                textAnchor="middle"
                fill="var(--mut)"
                fontSize="10"
                fontFamily="var(--font-mono, monospace)"
              >
                E{b.lv}
              </text>
            </g>
          );
        })}

        {points.map((p, idx) => (
          <circle
            key={`${p.date}-${idx}`}
            cx={xForEnergy(p.energy) + (((idx % 5) - 2) * 3)}
            cy={yForFocus(p.focusMin)}
            r="3.5"
            fill="var(--ok)"
            stroke="var(--surface-solid)"
            strokeWidth="1.2"
          >
            <title>{`${p.date}: Energy ${p.energy}/5 · ${Math.round(p.focusMin)}m focus`}</title>
          </circle>
        ))}
      </svg>
    </div>
  );
}
