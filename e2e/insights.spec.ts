/**
 * E2E tests for the Insights view (habit stats, task stats, AI coach).
 *
 * The insights endpoints read from the TaskArchive, which is written by the
 * nightly cron and cannot be seeded through the public API. These tests mock
 * the /insights responses at the network layer so every state is
 * deterministic.
 *
 * The fresh start's tests mock /restart the same way: a real one would start
 * every other test's streaks again. The backend's own tests check that it
 * deletes nothing.
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanCounts,
  cleanDatabase,
  cleanGoals,
  createCount,
  createGoal,
  createHeader,
  createTask,
  dateKey,
  getCounts,
  openView,
  waitForPageLoad,
} from "./helpers";

const emptyStats = {
  periodDays: 28,
  eventCount: 0,
  habits: [],
  recurringTasks: [],
  oneTimeTasks: {
    completedCount: 0,
    onTimeCount: 0,
    lateCount: 0,
    avgSlippageDays: null,
    recent: [],
  },
  reschedules: [],
  byHeader: {},
  calls: [],
};

const richStats = {
  periodDays: 28,
  eventCount: 42,
  habits: [
    {
      taskName: "Morning run",
      headerName: "Health",
      scheduledDays: ["Mon", "Wed"],
      scheduled: 8,
      completed: 6,
      completionRate: 75,
      currentStreak: 2,
      longestStreak: 4,
      missedByDow: { Mon: 1, Wed: 1 },
      recentResults: [
        { dueDate: "2026-07-06", completed: true },
        { dueDate: "2026-07-08", completed: false },
      ],
    },
  ],
  recurringTasks: [],
  // 3 of the 5 landed on or before their planned date; the 2 late ones drag
  // the (lateness-only) average to 1.5 days
  oneTimeTasks: {
    completedCount: 5,
    onTimeCount: 3,
    lateCount: 2,
    avgSlippageDays: 1.5,
    recent: [],
  },
  reschedules: [
    { taskName: "File taxes", headerName: "Admin", total: 3, pushedLater: 2 },
  ],
  byHeader: {},
  calls: [],
};

const sampleInsight = {
  _id: "insight1",
  generatedAt: "2026-07-10T08:00:00.000Z",
  periodDays: 28,
  model: "claude-opus-4-8",
  report: {
    summary: "You are mostly on track this month.",
    habitsOnTrack: ["Morning run is at 75%"],
    habitsSlipping: ["Evening reading has stalled"],
    taskInsights: ["One-time tasks slip by about 1.5 days"],
    procrastinationFlags: ["File taxes has moved 3 times"],
    suggestions: ["Block a weekend morning for taxes"],
  },
};

// A report generated after the Calls feature — includes callReminders
const insightWithCalls = {
  ...sampleInsight,
  _id: "insight2",
  report: {
    ...sampleInsight.report,
    callReminders: [
      "Grandma hasn't been called this period — it resets on the 15th",
      "Uncle Raj has been missed two months running",
    ],
  },
};

/** Nothing done yet today — the Journal's empty state. */
const emptyDay = {
  date: "2026-12-16",
  timeZone: "America/New_York",
  taskCount: 0,
  groups: [],
  summary: null,
  stale: false,
};

/** A day with work under two projects, before any summary was written. */
const busyDay = {
  ...emptyDay,
  taskCount: 3,
  groups: [
    {
      name: "Task At Hand",
      tasks: [
        { taskId: "t1", name: "Duplicate a task with one click" },
        { taskId: "t2", name: "Readable dates on the web" },
      ],
    },
    { name: "I-140", tasks: [{ taskId: "t3", name: "Email BAL" }] },
  ],
};

/** The same day after "Summarize". */
const summarizedDay = {
  ...busyDay,
  summary: {
    generatedAt: "2026-12-16T22:00:00.000Z",
    model: "gemini-3.7-flash",
    groups: [
      {
        name: "Task At Hand",
        lines: ["Web: dates are easier to read, and any task can be duplicated with one click."],
      },
      {
        name: "I-140",
        lines: ["Contacted BAL about premium processing."],
      },
    ],
  },
};

async function mockInsights(
  page: Page,
  opts: {
    stats?: object;
    statsError?: string;
    latest?: object | null;
    journal?: object;
  },
) {
  await page.route("**/insights/journal*", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({ json: opts.journal ?? emptyDay })
      : route.fallback(),
  );
  await page.route("**/insights/stats*", (route) =>
    opts.statsError
      ? route.fulfill({ status: 500, json: { error: opts.statsError } })
      : route.fulfill({ json: opts.stats ?? emptyStats }),
  );
  await page.route("**/insights/latest", (route) =>
    opts.latest
      ? route.fulfill({ json: opts.latest })
      : route.fulfill({ status: 404, json: { error: "No insight reports yet" } }),
  );
}

