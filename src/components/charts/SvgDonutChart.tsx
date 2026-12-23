import { useId } from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useContainerWidth } from './useContainerWidth';

export interface DonutSlice {
  key: string;
  label: string;
  value: number;
  colorHex: string;
}

interface SvgDonutChartProps {
  slices: DonutSlice[];
  centerLabel?: string;
  centerValue?: string;
  emptyLabel?: string;
}

export function SvgDonutChart({
  slices,
  centerLabel = 'Total',
  centerValue,
  emptyLabel = 'No data in this timeframe yet.',
}: SvgDonutChartProps) {
  const uid = useId().replace(/:/g, '');
  const highContrast = useSettingsStore((s) => s.settings.visualTheme === 'high_contrast');
  const { ref, width } = useContainerWidth(240);

  const valid = slices.filter((s) => s.value > 0);
  const total = valid.reduce((sum, s) => sum + s.value, 0);

  if (total <= 0) {
    return (
      <div ref={ref} className="w-full py-6 text-center text-xs text-[var(--ink-muted)]">
        {emptyLabel}
      </div>
    );
  }

  const size = Math.min(180, Math.max(132, width < 380 ? 136 : 164));
  const stroke = 22;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;

  const segments = valid.reduce<{ slice: DonutSlice; dashLen: number; offset: number; pct: number }[]>((acc, slice) => {
    const prevSum = acc.reduce((s, item) => s + item.dashLen, 0);
    const dashLen = (slice.value / total) * c;
    acc.push({
      slice,
      dashLen,
      offset: -prevSum,
      pct: Math.round((slice.value / total) * 100),
    });
    return acc;
  }, []);

  return (
    <div ref={ref} className="flex flex-col sm:flex-row items-center gap-4 w-full">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${centerLabel} breakdown chart`} className="shrink-0">
        <defs>
          <pattern id={`donut_hatch_${uid}`} width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--canvas)" strokeOpacity="0.45" strokeWidth="2" />
          </pattern>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        {segments.map((seg, idx) => (
          <g key={seg.slice.key}>
            <circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={seg.slice.colorHex}
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(1, seg.dashLen)} ${c}`}
              strokeDashoffset={seg.offset}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            >
              <title>{`${seg.slice.label}: ${seg.slice.value} (${seg.pct}%)`}</title>
            </circle>
            {highContrast && idx % 2 === 1 && (
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={`url(#donut_hatch_${uid})`}
                strokeWidth={stroke}
                strokeDasharray={`${Math.max(1, seg.dashLen)} ${c}`}
                strokeDashoffset={seg.offset}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
                pointerEvents="none"
              />
            )}
          </g>
        ))}
        <text x={size / 2} y={size / 2 - 4} textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--ink-primary)" className="tabular-nums">
          {centerValue ?? total}
        </text>
        <text x={size / 2} y={size / 2 + 12} textAnchor="middle" fontSize="10" fill="var(--ink-muted)">
          {centerLabel}
        </text>
      </svg>

      <ul className="flex-1 w-full space-y-1.5 text-xs min-w-0">
        {segments.map((seg) => (
          <li key={seg.slice.key} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.slice.colorHex }} />
              <span className="truncate text-[var(--ink-secondary)]">{seg.slice.label}</span>
            </span>
            <span className="font-semibold tabular-nums shrink-0">{seg.pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
