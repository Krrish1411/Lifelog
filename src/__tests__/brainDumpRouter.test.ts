import { describe, expect, it } from "vitest";
import { routeBrainDump } from "../utils/brainDumpRouter";
import type { Project } from "../types";

const PROJECTS: Project[] = [
  { id: "p-work", name: "Work", emoji: "💼", color: "#4fa3a5", createdAt: 1 },
  { id: "p-life", name: "Personal", emoji: "🌱", color: "#10b981", createdAt: 1 },
];

describe("brainDumpRouter", () => {
  it("routes @note prefix with optional :: body to Notes", () => {
    const res = routeBrainDump("@note Reading insights :: Chapter 4 summary", {
      projects: PROJECTS,
      today: "2026-10-18",
    });
    expect(res?.kind).toBe("note");
    expect(res?.noteTitle).toBe("Reading insights");
    expect(res?.noteBody).toBe("Chapter 4 summary");
  });

  it("routes @habit prefix to Habits with inferred pillar", () => {
    const res = routeBrainDump("@habit Morning stretch", {
      projects: PROJECTS,
      today: "2026-10-18",
    });
    expect(res?.kind).toBe("habit");
    expect(res?.habitName).toBe("Morning stretch");
    expect(res?.pillar).toBe("body");
  });

  it("routes @log prefix to DayLog", () => {
    const res = routeBrainDump("@log Feeling calm and steady today", {
      projects: PROJECTS,
      today: "2026-10-18",
    });
    expect(res?.kind).toBe("log");
    expect(res?.logText).toBe("Feeling calm and steady today");
  });

  it("routes timed natural input to Task + Calendar timeBlocks", () => {
    const res = routeBrainDump("Audit Ch.4 6pm 90m #mind +Work", {
      projects: PROJECTS,
      today: "2026-10-18",
    });
    expect(res?.kind).toBe("task");
    expect(res?.hasScheduledBlock).toBe(true);
    expect(res?.pillar).toBe("mind");
    expect(res?.task?.title).toBe("Audit Ch.4");
    expect(res?.task?.projectId).toBe("p-work");
    expect(res?.task?.due).toBe("2026-10-18");
    expect(res?.task?.dueTime).toBe("18:00");
    expect(res?.task?.durationMin).toBe(90);
    expect(res?.task?.timeBlocks?.length).toBe(1);
    expect(res?.task?.timeBlocks?.[0]?.time).toBe("18:00");
    expect(res?.task?.timeBlocks?.[0]?.durationMin).toBe(90);
  });

  it("returns null on blank input", () => {
    expect(routeBrainDump("   ", { projects: PROJECTS })).toBeNull();
  });
});