async function openInsightsView(
  page: Page,
  view: "patterns" | "alltime" | "coach" = "patterns",
) {
  await openView(page, view);
  await expect(page.getByText("Loading insights…")).not.toBeVisible();
  await expect(page.locator(".insights-panel")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await page.goto("/");
  await waitForPageLoad(page);
});

test.describe("Insights - Panel", () => {
  test("should show the insights sections when toggled", async ({ page }) => {
    await mockInsights(page, { stats: emptyStats, latest: null });
    await openInsightsView(page);

    await expect(page.getByRole("heading", { name: "Habits" })).toBeVisible();
    await openView(page, "alltime");
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible();
    await openView(page, "coach");
    await expect(page.getByRole("heading", { name: "Coach" })).toBeVisible();
  });

  test("should show an error when the stats endpoint fails", async ({
    page,
  }) => {
    await mockInsights(page, { statsError: "boom", latest: null });
    await openInsightsView(page);

    await expect(page.getByText("Insights error: boom")).toBeVisible();
  });
});

test.describe("Insights - Empty states", () => {
  test("should show empty states when there is no archive data", async ({
    page,
  }) => {
    await mockInsights(page, { stats: emptyStats, latest: null });
    await openInsightsView(page);

    await expect(page.getByText("No habit history yet.")).toBeVisible();
    await openView(page, "alltime");
    await expect(
      page.getByText("No task history yet — finished tasks are added each night"),
    ).toBeVisible();
    await openView(page, "coach");
    await expect(page.getByText("No AI report yet")).toBeVisible();
  });

  test("should disable Write a new report when there is no archive data", async ({
    page,
  }) => {
    await mockInsights(page, { stats: emptyStats, latest: null });
    await openInsightsView(page, "coach");

    const generateBtn = page.getByRole("button", { name: "Write a new report" });
    await expect(generateBtn).toBeDisabled();
    await expect(generateBtn).toHaveAttribute(
      "title",
      "No archive data to analyze yet",
    );
  });
});

test.describe("Insights - Stats display", () => {
  test("should render habit cards from stats", async ({ page }) => {
    await mockInsights(page, { stats: richStats, latest: null });
    await openInsightsView(page);

    const card = page.locator(".insights-habit-card", {
      hasText: "Morning run",
    });
    await expect(card).toBeVisible();
    await expect(card.getByText("75%")).toBeVisible();
    await expect(card.getByText("6/8 · streak 2 (best 4)")).toBeVisible();
    await expect(card.locator(".insights-dot")).toHaveCount(2);
    await expect(card.locator(".insights-dot--hit")).toHaveCount(1);
    await expect(card.locator(".insights-dot--miss")).toHaveCount(1);
  });

  test("should render task stats", async ({
    page,
  }) => {
    await mockInsights(page, { stats: richStats, latest: null });
    await openInsightsView(page, "alltime");

    const taskStats = page.locator(".insights-task-stats");
    await expect(taskStats).toContainText(
      "5 one-time tasks completed in the last 28 days",
    );
    await expect(taskStats).toContainText("3 on or before the planned date");
    await expect(taskStats).toContainText(
      "average slip of 1.5 days past the planned date",
    );
  });

  test("should credit on-time work and drop the slip line when nothing ran late", async ({
    page,
  }) => {
    await mockInsights(page, {
      stats: {
        ...richStats,
        oneTimeTasks: {
          completedCount: 4,
          onTimeCount: 4,
          lateCount: 0,
          avgSlippageDays: 0,
          recent: [],
        },
      },
      latest: null,
    });
    await openInsightsView(page, "alltime");

    const taskStats = page.locator(".insights-task-stats");
    await expect(taskStats).toContainText("4 on or before the planned date");
    // Everything landed on or ahead of schedule — no slip to report
    await expect(taskStats).not.toContainText("average slip");
  });
});

