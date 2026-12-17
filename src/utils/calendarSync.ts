import { type Session, type Task, type TaskTimeBlock } from "../types";
import { addDaysIso, uid, isoDate } from "./core";
import { type ConflictData } from "../components/ScheduleConflictModal";

function timeToMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minToTime(min: number): string {
  const norm = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Checks if a completed focus session conflicts with an existing scheduled task in the calendar.
 * Handles midnight-crossing sessions properly without modulo truncation of `endMin`.
 */
export function detectScheduleConflict(
  session: Session,
  tasks: Task[]
): ConflictData | null {
  if (session.mode === "break" || !session.taskId || !session.startedAt) return null;

  const workedTask = tasks.find((t) => t.id === session.taskId);
  if (!workedTask) return null;

  const sDate = isoDate(new Date(session.startedAt));
  const startD = new Date(session.startedAt);
  const endD = session.endedAt ? new Date(session.endedAt) : new Date(session.startedAt + 25 * 60000);

  const startMin = startD.getHours() * 60 + startD.getMinutes();
  const durationMin = Math.max(1, Math.round(((session.endedAt || endD.getTime()) - session.startedAt) / 60000));
  const endMin = startMin + durationMin;

  const startHM = minToTime(startMin);
  const endHM = minToTime(endMin);

  // Check all other tasks for overlap on sDate (or Day+1 continuation if crossing midnight)
  const nextDate = endMin > 1440 ? addDaysIso(sDate, 1) : null;

  for (const t of tasks) {
    if (t.id === workedTask.id) continue;

    // Check timeBlocks
    if (t.timeBlocks && t.timeBlocks.length > 0) {
      for (const b of t.timeBlocks) {
        if (!b.date || !b.time) continue;
        const bStart = timeToMin(b.time);
        const bEnd = bStart + (b.durationMin || 60);

        const overlapsSameDay = b.date === sDate && startMin < bEnd && endMin > bStart;
        const overlapsNextDay = nextDate !== null && b.date === nextDate && 0 < bEnd && endMin - 1440 > bStart;

        if (overlapsSameDay || overlapsNextDay) {
          return {
            session,
            workedTask,
            conflictingTask: t,
            conflictingBlockId: b.id,
            startHM,
            endHM,
            durationMin,
          };
        }
      }
    } else if (t.due && t.dueTime) {
      const bStart = timeToMin(t.dueTime);
      const bEnd = bStart + (t.durationMin || 60);

      const overlapsSameDay = t.due === sDate && startMin < bEnd && endMin > bStart;
      const overlapsNextDay = nextDate !== null && t.due === nextDate && 0 < bEnd && endMin - 1440 > bStart;

      if (overlapsSameDay || overlapsNextDay) {
        return {
          session,
          workedTask,
          conflictingTask: t,
          startHM,
          endHM,
          durationMin,
        };
      }
    }
  }

  return null;
}

/**
 * Automatically creates/updates a calendar time block for a worked focus session
 * without ever destroying existing scheduled blocks or `dueTime` slots.
 */
export function autoBlockUnscheduledSession(
  session: Session,
  tasks: Task[]
): Task[] {
  if (session.mode === "break" || !session.taskId || !session.startedAt) return tasks;

  const workedTask = tasks.find((t) => t.id === session.taskId);
  if (!workedTask) return tasks;

  const sDate = isoDate(new Date(session.startedAt));
  const startD = new Date(session.startedAt);
  const endD = session.endedAt ? new Date(session.endedAt) : new Date(session.startedAt + 25 * 60000);
  const sStart = startD.getHours() * 60 + startD.getMinutes();
  const startHM = minToTime(sStart);
  const durationMin = Math.max(15, Math.round(((session.endedAt || endD.getTime()) - session.startedAt) / 60000));
  const sEnd = sStart + durationMin;

  const newBlock: TaskTimeBlock = {
    id: session.timeBlockId || uid(),
    date: sDate,
    time: startHM,
    durationMin,
    label: `${session.mode === "pomodoro" ? "Pomodoro" : session.mode === "countdown" ? "Countdown" : "Flow"} (${durationMin}m)`,
    subtaskId: session.subtaskId ?? undefined,
    done: true,
    doneAt: session.endedAt ?? Date.now(),
  };

  return tasks.map((t) => {
    if (t.id !== workedTask.id) return t;

    // Rule 1: If task already has timeBlocks[], check for overlapping block on sDate; else append non-destructively
    if (t.timeBlocks && t.timeBlocks.length > 0) {
      const matchIdx = t.timeBlocks.findIndex((b) => {
        if (session.timeBlockId && b.id === session.timeBlockId) return true;
        if (b.date !== sDate || !b.time) return false;
        const bStart = timeToMin(b.time);
        const bEnd = bStart + (b.durationMin || 60);
        return sStart < bEnd && sEnd > bStart;
      });

      if (matchIdx >= 0) {
        return {
          ...t,
          timeBlocks: t.timeBlocks.map((b, idx) =>
            idx === matchIdx
              ? { ...b, done: true, doneAt: session.endedAt ?? Date.now() }
              : b
          ),
        };
      }
      return {
        ...t,
        timeBlocks: [...t.timeBlocks, newBlock],
      };
    }

    // Rule 2: Truly unscheduled (no timeBlocks and no dueTime)
    if (!t.due || !t.dueTime) {
      return {
        ...t,
        due: sDate,
        dueTime: startHM,
        durationMin,
      };
    }

    // Rule 3: Has existing scheduled (due, dueTime)
    const existingStart = timeToMin(t.dueTime);
    const existingEnd = existingStart + (t.durationMin || 60);
    const overlapsExisting = t.due === sDate && sStart < existingEnd && sEnd > existingStart;

    if (overlapsExisting) {
      return {
        ...t,
        durationMin: Math.max(t.durationMin || 0, durationMin),
      };
    }

    // Preserve the original scheduled block intact alongside the new Focus session block
    return {
      ...t,
      timeBlocks: [
        {
          id: uid(),
          date: t.due,
          time: t.dueTime,
          durationMin: t.durationMin || 60,
          label: "Planned",
          done: !!t.done,
          doneAt: t.doneAt,
        },
        newBlock,
      ],
    };
  });
}

/**
 * Resolves a schedule conflict by updating the tasks according to user action.
 */
export function resolveScheduleConflict(
  conflict: ConflictData,
  tasks: Task[],
  action: {
    type: "push_forward" | "move_to_tray" | "custom_time" | "keep_both" | "dismiss";
    customTime?: string;
  }
): Task[] {
  if (action.type === "dismiss") {
    return tasks;
  }

  // 1. Auto-block the session for the worked task
  const updated = autoBlockUnscheduledSession(conflict.session, tasks);

  if (action.type === "keep_both") {
    return updated;
  }

  // 2. Adjust the conflicting task based on the chosen action
  const { conflictingTask, conflictingBlockId, durationMin } = conflict;

  return updated.map((t) => {
    if (t.id !== conflictingTask.id) return t;

    if (action.type === "move_to_tray") {
      if (conflictingBlockId && t.timeBlocks) {
        const remaining = t.timeBlocks.filter((b) => b.id !== conflictingBlockId);
        return {
          ...t,
          timeBlocks: remaining.length > 0 ? remaining : undefined,
          dueTime: remaining.length === 0 ? null : t.dueTime,
        };
      }
      return {
        ...t,
        dueTime: null,
      };
    }

    const existingBlock = conflictingBlockId
      ? t.timeBlocks?.find((b) => b.id === conflictingBlockId)
      : undefined;
    const origDate = existingBlock?.date || t.due || todayIsoFallback();
    let targetTime = action.customTime;
    let targetDate = origDate;

    if (action.type === "push_forward") {
      const origTime = existingBlock?.time || t.dueTime || "09:00";
      const [h, m] = origTime.split(":").map(Number);
      const newTotal = (h || 0) * 60 + (m || 0) + durationMin;
      const dayOverflow = Math.floor(newTotal / 1440);
      targetTime = minToTime(newTotal % 1440);
      targetDate = dayOverflow > 0 ? addDaysIso(origDate, dayOverflow) : origDate;
    }

    if (!targetTime) return t;

    if (conflictingBlockId && t.timeBlocks) {
      return {
        ...t,
        timeBlocks: t.timeBlocks.map((b) =>
          b.id === conflictingBlockId ? { ...b, date: targetDate, time: targetTime } : b
        ),
      };
    }

    return {
      ...t,
      due: targetDate,
      dueTime: targetTime,
    };
  });
}

function todayIsoFallback(): string {
  return isoDate(new Date());
}
