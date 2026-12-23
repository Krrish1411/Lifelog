import type { DistractionTag, FocusSession, Project, Task } from '../db/types';

export {
  computeDailySeries,
  computeHourlyHeatmap,
  computePeriodComparison,
  computeProjectTimeOfDayMatrix,
  computeTaskVelocityAndAdherence,
  resolveTimeframeRange,
  type DailySeriesPoint,
  type DateRangeKeys,
  type HourlyHeatmapReport,
  type ReportTimeframeId,
  type TimeOfDayBucket,
  type VelocityAndAdherenceReport,
} from './analyticsTimeSeries';

export interface FocusSummary {
  totalNetWorkSec: number;
  completedSessionCount: number;
  abortedSessionCount: number;
  avgFocusSec: number;
  longestSessionSec: number;
  totalBreakSec: number;
  avgBreakSec: number;
  totalPauseCount: number;
  totalPauseSec: number;
  avgPauseSec: number;
  pauseToFocusRatioPct: number;
  pauseLimitBreaches: number;
  distractionBreakdown: Record<DistractionTag, { count: number; totalSec: number }>;
}

export interface EstimateBucketRow {
  key: string;
  label: string;
  estimatedMin: number;
  actualMin: number;
  accuracyPct: number | null;
  isDeletedSnapshot?: boolean;
}

export interface EstimateVsActualReport {
  perTask: EstimateBucketRow[];
  perProject: EstimateBucketRow[];
  perTag: EstimateBucketRow[];
  totalEstimatedMin: number;
  totalActualEstimatedMin: number;
  unestimatedLoggedMinutes: number;
  overallAccuracyPct: number | null;
  optimismBiasFactor: number | null;
  biasMessage: string | null;
}

const DISTRACTION_TAGS: DistractionTag[] = [
  'phone',
  'people',
  'fatigue',
  'bio',
  'context_switch',
  'urgent',
  'other',
];

function safeDiv(num: number, den: number): number {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return 0;
  const out = num / den;
  return Number.isFinite(out) ? out : 0;
}

export function computeFocusSummary(sessions: FocusSession[]): FocusSummary {
  const breakdown = {} as Record<DistractionTag, { count: number; totalSec: number }>;
  for (const tag of DISTRACTION_TAGS) breakdown[tag] = { count: 0, totalSec: 0 };

  const active = sessions.filter((s) => s.deletedAt === null);
  let totalNetWorkSec = 0;
  let completedSessionCount = 0;
  let abortedSessionCount = 0;
  let longestSessionSec = 0;
  let totalBreakSec = 0;
  let totalBreakCount = 0;
  let totalPauseCount = 0;
  let totalPauseSec = 0;
  let pauseLimitBreaches = 0;

  for (const s of active) {
    totalNetWorkSec += Math.max(0, s.netWorkSec);
    if (s.completed) completedSessionCount++;
    if (s.aborted) abortedSessionCount++;
    if (s.netWorkSec > longestSessionSec) longestSessionSec = s.netWorkSec;

    totalBreakSec += Math.max(0, s.totalBreakSec);
    totalBreakCount += s.breakEvents.length;

    totalPauseSec += Math.max(0, s.totalPauseSec);
    totalPauseCount += s.pauseEvents.length;
    for (const p of s.pauseEvents) {
      if (p.breachedPauseLimit) pauseLimitBreaches++;
      const tag: DistractionTag = p.distractionTag && breakdown[p.distractionTag] ? p.distractionTag : 'other';
      breakdown[tag].count += 1;
      breakdown[tag].totalSec += Math.max(0, p.durationSec);
    }
  }

  return {
    totalNetWorkSec,
    completedSessionCount,
    abortedSessionCount,
    avgFocusSec: Math.round(safeDiv(totalNetWorkSec, active.length)),
    longestSessionSec,
    totalBreakSec,
    avgBreakSec: Math.round(safeDiv(totalBreakSec, totalBreakCount)),
    totalPauseCount,
    totalPauseSec,
    avgPauseSec: Math.round(safeDiv(totalPauseSec, totalPauseCount)),
    pauseToFocusRatioPct: Math.round(safeDiv(totalPauseSec, totalNetWorkSec) * 100),
    pauseLimitBreaches,
    distractionBreakdown: breakdown,
  };
}

function calcPairAccuracy(estimatedMin: number, actualMin: number): number | null {
  if (estimatedMin <= 0 || actualMin <= 0) return null;
  return Math.round((Math.min(estimatedMin, actualMin) / Math.max(estimatedMin, actualMin)) * 100);
}

