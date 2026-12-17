import { describe, it, expect } from "vitest";
import type { State } from "../types";
import { DEFAULT_SETTINGS, STATE_VERSION } from "../types";
import { applyCascadeCleanup } from "../utils/cascadeDelete";

function makeBaseState(): State {
  return {
    version: STATE_VERSION,
    projects: [
      { id: "p1", name: "Work", emoji: "💼", color: "#3b82f6", createdAt: 1000, order: 0 },
    ],
    tasks: [
      {
        id: "t1",
        projectId: "p1",
        title: "Build OS",
        notes: "",
        emoji: null,
        priority: "high",
        due: "2026-05-10",
        dueTime: null,
        durationMin: 30,
        estimateMin: 30,
        snoozedUntil: null,
        recurrence: null,
        tags: [],
        subtasks: [],
        linkedNoteIds: ["n1", "n2"],
        done: false,
        doneAt: null,
        completions: [],
        privateNote: null,
        createdAt: 1000,
        order: 0,
      },
    ],
    habits: [],
    folders: [{ id: "f-daily", name: "Daily" }],
    notes: [
      { id: "n1", folderId: "f-daily", title: "Spec", blob: { plain: "hi" }, daily: false, day: null, createdAt: 1000, updatedAt: 1000 },
      { id: "n2", folderId: "f-daily", title: "Keep", blob: { plain: "ok" }, daily: false, day: null, createdAt: 1000, updatedAt: 1000 },
    ],
    sessions: [
      {
        id: "s-run",
        taskId: "t1",
        subtaskId: null,
        mode: "pomodoro",
        plannedMin: 25,
        startedAt: 1000,
        endedAt: null,
        pauses: [{ at: 2000, resumeAt: null }],
        status: "running",
        updatedAt: 2000,
      },
    ],
    dayLogs: {},
    tagColors: {},
    settings: { ...DEFAULT_SETTINGS },
    meta: { createdAt: 1000, lastGreetingDay: null },
  };
}

describe("cascadeDelete", () => {
  it("strips deleted note IDs from tasks.linkedNoteIds and records tombstones", () => {
    const prev = makeBaseState();
    const next: State = {
      ...prev,
      notes: prev.notes.filter((n) => n.id !== "n1"),
    };

    const res = applyCascadeCleanup(prev, next, 5000);
    expect(res.deletedNoteIds.has("n1")).toBe(true);
    expect(res.state.tasks[0].linkedNoteIds).toEqual(["n2"]);
    expect(res.state.deleted?.notes?.n1).toBe(5000);
  });

  it("stops running focus sessions tied to a deleted task and closes open pauses", () => {
    const prev = makeBaseState();
    const next: State = {
      ...prev,
      tasks: [],
    };

    const res = applyCascadeCleanup(prev, next, 9000);
    expect(res.deletedTaskIds.has("t1")).toBe(true);
    expect(res.state.sessions[0].status).toBe("stopped");
    expect(res.state.sessions[0].endedAt).toBe(9000);
    expect(res.state.sessions[0].pauses[0].resumeAt).toBe(9000);
  });
});
