import { describe, it, expect } from "vitest";
import {
  yToSnappedMinutes,
  computeOvernightSplit,
  resolveBlockSliceMutation,
  timeToMin,
  minToTime,
} from "../utils/calendarGeometry";

describe("calendarGeometry", () => {
  it("snaps pointer Y into 15-minute slots up to 23:45 (1425 min)", () => {
    const hourH = 44;
    // 23:50 => 23*44 + (50/60)*44 => snaps to 23:45 (1425)
    const y2350 = 23 * hourH + (50 / 60) * hourH;
    expect(yToSnappedMinutes(y2350, 0, 0, hourH, 0, 15)).toBe(1425);
    expect(minToTime(1425)).toBe("23:45");

    // 09:20 => snaps to 09:15 (555)
    const y0920 = 9 * hourH + (20 / 60) * hourH;
    expect(yToSnappedMinutes(y0920, 0, 0, hourH, 0, 15)).toBe(timeToMin("09:15"));
  });

  it("splits overnight 23:00 + 120m block into Day 1 (60m) and Day 2 (60m cont.)", () => {
    const slices = computeOvernightSplit({
      id: "blk-1",
      date: "2026-05-10",
      time: "23:00",
      durationMin: 120,
      label: "Deep Work",
    });

    expect(slices).toHaveLength(2);
    expect(slices[0]).toMatchObject({
      date: "2026-05-10",
      startMin: 23 * 60,
      durationMin: 60,
      isContinuation: false,
    });
    expect(slices[1]).toMatchObject({
      id: "blk-1-cont",
      date: "2026-05-11",
      startMin: 0,
      durationMin: 60,
      isContinuation: true,
      label: "Deep Work (cont.)",
      originalDate: "2026-05-10",
      originalStartMin: 23 * 60,
      originalDurationMin: 120,
    });
  });

  it("moves Day-2 continuation slice back to Day 1 without corrupting duration or time", () => {
    const moved = resolveBlockSliceMutation({
      mode: "move",
      isContinuation: true,
      originalDate: "2026-05-10",
      originalStartMin: 23 * 60,
      originalDurationMin: 120,
      targetDate: "2026-05-10",
      targetStartMin: 21 * 60,
      targetSliceDur: 60,
    });

    expect(moved).toEqual({
      date: "2026-05-10",
      time: "21:00",
      durationMin: 120,
    });

    // Resize-top on continuation keeps Day 1 intact
    const ignoredResizeTop = resolveBlockSliceMutation({
      mode: "resize-top",
      isContinuation: true,
      originalDate: "2026-05-10",
      originalStartMin: 23 * 60,
      originalDurationMin: 120,
      targetDate: "2026-05-11",
      targetStartMin: 30,
      targetSliceDur: 30,
    });
    expect(ignoredResizeTop).toEqual({
      date: "2026-05-10",
      time: "23:00",
      durationMin: 120,
    });
  });
});
