/**
 * Today: the landing page. One flat list of the open tasks due today or
 * earlier (dated today/overdue, or recurring and due today) — no headers,
 * dates, edit, delete, move or repeat info. A row is a checkbox and the
 * task name; ticking it marks the task done and moves it to "Done today",
 * where only its Undo button undoes it. The sky above has a bead per task due, and the week's
 * habits sit beside the list; ticking the last task turns the list into "Day complete".
 * After a fresh start (POST /restart) a "Restarted from <date>" line with a
 * day count and that day's encouragement sits under the list. A standing
 * quote is on the page every day. Ticking a habit whose missed day is still
 * open for a make-up first asks "Make up <day> too?".
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanDatabase,
  createHeader,
  createTask,
  dateKey,
  getArchiveEvents,
  getTasks,
  restartDateLabel,
  runCron,
  openView,
  todayTitle,
  waitForPageLoad,
  dragRowOnto,
} from "./helpers";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const todayWeekday = () => WEEKDAYS[new Date().getDay()];
const otherWeekday = () => WEEKDAYS[(new Date().getDay() + 1) % 7];

const todayRows = (page: Page) => page.locator(".today-list__row");
const todayNames = (page: Page) => page.locator(".today-list__name");
const doneNames = (page: Page) => page.locator(".today-done__name");
const headline = (page: Page) => page.locator(".sky__line");
const litBeads = (page: Page) => page.locator(".sky__bead--lit");

async function openToday(page: Page) {
  await page.goto("/");
  await waitForPageLoad(page, { view: "today" });
}

test.beforeEach(async () => {
  await cleanDatabase();
});

test.describe("Today - Landing page", () => {
  test("should open on Today", async ({ page }) => {
    await openToday(page);
    await expect(page.locator(".page-header__title")).toHaveText(todayTitle());
    await expect(page.locator(".today-nav-btn")).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("should show the lawn mower quote", async ({ page }) => {
    await openToday(page);
    await expect(page.locator(".today-list__quote")).toHaveText(
      "“If you want to be a lawn mower, be the best lawn mower”",
    );
  });

  test("should show an empty state when nothing is due", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Later task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(2) },
    });
    await openToday(page);
    await expect(page.getByText("Nothing due today.")).toBeVisible();
    await expect(todayRows(page)).toHaveCount(0);
    await expect(page.locator(".sky__bead")).toHaveCount(0);
  });
});

test.describe("Today - Which tasks", () => {
  test("should list open tasks due today or earlier and nothing else", async ({
    page,
  }) => {
    const work = await createHeader("Work");
    const home = await createHeader("Home");
    await createTask({
      name: "Due today",
      headerId: work._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await createTask({
      name: "Overdue",
      headerId: work._id,
      ecd: { type: "date", value: dateKey(-3) },
    });
    await createTask({
      name: "Weekly today",
      headerId: home._id,
      ecd: { type: "day_of_week", value: [todayWeekday()] },
    });
    // Not on Today:
    await createTask({
      name: "Tomorrow",
      headerId: work._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createTask({ name: "Undated", headerId: work._id });
    await createTask({
      name: "Weekly other day",
      headerId: home._id,
      ecd: { type: "day_of_week", value: [otherWeekday()] },
    });
    await createTask({
      name: "Done today",
      headerId: home._id,
      ecd: { type: "date", value: dateKey(0) },
      done: true,
    });

    await openToday(page);
    // The todo's order (header order, then task order) — no re-sorting.
    await expect(todayNames(page)).toHaveText([
      "Due today",
      "Overdue",
      "Weekly today",
    ]);
    await expect(page.locator(".today-nav-btn .app-nav__count")).toHaveText(
      "3",
    );
    // The task ticked earlier today counts towards the day.
    await expect(headline(page)).toHaveText("3 to go. The sun moves with every tick.");
    await expect(page.locator(".sky__bead")).toHaveCount(4);
    await expect(litBeads(page)).toHaveCount(1);
  });

  test("should show only a grip, a checkbox and the name — no headers, dates or actions", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Write report",
      headerId: header._id,
      notes: "Some notes",
      ecd: { type: "date", value: dateKey(-1) },
    });
    await openToday(page);

    const row = todayRows(page).first();
    await expect(row).toHaveText("Write report");
    await expect(row.getByRole("button")).toHaveCount(2);
    await expect(
      row.getByRole("button", { name: "Reorder Write report" }),
    ).toBeVisible();
    await expect(
      row.getByRole("button", { name: 'Mark "Write report" as done' }),
    ).toBeVisible();
    await expect(page.locator(".readme-heading__text")).toHaveCount(0);
    await expect(page.locator(".task-card__ecd")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add header" })).toHaveCount(
      0,
    );
  });
});

test.describe("Today - Reorder", () => {
  test("should reorder a header's tasks by their grip, saved as that header's order", async ({
    page,
  }) => {
    const work = await createHeader("Work");
    const home = await createHeader("Home");
    for (const name of ["Write report", "Plan sprint", "Send invoice"]) {
      await createTask({
        name,
        headerId: work._id,
        ecd: { type: "date", value: dateKey(0) },
      });
    }
    await createTask({
      name: "Fix sink",
      headerId: home._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await openToday(page);
    const row = (name: string) => todayRows(page).filter({ hasText: name });

    await expect(todayNames(page)).toHaveText([
      "Write report",
      "Plan sprint",
      "Send invoice",
      "Fix sink",
    ]);

    // One drag moves Send invoice to the top of Work's tasks
    await dragRowOnto(page, row("Send invoice"), row("Write report"));
    await expect(todayNames(page)).toHaveText([
      "Send invoice",
      "Write report",
      "Plan sprint",
      "Fix sink",
    ]);
    await expect
      .poll(async () =>
        (await getTasks(work._id)).map((t: { name: string }) => t.name),
      )
      .toEqual(["Send invoice", "Write report", "Plan sprint"]);
  });

  test("should keep a task among its own header's tasks", async ({ page }) => {
    const work = await createHeader("Work");
    const home = await createHeader("Home");
    await createTask({
      name: "Write report",
      headerId: work._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await createTask({
      name: "Fix sink",
      headerId: home._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await openToday(page);
    const row = (name: string) => todayRows(page).filter({ hasText: name });

    // Dragging Home's task above Work's does nothing…
    await dragRowOnto(page, row("Fix sink"), row("Write report"));
    await page.waitForTimeout(500);
    await expect(todayNames(page)).toHaveText(["Write report", "Fix sink"]);

    // …and the keyboard says why
    await row("Fix sink").locator(".grip-btn").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await expect(
      page.getByText("Fix sink moves only among the other Home tasks."),
    ).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(todayNames(page)).toHaveText(["Write report", "Fix sink"]);
  });
});

test.describe("Today - Mark done", () => {
  test("should mark a task done and move it to Done today", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "First",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await createTask({
      name: "Second",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await openToday(page);

    await page.getByRole("button", { name: 'Mark "First" as done' }).click();
    // It shows as progress at once, and the row moves a moment later
    await expect(litBeads(page)).toHaveCount(1);
    await expect(headline(page)).toContainText("1 to go.");
    await expect(todayNames(page)).toHaveText(["Second"]);
    await expect(doneNames(page)).toHaveText(["First"]);

    await expect
      .poll(async () =>
        (await getTasks(header._id)).find(
          (t: { name: string }) => t.name === "First",
        ).done,
      )
      .toBe(true);

    // The Tasks page still has it, now done.
    await page.locator(".tasks-nav-btn").click();
    await expect(
      page.locator(".task-card", { hasText: "First" }),
    ).toHaveClass(/task-card--done/);
  });

  test("should undo a tick from Done today", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Call bank",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
      done: true,
    });
    await openToday(page);

    // A click on the row itself leaves the task done
    await doneNames(page).click();
    await expect(doneNames(page)).toHaveText(["Call bank"]);
    await expect(todayNames(page)).toHaveCount(0);
    expect((await getTasks(header._id))[0].done).toBe(true);

    await page.getByRole("button", { name: 'Undo "Call bank"' }).click();
    await expect(todayNames(page)).toHaveText(["Call bank"]);
    await expect(doneNames(page)).toHaveCount(0);
    await expect(litBeads(page)).toHaveCount(0);
    await expect
      .poll(async () => (await getTasks(header._id))[0].done)
      .toBe(false);
  });

  test("should turn the list into Day complete on the last tick", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    for (const name of ["First", "Second"]) {
      await createTask({
        name,
        headerId: header._id,
        ecd: { type: "date", value: dateKey(0) },
      });
    }
    await openToday(page);
    const complete = page.locator(".today-complete");
    await expect(complete).toHaveCount(0);

    // Two quick ticks: the first one's refetch must not bring a row back
    await page.getByRole("button", { name: 'Mark "First" as done' }).click();
    await page.getByRole("button", { name: 'Mark "Second" as done' }).click();

    await expect(complete).toBeVisible();
    // Ticked moments apart, the two can reach the server in either order
    await expect(complete.locator(".today-done__name")).toHaveCount(2);
    for (const name of ["First", "Second"])
      await expect(
        complete.locator(".today-done__name", { hasText: name }),
      ).toBeVisible();
    await expect(headline(page)).toHaveText("Everything you planned is done.");
    await expect(
      page.locator(".today-nav-btn .app-nav__complete"),
    ).toBeVisible();
    await expect(page.locator(".today-nav-btn .app-nav__count")).toHaveCount(0);

    // Still there after a reload, and an undo reopens the day
    await page.reload();
    await expect(complete).toBeVisible();
    await page.getByRole("button", { name: 'Undo "Second"' }).click();
    await expect(complete).toHaveCount(0);
    await expect(todayNames(page)).toHaveText(["Second"]);
  });

  test("should put the row back when the save fails", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Call bank",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await openToday(page);
    await page.route("**/tasks/*", (route) =>
      route.request().method() === "PUT" ? route.abort() : route.fallback(),
    );

    await page
      .getByRole("button", { name: 'Mark "Call bank" as done' })
      .click();
    await expect(page.locator(".app-action-error")).toBeVisible();
    await expect(todayNames(page)).toHaveText(["Call bank"]);
    await expect(litBeads(page)).toHaveCount(0);
  });

  test("should return to Today from Tasks and from a panel", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Call bank",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await openToday(page);

    await page.locator(".tasks-nav-btn").click();
    await expect(page.locator(".page-header__title")).toHaveText("Tasks");
    await page.locator(".today-nav-btn").click();
    await expect(todayNames(page)).toHaveText(["Call bank"]);

    await page.locator(".goals-nav-btn").click();
    await expect(page.locator(".page-header__title")).toHaveText("Goals");
    await page.locator(".today-nav-btn").click();
    await expect(page.locator(".page-header__title")).toHaveText(todayTitle());
  });
});

test.describe("Today - Make-up", () => {
  /**
   * A daily "One Step At A Time" habit that last night's run scored as a
   * miss: created today, never ticked, then cron archives yesterday. Cron
   * resets it, so it is due and undone on Today with yesterday open.
   */
  async function missedHabit(name: string) {
    const header = await createHeader("One Step At A Time");
    const task = await createTask({
      name,
      headerId: header._id,
      ecd: { type: "day_of_week", value: [...WEEKDAYS] },
    });
    await runCron();
    return { header, task };
  }

  // Streaks are matched by name and the archive outlives cleanDatabase, so a
  // name reused by an earlier run could surface that run's habit instead.
  const unique = (name: string) => `${name} ${Date.now()}`;
  // Cron dates are UTC: the miss it archived is yesterday in UTC.
  const utcYesterday = () =>
    new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  const makeUpsFor = async (taskId: string) =>
    (await getArchiveEvents("habit_makeup")).filter(
      (e: { taskId: string }) => e.taskId === taskId,
    );

  test("should offer the rescue on the row, ask on the tick and record the make-up", async ({
    page,
  }) => {
    const name = unique("Today makeup habit");
    const { header, task } = await missedHabit(name);
    await openToday(page);

    // Before the tick the row says how to save the streak, never "0"
    const row = todayRows(page).filter({ hasText: name });
    await expect(row.locator(".today-list__streak")).toHaveText("1");
    await expect(row.locator(".today-list__rescue")).toHaveText(
      "Do it twice today to save this streak",
    );

    await page
      .getByRole("button", { name: `Mark "${name}" as done` })
      .click();
    const dialog = page.locator(".makeup-modal");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(name);
    await expect(dialog.locator("#makeup-modal-title")).toHaveText(
      /^Did you do (yesterday|\w{3})'s too\?$/,
    );

    await dialog.getByRole("button", { name: /^Yes, I did both/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(todayRows(page)).toHaveCount(0);
    // Yesterday and today both count, at once
    await expect(page.locator(".today-complete")).toContainText("1 → 2");

    const [stored] = await getTasks(header._id);
    expect(stored.done).toBe(true);
    // The make-up is sent after the tick settles: poll rather than race it
    await expect
      .poll(async () => (await makeUpsFor(task._id)).length)
      .toBe(1);
    const makeUps = await makeUpsFor(task._id);
    expect(makeUps[0].dueDate).toBe(utcYesterday());
  });

  test("should tick only today on No, just today", async ({
    page,
  }) => {
    const name = unique("Today decline habit");
    const { header, task } = await missedHabit(name);
    await openToday(page);

    await page
      .getByRole("button", { name: `Mark "${name}" as done` })
      .click();
    await page
      .locator(".makeup-modal")
      .getByRole("button", { name: /^No, just today/ })
      .click();

    await expect(page.locator(".makeup-modal")).toHaveCount(0);
    await expect(todayRows(page)).toHaveCount(0);
    await expect(page.locator(".today-complete")).toContainText("New start: 1");
    const [stored] = await getTasks(header._id);
    expect(stored.done).toBe(true);
    expect(await makeUpsFor(task._id)).toHaveLength(0);
  });

  test("should leave the habit untouched when the dialog is dismissed", async ({
    page,
  }) => {
    const name = unique("Today dismiss habit");
    const { header, task } = await missedHabit(name);
    await openToday(page);

    await page
      .getByRole("button", { name: `Mark "${name}" as done` })
      .click();
    await expect(page.locator(".makeup-modal")).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(page.locator(".makeup-modal")).toHaveCount(0);
    await expect(todayNames(page)).toHaveText([name]);
    const [stored] = await getTasks(header._id);
    expect(stored.done).toBe(false);
    expect(await makeUpsFor(task._id)).toHaveLength(0);
  });

  test("should not ask when the habit has no missed day open", async ({
    page,
  }) => {
    const name = unique("Today fresh habit");
    const header = await createHeader("One Step At A Time");
    await createTask({
      name,
      headerId: header._id,
      ecd: { type: "day_of_week", value: [...WEEKDAYS] },
    });
    await openToday(page);

    await expect(
      todayRows(page).filter({ hasText: name }).locator(".today-list__rescue"),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: `Mark "${name}" as done` })
      .click();
    await expect(todayRows(page)).toHaveCount(0);
    await expect(page.locator(".makeup-modal")).toHaveCount(0);
  });
});

