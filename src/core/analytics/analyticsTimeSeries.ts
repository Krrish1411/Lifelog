import type { FocusSession, Project, Task } from '../db/types';
import { toLocalDateKey } from '../utils/dateKeys';

export type ReportTimeframeId = 'today' | 'week' | 'month' | '30d' | '90d' | 'custom';

export interface DateRangeKeys {
  startKey: string;
  endKey: string;
  prevStartKey: string;
  prevEndKey: string;
  label: string;
  dayCount: number;
}

export interface HourlyHeatmapReport {
  matrix: number[][]; // 7 rows (0=Sun..6=Sat) x 24 cols (0..23)
  maxScore: number;
  peakWindowLabel: string;
}

export interface TimeOfDayBucket {
  projectKey: string;
  label: string;
  morningMin: number; // 05–11
  afternoonMin: number; // 12–16
  eveningMin: number; // 17–21
  nightMin: number; // 22–04
  bestWindow: 'Morning' | 'Afternoon' | 'Evening' | 'Night';
}

export interface DailySeriesPoint {
  dateKey: string;
  focusMin: number;
  pauseMin: number;
  breakMin: number;
  completedTasks: number;
}

export interface VelocityAndAdherenceReport {
  createdCount: number;
  completedCount: number;
  scheduledBlocksCount: number;
  adheredBlocksCount: number;
  scheduleAdherencePct: number | null;
}

function safeDiv(num: number, den: number): number {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return 0;
  const out = num / den;
  return Number.isFinite(out) ? out : 0;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return toLocalDateKey(new Date(y, m - 1, d + deltaDays));
}

function diffDaysInclusive(startKey: string, endKey: string): number {
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  const s = new Date(sy, sm - 1, sd).getTime();
  const e = new Date(ey, em - 1, ed).getTime();
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1);
}

export function resolveTimeframeRange(
  timeframe: ReportTimeframeId,
  now: Date,
  weekStartsOn: 0 | 1,
  customStart?: string,
  customEnd?: string,
): DateRangeKeys {
  const todayKey = toLocalDateKey(now);
  let startKey = todayKey;
  let endKey = todayKey;
  let label = 'Today';

  if (timeframe === 'week') {
    const dayNum = now.getDay();
    const diff = weekStartsOn === 1 ? (dayNum === 0 ? -6 : 1 - dayNum) : -dayNum;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diff);
    startKey = toLocalDateKey(start);
    endKey = shiftDateKey(startKey, 6);
    label = 'This Week';
  } else if (timeframe === 'month') {
    startKey = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
    endKey = toLocalDateKey(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    label = 'This Month';
  } else if (timeframe === '30d') {
    startKey = shiftDateKey(todayKey, -29);
    endKey = todayKey;
    label = 'Last 30 Days';
  } else if (timeframe === '90d') {
    startKey = shiftDateKey(todayKey, -89);
    endKey = todayKey;
    label = 'Last 90 Days';
  } else if (timeframe === 'custom' && customStart && customEnd && customStart <= customEnd) {
    startKey = customStart;
    endKey = customEnd;
    label = `${customStart} to ${customEnd}`;
  }

  const dayCount = diffDaysInclusive(startKey, endKey);
  const prevEndKey = shiftDateKey(startKey, -1);
  const prevStartKey = shiftDateKey(prevEndKey, -(dayCount - 1));
  return { startKey, endKey, prevStartKey, prevEndKey, label, dayCount };
}

export function computeHourlyHeatmap(sessions: FocusSession[]): HourlyHeatmapReport {
  const matrix = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const hourTotals = Array<number>(24).fill(0);

  for (const s of sessions) {
    if (s.deletedAt !== null || s.netWorkSec <= 0) continue;
    const d = new Date(s.startedAt);
    const day = d.getDay();
    const hour = d.getHours();
    const netMin = s.netWorkSec / 60;
    const pauseRatio = safeDiv(s.totalPauseSec, s.netWorkSec + s.totalPauseSec);
    const score = netMin * (1 - Math.min(0.6, pauseRatio));
    matrix[day][hour] += score;
    hourTotals[hour] += score;
  }

  let maxScore = 0;
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      matrix[d][h] = Math.round(matrix[d][h] * 10) / 10;
      if (matrix[d][h] > maxScore) maxScore = matrix[d][h];
    }
  }

  let bestStart = 9;
  let bestSum = 0;
  for (let start = 0; start < 24; start++) {
    const sum = hourTotals[start] + hourTotals[(start + 1) % 24] + hourTotals[(start + 2) % 24];
    if (sum > bestSum) {
      bestSum = sum;
      bestStart = start;
    }
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const peakWindowLabel = bestSum > 0 ? `${pad(bestStart)}:00–${pad((bestStart + 3) % 24)}:00` : 'No data yet';
  return { matrix, maxScore, peakWindowLabel };
}

