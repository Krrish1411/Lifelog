import { useState } from 'react';
import { useContainerWidth } from './useContainerWidth';

interface SvgProductivityHeatmapProps {
  matrix: number[][]; // 7 x 24
  maxScore: number;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function SvgProductivityHeatmap({ matrix, maxScore }: SvgProductivityHeatmapProps) {
  const { ref, width } = useContainerWidth(260);
  const [hovered, setHovered] = useState<{ day: number; hour: number; score: number } | null>(null);

  const labelW = 30;
  const gap = 2;
  const cellW = Math.max(8, Math.floor((width - labelW - gap * 23) / 24));
  const cellH = Math.max(12, Math.min(20, cellW + 2));
  const svgW = labelW + 24 * cellW + 23 * gap;
  const svgH = 20 + 7 * cellH + 6 * gap;

  const hourLabelStep = width < 420 ? 6 : 3;

  return (
    <div ref={ref} className="w-full space-y-2 overflow-x-auto">
      <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} role="img" aria-label="7-day by 24-hour productivity heatmap" className="block">
        {Array.from({ length: 24 }, (_, h) =>
          h % hourLabelStep === 0 ? (
            <text key={`h_${h}`} x={labelW + h * (cellW + gap) + cellW / 2} y={12} textAnchor="middle" fontSize="9" fill="var(--ink-muted)" className="tabular-nums">
              {String(h).padStart(2, '0')}
            </text>
          ) : null,
        )}

        {DAY_LABELS.map((dayName, d) => (
          <g key={dayName}>
            <text x={labelW - 4} y={20 + d * (cellH + gap) + cellH / 2 + 3} textAnchor="end" fontSize="9" fill="var(--ink-muted)">
              {dayName}
            </text>
            {Array.from({ length: 24 }, (_, h) => {
              const score = matrix[d]?.[h] ?? 0;
              const ratio = maxScore > 0 ? score / maxScore : 0;
              const opacity = score <= 0 ? 0.08 : 0.22 + ratio * 0.78;
              return (
                <rect
                  key={`${d}_${h}`}
                  x={labelW + h * (cellW + gap)}
                  y={20 + d * (cellH + gap)}
                  width={cellW}
                  height={cellH}
                  rx="3"
                  fill="var(--accent)"
                  fillOpacity={opacity}
                  onMouseEnter={() => setHovered({ day: d, hour: h, score })}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => setHovered({ day: d, hour: h, score })}
                  className="cursor-pointer"
                >
                  <title>{`${dayName} ${String(h).padStart(2, '0')}:00 — score ${score.toFixed(1)}`}</title>
                </rect>
              );
            })}
          </g>
        ))}
      </svg>

      <p className="text-[11px] text-[var(--ink-muted)] tabular-nums min-h-[16px]">
        {hovered
          ? `${DAY_LABELS[hovered.day]} ${String(hovered.hour).padStart(2, '0')}:00–${String((hovered.hour + 1) % 24).padStart(2, '0')}:00 • focus score ${hovered.score.toFixed(1)}`
          : 'Tap or hover any cell to inspect hour score (net focus weighted by low pause ratio).'}
      </p>
    </div>
  );
}
