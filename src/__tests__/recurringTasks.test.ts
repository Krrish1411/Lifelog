import { describe, it, expect } from "vitest";
import type { Task } from "../types";
import { completeRecurringTask } from "../utils/taskRecurrence";

describe("recurringTasks", () => {
  it("preserves dueTime, resets subtasks, and advances timeBlocks dates on completion", () => {
    const task: Task = {
      id: "rec-1",
      projectId: "p1",
      title: "Weekly Review",
      notes: "",
      emoji: null,
      priority: "high",
      due: "2026-05-04",
      dueTime: "17:30",
      durationMin: 45,
      estimateMin: 45,
      snoozedUntil: null,
      recurrence: {
        freq: "weekly",
        interval: 1,
        byWeekday: [],
        monthMode: "day",
        byMonthDay: 4,
        setPos: 1,
      },
      tags: ["review"],
      subtasks: [
        { id: "st1", title: "Clear inbox", done: true, doneAt: 1000 },
        { id: "st2", title: "Plan week", done: true, doneAt: 2000 },
      ],
      timeBlocks: [
        { id: "b1", date: "2026-05-04", time: "17:30", durationMin: 45, done: true, doneAt: 3000 },
      ],
      done: false,
      doneAt: null,
      completions: [],
      privateNote: null,
      createdAt: 500,
      order: 0,
    };

    const nowMs = new Date(2026, 4, 4, 18, 0, 0).getTime();
    const updated = completeRecurringTask(task, nowMs);

    expect(updated.due).toBe("2026-05-11");
    expect(updated.dueTime).toBe("17:30");
    expect(updated.completions).toEqual([{ at: nowMs }]);
    expect(updated.subtasks.every((st) => st.done === false && st.doneAt === null)).toBe(true);
    expect(updated.timeBlocks![0]).toMatchObject({
      date: "2026-05-11",
      time: "17:30",
      done: false,
      doneAt: null,
    });
  });

  it("advances monthly day recurrence properly", () => {
    const task: Task = {
      id: "rec-2",
      projectId: "p1",
      title: "Pay rent",
      notes: "",
      emoji: null,
      priority: "high",
      due: "2026-05-01",
      dueTime: "09:00",
      durationMin: 15,
      estimateMin: 15,
      snoozedUntil: null,
      recurrence: {
        freq: "monthly",
        interval: 1,
        byWeekday: [],
        monthMode: "day",
        byMonthDay: 1,
        setPos: 1,
      },
      tags: [],
      subtasks: [],
      done: false,
      doneAt: null,
      completions: [],
      privateNote: null,
      createdAt: 500,
      order: 1,
    };
    const updated = completeRecurringTask(task, new Date(2026, 4, 1, 9, 15).getTime());
    expect(updated.due).toBe("2026-06-01");
    expect(updated.dueTime).toBe("09:00");
  });
});

