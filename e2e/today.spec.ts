/**
 * Today: the landing page. One flat list of the open tasks due today or
 * earlier (dated today/overdue, or recurring and due today) — no headers,
 * dates, edit, delete, move or repeat info. A row is a checkbox and the
 * task name; ticking it marks the task done and drops it from the list.
 * After a history wipe (POST /restart) a "Restarted from <date>" line with a
 * day count and that day's encouragement sits above the list. A standing
 * quote heads the page every day. Ticking a habit whose missed day is still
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
  restartHistory,
  runCron,
  waitForPageLoad,
  dragRowOnto,
} from "./helpers";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const todayWeekday = () => WEEKDAYS[new Date().getDay()];
const otherWeekday = () => WEEKDAYS[(new Date().getDay() + 1) % 7];

const todayRows = (page: Page) => page.locator(".today-list__row");
const todayNames = (page: Page) => page.locator(".today-list__name");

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
    await expect(page.locator(".page-header__title")).toHaveText("Today");
    await expect(page.locator(".today-nav-btn")).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("should show the lawn mower quote at the top", async ({ page }) => {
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
    await expect(page.getByText("Nothing left for today.")).toBeVisible();
    await expect(todayRows(page)).toHaveCount(0);
    await expect(page.locator(".page-header__description")).toContainText(
      "0 to do",
    );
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
    await expect(page.locator(".page-header__description")).toContainText(
      "3 to do",
    );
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
  test("should mark a task done and drop it from the list", async ({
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
    await expect(todayNames(page)).toHaveText(["Second"]);

    const tasks = await getTasks(header._id);
    expect(tasks.find((t: { name: string }) => t.name === "First").done).toBe(
      true,
    );

    // The Tasks page still has it, now done.
    await page.locator(".tasks-nav-btn").click();
    await expect(
      page.locator(".task-card", { hasText: "First" }),
    ).toHaveClass(/task-card--done/);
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

    await page.locator(".goals-toggle-btn").click();
    await expect(page.locator(".page-header__title")).toHaveText("Goals");
    await page.locator(".today-nav-btn").click();
    await expect(page.locator(".page-header__title")).toHaveText("Today");
    await expect(page.locator(".goals-toggle-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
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

  test("should show the miss on the row, ask on the tick and record the make-up", async ({
    page,
  }) => {
    const name = unique("Today makeup habit");
    const { header, task } = await missedHabit(name);
    await openToday(page);

    // The row says so before the tick: its streak and the open miss
    const row = todayRows(page).filter({ hasText: name });
    await expect(row.locator(".today-list__streak")).toHaveText("🔥 0");
    await expect(row.locator(".today-list__missed")).toHaveText(
      /^Missed (yesterday|\w{3})$/,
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
      todayRows(page).filter({ hasText: name }).locator(".today-list__missed"),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: `Mark "${name}" as done` })
      .click();
    await expect(todayRows(page)).toHaveCount(0);
    await expect(page.locator(".makeup-modal")).toHaveCount(0);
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
    const restart = await restartHistory();
    await openToday(page);

    await expect(restartLine(page)).toContainText("Restarted from");
    await expect(restartLine(page).locator("strong")).toHaveText(
      restartDateLabel(restart.date),
    );
    await expect(page.locator(".today-list__restart-day")).toContainText(
      "Day ",
    );
    await expect(page.locator(".today-list__restart-message")).not.toBeEmpty();
    // The line sits above the list, which is unaffected.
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
          cleared: { taskArchive: 0, archiveSummary: 0, insights: 0, insightStats: 0 },
        },
      }),
    );
    await openToday(page);

    // Shown on the empty state too — nothing is due here.
    await expect(page.getByText("Nothing left for today.")).toBeVisible();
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

    await expect(page.getByText("Nothing left for today.")).toBeVisible();
    await expect(restartLine(page)).toHaveCount(0);
  });
});
