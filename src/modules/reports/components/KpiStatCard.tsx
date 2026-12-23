import { Bookmark, TrendingDown, TrendingUp } from 'lucide-react';
import { PrivacyBlurText } from '../../../components/common/PrivacyBlurText';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import { useVaultStore } from '../../../stores/useVaultStore';

export type PinnableKpiId =
  | 'net_focus'
  | 'tasks_done'
  | 'estimate_accuracy'
  | 'pause_ratio'
  | 'schedule_adherence';

interface KpiStatCardProps {
  kpiId?: PinnableKpiId;
  label: string;
  value: string;
  subtitle?: string;
  deltaPct?: number | null;
  invertDeltaColor?: boolean;
  sensitive?: boolean;
}

export function KpiStatCard({
  kpiId,
  label,
  value,
  subtitle,
  deltaPct,
  invertDeltaColor = false,
  sensitive = false,
}: KpiStatCardProps) {
  const pinned = useSettingsStore((s) => s.settings.pinnedLauncherKpis);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const dek = useVaultStore((s) => s.dek);

  const isPinned = kpiId ? pinned.includes(kpiId) : false;

  const togglePin = () => {
    if (!kpiId) return;
    const next = isPinned ? pinned.filter((x) => x !== kpiId) : [...pinned, kpiId].slice(0, 4);
    void updateSettings({ pinnedLauncherKpis: next }, dek);
  };

  const goodDelta = deltaPct !== undefined && deltaPct !== null
    ? invertDeltaColor ? deltaPct <= 0 : deltaPct >= 0
    : true;

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 flex flex-col justify-between gap-2 min-w-0">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-[var(--ink-muted)] leading-snug">{label}</span>
        {kpiId && (
          <button
            type="button"
            data-pdf-hide="true"
            onClick={togglePin}
            aria-label={isPinned ? `Unpin ${label} from launcher` : `Pin ${label} to launcher`}
            title={isPinned ? 'Pinned to Home Launcher' : 'Pin KPI to Home Launcher'}
            className={`p-1 rounded-[var(--radius-input)] transition-colors shrink-0 ${
              isPinned ? 'text-[var(--accent)] bg-[var(--accent-soft)]' : 'text-[var(--ink-muted)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={isPinned ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>

      <div className="space-y-1 min-w-0">
        {sensitive ? (
          <PrivacyBlurText className="font-bold tracking-tight tabular-nums leading-none" >
            <span style={{ fontSize: 'clamp(1.25rem, 3.8vw, 1.65rem)' }}>{value}</span>
          </PrivacyBlurText>
        ) : (
          <p className="font-bold tracking-tight tabular-nums leading-none text-[var(--ink-primary)]" style={{ fontSize: 'clamp(1.25rem, 3.8vw, 1.65rem)' }}>
            {value}
          </p>
        )}

        <div className="flex items-center justify-between flex-wrap gap-1.5 min-h-[18px]">
          {subtitle && <span className="text-[11px] text-[var(--ink-muted)] truncate">{subtitle}</span>}
          {deltaPct !== undefined && deltaPct !== null && (
            <span
              className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
                goodDelta ? 'text-[var(--status-success)]' : 'text-[var(--status-warning)]'
              }`}
            >
              {deltaPct >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              <span>{deltaPct > 0 ? `+${deltaPct}%` : `${deltaPct}%`}</span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
