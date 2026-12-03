import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { todayTasks } from "./today";
import type { Task } from "../types";

// Fixed system time: Wednesday, June 17, 2026 at noon local time.
const FAKE_NOW = new Date(2026, 5, 17, 12, 0, 0);
const TODAY = "2026-06-17";

function task(name: string, ecd: Task["ecd"], done = false): Task {
  return {
    _id: name,
    name,
    headerId: "h",
    notes: "",
    done,
    priority: 0,
    ecd,
  } as Task;
}

describe("todayTasks", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FAKE_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const names = (headers: { tasks: Task[] }[]) =>
    todayTasks(headers, TODAY).map((t) => t.name);

  it("keeps open tasks dated today or earlier", () => {
    expect(
      names([
        {
          tasks: [
            task("today", { type: "date", value: "2026-06-17" }),
            task("overdue", { type: "date", value: "2026-06-01" }),
            task("last year", { type: "date", value: "2025-12-31" }),
          ],
        },
      ]),
    ).toEqual(["today", "overdue", "last year"]);
  });

  it("drops future, undated and done tasks", () => {
    expect(
      names([
        {
          tasks: [
            task("tomorrow", { type: "date", value: "2026-06-18" }),
            task("no date", null),
            task("done today", { type: "date", value: "2026-06-17" }, true),
            task("done overdue", { type: "date", value: "2026-06-01" }, true),
          ],
        },
      ]),
    ).toEqual([]);
  });

  it("includes recurring tasks only when their pattern hits today", () => {
    expect(
      names([
        {
          tasks: [
            task("weekly due", { type: "day_of_week", value: ["Wed"] }),
            task("weekly not due", { type: "day_of_week", value: ["Thu"] }),
            task("monthly due", { type: "day_of_month", value: [17] }),
            task("monthly not due", { type: "day_of_month", value: [18] }),
            task("yearly due", { type: "day_of_year", value: "17/6/2026" }),
            task("yearly later", { type: "day_of_year", value: "18/6/2026" }),
          ],
        },
      ]),
    ).toEqual(["weekly due", "monthly due", "yearly due"]);
  });

  it("keeps header order then task order, without re-sorting by date", () => {
    expect(
      names([
        {
          tasks: [
            task("A1 today", { type: "date", value: "2026-06-17" }),
            task("A2 older", { type: "date", value: "2026-05-01" }),
          ],
        },
        { tasks: [task("B1 older", { type: "date", value: "2026-01-01" })] },
      ]),
    ).toEqual(["A1 today", "A2 older", "B1 older"]);
  });
});
