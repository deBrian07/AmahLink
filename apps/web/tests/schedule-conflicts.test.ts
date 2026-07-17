import { describe, expect, it } from "vitest";
import { schedulesConflict } from "../lib/schedule-conflicts";

const daily = (overrides = {}) => ({
  scheduleType: "DAILY" as const,
  localTime: "20:30",
  timezone: "Asia/Taipei",
  daysOfWeek: [],
  startDate: null,
  endDate: null,
  oneTimeAt: null,
  ...overrides
});

describe("schedule slot conflicts", () => {
  it("blocks two daily schedules at the same time", () => {
    expect(schedulesConflict(daily(), daily())).toBe(true);
  });

  it("allows daily schedules at different times", () => {
    expect(schedulesConflict(daily(), daily({ localTime: "21:00" }))).toBe(false);
  });

  it("allows weekly schedules on different weekdays", () => {
    const monday = daily({ scheduleType: "WEEKLY" as const, daysOfWeek: [1] });
    const tuesday = daily({ scheduleType: "WEEKLY" as const, daysOfWeek: [2] });
    expect(schedulesConflict(monday, tuesday)).toBe(false);
  });

  it("blocks a one-time schedule that lands on a daily slot", () => {
    const oneTime = daily({
      scheduleType: "ONE_TIME" as const,
      localTime: null,
      oneTimeAt: new Date("2026-07-17T12:30:00.000Z")
    });
    expect(schedulesConflict(oneTime, daily())).toBe(true);
  });

  it("allows the same clock time when date ranges do not overlap", () => {
    const first = daily({ startDate: new Date("2026-07-01"), endDate: new Date("2026-07-10") });
    const second = daily({ startDate: new Date("2026-07-11"), endDate: new Date("2026-07-20") });
    expect(schedulesConflict(first, second)).toBe(false);
  });
});
