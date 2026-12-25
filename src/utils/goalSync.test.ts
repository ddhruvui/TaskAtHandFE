import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchOneStepStreaks,
  makeUpDayLabel,
  makeUpDayPhrase,
  streakFor,
} from "./goalSync";
import * as insightsApi from "../api/insights";
import type { HabitStat, InsightStats } from "../types";

vi.mock("../api/insights", () => ({ getStats: vi.fn() }));
vi.mock("../api/goals", () => ({ getAll: vi.fn(), update: vi.fn() }));

const getStats = vi.mocked(insightsApi.getStats);

const habit = (over: Partial<HabitStat> = {}): HabitStat => ({
  taskName: "Meditate",
  headerName: "One Step At A Time",
  scheduledDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  scheduled: 5,
  completed: 4,
  completionRate: 80,
  currentStreak: 0,
  longestStreak: 4,
  missedByDow: { Mon: 1 },
  recentResults: [],
  ...over,
});

const stats = (habits: HabitStat[]) => ({ habits }) as unknown as InsightStats;

describe("fetchOneStepStreaks", () => {
  beforeEach(() => {
    getStats.mockReset();
  });

  it("carries the open make-up with the streak", async () => {
    getStats.mockResolvedValue(
      stats([habit({ makeUp: { dueDate: "2026-11-30", restores: 5 } })]),
    );

    const map = await fetchOneStepStreaks();

    expect(streakFor(map, " meditate ")).toEqual({
      current: 0,
      longest: 4,
      makeUp: { dueDate: "2026-11-30", restores: 5 },
      results: [],
    });
  });

  it("reads a missing makeUp (older backend) as nothing open", async () => {
    getStats.mockResolvedValue(stats([habit({ currentStreak: 3 })]));

    const map = await fetchOneStepStreaks();

    expect(streakFor(map, "Meditate")?.makeUp).toBeNull();
  });

  it("skips habits outside the One Step At A Time header", async () => {
    getStats.mockResolvedValue(stats([habit({ headerName: "Health" })]));

    expect(await fetchOneStepStreaks()).toEqual({});
  });

  it("returns null on failure so the badge simply hides", async () => {
    getStats.mockImplementation(async () => {
      throw new Error("offline");
    });

    expect(await fetchOneStepStreaks()).toBeNull();
  });
});

describe("makeUpDayLabel", () => {
  it("names the weekday of a YYYY-MM-DD date without a timezone shift", () => {
    expect(makeUpDayLabel("2026-11-30")).toBe("Mon");
    expect(makeUpDayLabel("2026-03-08")).toBe("Sun");
  });
});

describe("makeUpDayPhrase", () => {
  // Local Dec 17 2026, a Thursday
  const now = new Date(2026, 11, 17, 12);

  it("says yesterday for the day before now", () => {
    expect(makeUpDayPhrase("2026-12-16", now)).toBe("yesterday");
  });

  it("names the weekday for any other day", () => {
    expect(makeUpDayPhrase("2026-12-14", now)).toBe("Mon");
  });

  it("crosses a month boundary", () => {
    expect(makeUpDayPhrase("2026-11-30", new Date(2026, 11, 1, 9))).toBe(
      "yesterday",
    );
  });
});
