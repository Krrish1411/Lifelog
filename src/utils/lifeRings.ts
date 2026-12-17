import {
  LIFE_LOG_PROJECT_ID,
  type Habit,
  type LifeRingPillar,
  type State,
  type Task,
} from "../types";
import { isHabitScheduledOnDay, isoDate, sessionMinutes, todayIso } from "./core";

export interface LifeRingsScore {
  body: number;
  mind: number;
  life: number;
  average: number;
  bodyMeta: string;
  mindMeta: string;
  lifeMeta: string;
  focusMinutesToday: number;
  mindTargetMin: number;
}

const BODY_RE =
  /\b(gym|workout|run|running|walk|walking|water|hydrate|hydration|sleep|stretch|yoga|protein|exercise|cardio|swim|cycle|steps|health)\b/i;
const MIND_RE =
  /\b(study|read|reading|meditate|meditation|journal|write|writing|code|coding|work|focus|deep|audit|research|learn|math|book|exam|course|design|plan)\b/i;

export function inferHabitPillar(h: Pick<Habit, "name" | "pillar">): LifeRingPillar {
  if (h.pillar) return h.pillar;
  if (BODY_RE.test(h.name)) return "body";
  if (MIND_RE.test(h.name)) return "mind";
  return "life";
}

export function inferTaskPillar(
  t: Pick<Task, "title" | "tags" | "pillar">
): LifeRingPillar {
  if (t.pillar) return t.pillar;
  const tagText = (t.tags ?? []).join(" ");
  if (t.tags?.some((tg) => tg.toLowerCase() === "body" || tg.toLowerCase() === "health")) {
    return "body";
  }
  if (
    t.tags?.some((tg) =>
      ["mind", "study", "work", "focus", "deep", "notes"].includes(tg.toLowerCase())
    )
  ) {
    return "mind";
  }
  if (BODY_RE.test(`${t.title} ${tagText}`)) return "body";
  if (MIND_RE.test(`${t.title} ${tagText}`)) return "mind";
  return "life";
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function isTaskCompletedOnDay(t: Task, dayIso: string): boolean {
  if (t.done && t.doneAt && isoDate(new Date(t.doneAt)) === dayIso) return true;
  if (t.completions?.some((c) => isoDate(new Date(c.at)) === dayIso)) return true;
  return false;
}

/**
 * Computes calm, non-punitive 0..100 percentages for the 3 Softhour Life Rings
 * (Body, Mind, Life) from real user records for `dayIso` (defaults to local today).
 */
export function computeLifeRings(
  state: Pick<State, "habits" | "tasks" | "sessions" | "dayLogs" | "settings">,
  dayIso: string = todayIso(),
  mindTargetMin = 90
): LifeRingsScore {
  const activeHabits = state.habits.filter((h) => !h.archived);
  const scheduledToday = activeHabits.filter((h) => isHabitScheduledOnDay(h, dayIso));
  const dayLog = state.dayLogs?.[dayIso];
  const showLifeLog = state.settings?.showLifeLogProject !== false;

  // --- 1. BODY RING ---
  const bodyHabits = scheduledToday.filter((h) => inferHabitPillar(h) === "body");
  const bodyHabitsDone = bodyHabits.filter((h) => h.completions.includes(dayIso)).length;
  const bodyTasksToday = state.tasks.filter(
    (t) =>
      (showLifeLog || t.projectId !== LIFE_LOG_PROJECT_ID) &&
      inferTaskPillar(t) === "body" &&
      (t.due === dayIso || isTaskCompletedOnDay(t, dayIso))
  );
  const bodyTasksDone = bodyTasksToday.filter((t) => isTaskCompletedOnDay(t, dayIso)).length;
  const hasEnergyCheckIn = dayLog?.energy != null;

  const bodyUnits = bodyHabits.length + bodyTasksToday.length + (hasEnergyCheckIn || bodyHabits.length + bodyTasksToday.length === 0 ? 1 : 0);
  const bodyEarned = bodyHabitsDone + bodyTasksDone + (hasEnergyCheckIn ? 1 : 0);
  const body = bodyUnits > 0 ? clampPct((bodyEarned / bodyUnits) * 100) : 0;

  // --- 2. MIND RING ---
  const focusMinutesToday = state.sessions
    .filter((s) => s.mode !== "break" && isoDate(new Date(s.startedAt)) === dayIso)
    .reduce((acc, s) => acc + sessionMinutes(s), 0);

  const mindTasksToday = state.tasks.filter(
    (t) =>
      t.projectId !== LIFE_LOG_PROJECT_ID &&
      inferTaskPillar(t) === "mind" &&
      (t.due === dayIso || isTaskCompletedOnDay(t, dayIso))
  );
  const mindTasksDone = mindTasksToday.filter((t) => isTaskCompletedOnDay(t, dayIso)).length;
  const mindHabits = scheduledToday.filter((h) => inferHabitPillar(h) === "mind");
  const mindHabitsDone = mindHabits.filter((h) => h.completions.includes(dayIso)).length;

  const focusRatio = Math.min(1, focusMinutesToday / Math.max(15, mindTargetMin));
  const mindOtherTotal = mindTasksToday.length + mindHabits.length;
  const mindOtherDone = mindTasksDone + mindHabitsDone;
  const mind =
    mindOtherTotal > 0
      ? clampPct((focusRatio * 0.65 + (mindOtherDone / mindOtherTotal) * 0.35) * 100)
      : clampPct(focusRatio * 100);

  // --- 3. LIFE RING ---
  const lifeHabits = scheduledToday.filter((h) => inferHabitPillar(h) === "life");
  const lifeHabitsDone = lifeHabits.filter((h) => h.completions.includes(dayIso)).length;
  const lifeTasksToday = state.tasks.filter(
    (t) =>
      (showLifeLog || t.projectId !== LIFE_LOG_PROJECT_ID) &&
      inferTaskPillar(t) === "life" &&
      (t.due === dayIso || isTaskCompletedOnDay(t, dayIso))
  );
  const lifeTasksDone = lifeTasksToday.filter((t) => isTaskCompletedOnDay(t, dayIso)).length;
  const hasReflectionCheckIn = Boolean(dayLog?.mood?.trim() || dayLog?.moodEmoji);

  const lifeDenom = lifeHabits.length + lifeTasksToday.length + 1;
  const lifeEarned = lifeHabitsDone + lifeTasksDone + (hasReflectionCheckIn ? 1 : 0);
  const life = lifeDenom > 0 ? clampPct((lifeEarned / lifeDenom) * 100) : 0;

  const average = Math.round((body + mind + life) / 3);

  const bodyMeta =
    bodyHabits.length > 0
      ? `${bodyHabitsDone}/${bodyHabits.length} habits${hasEnergyCheckIn ? " · energy" : ""}`
      : hasEnergyCheckIn
      ? `Energy ${dayLog?.energy}/5`
      : "No body check-in yet";

  const mindMeta = `${focusMinutesToday}m/${mindTargetMin}m focus${
    mindTasksToday.length > 0 ? ` · ${mindTasksDone}/${mindTasksToday.length} tasks` : ""
  }`;

  const lifeMeta = `${lifeHabitsDone + lifeTasksDone} done${
    hasReflectionCheckIn ? " · journaled" : ""
  }`;

  return {
    body,
    mind,
    life,
    average,
    bodyMeta,
    mindMeta,
    lifeMeta,
    focusMinutesToday,
    mindTargetMin,
  };
}
