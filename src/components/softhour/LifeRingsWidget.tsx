import type { LifeRingsScore } from "../../utils/lifeRings";
import { cn } from "../ui";

interface LifeRingsWidgetProps {
  score: LifeRingsScore;
  compact?: boolean;
  onSelectPillar?: (pillar: "body" | "mind" | "life") => void;
}

export function LifeRingsWidget({
  score,
  compact = false,
  onSelectPillar,
}: LifeRingsWidgetProps) {
  const rings = [
    {
      key: "body" as const,
      label: "Body",
      pct: score.body,
      meta: score.bodyMeta,
      color: "var(--ring-body, #ff8a8a)",
      radius: 44,
    },
    {
      key: "mind" as const,
      label: "Mind",
      pct: score.mind,
      meta: score.mindMeta,
      color: "var(--ring-mind, #8aa6ff)",
      radius: 32,
    },
    {
      key: "life" as const,
      label: "Life",
      pct: score.life,
      meta: score.lifeMeta,
      color: "var(--ring-life, #7be0b8)",
      radius: 20,
    },
  ];

  const svgSize = compact ? 92 : 112;

  return (
    <div
      className={cn(
        "flex items-center gap-3.5 rounded-[12px] border border-[var(--line)] bg-[var(--panel)] px-3.5 py-2.5",
        compact ? "w-full sm:w-auto" : "w-full"
      )}
      style={{ contain: "layout paint style" }}
      data-testid="life-rings-widget"
    >
      <div className="relative shrink-0" style={{ width: svgSize, height: svgSize }}>
        <svg
          viewBox="0 0 112 112"
          className="-rotate-90 w-full h-full"
          role="img"
          aria-label={`Daily balance rings: Body ${score.body}%, Mind ${score.mind}%, Life ${score.life}%`}
        >
          <defs>
            <filter id="ring-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.2" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          {rings.map((r) => {
            const circ = 2 * Math.PI * r.radius;
            const offset = circ * (1 - Math.max(0, Math.min(100, r.pct)) / 100);
            return (
              <g key={r.key}>
                <circle
                  cx="56"
                  cy="56"
                  r={r.radius}
                  fill="none"
                  stroke="var(--line)"
                  strokeWidth="7.5"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={r.radius}
                  fill="none"
                  stroke={r.color}
                  strokeWidth="7.5"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={offset}
                  filter="url(#ring-glow)"
                  style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.23, 1, 0.32, 1)" }}
                />
              </g>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono tabular-nums text-[12px] font-bold text-[var(--text)]">
            {score.average}%
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 min-w-0">
        {rings.map((r) => (
          <button
            key={r.key}
            type="button"
            onClick={() => onSelectPillar?.(r.key)}
            disabled={!onSelectPillar}
            className={cn(
              "flex items-center justify-between gap-2.5 text-left rounded-[6px] px-1.5 py-0.5 transition-colors",
              onSelectPillar ? "hover:bg-[var(--panel2)] cursor-pointer" : "cursor-default"
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ background: r.color }}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <span className="text-[12px] font-semibold text-[var(--text)]">
                  {r.label}
                </span>
                {!compact && (
                  <span className="ml-1.5 text-[11px] text-[var(--mut)] truncate">
                    {r.meta}
                  </span>
                )}
              </div>
            </div>
            <span className="font-mono tabular-nums text-[12px] font-bold text-[var(--text)] shrink-0">
              {r.pct}%
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