export function computeProjectTimeOfDayMatrix(
  sessions: FocusSession[],
  projects: Project[],
): TimeOfDayBucket[] {
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const map = new Map<string, Omit<TimeOfDayBucket, 'bestWindow'>>();

  for (const s of sessions) {
    if (s.deletedAt !== null || s.netWorkSec <= 0) continue;
    const proj = s.linkedProjectId ? projectMap.get(s.linkedProjectId) : undefined;
    const key = s.linkedProjectId ?? s.projectSnapshotName ?? '__unassigned__';
    const label = proj?.name ?? s.projectSnapshotName ?? 'General';
    const entry = map.get(key) ?? { projectKey: key, label, morningMin: 0, afternoonMin: 0, eveningMin: 0, nightMin: 0 };
    const h = new Date(s.startedAt).getHours();
    const min = s.netWorkSec / 60;
    if (h >= 5 && h <= 11) entry.morningMin += min;
    else if (h >= 12 && h <= 16) entry.afternoonMin += min;
    else if (h >= 17 && h <= 21) entry.eveningMin += min;
    else entry.nightMin += min;
    map.set(key, entry);
  }

  return [...map.values()].map((b) => {
    const morningMin = Math.round(b.morningMin);
    const afternoonMin = Math.round(b.afternoonMin);
    const eveningMin = Math.round(b.eveningMin);
    const nightMin = Math.round(b.nightMin);
    const pairs: [TimeOfDayBucket['bestWindow'], number][] = [
      ['Morning', morningMin],
      ['Afternoon', afternoonMin],
      ['Evening', eveningMin],
      ['Night', nightMin],
    ];
    pairs.sort((a, bPair) => bPair[1] - a[1]);
    return { ...b, morningMin, afternoonMin, eveningMin, nightMin, bestWindow: pairs[0][0] };
  });
}

export function computeTaskVelocityAndAdherence(
  tasks: Task[],
  sessions: FocusSession[],
  range: Pick<DateRangeKeys, 'startKey' | 'endKey'>,
): VelocityAndAdherenceReport {
  const activeTasks = tasks.filter((t) => t.deletedAt === null && t.parentId === null);
  const createdCount = activeTasks.filter((t) => {
    const dk = toLocalDateKey(new Date(t.createdAt));
    return dk >= range.startKey && dk <= range.endKey;
  }).length;
  const completedCount = activeTasks.filter((t) => {
    if (t.status !== 'done' || !t.completedAt) return false;
    const dk = toLocalDateKey(new Date(t.completedAt));
    return dk >= range.startKey && dk <= range.endKey;
  }).length;

  const sessionTaskIds = new Set(
    sessions.filter((s) => s.deletedAt === null && s.linkedTaskId).map((s) => s.linkedTaskId!),
  );
  const scheduled = activeTasks.filter((t) => {
    if (t.scheduledStart === null) return false;
    const dk = toLocalDateKey(new Date(t.scheduledStart));
    return dk >= range.startKey && dk <= range.endKey;
  });
  const adhered = scheduled.filter((t) => t.status === 'done' || sessionTaskIds.has(t.id));

  return {
    createdCount,
    completedCount,
    scheduledBlocksCount: scheduled.length,
    adheredBlocksCount: adhered.length,
    scheduleAdherencePct: scheduled.length > 0 ? Math.round((adhered.length / scheduled.length) * 100) : null,
  };
}

export function computeDailySeries(
  range: Pick<DateRangeKeys, 'startKey' | 'endKey' | 'dayCount'>,
  sessions: FocusSession[],
  tasks: Task[],
): DailySeriesPoint[] {
  const byDay = new Map<string, DailySeriesPoint>();
  const days = Math.min(90, range.dayCount);
  for (let i = 0; i < days; i++) {
    const dateKey = shiftDateKey(range.startKey, i);
    byDay.set(dateKey, { dateKey, focusMin: 0, pauseMin: 0, breakMin: 0, completedTasks: 0 });
  }
  for (const s of sessions) {
    if (s.deletedAt !== null) continue;
    const pt = byDay.get(s.dateKey);
    if (!pt) continue;
    pt.focusMin += Math.round(s.netWorkSec / 60);
    pt.pauseMin += Math.round(s.totalPauseSec / 60);
    pt.breakMin += Math.round(s.totalBreakSec / 60);
  }
  for (const t of tasks) {
    if (t.deletedAt !== null || t.parentId !== null || t.status !== 'done' || !t.completedAt) continue;
    const pt = byDay.get(toLocalDateKey(new Date(t.completedAt)));
    if (pt) pt.completedTasks += 1;
  }
  return [...byDay.values()];
}

export function computePeriodComparison(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
