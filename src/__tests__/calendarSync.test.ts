import { describe, it, expect } from "vitest";
import type { Session, Task } from "../types";
import {
  autoBlockUnscheduledSession,
  detectScheduleConflict,
  resolveScheduleConflict,
} from "../utils/calendarSync";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    projectId: "p1",
    title: "Write specs",
    notes: "",
    emoji: null,
    priority: "medium",
    due: null,
    dueTime: null,
    durationMin: 30,
    estimateMin: 30,
    snoozedUntil: null,
    recurrence: null,
    tags: [],
    subtasks: [],
    done: false,
    doneAt: null,
    completions: [],
    privateNote: null,
    createdAt: 1000,
    order: 0,
    ...overrides,
  };
}

function localTimestamp(y: number, m: number, d: number, hh: number, mm: number): number {
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

describe("calendarSync", () => {
  it("preserves existing dueTime when auto-blocking an unscheduled session slot on a scheduled task", () => {
    const task = makeTask({
      id: "t-sched",
      due: "2026-06-01",
      dueTime: "14:00",
      durationMin: 60,
    });
    const session: Session = {
      id: "s1",
      taskId: "t-sched",
      subtaskId: null,
      mode: "pomodoro",
      plannedMin: 25,
      startedAt: localTimestamp(2026, 6, 1, 9, 0),
      endedAt: localTimestamp(2026, 6, 1, 9, 25),
      pauses: [],
      status: "done",
      updatedAt: 2000,
    };

    const next = autoBlockUnscheduledSession(session, [task]);
    const updatedTask = next[0];

    expect(updatedTask.due).toBe("2026-06-01");
    expect(updatedTask.dueTime).toBe("14:00");
    expect(updatedTask.timeBlocks).toBeDefined();
    expect(updatedTask.timeBlocks!.some((b) => b.date === "2026-06-01" && b.time === "14:00")).toBe(true);
    expect(updatedTask.timeBlocks!.some((b) => b.date === "2026-06-01" && b.time === "09:00" && b.done)).toBe(true);
  });

  it("detects midnight-crossing conflict (23:45 -> 00:15) and increments date on push_forward", () => {
    const workedTask = makeTask({ id: "t-work", title: "Late fix" });
    const conflictingTask = makeTask({
      id: "t-next",
      title: "Midnight backup",
      due: "2026-06-02",
      dueTime: "00:05",
      durationMin: 30,
    });

    const session: Session = {
      id: "s2",
      taskId: "t-work",
      subtaskId: null,
      mode: "flow",
      plannedMin: null,
      startedAt: localTimestamp(2026, 6, 1, 23, 45),
      endedAt: localTimestamp(2026, 6, 2, 0, 15),
      pauses: [],
      status: "done",
      updatedAt: 2000,
    };

    const conflict = detectScheduleConflict(session, [workedTask, conflictingTask]);
    expect(conflict).not.toBeNull();
    expect(conflict!.conflictingTask.id).toBe("t-next");

    const resolved = resolveScheduleConflict(conflict!, [workedTask, conflictingTask], {
      type: "push_forward",
    });
    const pushed = resolved.find((t) => t.id === "t-next")!;
    expect(pushed.due).toBe("2026-06-02");
    expect(pushed.dueTime).toBe("00:35");

    // Verify push_forward past midnight from 23:40 + 40m increments date to next day
    const lateConflictTask = makeTask({
      id: "t-late",
      due: "2026-06-01",
      dueTime: "23:40",
      durationMin: 30,
    });
    const lateConflict = detectScheduleConflict(session, [workedTask, lateConflictTask]);
    expect(lateConflict).not.toBeNull();
    const resolvedCross = resolveScheduleConflict(lateConflict!, [workedTask, lateConflictTask], {
      type: "push_forward",
    });
    const crossTask = resolvedCross.find((t) => t.id === "t-late")!;
    expect(crossTask.due).toBe("2026-06-02");
    expect(crossTask.dueTime).toBe("00:10");
  });
});
