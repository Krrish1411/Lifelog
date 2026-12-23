import type { EstimateBucketRow } from '../../core/analytics/analyticsEngine';
import { useContainerWidth } from './useContainerWidth';

interface SvgEstimateComparisonChartProps {
  rows: EstimateBucketRow[];
  emptyLabel?: string;
}

export function SvgEstimateComparisonChart({
  rows,
  emptyLabel = 'Log focus sessions on estimated tasks to compare Estimated vs Actual.',
}: SvgEstimateComparisonChartProps) {
  const { ref, width } = useContainerWidth(260);
  const filtered = rows.filter((r) => r.estimatedMin > 0 || r.actualMin > 0).slice(0, 8);

  if (filtered.length === 0) {
    return (
      <div ref={ref} className="py-6 text-center text-xs text-[var(--ink-muted)]">
        {emptyLabel}
      </div>
    );
  }

  const labelW = width < 420 ? 96 : 140;
  const barAreaW = Math.max(80, width - labelW - 56);
  const maxVal = Math.max(15, ...filtered.map((r) => Math.max(r.estimatedMin, r.actualMin)));
  const rowH = 38;
  const svgH = filtered.length * rowH + 8;

  return (
    <div ref={ref} className="w-full space-y-2">
      <svg width={width} height={svgH} viewBox={`0 0 ${width} ${svgH}`} role="img" aria-label="Estimated vs Actual minutes chart" className="block">
        {filtered.map((row, idx) => {
          const y = idx * rowH + 6;
          const estW = row.estimatedMin > 0 ? Math.max(2, (row.estimatedMin / maxVal) * barAreaW) : 0;
          const actW = row.actualMin > 0 ? Math.max(2, (row.actualMin / maxVal) * barAreaW) : 0;
          const shortLabel = row.label.length > (width < 420 ? 14 : 22) ? `${row.label.slice(0, width < 420 ? 13 : 21)}…` : row.label;

          return (
            <g key={row.key}>
              <text x={labelW - 8} y={y + 16} textAnchor="end" fontSize="11" fill="var(--ink-secondary)">
                {shortLabel}
              </text>
              {estW > 0 && (
                <rect x={labelW} y={y + 3} width={estW} height={9} rx="3" fill="var(--ink-muted)" fillOpacity="0.4">
                  <title>{`${row.label} estimated: ${row.estimatedMin}m`}</title>
                </rect>
              )}
              {actW > 0 && (
                <rect x={labelW} y={y + 15} width={actW} height={9} rx="3" fill="var(--accent)">
                  <title>{`${row.label} actual: ${row.actualMin}m`}</title>
                </rect>
              )}
              <text x={labelW + Math.max(estW, actW) + 6} y={y + 19} fontSize="10" fill="var(--ink-muted)" className="tabular-nums">
                {row.actualMin}m
              </text>
            </g>
          );
        })}
      </svg>

      <div className="flex items-center gap-4 text-[11px] text-[var(--ink-muted)]">
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2 rounded-sm bg-[var(--ink-muted)]/40" />Estimated</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2 rounded-sm bg-[var(--accent)]" />Actual Focus</span>
      </div>
    </div>
  );
}