test.describe("Insights - All time", () => {
  test("should show every month and let a task that keeps moving be decided", async ({
    page,
  }) => {
    const header = await createHeader("Admin");
    const task = await createTask({
      name: "File taxes",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(5) },
    });
    await mockInsights(page, { stats: richStats, latest: null });
    await page.route("**/insights/alltime", (route) =>
      route.fulfill({
        json: {
          months: [
            { month: "2026-12", habitDays: 28, tasksFinished: 9, onTime: 6, late: 2, callsMade: 1 },
          ],
          reasons: [{ reason: "No time", count: 4 }],
          mostMoved: [
            { taskId: task._id, taskName: "File taxes", headerId: header._id, times: 3, reason: "No time" },
          ],
          repeating: [],
          calls: [],
        },
      }),
    );
    await page.reload();
    await waitForPageLoad(page);
    await openInsightsView(page, "alltime");

    await expect(page.getByRole("row", { name: /December/ })).toContainText("6 of 8");
    await expect(
      page.getByRole("region", { name: "Moved most often" }),
    ).toContainText("Moved 3 times, mostly “No time”");

    await page.getByRole("button", { name: "Decide about File taxes" }).click();
    await page.getByRole("button", { name: "Do it today" }).click();
    await expect(page.locator(".today-list__name")).toHaveText(["File taxes"]);
  });
});

test.describe("Insights - Coach report", () => {
  test("should render the latest AI report", async ({ page }) => {
    await mockInsights(page, { stats: richStats, latest: sampleInsight });
    await openInsightsView(page, "coach");

    await expect(
      page.getByText("You are mostly on track this month."),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "On track" }),
    ).toBeVisible();
    await expect(page.getByText("Morning run is at 75%")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Slipping" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Procrastination flags" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Suggestions" }),
    ).toBeVisible();
    await expect(
      page.getByText("Block a weekend morning for taxes"),
    ).toBeVisible();
  });

  test("should render call reminders when the report includes them", async ({
    page,
  }) => {
    await mockInsights(page, { stats: richStats, latest: insightWithCalls });
    await openInsightsView(page, "coach");

    await expect(
      page.getByRole("heading", { name: "Calls to make" }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Grandma hasn't been called this period — it resets on the 15th",
      ),
    ).toBeVisible();
    await expect(
      page.getByText("Uncle Raj has been missed two months running"),
    ).toBeVisible();
  });

  test("should hide the calls section for reports without callReminders", async ({
    page,
  }) => {
    // Reports stored before the Calls feature have no callReminders field
    await mockInsights(page, { stats: richStats, latest: sampleInsight });
    await openInsightsView(page, "coach");

    await expect(
      page.getByText("You are mostly on track this month."),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Calls to make" }),
    ).not.toBeVisible();
  });

  test("should generate a fresh report on demand", async ({ page }) => {
    await mockInsights(page, { stats: richStats, latest: null });
    await page.route("**/insights/generate", (route) =>
      route.fulfill({ json: sampleInsight }),
    );
    await openInsightsView(page, "coach");

    await expect(page.getByText("No AI report yet")).toBeVisible();

    const generateBtn = page.getByRole("button", { name: "Write a new report" });
    await expect(generateBtn).toBeEnabled();
    await generateBtn.click();

    await expect(
      page.getByText("You are mostly on track this month."),
    ).toBeVisible();
    await expect(page.getByText("No AI report yet")).not.toBeVisible();
  });
});

test.describe("Insights - One small change", () => {
  test("should offer a smaller version of the hardest weekday and show it on Today", async ({
    page,
  }) => {
    await cleanGoals();
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
      new Date().getDay()
    ];
    await createGoal("Improve Health", [
      { name: "Morning run", status: "under_progress" },
    ]);
    const header = await createHeader("One Step At A Time");
    await createTask({
      name: "Morning run",
      headerId: header._id,
      ecd: { type: "day_of_week", value: [weekday] },
    });
    const habit = { ...richStats.habits[0], missedByDow: { [weekday]: 3 } };
    await mockInsights(page, {
      stats: { ...richStats, habits: [habit] },
      latest: null,
    });
    await page.reload();
    await waitForPageLoad(page);
    await openInsightsView(page);

    const offer = page.getByRole("region", { name: "One small change" });
    await expect(offer).toContainText("slips");
    await offer.getByRole("textbox").fill("10 minutes");
    await offer.getByRole("button", { name: /smaller$/ }).click();
    await expect(offer).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Smaller days" }),
    ).toContainText("10 minutes");

    await openView(page, "today");
    await expect(page.locator(".today-list__target")).toContainText(
      "10 minutes is enough today",
    );
  });
});