export function computeEstimateVsActual(
  tasks: Task[],
  sessions: FocusSession[],
  projects: Project[],
): EstimateVsActualReport {
  const activeSessions = sessions.filter((s) => s.deletedAt === null && s.netWorkSec > 0);
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  const actualByTaskKey = new Map<string, { label: string; sec: number; estMin: number; isDeleted: boolean }>();
  const projectAcc = new Map<string, { label: string; estMin: number; actMin: number; isDeleted: boolean }>();
  const tagAcc = new Map<string, { label: string; estMin: number; actMin: number }>();

  let unestimatedSec = 0;

  for (const s of activeSessions) {
    const task = s.linkedTaskId ? taskMap.get(s.linkedTaskId) : undefined;
    const isDeletedTask = !task && Boolean(s.taskSnapshotTitle?.startsWith('Deleted_'));
    const taskKey = s.linkedTaskId ?? (isDeletedTask ? `snap_${s.taskSnapshotTitle}` : '__none__');
    const taskLabel = task?.title ?? s.taskSnapshotTitle ?? 'Unlinked Focus';
    const estMin = task?.estimatedMinutes && task.estimatedMinutes > 0 ? task.estimatedMinutes : 0;

    if (taskKey !== '__none__') {
      const entry = actualByTaskKey.get(taskKey) ?? { label: taskLabel, sec: 0, estMin, isDeleted: isDeletedTask };
      entry.sec += s.netWorkSec;
      actualByTaskKey.set(taskKey, entry);
    }

    if (estMin === 0) unestimatedSec += s.netWorkSec;

    const proj = s.linkedProjectId ? projectMap.get(s.linkedProjectId) : undefined;
    const isDeletedProj = !proj && Boolean(s.projectSnapshotName?.startsWith('Deleted_'));
    const projKey = s.linkedProjectId ?? (isDeletedProj ? `snap_${s.projectSnapshotName}` : '__unassigned__');
    const projLabel = proj?.name ?? s.projectSnapshotName ?? 'General';
    const pEntry = projectAcc.get(projKey) ?? { label: projLabel, estMin: 0, actMin: 0, isDeleted: isDeletedProj };
    pEntry.actMin += s.netWorkSec / 60;
    projectAcc.set(projKey, pEntry);

    for (const tagId of s.tagIds) {
      const tEntry = tagAcc.get(tagId) ?? { label: tagId, estMin: 0, actMin: 0 };
      tEntry.actMin += s.netWorkSec / 60;
      tagAcc.set(tagId, tEntry);
    }
  }

  let totalEstimatedMin = 0;
  let totalActualEstimatedMin = 0;
  const perTask: EstimateBucketRow[] = [];

  for (const [key, row] of actualByTaskKey.entries()) {
    const actualMin = Math.round(row.sec / 60);
    if (row.estMin > 0) {
      totalEstimatedMin += row.estMin;
      totalActualEstimatedMin += row.sec / 60;
      const taskObj = taskMap.get(key as `tsk_${string}`);
      const pKey = taskObj?.projectId ?? '__unassigned__';
      const pEntry = projectAcc.get(pKey);
      if (pEntry) pEntry.estMin += row.estMin;
      if (taskObj) {
        for (const tagId of taskObj.tagIds) {
          const tEntry = tagAcc.get(tagId);
          if (tEntry) tEntry.estMin += row.estMin;
        }
      }
    }
    perTask.push({
      key,
      label: row.label,
      estimatedMin: row.estMin,
      actualMin,
      accuracyPct: row.estMin > 0 ? calcPairAccuracy(row.estMin, actualMin) : null,
      isDeletedSnapshot: row.isDeleted,
    });
  }

  const perProject: EstimateBucketRow[] = [...projectAcc.entries()].map(([key, row]) => {
    const act = Math.round(row.actMin);
    const est = Math.round(row.estMin);
    return { key, label: row.label, estimatedMin: est, actualMin: act, accuracyPct: est > 0 ? calcPairAccuracy(est, act) : null, isDeletedSnapshot: row.isDeleted };
  });

  const perTag: EstimateBucketRow[] = [...tagAcc.entries()].map(([key, row]) => {
    const act = Math.round(row.actMin);
    const est = Math.round(row.estMin);
    return { key, label: row.label, estimatedMin: est, actualMin: act, accuracyPct: est > 0 ? calcPairAccuracy(est, act) : null };
  });

  const overallAccuracyPct = calcPairAccuracy(totalEstimatedMin, totalActualEstimatedMin);
  const rawBias = totalEstimatedMin > 0 && totalActualEstimatedMin > 0 ? safeDiv(totalActualEstimatedMin, totalEstimatedMin) : null;
  const optimismBiasFactor = rawBias !== null ? Math.round(rawBias * 100) / 100 : null;
  let biasMessage: string | null = null;
  if (optimismBiasFactor !== null) {
    if (optimismBiasFactor > 1.05) {
      biasMessage = `On average you take ${Math.round((optimismBiasFactor - 1) * 100)}% longer than estimated — apply a ${optimismBiasFactor.toFixed(2)}x buffer.`;
    } else if (optimismBiasFactor < 0.95) {
      biasMessage = `You finish ${Math.round((1 - optimismBiasFactor) * 100)}% faster than estimated on average.`;
    } else {
      biasMessage = 'Your time estimates are tightly calibrated.';
    }
  }

  return {
    perTask: perTask.sort((a, b) => b.actualMin - a.actualMin),
    perProject: perProject.sort((a, b) => b.actualMin - a.actualMin),
    perTag: perTag.sort((a, b) => b.actualMin - a.actualMin),
    totalEstimatedMin: Math.round(totalEstimatedMin),
    totalActualEstimatedMin: Math.round(totalActualEstimatedMin),
    unestimatedLoggedMinutes: Math.round(unestimatedSec / 60),
    overallAccuracyPct,
    optimismBiasFactor,
    biasMessage,
  };
}