test.describe("Today - Streaks and the week", () => {
  // Thursday of a fixed week, so the strip has past days and days to come
  const NOW = new Date(2026, 5, 18, 12, 0, 0);
  const day = (d: number) => `2026-06-${String(d).padStart(2, "0")}`;

  async function habitWithHistory(page: Page) {
    const header = await createHeader("One Step At A Time");
    await createTask({
      name: "Read 1 page",
      headerId: header._id,
      ecd: { type: "day_of_week", value: [...WEEKDAYS] },
    });
    await page.clock.setFixedTime(NOW);
    await page.route("**/insights/stats?*", (route) =>
      route.fulfill({
        json: {
          habits: [
            {
              taskName: "Read 1 page",
              headerName: "One Step At A Time",
              currentStreak: 6,
              longestStreak: 9,
              makeUp: null,
              recentResults: [12, 13, 14, 15, 16, 17].map((d) => ({
                dueDate: day(d),
                completed: true,
              })),
            },
          ],
        },
      }),
    );
  }

  test("should show the next target before the tick and grow the streak on it", async ({
    page,
  }) => {
    await habitWithHistory(page);
    // The save is answered here: the server would stamp the real date
    await page.route("**/tasks/*", (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({ json: {} })
        : route.fallback(),
    );
    let ticked = false;
    await page.route("**/tasks?headerId=*", async (route) => {
      const res = await route.fetch();
      const tasks = await res.json();
      await route.fulfill({
        json: ticked
          ? tasks.map((t: object) => ({
              ...t,
              done: true,
              doneAt: NOW.toISOString(),
            }))
          : tasks,
      });
    });
    await openToday(page);

    const row = todayRows(page).first();
    await expect(row.locator(".today-list__streak")).toHaveText("6");
    await expect(row.locator(".today-flame--lit")).toHaveCount(0);
    await expect(row.locator(".today-list__target")).toHaveText("1 day to 7");

    ticked = true;
    await page
      .getByRole("button", { name: 'Mark "Read 1 page" as done' })
      .click();
    const complete = page.locator(".today-complete");
    await expect(complete).toContainText("6 → 7");
    await expect(complete.locator(".today-done__milestone")).toHaveText(
      "Milestone",
    );
    await expect(page.locator(".moment")).toContainText("7 days of Read 1 page");
    // The todo shows the same number
    await page.locator(".tasks-nav-btn").click();
    await expect(page.locator(".task-card__streak")).toHaveText("🔥 7");
  });

  test("should show the habits kept on each day of this week", async ({
    page,
  }) => {
    await habitWithHistory(page);
    await openToday(page);

    const marks = page.locator(".today-week__mark");
    await expect(marks).toHaveCount(7);
    await expect(marks.nth(0)).toHaveAttribute(
      "aria-label",
      "Monday, 1 of 1 habits kept",
    );
    await expect(marks.nth(3)).toHaveAttribute(
      "aria-label",
      "Today, 0 of 1 habits kept",
    );
    await expect(marks.nth(4)).toHaveAttribute(
      "aria-label",
      "Friday, still to come",
    );
  });

  test("should show no week strip without a habit", async ({ page }) => {
    await page.route("**/insights/stats?*", (route) =>
      route.fulfill({ json: { habits: [] } }),
    );
    const header = await createHeader("Work");
    await createTask({
      name: "Call bank",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await openToday(page);
    await expect(headline(page)).toContainText("1 to go.");
    await expect(page.locator(".today-week")).toHaveCount(0);
  });
});

test.describe("Today - Restart line", () => {
  const restartLine = (page: Page) => page.locator(".today-list__restart");

  test("should show the restart date in bold after a restart", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Fresh task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    // Mocked: a real one would also start the other tests' streaks again
    await page.route("**/restart", (route) =>
      route.fulfill({
        json: {
          _id: "r1",
          date: dateKey(0),
          restartedAt: new Date().toISOString(),
        },
      }),
    );
    await openToday(page);

    await expect(restartLine(page)).toContainText("Restarted from");
    await expect(restartLine(page).locator("strong")).toHaveText(
      restartDateLabel(dateKey(0)),
    );
    await expect(page.locator(".today-list__restart-day")).toContainText(
      "Day ",
    );
    await expect(page.locator(".today-list__restart-message")).not.toBeEmpty();
    // The line sits under the list, which is unaffected.
    await expect(todayNames(page)).toHaveText(["Fresh task"]);
  });

  test("should count the days since the restart and show that day's message", async ({
    page,
  }) => {
    await page.route("**/restart", (route) =>
      route.fulfill({
        json: {
          _id: "r1",
          date: dateKey(-2),
          restartedAt: new Date().toISOString(),
        },
      }),
    );
    await openToday(page);

    // Shown on the empty state too — nothing is due here.
    await expect(page.getByText("Nothing due today.")).toBeVisible();
    await expect(restartLine(page).locator("strong")).toHaveText(
      restartDateLabel(dateKey(-2)),
    );
    await expect(page.locator(".today-list__restart-day")).toHaveText(
      " · Day 3",
    );
    await expect(page.locator(".today-list__restart-message")).toHaveText(
      "You don't have to be perfect, just consistent.",
    );
  });

  test("should show no restart line when there has never been a restart", async ({
    page,
  }) => {
    await page.route("**/restart", (route) => route.fulfill({ json: null }));
    await openToday(page);

    await expect(page.getByText("Nothing due today.")).toBeVisible();
    await expect(restartLine(page)).toHaveCount(0);
  });
});

test.describe("Today - The rest of the day", () => {
  test("should tick the next task from any page", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Call bank",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await openToday(page);
    await expect(page.locator(".sky__next")).toHaveCount(0);

    await openView(page, "goals");
    await expect(page.locator(".sky__next")).toContainText("Next: Call bank");
    await page.locator(".sky__next-btn").click();
    await expect(page.locator(".sky__next")).toHaveCount(0);
    await expect
      .poll(async () => (await getTasks(header._id))[0].done)
      .toBe(true);
  });

  test("should add a task for today without leaving the page", async ({
    page,
  }) => {
    await createHeader("Work");
    await openToday(page);
    await page.getByRole("button", { name: "Add something" }).click();
    await page.getByPlaceholder("Task name…").fill("Buy milk");
    await page
      .locator(".add-modal")
      .getByRole("button", { name: "Add task", exact: true })
      .click();
    await expect(todayNames(page)).toHaveText(["Buy milk"]);
  });

  test("should lead a finished day on to Goals and the Journal", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Call bank",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
      done: true,
    });
    await openToday(page);
    await page.getByRole("button", { name: "See what it built" }).click();
    await expect(page.locator(".app-view--goals")).toBeVisible();
    await openView(page, "today");
    await page.getByRole("button", { name: "Close the day" }).click();
    await expect(page.locator(".app-view--journal")).toBeVisible();
  });
});