test.describe("Insights - Fresh start", () => {
  const freshBtn = (page: Page) => page.locator(".insights-restart-btn");
  const dialog = (page: Page) => page.locator(".confirm-modal");
  const confirm = (page: Page) =>
    dialog(page).getByRole("button", { name: "Start fresh" }).click();

  /** Mocks POST /restart (GET falls through) and records each body. */
  async function mockRestart(page: Page, opts: { error?: string } = {}) {
    const bodies: unknown[] = [];
    await page.route("**/restart", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      bodies.push(route.request().postDataJSON());
      return opts.error
        ? route.fulfill({ status: 500, json: { error: opts.error } })
        : route.fulfill({
            status: 201,
            json: {
              _id: "r1",
              date: "2026-12-22",
              restartedAt: new Date().toISOString(),
            },
          });
    });
    return bodies;
  }

  test("should say what stays, and do nothing on cancel", async ({ page }) => {
    await mockInsights(page, { stats: richStats, latest: null });
    const sent = await mockRestart(page);
    await openInsightsView(page);

    await freshBtn(page).click();
    await expect(dialog(page)).toContainText("Start fresh from today?");
    await expect(dialog(page)).toContainText("Your beads, best streaks, counts");
    await dialog(page).getByRole("button", { name: "Cancel" }).click();

    await expect(dialog(page)).not.toBeVisible();
    expect(sent).toHaveLength(0);
  });

  test("should show an error and keep the stats when it fails", async ({
    page,
  }) => {
    await mockInsights(page, { stats: richStats, latest: null });
    const sent = await mockRestart(page, { error: "Failed to restart" });
    await openInsightsView(page);

    await freshBtn(page).click();
    await confirm(page);

    await expect(
      page.getByText("Insights error: Failed to restart"),
    ).toBeVisible();
    await expect(page.locator(".insights-habit-card")).toHaveCount(1);
    expect(sent).toEqual([{ confirm: true }]);
  });

  test("should show the day on Today and leave every count alone", async ({
    page,
  }) => {
    let restart: object | null = null;
    await page.route("**/restart", (route) => {
      if (route.request().method() === "POST") {
        restart = {
          _id: "r1",
          date: dateKey(0),
          restartedAt: new Date().toISOString(),
        };
      }
      return route.fulfill({ json: restart });
    });
    await cleanCounts();
    await createCount({ habitName: "Dhun", date: dateKey(-1), count: 785, minutes: 10 });
    await createCount({ habitName: "Dhun", date: dateKey(-1), count: 2400, minutes: null });
    await mockInsights(page, { stats: emptyStats, latest: null });
    await page.reload();
    await waitForPageLoad(page);
    await openInsightsView(page);

    await freshBtn(page).click();
    await confirm(page);
    await expect(dialog(page)).not.toBeVisible();
    await expect(freshBtn(page)).toHaveText("Start fresh");

    await openView(page, "today");
    await expect(page.locator(".today-list__restart")).toContainText(
      "Restarted from",
    );
    await expect(page.locator(".today-list__restart-day")).toContainText(
      "Day 1",
    );
    expect(await getCounts()).toHaveLength(2);
    await openView(page, "counter");
    await expect(page.locator(".counter-panel__average")).toHaveText("About 785");
    await cleanCounts();
  });
});

