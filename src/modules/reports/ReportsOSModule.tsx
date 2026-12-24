import { useMemo, useRef, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useSlidingPill } from '../../components/common/useSlidingPill';
import { PageHeader } from '../../components/ui/PageHeader';
import { MODULE_TINT_HEX } from '../../ui/accents/moduleTints';
import {
  computeDailySeries,
  computeEstimateVsActual,
  computeFocusSummary,
  computeHourlyHeatmap,
  computePeriodComparison,
  computeProjectTimeOfDayMatrix,
  computeTaskVelocityAndAdherence,
  resolveTimeframeRange,
  type ReportTimeframeId,
} from '../../core/analytics/analyticsEngine';
import { computeCorrelations } from '../../core/analytics/correlationEngine';
import {
  exportAnalyticsCsv,
  exportAnalyticsExcel,
  exportVisualReportPdf,
  saveReportDigestToNotes,
  type AnalyticsExportBundle,
} from '../../core/exports/reportExporter';
import { toLocalDateKey } from '../../core/utils/dateKeys';
import { useFocusStore } from '../../stores/useFocusStore';
import { useHabitStore } from '../../stores/useHabitStore';
import { useLifeLogStore } from '../../stores/useLifeLogStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useUiStore } from '../../stores/useUiStore';
import { KpiStatCard } from './components/KpiStatCard';
import { ReportTabsBody, type ReportsTabId } from './components/ReportTabsBody';

const TIMEFRAMES: { id: ReportTimeframeId; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: '30d', label: '30d' },
  { id: '90d', label: '90d' },
  { id: 'custom', label: 'Custom' },
];

const TABS: { id: ReportsTabId; label: string }[] = [
  { id: 'overview', label: 'Overview & Insights' },
  { id: 'focus', label: 'Focus & Pauses' },
  { id: 'estimates', label: 'Estimate vs Actual' },
  { id: 'projects', label: 'Projects & Tasks' },
  { id: 'habits', label: 'Habits & LifeLog' },
];

