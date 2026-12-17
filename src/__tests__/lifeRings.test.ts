import { describe, expect, it } from "vitest";
import { computeLifeRings, inferHabitPillar, inferTaskPillar } from "../utils/lifeRings";
import { DEFAULT_SETTINGS, type State } from "../types";

function makeBaseState(day = "2026-10-18"): Pick<State, "habits" | "tasks" | "sessions" | "dayLogs" | "settings"> {
  return {
    habits: [],
    tasks: [],
    sessions: [],
    dayLogs: {},
    settings: { ...DEFAULT_SETTINGS },
  };
}

describe("lifeRings", () => {
  it("infers Body, Mind, and Life pillars accurately", () => {
    expect(inferHabitPillar({ name: "Morning workout & water" })).toBe("body");
    expect(inferHabitPillar({ name: "Read 20 pages" })).toBe("mind");
    expect(inferHabitPillar({ name: "Call family" })).toBe("life");

    expect(inferTaskPillar({ title: "Audit Ch.4", tags: ["mind"] })).toBe("mind");
    expect(inferTaskPillar({ title: "Evening stretch", tags: [] })).toBe("body");
    expect(inferTaskPillar({ title: "Pay utility bill", tags: [] })).toBe("life");
  });

  it("computes non-zero rings from real focus, habits, tasks, and day log check-ins", () => {
    const day = "2026-10-18";
    const s = makeBaseState(day);
    const startTs = new Date(`${day}T09:00:00`).getTime();

    s.habits = [
      {
        id: "h1",
        name: "Drink water",
        emoji: "💧",
        color: "#7aa97f",
        createdAt: startTs,
        completions: [day],
        frequency: "daily",
      },
      {
        id: "h2",
        name: "Tidy desk",
        emoji: "✨",
        color: "#eeb47a",
        createdAt: startTs,
        completions: [day],
        frequency: "daily",
      },
    ];
    s.tasks = [
      {
        id: "t1",
        projectId: "p-work",
        title: "Study algorithms",
        notes: "",
        emoji: null,
        priority: "high",
        tags: ["mind"],
        estimateMin: 60,
        due: day,
        dueTime: "10:00",
        durationMin: 60,
        snoozedUntil: null,
        done: true,
        doneAt: startTs + 3600000,
        createdAt: startTs,
        subtasks: [],
        recurrence: null,
        completions: [],
        privateNote: null,
      },
    ];
    s.sessions = [
      {
        id: "s1",
        taskId: "t1",
        subtaskId: null,
        mode: "pomodoro",
        startedAt: startTs,
        endedAt: startTs + 45 * 60000,
        plannedMin: 45,
        pauses: [],
        status: "done",
      },
    ];
    s.dayLogs = {
      [day]: { energy: 4, moodEmoji: "☀️", mood: "Clear morning", updatedAt: startTs },
    };

    const score = computeLifeRings(s, day, 90);
    expect(score.body).toBe(100);
    expect(score.mind).toBe(68);
    expect(score.life).toBe(100);
    expect(score.focusMinutesToday).toBe(45);
    expect(score.average).toBe(89);
  });

  it("handles empty days gracefully with 0s and calm copy", () => {
    const score = computeLifeRings(makeBaseState("2026-10-18"), "2026-10-18");
    expect(score.body).toBe(0);
    expect(score.mind).toBe(0);
    expect(score.life).toBe(0);
    expect(score.bodyMeta).toContain("No body check-in");
  });
});
