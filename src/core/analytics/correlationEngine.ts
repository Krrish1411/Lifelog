import type { FocusSession, Habit, HabitLogEntry, LifeLogEntry } from '../db/types';

export type CorrelationKind = 'habit_focus' | 'sleep_focus' | 'habit_energy';

export interface CorrelationInsight {
  id: string;
  kind: CorrelationKind;
  title: string;
  detail: string;
  deltaPct: number;
  positive: boolean;
}

export interface CorrelationReport {
  ready: boolean;
  currentSessions: number;
  requiredSessions: number;
  insights: CorrelationInsight[];
}

export const CORRELATION_BASELINE_SESSIONS = 7;

function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

/**
 * Offline, rule-based correlation engine. Strictly gated by >= 7 completed focus
 * sessions so noisy early usage never produces fake or misleading insights.
 */
export function computeCorrelations(
  sessions: FocusSession[],
  habits: Habit[],
  habitLogs: HabitLogEntry[],
  lifelogs: LifeLogEntry[],
): CorrelationReport {
  const completedSessions = sessions.filter((s) => s.deletedAt === null && s.completed);
  const currentSessions = completedSessions.length;

  if (currentSessions < CORRELATION_BASELINE_SESSIONS) {
    return {
      ready: false,
      currentSessions,
      requiredSessions: CORRELATION_BASELINE_SESSIONS,
      insights: [],
    };
  }

  const insights: CorrelationInsight[] = [];
  const focusByDay = new Map<string, number>();
  const pauseByDay = new Map<string, number>();
  const activeDates = new Set<string>();

  for (const s of completedSessions) {
    activeDates.add(s.dateKey);
    focusByDay.set(s.dateKey, (focusByDay.get(s.dateKey) ?? 0) + s.netWorkSec / 60);
    pauseByDay.set(s.dateKey, (pauseByDay.get(s.dateKey) ?? 0) + s.totalPauseSec / 60);
  }

  // 1. Habit x Focus Lift (requires >= 3 days in each bucket)
  const activeHabits = habits.filter((h) => h.deletedAt === null && !h.archived);
  for (const habit of activeHabits) {
    const doneDates = new Set(
      habitLogs
        .filter((l) => l.deletedAt === null && l.habitId === habit.id && (l.status === 'completed' || l.status === 'partial'))
        .map((l) => l.dateKey),
    );
    const doneFocus: number[] = [];
    const missFocus: number[] = [];
    for (const dk of activeDates) {
      const min = focusByDay.get(dk) ?? 0;
      if (doneDates.has(dk)) doneFocus.push(min);
      else missFocus.push(min);
    }
    if (doneFocus.length >= 3 && missFocus.length >= 3) {
      const doneAvg = avg(doneFocus);
      const missAvg = avg(missFocus);
      if (missAvg > 0) {
        const deltaPct = Math.round(((doneAvg - missAvg) / missAvg) * 100);
        if (Math.abs(deltaPct) >= 10) {
          insights.push({
            id: `hf_${habit.id}`,
            kind: 'habit_focus',
            title: `${habit.name} × Deep Focus`,
            detail:
              deltaPct > 0
                ? `On days you complete ${habit.name}, you average ${Math.round(doneAvg)}m focus (+${deltaPct}% vs missed days).`
                : `On days you skip ${habit.name}, focus averages ${Math.round(missAvg)}m vs ${Math.round(doneAvg)}m.`,
            deltaPct,
            positive: deltaPct > 0,
          });
        }
      }
    }
  }

  // 2. Sleep x Focus Lift (>= 7h vs < 7h)
  const sleepByDay = new Map<string, number>();
  for (const log of lifelogs) {
    if (log.deletedAt !== null || log.category !== 'sleep' || !log.sleepDurationMin) continue;
    sleepByDay.set(log.dateKey, Math.max(sleepByDay.get(log.dateKey) ?? 0, log.sleepDurationMin));
  }
  const restedFocus: number[] = [];
  const shortFocus: number[] = [];
  for (const [dk, sleepMin] of sleepByDay.entries()) {
    const focusMin = focusByDay.get(dk);
    if (focusMin === undefined) continue;
    if (sleepMin >= 420) restedFocus.push(focusMin);
    else shortFocus.push(focusMin);
  }
  if (restedFocus.length >= 2 && shortFocus.length >= 2) {
    const rAvg = avg(restedFocus);
    const sAvg = avg(shortFocus);
    if (sAvg > 0) {
      const deltaPct = Math.round(((rAvg - sAvg) / sAvg) * 100);
      insights.push({
        id: 'sleep_focus_7h',
        kind: 'sleep_focus',
        title: '7h+ Sleep × Focus Output',
        detail: `You average ${Math.round(rAvg)}m focus after 7h+ sleep vs ${Math.round(sAvg)}m on shorter nights (${deltaPct >= 0 ? '+' : ''}${deltaPct}%).`,
        deltaPct,
        positive: deltaPct >= 0,
      });
    }
  }

  // 3. Habit x Energy Lift
  const energyByDay = new Map<string, number[]>();
  for (const log of lifelogs) {
    if (log.deletedAt !== null || log.category !== 'mood_energy' || !log.energyScore) continue;
    const arr = energyByDay.get(log.dateKey) ?? [];
    arr.push(log.energyScore);
    energyByDay.set(log.dateKey, arr);
  }
  for (const habit of activeHabits) {
    const doneDates = new Set(
      habitLogs
        .filter((l) => l.deletedAt === null && l.habitId === habit.id && (l.status === 'completed' || l.status === 'partial'))
        .map((l) => l.dateKey),
    );
    const doneEnergy: number[] = [];
    const missEnergy: number[] = [];
    for (const [dk, scores] of energyByDay.entries()) {
      const dayAvg = avg(scores);
      if (doneDates.has(dk)) doneEnergy.push(dayAvg);
      else missEnergy.push(dayAvg);
    }
    if (doneEnergy.length >= 2 && missEnergy.length >= 2) {
      const dAvg = avg(doneEnergy);
      const mAvg = avg(missEnergy);
      if (mAvg > 0) {
        const deltaPct = Math.round(((dAvg - mAvg) / mAvg) * 100);
        if (Math.abs(deltaPct) >= 10) {
          insights.push({
            id: `he_${habit.id}`,
            kind: 'habit_energy',
            title: `${habit.name} × Energy`,
            detail: `Energy averages ${dAvg.toFixed(1)}/5 on days you do ${habit.name} vs ${mAvg.toFixed(1)}/5 otherwise.`,
            deltaPct,
            positive: deltaPct > 0,
          });
        }
      }
    }
  }

  return {
    ready: true,
    currentSessions,
    requiredSessions: CORRELATION_BASELINE_SESSIONS,
    insights: insights.sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct)).slice(0, 6),
  };
}
