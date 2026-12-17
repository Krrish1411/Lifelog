import { describe, it, expect } from "vitest";
import { isHabitScheduledOnDay, streakStats } from "../utils/core";

describe("habitStreaks", () => {
  it("evaluates Mon/Wed/Fri custom schedule accurately across week boundaries", () => {
    // LifeLog weekday convention: 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun
    const mwfHabit = { frequency: "custom" as const, daysOfWeek: [0, 2, 4] };

    // 2026-05-04 is Monday
    expect(isHabitScheduledOnDay(mwfHabit, "2026-05-04")).toBe(true); // Mon
    expect(isHabitScheduledOnDay(mwfHabit, "2026-05-05")).toBe(false); // Tue (rest day)
    expect(isHabitScheduledOnDay(mwfHabit, "2026-05-06")).toBe(true); // Wed
    expect(isHabitScheduledOnDay(mwfHabit, "2026-05-07")).toBe(false); // Thu (rest day)
    expect(isHabitScheduledOnDay(mwfHabit, "2026-05-08")).toBe(true); // Fri
    expect(isHabitScheduledOnDay(mwfHabit, "2026-05-09")).toBe(false); // Sat (rest day)
    expect(isHabitScheduledOnDay(mwfHabit, "2026-05-10")).toBe(false); // Sun (rest day)
  });

  it("preserves current and longest streak when skipping unscheduled rest days", () => {
    const mwfHabit = { frequency: "custom" as const, daysOfWeek: [0, 2, 4] };
    const completions = ["2026-05-04", "2026-05-06", "2026-05-08"]; // Mon, Wed, Fri

    // Checking on Sunday (2026-05-10, unscheduled) preserves streak of 3
    const onSunday = streakStats(completions, mwfHabit, "2026-05-10");
    expect(onSunday.current).toBe(3);
    expect(onSunday.longest).toBe(3);

    // Checking on Monday morning (2026-05-11, scheduled but still pending) preserves streak of 3
    const onNextMonMorning = streakStats(completions, mwfHabit, "2026-05-11");
    expect(onNextMonMorning.current).toBe(3);

    // Missing Monday and checking Tuesday (2026-05-12) breaks current streak
    const afterMissedMon = streakStats(completions, mwfHabit, "2026-05-12");
    expect(afterMissedMon.current).toBe(0);
    expect(afterMissedMon.longest).toBe(3);
  });
});
