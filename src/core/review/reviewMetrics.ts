import type { FocusSession, Habit, HabitLogEntry, Project, Task } from '../db/types';
import { getIsoWeekKey, toLocalDateKey, toMonthKey } from '../utils/dateKeys';

export interface DailyRecapMetrics {
  dateKey: string;
  completedTasks: Task[];
  incompleteTodayTasks: Task[];
  completedHabitsCount: number;
  pendingHabitsCount: number;
  netFocusSec: number;
  totalPauseSec: number;
  sessionsCount: number;
}

export interface ProjectTimeShare {
  projectId: string | null;
  name: string;
  colorHex: string;
  focusSec: number;
  sharePct: number;
}

export interface WeeklyRecapMetrics {
  periodKey: string;
  prevPeriodKey: string;
  startDateKey: string;
  endDateKey: string;
  completedTasksCount: number;
  completedHabitsCount: number;
  netFocusSec: number;
  prevNetFocusSec: number;
  totalPauseSec: number;
  estimateAccuracyPct: number | null;
  topProjects: ProjectTimeShare[];
  peakFocusWindow: string;
  habitConsistencyPct: number;
}

export interface HeatmapCell {
  dateKey: string;
  focusMinutes: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface MonthlyRecapMetrics {
  monthKey: string;
  prevMonthKey: string;
  completedTasksCount: number;
  prevCompletedTasksCount: number;
  completedHabitsCount: number;
  prevCompletedHabitsCount: number;
  netFocusSec: number;
  prevNetFocusSec: number;
  totalPauseSec: number;
  estimateAccuracyPct: number | null;
  projectShares: ProjectTimeShare[];
  heatmapCells: HeatmapCell[];
}

export function dateKeyFromMs(ms: number): string {
  return toLocalDateKey(new Date(ms));
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return toLocalDateKey(new Date(y, m - 1, d + deltaDays));
}

export function formatDurationShort(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

function calcEstimateAccuracy(tasks: Task[]): number | null {
  const eligible = tasks.filter(
    (t) => t.estimatedMinutes && t.estimatedMinutes > 0 && t.actualFocusSeconds >= 60,
  );
  if (eligible.length === 0) return null;
  const totalEst = eligible.reduce((s, t) => s + (t.estimatedMinutes ?? 0) * 60, 0);
  const totalAct = eligible.reduce((s, t) => s + t.actualFocusSeconds, 0);
  if (totalEst <= 0 || totalAct <= 0) return null;
  const ratio = Math.min(totalEst, totalAct) / Math.max(totalEst, totalAct);
  return Math.round(ratio * 100);
}

function computeProjectShares(
  sessions: FocusSession[],
  projects: Project[],
  limit = 5,
): ProjectTimeShare[] {
  const byKey = new Map<string, number>();
  let total = 0;
  for (const s of sessions) {
    if (s.netWorkSec <= 0) continue;
    const key = s.linkedProjectId ?? '__unassigned__';
    byKey.set(key, (byKey.get(key) ?? 0) + s.netWorkSec);
    total += s.netWorkSec;
  }
  if (total <= 0) return [];
  return [...byKey.entries()]
    .map(([key, focusSec]) => {
      const proj = key === '__unassigned__' ? undefined : projects.find((p) => p.id === key);
      return {
        projectId: proj ? proj.id : null,
        name: proj ? proj.name : 'General Focus',
        colorHex: proj?.colorHex ?? '#6366F1',
        focusSec,
        sharePct: Math.round((focusSec / total) * 100),
      };
    })
    .sort((a, b) => b.focusSec - a.focusSec)
    .slice(0, limit);
}

function computePeakFocusWindow(sessions: FocusSession[]): string {
  const buckets = new Map<number, number>();
  for (const s of sessions) {
    if (s.netWorkSec <= 0) continue;
    const hour = new Date(s.startedAt).getHours();
    const blockStart = Math.floor(hour / 2) * 2;
    buckets.set(blockStart, (buckets.get(blockStart) ?? 0) + s.netWorkSec);
  }
  if (buckets.size === 0) return 'No focus logs yet';
  let bestHour = 9;
  let bestSec = -1;
  for (const [h, sec] of buckets.entries()) {
    if (sec > bestSec) {
      bestSec = sec;
      bestHour = h;
    }
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(bestHour)}:00–${pad((bestHour + 2) % 24)}:00`;
}

export function computeDailyRecap(
  dateKey: string,
  tasks: Task[],
  habits: Habit[],
  habitLogs: HabitLogEntry[],
  sessions: FocusSession[],
): DailyRecapMetrics {
  const activeTasks = tasks.filter((t) => t.deletedAt === null);
  const completedTasks = activeTasks.filter(
    (t) => t.parentId === null && t.status === 'done' && t.completedAt !== null && dateKeyFromMs(t.completedAt) === dateKey,
  );
  const incompleteTodayTasks = activeTasks.filter(
    (t) =>
      t.parentId === null &&
      t.status !== 'done' &&
      t.status !== 'cancelled' &&
      (t.doToday || t.dueDate === dateKey),
  );
  const activeHabits = habits.filter((h) => h.deletedAt === null && !h.archived);
  const doneHabitIds = new Set(
    habitLogs
      .filter((l) => l.deletedAt === null && l.dateKey === dateKey && (l.status === 'completed' || l.status === 'partial'))
      .map((l) => l.habitId),
  );
  const daySessions = sessions.filter((s) => s.deletedAt === null && s.dateKey === dateKey);
  return {
    dateKey,
    completedTasks,
    incompleteTodayTasks,
    completedHabitsCount: activeHabits.filter((h) => doneHabitIds.has(h.id)).length,
    pendingHabitsCount: activeHabits.filter((h) => !doneHabitIds.has(h.id)).length,
    netFocusSec: daySessions.reduce((s, r) => s + r.netWorkSec, 0),
    totalPauseSec: daySessions.reduce((s, r) => s + r.totalPauseSec, 0),
    sessionsCount: daySessions.length,
  };
}

export function computeWeeklyRecap(
  now: Date,
  weekStartsOn: 0 | 1,
  tasks: Task[],
  projects: Project[],
  habits: Habit[],
  habitLogs: HabitLogEntry[],
  sessions: FocusSession[],
): WeeklyRecapMetrics {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayNum = d.getDay();
  const diffToStart = weekStartsOn === 1 ? (dayNum === 0 ? -6 : 1 - dayNum) : -dayNum;
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToStart);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  const prevStart = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 7);
  const prevEnd = new Date(start.getFullYear(), start.getMonth(), start.getDate() - 1);

  const startKey = toLocalDateKey(start);
  const endKey = toLocalDateKey(end);
  const prevStartKey = toLocalDateKey(prevStart);
  const prevEndKey = toLocalDateKey(prevEnd);

  const weekSessions = sessions.filter((s) => s.deletedAt === null && s.dateKey >= startKey && s.dateKey <= endKey);
  const prevSessions = sessions.filter((s) => s.deletedAt === null && s.dateKey >= prevStartKey && s.dateKey <= prevEndKey);
  const completedTasks = tasks.filter(
    (t) =>
      t.deletedAt === null &&
      t.parentId === null &&
      t.status === 'done' &&
      t.completedAt !== null &&
      dateKeyFromMs(t.completedAt) >= startKey &&
      dateKeyFromMs(t.completedAt) <= endKey,
  );
  const activeHabits = habits.filter((h) => h.deletedAt === null && !h.archived);
  const weekLogs = habitLogs.filter(
    (l) => l.deletedAt === null && l.dateKey >= startKey && l.dateKey <= endKey && (l.status === 'completed' || l.status === 'partial'),
  );
  const possibleHabitLogs = Math.max(1, activeHabits.length * 7);

  return {
    periodKey: getIsoWeekKey(now, weekStartsOn),
    prevPeriodKey: getIsoWeekKey(prevStart, weekStartsOn),
    startDateKey: startKey,
    endDateKey: endKey,
    completedTasksCount: completedTasks.length,
    completedHabitsCount: weekLogs.length,
    netFocusSec: weekSessions.reduce((s, r) => s + r.netWorkSec, 0),
    prevNetFocusSec: prevSessions.reduce((s, r) => s + r.netWorkSec, 0),
    totalPauseSec: weekSessions.reduce((s, r) => s + r.totalPauseSec, 0),
    estimateAccuracyPct: calcEstimateAccuracy(completedTasks),
    topProjects: computeProjectShares(weekSessions, projects, 3),
    peakFocusWindow: computePeakFocusWindow(weekSessions),
    habitConsistencyPct: activeHabits.length === 0 ? 0 : Math.min(100, Math.round((weekLogs.length / possibleHabitLogs) * 100)),
  };
}

export function computeMonthlyRecap(
  now: Date,
  tasks: Task[],
  projects: Project[],
  habitLogs: HabitLogEntry[],
  sessions: FocusSession[],
): MonthlyRecapMetrics {
  const monthKey = toMonthKey(now);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthKey = toMonthKey(prevMonthDate);

  const monthSessions = sessions.filter((s) => s.deletedAt === null && s.dateKey.startsWith(monthKey));
  const prevSessions = sessions.filter((s) => s.deletedAt === null && s.dateKey.startsWith(prevMonthKey));

  const monthTasks = tasks.filter(
    (t) =>
      t.deletedAt === null &&
      t.parentId === null &&
      t.status === 'done' &&
      t.completedAt !== null &&
      dateKeyFromMs(t.completedAt).startsWith(monthKey),
  );
  const prevTasks = tasks.filter(
    (t) =>
      t.deletedAt === null &&
      t.parentId === null &&
      t.status === 'done' &&
      t.completedAt !== null &&
      dateKeyFromMs(t.completedAt).startsWith(prevMonthKey),
  );

  const monthLogs = habitLogs.filter(
    (l) => l.deletedAt === null && l.dateKey.startsWith(monthKey) && (l.status === 'completed' || l.status === 'partial'),
  );
  const prevLogs = habitLogs.filter(
    (l) => l.deletedAt === null && l.dateKey.startsWith(prevMonthKey) && (l.status === 'completed' || l.status === 'partial'),
  );

  const focusByDay = new Map<string, number>();
  for (const s of sessions) {
    if (s.deletedAt !== null || s.netWorkSec <= 0) continue;
    focusByDay.set(s.dateKey, (focusByDay.get(s.dateKey) ?? 0) + s.netWorkSec / 60);
  }

  const todayKey = toLocalDateKey(now);
  const heatmapCells: HeatmapCell[] = [];
  for (let i = 29; i >= 0; i--) {
    const dk = shiftDateKey(todayKey, -i);
    const focusMinutes = Math.round(focusByDay.get(dk) ?? 0);
    const level: HeatmapCell['level'] =
      focusMinutes === 0 ? 0 : focusMinutes < 30 ? 1 : focusMinutes < 90 ? 2 : focusMinutes < 180 ? 3 : 4;
    heatmapCells.push({ dateKey: dk, focusMinutes, level });
  }

  return {
    monthKey,
    prevMonthKey,
    completedTasksCount: monthTasks.length,
    prevCompletedTasksCount: prevTasks.length,
    completedHabitsCount: monthLogs.length,
    prevCompletedHabitsCount: prevLogs.length,
    netFocusSec: monthSessions.reduce((s, r) => s + r.netWorkSec, 0),
    prevNetFocusSec: prevSessions.reduce((s, r) => s + r.netWorkSec, 0),
    totalPauseSec: monthSessions.reduce((s, r) => s + r.totalPauseSec, 0),
    estimateAccuracyPct: calcEstimateAccuracy(monthTasks),
    projectShares: computeProjectShares(monthSessions, projects, 5),
    heatmapCells,
  };
}
