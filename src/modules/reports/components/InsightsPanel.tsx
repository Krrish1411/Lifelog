import { Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { PrivacyBlurText } from '../../../components/common/PrivacyBlurText';
import type { CorrelationReport } from '../../../core/analytics/correlationEngine';

interface InsightsPanelProps {
  report: CorrelationReport;
}

export function InsightsPanel({ report }: InsightsPanelProps) {
  if (!report.ready) {
    const pct = Math.min(100, Math.round((report.currentSessions / report.requiredSessions) * 100));
    return (
      <section className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <span>Offline Correlation Insights</span>
          </h3>
          <span className="text-xs font-semibold tabular-nums text-[var(--accent)]">
            {report.currentSessions}/{report.requiredSessions} sessions
          </span>
        </div>
        <p className="text-xs text-[var(--ink-secondary)]">
          Complete at least {report.requiredSessions} focus sessions to unlock reliable Habit × Focus, Sleep × Focus, and Energy insights. No guesswork before baseline.
        </p>
        <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
          <div className="h-full rounded-full bg-[var(--accent)] transition-all" style={{ width: `${pct}%` }} />
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
      <h3 className="text-sm font-semibold flex items-center gap-1.5">
        <Sparkles className="w-4 h-4 text-[var(--accent)]" />
        <span>Offline Pattern Insights ({report.currentSessions} sessions analyzed)</span>
      </h3>

      {report.insights.length === 0 ? (
        <p className="text-xs text-[var(--ink-muted)]">
          Keep logging habits and optional sleep/energy check-ins across a few more days to surface meaningful differences.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {report.insights.map((ins) => (
            <div key={ins.id} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)]/70 p-3.5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{ins.title}</span>
                <span className={`inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums ${ins.positive ? 'text-[var(--status-success)]' : 'text-[var(--status-warning)]'}`}>
                  {ins.deltaPct >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  <span>{ins.deltaPct > 0 ? `+${ins.deltaPct}%` : `${ins.deltaPct}%`}</span>
                </span>
              </div>
              <PrivacyBlurText className="text-xs text-[var(--ink-secondary)]">
                {ins.detail}
              </PrivacyBlurText>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
