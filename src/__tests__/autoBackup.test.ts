import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, STATE_VERSION, type State } from "../types";
import {
  AUTO_BACKUP_PREFIX,
  DEFAULT_AUTO_BACKUP_LIMIT,
  __resetAutoBackupStateForTest,
  buildSameDayFilename,
  clampRetentionCount,
  computeStateSignature,
  flushPendingAutoBackup,
  stageAutoBackup,
} from "../utils/autoBackup";

vi.mock("../security/masterKey", () => ({
  getActiveVaultKey: vi.fn(async () => null),
}));

vi.mock("../utils/core", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../utils/core")>();
  return {
    ...actual,
    download: vi.fn(),
  };
});

function makeState(overrides: Partial<State> = {}): State {
  return {
    version: STATE_VERSION,
    projects: [{ id: "p1", name: "Work", emoji: "💼", color: "#4f8cff", createdAt: 1000 }],
    tasks: [
      {
        id: "t1",
        projectId: "p1",
        title: "Write docs",
        notes: "",
        emoji: null,
        priority: "medium",
        tags: [],
        estimateMin: 30,
        due: "2026-12-18",
        dueTime: null,
        durationMin: 0,
        snoozedUntil: null,
        done: false,
        doneAt: null,
        createdAt: 1000,
        order: 1,
        subtasks: [],
        recurrence: null,
        completions: [],
        privateNote: null,
      },
    ],
    habits: [],
    folders: [],
    notes: [],
    sessions: [],
    dayLogs: {},
    tagColors: {},
    settings: DEFAULT_SETTINGS,
    meta: { createdAt: 1000, lastGreetingDay: null },
    ...overrides,
  };
}

describe("7-day rolling auto-backup", () => {
  beforeEach(() => {
    __resetAutoBackupStateForTest();
  });

  it("uses 7 days as the default retention limit", () => {
    expect(DEFAULT_AUTO_BACKUP_LIMIT).toBe(7);
  });

  it("clamps retention counts strictly within 5..30", () => {
    expect(clampRetentionCount(1)).toBe(5);
    expect(clampRetentionCount(7)).toBe(7);
    expect(clampRetentionCount(99)).toBe(30);
    expect(clampRetentionCount("14")).toBe(14);
    expect(clampRetentionCount("invalid")).toBe(7);
  });

  it("produces deterministic same-day filenames", () => {
    const morning = new Date(2026, 11, 18, 8, 15, 0);
    const night = new Date(2026, 11, 18, 23, 59, 0);
    expect(buildSameDayFilename(morning, false)).toBe(`${AUTO_BACKUP_PREFIX}2026-12-18.json`);
    expect(buildSameDayFilename(night, false)).toBe(`${AUTO_BACKUP_PREFIX}2026-12-18.json`);
    expect(buildSameDayFilename(morning, true)).toBe(`${AUTO_BACKUP_PREFIX}2026-12-18.lifelog`);
  });

  it("changes state signature when tasks or completion counts change", () => {
    const s1 = makeState();
    const s2 = makeState({
      tasks: [{ ...s1.tasks[0], done: true, doneAt: 2000 }],
    });
    expect(computeStateSignature(s1)).toBe(computeStateSignature(makeState()));
    expect(computeStateSignature(s1)).not.toBe(computeStateSignature(s2));
  });

  it("enforces Web manual-only anti-spam guard for background, close, and debounced flushes", async () => {
    const s = makeState();
    await stageAutoBackup(s);

    const r1 = await flushPendingAutoBackup("background");
    const r2 = await flushPendingAutoBackup("close");
    const r3 = await flushPendingAutoBackup("debounced");

    expect(r1.saved).toBe(false);
    expect(r1.reason).toBe("web-manual-only");
    expect(r2.saved).toBe(false);
    expect(r2.reason).toBe("web-manual-only");
    expect(r3.saved).toBe(false);
    expect(r3.reason).toBe("web-manual-only");
  });
});
