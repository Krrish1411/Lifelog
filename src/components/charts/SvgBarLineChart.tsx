import { useId } from 'react';
import type { DailySeriesPoint } from '../../core/analytics/analyticsEngine';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useContainerWidth } from './useContainerWidth';

interface SvgBarLineChartProps {
  data: DailySeriesPoint[];
  height?: number;
}

/**
 * Custom responsive SVG combo chart: daily Focus & Pause bars + completed-tasks line.
 * Zero external chart library, uniform aspect scaling, zero-bar safe.
 */
export function SvgBarLineChart({ data, height = 220 }: SvgBarLineChartProps) {
  const uid = useId().replace(/:/g, '');
  const highContrast = useSettingsStore((s) => s.settings.visualTheme === 'high_contrast');
  const { ref, width } = useContainerWidth(260);
  const compact = width < 420;

  const padL = compact ? 28 : 38;
  const padR = compact ? 18 : 28;
  const padT = 18;
  const padB = 28;
  const plotW = Math.max(100, width - padL - padR);
  const plotH = Math.max(80, height - padT - padB);

  const maxMin = Math.max(30, ...data.map((d) => d.focusMin + d.pauseMin));
  const maxTasks = Math.max(1, ...data.map((d) => d.completedTasks));
  const slotW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.max(2, Math.min(26, slotW * 0.62));
  const labelEvery = data.length <= 7 ? 1 : compact ? Math.ceil(data.length / 4) : Math.ceil(data.length / 7);

  const linePoints = data
    .map((d, i) => {
      const cx = padL + i * slotW + slotW / 2;
      const cy = padT + plotH - (d.completedTasks / maxTasks) * plotH;
      return `${cx.toFixed(1)},${cy.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div ref={ref} className="w-full space-y-2">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily focus, pause, and completed tasks chart" className="block">
        <defs>
          <pattern id={`hatch_focus_${uid}`} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--accent-ink)" strokeOpacity="0.45" strokeWidth="2" />
          </pattern>
        </defs>

        {[0, 0.5, 1].map((t) => {
          const y = padT + plotH - t * plotH;
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke="var(--border-subtle)" strokeWidth="1" strokeDasharray={t === 0 ? undefined : '3 3'} />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill="var(--ink-muted)" className="tabular-nums">
                {Math.round(maxMin * t)}m
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const x = padL + i * slotW + (slotW - barW) / 2;
          const focusH = d.focusMin > 0 ? Math.max(2, (d.focusMin / maxMin) * plotH) : 0;
          const pauseH = d.pauseMin > 0 ? Math.max(2, (d.pauseMin / maxMin) * plotH) : 0;
          const focusY = padT + plotH - focusH;
          const pauseY = focusY - pauseH;

          return (
            <g key={d.dateKey}>
              {focusH > 0 && (
                <rect x={x} y={focusY} width={barW} height={focusH} rx="2" fill="var(--accent)">
                  <title>{`${d.dateKey}: ${d.focusMin}m focus, ${d.pauseMin}m pause, ${d.completedTasks} tasks`}</title>
                </rect>
              )}
              {highContrast && focusH > 0 && (
                <rect x={x} y={focusY} width={barW} height={focusH} rx="2" fill={`url(#hatch_focus_${uid})`} />
              )}
              {pauseH > 0 && (
                <rect x={x} y={pauseY} width={barW} height={pauseH} rx="2" fill="var(--status-warning)" fillOpacity="0.85">
                  <title>{`${d.dateKey}: ${d.pauseMin}m unplanned pause`}</title>
                </rect>
              )}
              {i % labelEvery === 0 && (
                <text x={padL + i * slotW + slotW / 2} y={height - 8} textAnchor="middle" fontSize="10" fill="var(--ink-muted)" className="tabular-nums">
                  {d.dateKey.slice(5)}
                </text>
              )}
            </g>
          );
        })}

        {data.length > 1 && (
          <polyline fill="none" stroke="var(--status-success)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={linePoints} />
        )}
        {data.map((d, i) => {
          if (d.completedTasks <= 0 && data.length > 14) return null;
          const cx = padL + i * slotW + slotW / 2;
          const cy = padT + plotH - (d.completedTasks / maxTasks) * plotH;
          return (
            <circle key={`dot_${d.dateKey}`} cx={cx} cy={cy} r={compact ? 2.5 : 3.2} fill="var(--status-success)" stroke="var(--surface-1)" strokeWidth="1.2">
              <title>{`${d.dateKey}: ${d.completedTasks} tasks completed`}</title>
            </circle>
          );
        })}
      </svg>

      <div className="flex items-center gap-4 flex-wrap text-[11px] text-[var(--ink-muted)]">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[var(--accent)]" />Net Focus</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[var(--status-warning)]" />Unplanned Pause</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[var(--status-success)]" />Tasks Done</span>
      </div>
    </div>
  );
}
