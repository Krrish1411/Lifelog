import { useId, useState } from "react";

/**
 * 1. GlowingAreaChart: Smooth cubic Bezier SVG area curve with vertical gradient,
 * luminous stroke, and hover crosshair — zero external chart libraries.
 */
export function GlowingAreaChart({
  data,
  unit = "min",
  height = 176,
}: {
  data: { label: string; value: number }[];
  unit?: string;
  height?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (!data.length) return null;

  const width = 760;
  const padX = 28;
  const padTop = 14;
  const padBottom = 26;
  const peakRaw = Math.max(0, ...data.map((d) => d.value));
  const maxVal = Math.max(1, peakRaw);
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const pts = data.map((d, i) => ({
    x: padX + (data.length === 1 ? innerW / 2 : (i / (data.length - 1)) * innerW),
    y: padTop + innerH - (d.value / maxVal) * innerH,
    ...d,
  }));

  const linePath = pts.reduce((acc, p, i) => {
    if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    const prev = pts[i - 1];
    const cx = ((prev.x + p.x) / 2).toFixed(1);
    return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }, "");

  const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`;
  const active = hoverIdx !== null ? pts[hoverIdx] : null;

  return (
    <div className="w-full select-none" data-testid="glowing-area-chart">
      <div className="mb-2 flex items-center justify-between text-[12px] font-mono tabular-nums text-[var(--mut)]">
        <span>{active ? `${active.label}` : "Trend"}</span>
        <span className="font-semibold text-[var(--accent)]">
          {active ? `${active.value} ${unit}` : `Peak ${peakRaw} ${unit}`}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ maxHeight: `${height}px` }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={`area-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.34" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
          </linearGradient>
          <filter id={`glow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((step) => {
          const gy = padTop + innerH * step;
          return (
            <line
              key={step}
              x1={padX}
              y1={gy}
              x2={width - padX}
              y2={gy}
              stroke="var(--line)"
              strokeOpacity="0.45"
              strokeDasharray={step === 1 ? undefined : "3 4"}
            />
          );
        })}

        <path d={areaPath} fill={`url(#area-${uid})`} />
        <path
          d={linePath}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2.5"
          strokeLinecap="round"
          filter={`url(#glow-${uid})`}
        />

        {active && (
          <line
            x1={active.x}
            y1={padTop}
            x2={active.x}
            y2={padTop + innerH}
            stroke="var(--line)"
            strokeDasharray="3 3"
          />
        )}

        {pts.map((p, i) => (
          <g key={`${p.label}-${i}`} onMouseEnter={() => setHoverIdx(i)} className="cursor-pointer">
            <rect
              x={p.x - innerW / Math.max(2, pts.length * 2)}
              y={padTop}
              width={innerW / Math.max(1, pts.length)}
              height={innerH + padBottom}
              fill="transparent"
            />
            <circle
              cx={p.x}
              cy={p.y}
              r={hoverIdx === i ? 5 : 3.2}
              fill="var(--surface-solid)"
              stroke="var(--accent)"
              strokeWidth="2"
            />
            <text
              x={p.x}
              y={height - 5}
              textAnchor="middle"
              fontSize="11"
              fill="var(--mut)"
              className="font-mono"
            >
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

/**
 * 2. HabitHeatmap28: 28-day geometric habit streak matrix with hover readout.
 */
export function HabitHeatmap28({
  days,
}: {
  days: { iso: string; count: number; max: number }[];
}) {
  const [hovered, setHovered] = useState<{ iso: string; count: number; max: number } | null>(null);

  return (
    <div className="w-full select-none" data-testid="habit-heatmap-28">
      <div className="mb-2 flex items-center justify-between text-[12px] font-mono tabular-nums text-[var(--mut)]">
        <span>28-Day Consistency</span>
        <span className="text-[var(--text)]">
          {hovered ? `${hovered.iso} · ${hovered.count}/${hovered.max}` : "Hover any day"}
        </span>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {days.slice(-28).map((d) => {
          const ratio = d.max > 0 ? Math.min(1, d.count / d.max) : 0;
          const fillPct = Math.round((0.32 + ratio * 0.68) * 100);
          return (
            <button
              key={d.iso}
              type="button"
              onMouseEnter={() => setHovered(d)}
              onFocus={() => setHovered(d)}
              onMouseLeave={() => setHovered(null)}
              aria-label={`${d.iso}: ${d.count} of ${d.max} habits completed`}
              className="aspect-square rounded-[6px] border border-[var(--line)] transition-transform hover:scale-110 cursor-pointer"
              style={{
                background:
                  ratio === 0
                    ? "var(--panel2)"
                    : `color-mix(in srgb, var(--accent) ${fillPct}%, var(--panel2))`,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
