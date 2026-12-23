import { SvgBarLineChart } from '../../../components/charts/SvgBarLineChart';
import { SvgDonutChart, type DonutSlice } from '../../../components/charts/SvgDonutChart';
import { SvgEstimateComparisonChart } from '../../../components/charts/SvgEstimateComparisonChart';
import { SvgProductivityHeatmap } from '../../../components/charts/SvgProductivityHeatmap';
import type {
  DailySeriesPoint,
  EstimateVsActualReport,
  FocusSummary,
  HourlyHeatmapReport,
  TimeOfDayBucket,
  VelocityAndAdherenceReport,
} from '../../../core/analytics/analyticsEngine';
import type { CorrelationReport } from '../../../core/analytics/correlationEngine';
import { InsightsPanel } from './InsightsPanel';

export type ReportsTabId = 'overview' | 'focus' | 'estimates' | 'projects' | 'habits';

const DISTRACTION_COLORS: Record<string, string> = {
  phone: '#EF4444',
  people: '#F59E0B',
  fatigue: '#8B5CF6',
  bio: '#06B6D4',
  context_switch: '#EC4899',
  urgent: '#F97316',
  other: '#64748B',
};

const PALETTE = ['#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6'];

function fmtMin(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

interface ReportTabsBodyProps {
  activeTab: ReportsTabId;
  dailySeries: DailySeriesPoint[];
  focusSummary: FocusSummary;
  estimateReport: EstimateVsActualReport;
  heatmap: HourlyHeatmapReport;
  timeOfDay: TimeOfDayBucket[];
  velocity: VelocityAndAdherenceReport;
  correlations: CorrelationReport;
  habitStats: { name: string; doneCount: number; colorHex: string }[];
  sleepAvgHours: number | null;
  energyAvg: number | null;
}

export function ReportTabsBody({
  activeTab,
  dailySeries,
  focusSummary,
  estimateReport,
  heatmap,
  timeOfDay,
  velocity,
  correlations,
  habitStats,
  sleepAvgHours,
  energyAvg,
}: ReportTabsBodyProps) {
  const projectSlices: DonutSlice[] = estimateReport.perProject
    .filter((p) => p.actualMin > 0)
    .slice(0, 6)
    .map((p, idx) => ({
      key: p.key,
      label: p.label,
      value: p.actualMin,
      colorHex: PALETTE[idx % PALETTE.length],
    }));

  const distractionSlices: DonutSlice[] = Object.entries(focusSummary.distractionBreakdown)
    .filter(([, v]) => v.totalSec > 0 || v.count > 0)
    .map(([tag, v]) => ({
      key: tag,
      label: tag.replace('_', ' '),
      value: Math.max(1, Math.round(v.totalSec / 60) || v.count),
      colorHex: DISTRACTION_COLORS[tag] ?? '#64748B',
    }));

  if (activeTab === 'overview') {
    return (
      <div className="space-y-4">
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
          <h3 className="text-sm font-semibold">Daily Focus, Pause & Task Velocity</h3>
          <SvgBarLineChart data={dailySeries} />
        </div>
        <InsightsPanel report={correlations} />
      </div>
    );
  }

  if (activeTab === 'focus') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Focus Hygiene Breakdown</h3>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div><dt className="text-[var(--ink-muted)]">Avg Session</dt><dd className="font-bold text-base tabular-nums">{fmtMin(focusSummary.avgFocusSec)}</dd></div>
              <div><dt className="text-[var(--ink-muted)]">Longest Session</dt><dd className="font-bold text-base tabular-nums">{fmtMin(focusSummary.longestSessionSec)}</dd></div>
              <div><dt className="text-[var(--ink-muted)]">Planned Breaks</dt><dd className="font-bold text-base tabular-nums">{fmtMin(focusSummary.totalBreakSec)}</dd></div>
              <div><dt className="text-[var(--ink-muted)]">Unplanned Pauses</dt><dd className="font-bold text-base tabular-nums">{fmtMin(focusSummary.totalPauseSec)} ({focusSummary.totalPauseCount})</dd></div>
              <div><dt className="text-[var(--ink-muted)]">Limit Breaches</dt><dd className="font-bold text-base tabular-nums">{focusSummary.pauseLimitBreaches}</dd></div>
              <div><dt className="text-[var(--ink-muted)]">Aborted Sessions</dt><dd className="font-bold text-base tabular-nums">{focusSummary.abortedSessionCount}</dd></div>
            </dl>
          </div>
          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Distraction Tags</h3>
            <SvgDonutChart slices={distractionSlices} centerLabel="min paused" emptyLabel="Zero distraction pauses logged." />
          </div>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-semibold">7-Day × 24-Hour Productivity Heatmap</h3>
            <span className="text-xs text-[var(--accent)] font-semibold tabular-nums">Peak: {heatmap.peakWindowLabel}</span>
          </div>
          <SvgProductivityHeatmap matrix={heatmap.matrix} maxScore={heatmap.maxScore} />
        </div>
      </div>
    );
  }

  if (activeTab === 'estimates') {
    return (
      <div className="space-y-4">
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-2">
          <h3 className="text-sm font-semibold">Estimate Calibration</h3>
          <p className="text-xs text-[var(--ink-secondary)]">
            {estimateReport.biasMessage ?? 'Log focus time on tasks with estimates to calculate your optimism bias factor.'}
          </p>
          <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
            Unestimated focus logged separately: <strong>{estimateReport.unestimatedLoggedMinutes}m</strong> (excluded from accuracy math).
          </p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
          <h3 className="text-sm font-semibold">Estimated vs Actual (by Task)</h3>
          <SvgEstimateComparisonChart rows={estimateReport.perTask} />
        </div>
      </div>
    );
  }

  if (activeTab === 'projects') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Project Time Share</h3>
            <SvgDonutChart slices={projectSlices} centerLabel="min" />
          </div>
          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Task Velocity & Calendar Adherence</h3>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div><dt className="text-[var(--ink-muted)]">Created</dt><dd className="text-lg font-bold tabular-nums">{velocity.createdCount}</dd></div>
              <div><dt className="text-[var(--ink-muted)]">Completed</dt><dd className="text-lg font-bold tabular-nums">{velocity.completedCount}</dd></div>
              <div><dt className="text-[var(--ink-muted)]">Scheduled Blocks</dt><dd className="text-lg font-bold tabular-nums">{velocity.scheduledBlocksCount}</dd></div>
              <div><dt className="text-[var(--ink-muted)]">Adherence</dt><dd className="text-lg font-bold tabular-nums">{velocity.scheduleAdherencePct !== null ? `${velocity.scheduleAdherencePct}%` : '—'}</dd></div>
            </dl>
          </div>
        </div>
        {timeOfDay.length > 0 && (
          <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3 overflow-x-auto">
            <h3 className="text-sm font-semibold">Project × Time of Day Matrix</h3>
            <table className="w-full text-xs text-left min-w-[420px]">
              <thead className="text-[var(--ink-muted)] border-b border-[var(--border-subtle)]">
                <tr><th className="py-2 pr-3">Project</th><th className="py-2 px-2">Morning</th><th className="py-2 px-2">Afternoon</th><th className="py-2 px-2">Evening</th><th className="py-2 px-2">Night</th><th className="py-2 pl-2">Best Fit</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] tabular-nums">
                {timeOfDay.map((row) => (
                  <tr key={row.projectKey}>
                    <td className="py-2 pr-3 font-medium truncate max-w-[160px]">{row.label}</td>
                    <td className="py-2 px-2">{row.morningMin}m</td>
                    <td className="py-2 px-2">{row.afternoonMin}m</td>
                    <td className="py-2 px-2">{row.eveningMin}m</td>
                    <td className="py-2 px-2">{row.nightMin}m</td>
                    <td className="py-2 pl-2 font-semibold text-[var(--accent)]">{row.bestWindow}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
          <p className="text-xs text-[var(--ink-muted)]">Average Logged Sleep</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{sleepAvgHours !== null ? `${sleepAvgHours.toFixed(1)}h` : '—'}</p>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
          <p className="text-xs text-[var(--ink-muted)]">Average Logged Energy</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{energyAvg !== null ? `${energyAvg.toFixed(1)} / 5` : '—'}</p>
        </div>
      </div>
      <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-2.5">
        <h3 className="text-sm font-semibold">Habit Check-ins in Period</h3>
        {habitStats.length === 0 ? (
          <p className="text-xs text-[var(--ink-muted)]">No habits tracked in this timeframe yet.</p>
        ) : (
          <div className="space-y-2">
            {habitStats.map((h) => (
              <div key={h.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: h.colorHex }} />{h.name}</span>
                <span className="font-semibold tabular-nums">{h.doneCount} done</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <InsightsPanel report={correlations} />
    </div>
  );
}
