import { ArrowRight } from 'lucide-react';
import {
  computeEstimateVsActual,
  computeFocusSummary,
  computeTaskVelocityAndAdherence,
  resolveTimeframeRange,
} from '../../core/analytics/analyticsEngine';
import { isFeatureEnabled } from '../../core/config/featureFlags';
import { isHabitDueOnDate } from '../../core/habits/habitMath';
import { toLocalDateKey } from '../../core/utils/dateKeys';
import { QuickCaptureBar } from '../../components/common/QuickCaptureBar';
import { useCalendarStore } from '../../stores/useCalendarStore';
import { useFocusStore } from '../../stores/useFocusStore';
import { useHabitStore } from '../../stores/useHabitStore';
import { useLifeLogStore } from '../../stores/useLifeLogStore';
import { useNoteStore } from '../../stores/useNoteStore';
import { useReviewStore } from '../../stores/useReviewStore';
import { useFeatureFlag, useSettingsStore } from '../../stores/useSettingsStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useUiStore, type OsModuleRoute } from '../../stores/useUiStore';
import { MODULE_TINT_HEX } from '../../ui/accents/moduleTints';
import { NAV_ITEMS } from '../../ui/shells/navItems';

function getGreeting(now: Date): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function fmtDuration(sec: number): string {
  const m = Math.round(sec / 60);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function LauncherHome() {
  const flags = useSettingsStore((s) => s.settings.featureFlags);
  const pinnedKpis = useSettingsStore((s) => s.settings.pinnedLauncherKpis);
  const weekStartsOn = useSettingsStore((s) => s.settings.weekStartsOn);
  const appMode = useSettingsStore((s) => s.settings.appMode);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const showHabits = useFeatureFlag('module.habits');

  const habits = useHabitStore((s) => s.habits);
  const logs = useHabitStore((s) => s.logs);
  const tasks = useTaskStore((s) => s.tasks);
  const projects = useTaskStore((s) => s.projects);
  const sessions = useFocusStore((s) => s.sessions);
  const notes = useNoteStore((s) => s.notes);
  const events = useCalendarStore((s) => s.events);
  const reviews = useReviewStore((s) => s.reviews);
  const lifeLogs = useLifeLogStore((s) => s.entries);

  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const todayLabel = now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });

  const modules = NAV_ITEMS.filter(
    (item) =>
      item.route !== 'launcher' &&
      item.route !== 'settings' &&
      (!item.flag || isFeatureEnabled(flags, item.flag)),
  );

  const dueHabits = showHabits
    ? habits.filter(
        (h) => !h.archived && h.deletedAt === null && isHabitDueOnDate(h, todayKey, toLocalDateKey(new Date(h.createdAt)), logs),
      )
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

  const weekRange = resolveTimeframeRange('week', now, weekStartsOn);
  const weekSessions = sessions.filter((s) => s.deletedAt === null && s.dateKey >= weekRange.startKey && s.dateKey <= weekRange.endKey);
  const focusSum = computeFocusSummary(weekSessions);
  const estReport = computeEstimateVsActual(tasks, weekSessions, projects);
  const vel = computeTaskVelocityAndAdherence(tasks, weekSessions, weekRange);

  const kpiLookup: Record<string, { label: string; value: string }> = {
    net_focus: { label: 'Net Focus (Week)', value: fmtDuration(focusSum.totalNetWorkSec) },
    tasks_done: { label: 'Tasks Done (Week)', value: String(vel.completedCount) },
    estimate_accuracy: { label: 'Estimate Accuracy', value: estReport.overallAccuracyPct !== null ? `${estReport.overallAccuracyPct}%` : '—' },
    pause_ratio: { label: 'Pause Ratio', value: `${focusSum.pauseToFocusRatioPct}%` },
    schedule_adherence: { label: 'Schedule Adherence', value: vel.scheduleAdherencePct !== null ? `${vel.scheduleAdherencePct}%` : '—' },
  };
  const visiblePinned = pinnedKpis.filter((id) => Boolean(kpiLookup[id])).slice(0, 4);

  const nowMs = now.getTime();
  const dueTodayCount = tasks.filter(
    (t) => t.deletedAt === null && t.parentId === null && t.status !== 'done' && t.status !== 'cancelled' && (t.doToday || t.dueDate === todayKey),
  ).length;
  const upcomingBlocks =
    events.filter((e) => e.deletedAt === null && e.endAt >= nowMs).length +
    tasks.filter((t) => t.deletedAt === null && t.scheduledStart !== null && t.scheduledStart >= nowMs).length;
  const activeNotesCount = notes.filter((n) => n.deletedAt === null).length;
  const todayLifeLogs = lifeLogs.filter((l) => l.deletedAt === null && l.dateKey === todayKey).length;
  const activeReviewsCount = reviews.filter((r) => r.deletedAt === null).length;

  const statusByRoute: Partial<Record<OsModuleRoute, string>> = {
    tasks: `${dueTodayCount} due today`,
    habits: dueHabits.length > 0 ? `${doneHabits}/${dueHabits.length} done today` : 'No habits due',
    focus: `${fmtDuration(focusSum.totalNetWorkSec)} this week`,
    calendar: `${upcomingBlocks} upcoming block${upcomingBlocks === 1 ? '' : 's'}`,
    notes: `${activeNotesCount} note${activeNotesCount === 1 ? '' : 's'}`,
    review: activeReviewsCount > 0 ? `${activeReviewsCount} saved review${activeReviewsCount === 1 ? '' : 's'}` : 'Daily wrap-up',
    lifelog: todayLifeLogs > 0 ? `${todayLifeLogs} check-in${todayLifeLogs === 1 ? '' : 's'} today` : 'Quick timeline',
    reports: 'Accuracy & charts',
  };

  return (
    <div className="space-y-6">
      <section className="surface-card hero-ambient p-5 sm:p-6 space-y-5">
        <div className="flex items-start sm:items-center justify-between flex-wrap gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)]">
              <span>{todayLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{appMode === 'pro' ? 'Pro' : 'Essentials'} Workspace</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
              {getGreeting(now)}
            </h1>
          </div>

          {showHabits && dueHabits.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveRoute('habits')}
              className="flex items-center gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)]/85 px-3.5 py-2 hover:border-[var(--border-strong)] transition-colors tactile-press"
            >
              <svg width="46" height="46" viewBox="0 0 48 48" aria-label={`Today habits ${pct}%`}>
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
        </div>

        <QuickCaptureBar placeholder="Capture a task, reminder, or idea... (e.g. Finish audit tomorrow #work)" />
      </section>

      {visiblePinned.length > 0 && (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {visiblePinned.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveRoute('reports')}
              className="surface-card surface-card-interactive p-4 text-left tactile-press"
            >
              <p className="text-xs text-[var(--ink-muted)]">{kpiLookup[id].label}</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums mt-1.5 text-[var(--ink-primary)]">
                {kpiLookup[id].value}
              </p>
            </button>
          ))}
        </section>
      )}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {modules.map((mod) => {
          const Icon = mod.icon;
          const tint = MODULE_TINT_HEX[mod.route] ?? 'var(--accent)';
          return (
            <button
              key={mod.route}
              type="button"
              onClick={() => setActiveRoute(mod.route)}
              className="group surface-card surface-card-interactive p-4 text-left flex flex-col justify-between gap-4 tactile-press"
            >
              <div className="flex items-start justify-between w-full">
                <span
                  className="w-10 h-10 rounded-[var(--radius-input)] flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${tint} 14%, transparent)`,
                    color: tint,
                  }}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--ink-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div>
                <p className="text-sm font-semibold text-[var(--ink-primary)]">{mod.label}</p>
                <p className="text-xs text-[var(--ink-muted)] mt-0.5 tabular-nums">
                  {statusByRoute[mod.route] ?? 'Open workspace'}
                </p>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
