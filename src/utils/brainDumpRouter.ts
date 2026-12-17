import type { Habit, LifeRingPillar, Note, Project, Task } from "../types";
import { todayIso, uid } from "./core";
import { parseNaturalLanguageTask } from "./nlp";
import { inferHabitPillar, inferTaskPillar } from "./lifeRings";

export type BrainDumpRouteKind = "note" | "habit" | "log" | "task";

export interface RoutedBrainDump {
  kind: BrainDumpRouteKind;
  raw: string;
  // For "note"
  noteTitle?: string;
  noteBody?: string;
  // For "habit"
  habitName?: string;
  // For "log"
  logText?: string;
  // For "task"
  task?: Task;
  hasScheduledBlock?: boolean;
  pillar?: LifeRingPillar;
}

export interface RouteOptions {
  projects: Project[];
  today?: string;
  defaultDurationMin?: number;
}

/**
 * Pure 100% offline NLP router used by BrainDumpBar and CommandPalette.
 * - `@note <title>` (optional `:: body`) -> Notes OS
 * - `@habit <name>` -> Habits OS (logs existing or creates new)
 * - `@log <text>` -> DayLog OS
 * - Otherwise -> Task OS (+ Calendar timeBlocks if time/duration detected)
 */
export function routeBrainDump(rawInput: string, opts: RouteOptions): RoutedBrainDump | null {
  const raw = rawInput.trim();
  if (!raw) return null;
  const today = opts.today ?? todayIso();

  // 1. @note <title>
  const noteMatch = raw.match(/^@note\s+(.+)$/i);
  if (noteMatch) {
    const rest = noteMatch[1].trim();
    const [titlePart, ...bodyParts] = rest.split("::");
    const noteTitle = titlePart.trim() || "Quick Note";
    const noteBody = bodyParts.join("::").trim();
    return {
      kind: "note",
      raw,
      noteTitle,
      noteBody,
    };
  }

  // 2. @habit <name>
  const habitMatch = raw.match(/^@habit\s+(.+)$/i);
  if (habitMatch) {
    const habitName = habitMatch[1].trim();
    if (!habitName) return null;
    return {
      kind: "habit",
      raw,
      habitName,
      pillar: inferHabitPillar({ name: habitName }),
    };
  }

  // 3. @log <text>
  const logMatch = raw.match(/^@log\s+(.+)$/i);
  if (logMatch) {
    const logText = logMatch[1].trim();
    if (!logText) return null;
    return {
      kind: "log",
      raw,
      logText,
    };
  }

  // 4. Natural Task + Calendar Time Block
  const parsed = parseNaturalLanguageTask(raw);
  const matchedProject = parsed.project
    ? opts.projects.find(
        (p) => p.name.toLowerCase() === parsed.project!.toLowerCase()
      )
    : undefined;

  const due = parsed.due ?? (parsed.dueTime ? today : today);
  const dueTime = parsed.dueTime ?? null;
  const durationMin = parsed.durationMin ?? opts.defaultDurationMin ?? 30;
  const hasScheduledBlock = Boolean(dueTime);
  const tags = parsed.tags ?? [];
  const title = parsed.cleanTitle || raw;
  const pillar = inferTaskPillar({ title, tags });

  const task: Task = {
    id: uid(),
    projectId: matchedProject?.id ?? opts.projects[0]?.id ?? "p-life",
    title,
    notes: "",
    emoji: null,
    priority: parsed.priority ?? "medium",
    tags,
    estimateMin: durationMin,
    due,
    dueTime,
    durationMin,
    snoozedUntil: null,
    done: false,
    doneAt: null,
    createdAt: Date.now(),
    subtasks: [],
    recurrence: null,
    completions: [],
    privateNote: null,
    pillar,
    timeBlocks: hasScheduledBlock
      ? [
          {
            id: uid(),
            date: due,
            time: dueTime,
            durationMin,
            label: "Scheduled",
            done: false,
            doneAt: null,
          },
        ]
      : undefined,
  };

  return {
    kind: "task",
    raw,
    task,
    hasScheduledBlock,
    pillar,
  };
}

export function buildQuickHabitFromName(name: string, order = 0): Habit {
  const pillar = inferHabitPillar({ name });
  const colorByPillar: Record<LifeRingPillar, string> = {
    body: "#7aa97f",
    mind: "#8aa6ff",
    life: "#eeb47a",
  };
  const emojiByPillar: Record<LifeRingPillar, string> = {
    body: "🌿",
    mind: "🧠",
    life: "✨",
  };
  return {
    id: uid(),
    name: name.trim(),
    emoji: emojiByPillar[pillar],
    color: colorByPillar[pillar],
    createdAt: Date.now(),
    completions: [todayIso()],
    frequency: "daily",
    order,
    pillar,
  };
}

export function createPlainNoteShell(title: string, folderId = "f-ideas"): Omit<Note, "blob"> {
  const now = Date.now();
  return {
    id: uid(),
    title: title.trim() || "Quick Note",
    folderId,
    createdAt: now,
    updatedAt: now,
    daily: false,
    day: null,
  };
}