function fmtDuration(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export function ReportsOSModule() {
  const reportRef = useRef<HTMLDivElement | null>(null);
  const [now] = useState(() => new Date());
  const [timeframe, setTimeframe] = useState<ReportTimeframeId>('30d');
  const [customStart, setCustomStart] = useState(() => toLocalDateKey());
  const [customEnd, setCustomEnd] = useState(() => toLocalDateKey());
  const [compareOn, setCompareOn] = useState(true);
  const [activeTab, setActiveTab] = useState<ReportsTabId>('overview');
  const [busyExport, setBusyExport] = useState(false);

  const weekStartsOn = useSettingsStore((s) => s.settings.weekStartsOn);
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const sessions = useFocusStore((s) => s.sessions);
  const habits = useHabitStore((s) => s.habits);
  const habitLogs = useHabitStore((s) => s.logs);
  const lifeLogs = useLifeLogStore((s) => s.entries);
  const pushToast = useUiStore((s) => s.pushToast);

  const { containerRef, registerItem, pillStyle } = useSlidingPill(activeTab);

  const range = useMemo(
    () => resolveTimeframeRange(timeframe, now, weekStartsOn, customStart, customEnd),
    [timeframe, now, weekStartsOn, customStart, customEnd],
  );

  const curSessions = useMemo(
    () => sessions.filter((s) => s.deletedAt === null && s.dateKey >= range.startKey && s.dateKey <= range.endKey),
    [sessions, range],
  );
  const prevSessions = useMemo(
    () => sessions.filter((s) => s.deletedAt === null && s.dateKey >= range.prevStartKey && s.dateKey <= range.prevEndKey),
    [sessions, range],
  );

  const focusSummary = useMemo(() => computeFocusSummary(curSessions), [curSessions]);
  const prevFocusSummary = useMemo(() => computeFocusSummary(prevSessions), [prevSessions]);
  const estimateReport = useMemo(() => computeEstimateVsActual(tasks, curSessions, projects), [tasks, curSessions, projects]);
  const heatmap = useMemo(() => computeHourlyHeatmap(curSessions), [curSessions]);
  const timeOfDay = useMemo(() => computeProjectTimeOfDayMatrix(curSessions, projects), [curSessions, projects]);
  const velocity = useMemo(() => computeTaskVelocityAndAdherence(tasks, curSessions, range), [tasks, curSessions, range]);
  const prevVelocity = useMemo(
    () => computeTaskVelocityAndAdherence(tasks, prevSessions, { startKey: range.prevStartKey, endKey: range.prevEndKey }),
    [tasks, prevSessions, range],
  );
  const dailySeries = useMemo(() => computeDailySeries(range, curSessions, tasks), [range, curSessions, tasks]);
  const correlations = useMemo(() => computeCorrelations(sessions, habits, habitLogs, lifeLogs), [sessions, habits, habitLogs, lifeLogs]);

  const habitStats = useMemo(
    () =>
      habits
        .filter((h) => h.deletedAt === null && !h.archived)
        .map((h) => ({
          name: h.name,
          colorHex: h.colorHex,
          doneCount: habitLogs.filter(
            (l) => l.deletedAt === null && l.habitId === h.id && l.dateKey >= range.startKey && l.dateKey <= range.endKey && (l.status === 'completed' || l.status === 'partial'),
          ).length,
        })),
    [habits, habitLogs, range],
  );

  const sleepLogs = lifeLogs.filter((l) => l.deletedAt === null && l.category === 'sleep' && l.sleepDurationMin && l.dateKey >= range.startKey && l.dateKey <= range.endKey);
  const sleepAvgHours = sleepLogs.length > 0 ? sleepLogs.reduce((s, l) => s + (l.sleepDurationMin ?? 0), 0) / sleepLogs.length / 60 : null;
  const energyLogs = lifeLogs.filter((l) => l.deletedAt === null && l.category === 'mood_energy' && l.energyScore && l.dateKey >= range.startKey && l.dateKey <= range.endKey);
  const energyAvg = energyLogs.length > 0 ? energyLogs.reduce((s, l) => s + (l.energyScore ?? 0), 0) / energyLogs.length : null;

  const exportBundle: AnalyticsExportBundle = {
    rangeLabel: range.label,
    focusSummary,
    estimateReport,
    velocity,
    sessions: curSessions,
    tasks,
    habits,
  };

  const runExport = async (fn: () => Promise<void> | void, okMessage: string) => {
    setBusyExport(true);
    try {
      await fn();
      pushToast({ message: okMessage, tone: 'success' });
    } catch {
      pushToast({ message: 'Export failed. Please try again.', tone: 'danger' });
    } finally {
      setBusyExport(false);
    }
  };

  return (
    <div ref={reportRef} className="space-y-5">
      <PageHeader
        title="Reports & Insights"
        subtitle={`${range.label} (${range.startKey} → ${range.endKey}) • 100% offline analytics`}
        icon={<BarChart3 className="w-5 h-5" />}
        tintHex={MODULE_TINT_HEX.reports}
        actions={
          <div data-pdf-hide="true" className="flex items-center gap-1.5 flex-wrap">
            <button type="button" disabled={busyExport} onClick={() => reportRef.current && void runExport(() => exportVisualReportPdf(reportRef.current!, 'white_paper', `lifelog-report-${range.endKey}.pdf`), 'White-paper PDF exported.')} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs font-medium min-h-[34px] hover:bg-[var(--surface-2)]"><Download className="w-3.5 h-3.5" /><span>PDF Light</span></button>
            <button type="button" disabled={busyExport} onClick={() => reportRef.current && void runExport(() => exportVisualReportPdf(reportRef.current!, 'dark_screen', `lifelog-report-dark-${range.endKey}.pdf`), 'Dark-mode PDF exported.')} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs font-medium min-h-[34px] hover:bg-[var(--surface-2)]"><Download className="w-3.5 h-3.5" /><span>PDF Dark</span></button>
            <button type="button" disabled={busyExport} onClick={() => void runExport(() => exportAnalyticsExcel(exportBundle, `lifelog-analytics-${range.endKey}.xlsx`), 'Excel workbook exported.')} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs font-medium min-h-[34px] hover:bg-[var(--surface-2)]"><FileSpreadsheet className="w-3.5 h-3.5" /><span>Excel</span></button>
            <button type="button" disabled={busyExport} onClick={() => void runExport(() => exportAnalyticsCsv([['Date', 'Focus Min', 'Pause Min', 'Break Min', 'Tasks Done'], ...dailySeries.map((d) => [d.dateKey, d.focusMin, d.pauseMin, d.breakMin, d.completedTasks])], `lifelog-daily-${range.endKey}.csv`), 'CSV exported.')} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs font-medium min-h-[34px] hover:bg-[var(--surface-2)]"><span>CSV</span></button>
            <button type="button" disabled={busyExport} onClick={() => void runExport(async () => { await saveReportDigestToNotes(exportBundle); }, 'Markdown digest saved to Notes OS.')} className="inline-flex items-center gap-1 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 py-1.5 text-xs font-semibold min-h-[34px] tactile-press"><FileText className="w-3.5 h-3.5" /><span>Save to Notes</span></button>
          </div>
        }
      />

      <div data-pdf-hide="true" className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {TIMEFRAMES.map((tf) => (
            <button key={tf.id} type="button" onClick={() => setTimeframe(tf.id)} className={`rounded-[var(--radius-pill)] border px-3 py-1 text-xs font-medium min-h-[32px] ${timeframe === tf.id ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--ink-muted)]'}`}>
              {tf.label}
            </button>
          ))}
          {timeframe === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2 py-1" />
              <span>to</span>
              <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-1)] px-2 py-1" />
            </div>
          )}
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
          <input type="checkbox" checked={compareOn} onChange={(e) => setCompareOn(e.target.checked)} className="accent-[var(--accent)]" />
          <span>Compare vs previous period</span>
        </label>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiStatCard kpiId="net_focus" label="Net Focus" value={fmtDuration(focusSummary.totalNetWorkSec)} subtitle={`${focusSummary.completedSessionCount} completed`} deltaPct={compareOn ? computePeriodComparison(focusSummary.totalNetWorkSec, prevFocusSummary.totalNetWorkSec) : null} />
        <KpiStatCard kpiId="tasks_done" label="Tasks Completed" value={String(velocity.completedCount)} subtitle={`${velocity.createdCount} created`} deltaPct={compareOn ? computePeriodComparison(velocity.completedCount, prevVelocity.completedCount) : null} />
        <KpiStatCard kpiId="estimate_accuracy" label="Estimate Accuracy" value={estimateReport.overallAccuracyPct !== null ? `${estimateReport.overallAccuracyPct}%` : '—'} subtitle={`${estimateReport.unestimatedLoggedMinutes}m unestimated`} />
        <KpiStatCard kpiId="pause_ratio" label="Pause-to-Focus Ratio" value={`${focusSummary.pauseToFocusRatioPct}%`} subtitle={`${fmtDuration(focusSummary.totalPauseSec)} pause`} deltaPct={compareOn ? computePeriodComparison(focusSummary.pauseToFocusRatioPct, prevFocusSummary.pauseToFocusRatioPct) : null} invertDeltaColor />
      </div>

      <div data-pdf-hide="true" className="overflow-x-auto pb-1">
        <div ref={containerRef} className="relative inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-1">
          <span aria-hidden="true" style={pillStyle} className="absolute top-0 left-0 rounded-[var(--radius-pill)] bg-[var(--surface-1)] border border-[var(--border-subtle)] shadow-sm pointer-events-none" />
          {TABS.map((t) => (
            <button key={t.id} ref={registerItem(t.id)} type="button" onClick={() => setActiveTab(t.id)} className={`relative z-10 px-3 py-1.5 text-xs font-semibold rounded-[var(--radius-pill)] whitespace-nowrap min-h-[34px] ${activeTab === t.id ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'}`}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <ReportTabsBody
        activeTab={activeTab}
        dailySeries={dailySeries}
        focusSummary={focusSummary}
        estimateReport={estimateReport}
        heatmap={heatmap}
        timeOfDay={timeOfDay}
        velocity={velocity}
        correlations={correlations}
        habitStats={habitStats}
        sleepAvgHours={sleepAvgHours}
        energyAvg={energyAvg}
      />
    </div>
  );
}