test.describe("Insights - Journal", () => {
  /** Answer POST /insights/journal; returns the bodies it was sent. */
  async function mockSummarize(
    page: Page,
    reply: { status?: number; json: object } | "hang",
  ) {
    const posted: unknown[] = [];
    await page.route("**/insights/journal", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      posted.push(route.request().postDataJSON());
      if (reply === "hang") return; // never answers — the request stays out
      return route.fulfill({ status: reply.status ?? 201, json: reply.json });
    });
    return posted;
  }

  test("should show the empty state when nothing was done today", async ({
    page,
  }) => {
    await mockInsights(page, { stats: emptyStats, latest: null });
    const posted = await mockSummarize(page, { json: summarizedDay });
    await openInsightsView(page, "coach");

    await expect(page.getByRole("heading", { name: "Today in words" })).toBeVisible();
    await expect(page.getByText("Nothing ticked off yet today")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Summarize" }),
    ).not.toBeVisible();
    await expect(page.getByRole("button", { name: "Copy" })).not.toBeVisible();
    expect(posted).toHaveLength(0);
  });

  test("should ask the server for the browser's local day and time zone", async ({
    page,
  }) => {
    await mockInsights(page, { stats: emptyStats, latest: null });
    const request = page.waitForRequest("**/insights/journal*");
    await openInsightsView(page, "coach");

    const url = new URL((await request).url());
    expect(url.searchParams.get("date")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(url.searchParams.get("tz")).toBeTruthy();
  });

  test("should list today's done tasks under project headings while the summary is written", async ({
    page,
  }) => {
    await mockInsights(page, { stats: emptyStats, latest: null, journal: busyDay });
    await mockSummarize(page, "hang");
    await openInsightsView(page, "coach");

    const journal = page.locator(".insights-journal");
    await expect(journal.locator(".readme-heading__count")).toHaveText("3");
    await expect(
      journal.locator(".insights-journal__name"),
    ).toHaveText(["Task At Hand", "I-140"]);
    await expect(journal.getByText("Email BAL")).toBeVisible();
    await expect(
      journal.getByText("Writing today's summary — this can take a minute."),
    ).toBeVisible();
    await expect(journal.getByRole("button", { name: "Summarizing…" })).toBeDisabled();
  });

  test("should write the summary on its own and show it", async ({ page }) => {
    await mockInsights(page, { stats: emptyStats, latest: null, journal: busyDay });
    const posted = await mockSummarize(page, { json: summarizedDay });
    await openInsightsView(page, "coach");

    const journal = page.locator(".insights-journal");
    await expect(
      journal.getByText("Contacted BAL about premium processing."),
    ).toBeVisible();
    await expect(journal.getByText("Email BAL")).not.toBeVisible();
    await expect(journal.getByRole("button", { name: "Refresh" })).toBeVisible();
    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({ date: expect.any(String), tz: expect.any(String) });
  });

  test("should show a stored summary without writing a new one", async ({
    page,
  }) => {
    await mockInsights(page, {
      stats: emptyStats,
      latest: null,
      journal: summarizedDay,
    });
    const posted = await mockSummarize(page, { json: summarizedDay });
    await openInsightsView(page, "coach");

    await expect(
      page.getByText("Contacted BAL about premium processing."),
    ).toBeVisible();
    expect(posted).toHaveLength(0);
  });

  test("should rewrite a summary that is out of date", async ({ page }) => {
    await mockInsights(page, {
      stats: emptyStats,
      latest: null,
      journal: { ...summarizedDay, stale: true },
    });
    const posted = await mockSummarize(page, { json: summarizedDay });
    await openInsightsView(page, "coach");

    await expect(page.getByRole("button", { name: "Refresh" })).toBeEnabled();
    expect(posted).toHaveLength(1);
    await expect(
      page.getByText("You've ticked off more since this was written"),
    ).not.toBeVisible();
  });

  test("should rewrite on Refresh", async ({ page }) => {
    await mockInsights(page, {
      stats: emptyStats,
      latest: null,
      journal: summarizedDay,
    });
    const posted = await mockSummarize(page, { json: summarizedDay });
    await openInsightsView(page, "coach");

    await page.getByRole("button", { name: "Refresh" }).click();
    await expect(page.getByRole("button", { name: "Refresh" })).toBeEnabled();
    expect(posted).toHaveLength(1);
  });

  test("should copy the shown journal as plain text", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await mockInsights(page, {
      stats: emptyStats,
      latest: null,
      journal: summarizedDay,
    });
    await openInsightsView(page, "coach");

    const journal = page.locator(".insights-journal");
    await journal.getByRole("button", { name: "Copy", exact: true }).click();
    await expect(journal.getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      [
        "Task At Hand:",
        "- Web: dates are easier to read, and any task can be duplicated with one click.",
        "",
        "I-140:",
        "- Contacted BAL about premium processing.",
      ].join("\n"),
    );
    // Back to "Copy" after a moment
    await expect(
      journal.getByRole("button", { name: "Copy", exact: true }),
    ).toBeVisible();
  });

  test("should say so when the journal can't be copied", async ({ page }) => {
    await mockInsights(page, {
      stats: emptyStats,
      latest: null,
      journal: summarizedDay,
    });
    await openInsightsView(page, "coach");
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error("denied"));
    });

    await page.getByRole("button", { name: "Copy", exact: true }).click();
    await expect(page.getByRole("button", { name: "Couldn't copy" })).toBeVisible();
  });

  test("should show why the summary failed and keep the task list", async ({
    page,
  }) => {
    await mockInsights(page, { stats: emptyStats, latest: null, journal: busyDay });
    await mockSummarize(page, {
      status: 503,
      json: { error: "The AI model is busy right now. Try again in a minute." },
    });
    await openInsightsView(page, "coach");

    await expect(
      page.getByText("Today in words: The AI model is busy right now."),
    ).toBeVisible();
    await expect(page.getByText("Email BAL")).toBeVisible();
    await expect(page.getByText("not summarized yet")).toBeVisible();
    await expect(page.getByRole("button", { name: "Summarize" })).toBeEnabled();
  });
});
