import { isFeatureEnabled } from '../../core/config/featureFlags';
import { computeEstimateVsActual, computeFocusSummary, computeTaskVelocityAndAdherence, resolveTimeframeRange } from '../../core/analytics/analyticsEngine';
import { isHabitDueOnDate } from '../../core/habits/habitMath';
import { toLocalDateKey } from '../../core/utils/dateKeys';
import { useFocusStore } from '../../stores/useFocusStore';
import { useHabitStore } from '../../stores/useHabitStore';
import { useFeatureFlag, useSettingsStore } from '../../stores/useSettingsStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useUiStore } from '../../stores/useUiStore';
import { NAV_ITEMS } from '../../ui/shells/navItems';

export function LauncherHome() {
  const flags = useSettingsStore((s) => s.settings.featureFlags);
  const pinnedKpis = useSettingsStore((s) => s.settings.pinnedLauncherKpis);
  const weekStartsOn = useSettingsStore((s) => s.settings.weekStartsOn);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const appMode = useSettingsStore((s) => s.settings.appMode);
  const showHabits = useFeatureFlag('module.habits');
  const habits = useHabitStore((s) => s.habits);
  const logs = useHabitStore((s) => s.logs);
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const sessions = useFocusStore((s) => s.sessions);

  const modules = NAV_ITEMS.filter(
    (item) =>
      item.route !== 'launcher' &&
      item.route !== 'settings' &&
      (!item.flag || isFeatureEnabled(flags, item.flag)),
  );

  const todayKey = toLocalDateKey();
  const dueHabits = showHabits
    ? habits.filter((h) => !h.archived && h.deletedAt === null && isHabitDueOnDate(h, todayKey, toLocalDateKey(new Date(h.createdAt)), logs))
    : [];
  const doneHabits = dueHabits.filter((h) => {
    const log = logs.find((l) => l.habitId === h.id && l.dateKey === todayKey && l.deletedAt === null);
    if (h.archetype === 'quit') return log?.status !== 'relapsed';
    return log?.status === 'completed' || log?.status === 'partial';
  }).length;
  const pct = dueHabits.length > 0 ? Math.round((doneHabits / dueHabits.length) * 100) : 0;
  const ringR = 20;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - pct / 100);

  const weekRange = resolveTimeframeRange('week', new Date(), weekStartsOn);
  const weekSessions = sessions.filter((s) => s.deletedAt === null && s.dateKey >= weekRange.startKey && s.dateKey <= weekRange.endKey);
  const focusSum = computeFocusSummary(weekSessions);
  const estReport = computeEstimateVsActual(tasks, weekSessions, projects);
  const vel = computeTaskVelocityAndAdherence(tasks, weekSessions, weekRange);
  const fmtDur = (sec: number) => {
    const m = Math.round(sec / 60);
    return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
  };
  const kpiLookup: Record<string, { label: string; value: string }> = {
    net_focus: { label: 'Net Focus (Week)', value: fmtDur(focusSum.totalNetWorkSec) },
    tasks_done: { label: 'Tasks Done (Week)', value: String(vel.completedCount) },
    estimate_accuracy: { label: 'Estimate Accuracy', value: estReport.overallAccuracyPct !== null ? `${estReport.overallAccuracyPct}%` : '—' },
    pause_ratio: { label: 'Pause Ratio', value: `${focusSum.pauseToFocusRatioPct}%` },
    schedule_adherence: { label: 'Schedule Adherence', value: vel.scheduleAdherencePct !== null ? `${vel.scheduleAdherencePct}%` : '—' },
  };
  const visiblePinned = pinnedKpis.filter((id) => Boolean(kpiLookup[id])).slice(0, 4);

  return (
    <div className="space-y-6">
      <section className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">LifeLog OS</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Encrypted local-first workspace ({appMode === 'pro' ? 'Pro' : 'Essentials'} mode).
          </p>
        </div>

        {showHabits && dueHabits.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveRoute('habits')}
            className="flex items-center gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3.5 py-2 hover:bg-[var(--surface-2)] tactile-press"
          >
            <svg width="48" height="48" viewBox="0 0 48 48" aria-label={`Today habits ${pct}%`}>
              <circle cx="24" cy="24" r={ringR} fill="none" stroke="var(--surface-2)" strokeWidth="4" />
              <circle
                cx="24"
                cy="24"
                r={ringR}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 24 24)"
              />
              <text x="24" y="28" textAnchor="middle" fontSize="11" fill="var(--ink-primary)" className="font-semibold tabular-nums">
                {pct}%
              </text>
            </svg>
            <div className="text-left">
              <p className="text-xs font-semibold">Today&apos;s Habits</p>
              <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                {doneHabits}/{dueHabits.length} done
              </p>
            </div>
          </button>
        )}
      </section>

      {visiblePinned.length > 0 && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {visiblePinned.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveRoute('reports')}
              className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 text-left hover:bg-[var(--surface-2)] tactile-press"
            >
              <p className="text-[11px] text-[var(--ink-muted)]">{kpiLookup[id].label}</p>
              <p className="text-xl font-bold tabular-nums mt-1">{kpiLookup[id].value}</p>
            </button>
          ))}
        </section>
      )}

      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {modules.map((mod) => {
          const Icon = mod.icon;
          return (
            <button
              key={mod.route}
              type="button"
              onClick={() => setActiveRoute(mod.route)}
              className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 text-left hover:bg-[var(--surface-2)] transition-colors tactile-press"
            >
              <span className="p-2.5 rounded-[var(--radius-input)] bg-[var(--accent-soft)] text-[var(--accent)]">
                <Icon className="w-5 h-5" />
              </span>
              <span className="font-medium text-sm">{mod.label}</span>
            </button>
          );
        })}
      </section>
    </div>
  );
}
