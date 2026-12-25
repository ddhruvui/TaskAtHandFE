/**
 * UI shell & design-system behaviour: sidebar navigation, page headers,
 * colour theme, due-date flags, hover-revealed row actions, shared dialog
 * behaviour, the dismissible action error, By Date labels and the phone
 * layout. Feature flows live in their own specs; this file covers what the
 * redesign added around them.
 */

import { test, expect } from "@playwright/test";
import {
  cleanDatabase,
  createHeader,
  createTask,
  dateKey,
  withDate,
  getTask,
  openView,
  todayTitle,
  toggleTaskDone,
  waitForPageLoad,
  viewTasksBy,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await page.goto("/");
  await waitForPageLoad(page);
});

const pageTitle = (page: import("@playwright/test").Page) =>
  page.locator(".page-header__title");

test.describe("UI - App shell", () => {
  test("should show the brand and every view in the sidebar, in order", async ({
    page,
  }) => {
    await expect(page.locator("h1", { hasText: "Task At Hand" })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Pages" });
    await expect(nav.locator(".app-nav__label:visible")).toHaveText([
      "Today",
      "Tasks",
      "Goals",
      "Insights",
      "Journal",
      "People",
      "Time away",
      "Reminders",
      "Theme: System",
    ]);
  });

  test("should give every feature a place that opens", async ({ page }) => {
    const places = {
      todo: ".app__toolbar",
      projects: ".projects-panel",
      lists: ".events-panel",
      goals: ".goals-panel",
      dreams: ".affirmations-panel",
      patterns: ".insights-panel",
      alltime: ".insights-panel",
      coach: ".insights-journal",
      journal: ".journal-panel",
      people: ".lifeevents-panel",
      away: ".oncall-panel",
      reminders: ".reminders-panel",
      today: ".today-list__quote",
    } as const;
    for (const [view, part] of Object.entries(places)) {
      await openView(page, view as keyof typeof places);
      await expect(page.locator(part).first()).toBeVisible();
    }
    await openView(page, "people");
    await expect(page.locator(".calls-panel")).toBeVisible();
    await openView(page, "away");
    await expect(page.locator(".vacation-panel")).toBeVisible();
    await expect(page.locator(".app-nav__item[aria-current]")).toHaveCount(1);
  });

  test("should open on Today, marked current and titled", async ({ page }) => {
    await page.reload();
    await waitForPageLoad(page, { view: "today" });
    await expect(page.locator(".today-nav-btn")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(pageTitle(page)).toHaveText(todayTitle());
    await expect(page.locator(".tasks-nav-btn")).not.toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("should mark Tasks current and titled once opened", async ({ page }) => {
    await expect(page.locator(".tasks-nav-btn")).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(pageTitle(page)).toHaveText("Tasks");
  });

  test("should count open tasks in the sidebar and due ones on the page", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Today task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await createTask({
      name: "Late task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(-2) },
    });
    await createTask({
      name: "Later task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(3) },
    });
    await createTask({ name: "Done task", headerId: header._id, done: true });
    await page.reload();
    await waitForPageLoad(page);

    // open = today + late + later; due = today + late
    await expect(page.locator(".tasks-nav-btn .app-nav__count")).toHaveText(
      "3",
    );
    await expect(page.locator(".app__summary")).toHaveText(
      "3 open · 2 due",
    );
  });
});

test.describe("UI - Theme", () => {
  test("should cycle system → light → dark and remember the choice", async ({
    page,
  }) => {
    const html = page.locator("html");
    const themeBtn = page.getByRole("button", { name: /^Colour theme/ });
    const bodyBg = () =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    await expect(themeBtn).toHaveAttribute(
      "aria-label",
      "Colour theme: System",
    );
    await expect(html).not.toHaveAttribute("data-theme", /.+/);

    await themeBtn.click();
    await expect(themeBtn).toHaveAttribute("aria-label", "Colour theme: Light");
    await expect(html).toHaveAttribute("data-theme", "light");
    const lightBg = await bodyBg();

    await themeBtn.click();
    await expect(themeBtn).toHaveAttribute("aria-label", "Colour theme: Dark");
    await expect(html).toHaveAttribute("data-theme", "dark");
    expect(await bodyBg()).not.toBe(lightBg);

    // Survives a reload (applied before first paint from localStorage)
    await page.reload();
    await waitForPageLoad(page);
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(themeBtn).toHaveAttribute("aria-label", "Colour theme: Dark");

    await themeBtn.click();
    await expect(themeBtn).toHaveAttribute(
      "aria-label",
      "Colour theme: System",
    );
    await expect(html).not.toHaveAttribute("data-theme", /.+/);
  });
});

test.describe("UI - Task rows", () => {
  test("should flag overdue and due-today dates in words, not just colour", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Late task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(-2) },
    });
    await createTask({
      name: "Today task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await createTask({
      name: "Later task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(3) },
    });
    await page.reload();
    await waitForPageLoad(page);

    const late = getTask(page, "Late task").locator(".task-card__ecd");
    await expect(late).toHaveClass(/task-card__ecd--overdue/);
    await expect(late).toContainText("Overdue");

    const today = getTask(page, "Today task").locator(".task-card__ecd");
    await expect(today).toHaveClass(/task-card__ecd--today/);
    await expect(today).toContainText("Today");

    // Not due yet: no chip (so no urgency flag) — the date reads in the name
    const later = getTask(page, "Later task");
    await expect(later.locator(".task-card__ecd")).toHaveCount(0);
    await expect(later.locator(".task-card__name")).toHaveText(
      withDate("Later task", dateKey(3)),
    );
  });

  test("should drop the overdue flag once the task is done", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Late task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(-2) },
    });
    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Late task");
    await expect(task.locator(".task-card__ecd")).toHaveClass(
      /task-card__ecd--overdue/,
    );

    await toggleTaskDone(page, "Late task");
    await expect(task).toHaveClass(/task-card--done/);
    // Done: the urgency chip goes and the date reads in the name, unflagged
    await expect(task.locator(".task-card__ecd")).toHaveCount(0);
    await expect(task.locator(".task-card__name")).toHaveText(
      withDate("Late task", dateKey(-2)),
    );
    await expect(task).not.toContainText("Overdue");
  });

  test("should keep row actions quiet until the row is hovered", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Hover task", headerId: header._id });
    await page.reload();
    await waitForPageLoad(page);

    const actions = getTask(page, "Hover task").locator(".task-card__actions");
    await page.mouse.move(0, 0);
    await expect(actions).toHaveCSS("opacity", "0");

    await getTask(page, "Hover task").hover();
    await expect(actions).toHaveCSS("opacity", "1");
  });

  test("should keep the heading text exact, with the open count beside it", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Open task", headerId: header._id });
    await createTask({ name: "Done task", headerId: header._id, done: true });
    await page.reload();
    await waitForPageLoad(page);

    const section = page.locator(".readme-section", { hasText: "Work" });
    await expect(section.locator(".readme-heading__text")).toHaveText("Work");
    await expect(section.locator(".readme-heading__count")).toHaveText("1");
  });

  test("should open the add-task dialog from an empty header's row", async ({
    page,
  }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    await page.getByRole("button", { name: "No tasks yet — add one!" }).click();
    await expect(page.getByPlaceholder("Task name…")).toBeVisible();
    await expect(page.locator(".add-modal__title")).toContainText("Work");
  });
});

test.describe("UI - Dialogs", () => {
  test("should expose modals as named dialogs", async ({ page }) => {
    await page.getByRole("button", { name: "Add header" }).click();
    await expect(
      page.getByRole("dialog", { name: "Add Header" }),
    ).toBeVisible();
  });

  test("should close on Escape even when focus is outside the fields", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Some task", headerId: header._id });
    await page.reload();
    await waitForPageLoad(page);

    const section = page.locator(".readme-section", { hasText: "Work" });
    await section.getByTitle("Add task").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    // Click the title so focus leaves the name input, then Escape
    await page.locator(".add-modal__title").click();
    await expect(page.getByPlaceholder("Task name…")).not.toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
  });

  test("should return focus to the control that opened it", async ({
    page,
  }) => {
    const addHeader = page.getByRole("button", { name: "Add header" });
    await addHeader.click();
    await page.getByPlaceholder("Header name…").press("Escape");
    await expect(page.getByPlaceholder("Header name…")).not.toBeVisible();
    await expect(addHeader).toBeFocused();
  });

  test("should stay open when a drag starts inside and ends on the overlay", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Add header" }).click();
    const input = page.getByPlaceholder("Header name…");
    const box = (await input.boundingBox())!;

    await page.mouse.move(box.x + 10, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(4, 4, { steps: 5 });
    await page.mouse.up();

    await expect(input).toBeVisible();
  });

  test("should start a reason-less delete confirmation on Cancel", async ({
    page,
  }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    await page
      .locator(".readme-section", { hasText: "Work" })
      .getByTitle("Delete header")
      .click();
    await expect(page.locator(".confirm-modal__btn--cancel")).toBeFocused();
  });
});

test.describe("UI - Action errors", () => {
  test("should show a dismissible error when an action fails", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Flaky task", headerId: header._id });
    await page.reload();
    await waitForPageLoad(page);

    await page.route("**/tasks/*", (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({
            status: 500,
            contentType: "application/json",
            body: JSON.stringify({ error: "Server exploded" }),
          })
        : route.continue(),
    );

    await toggleTaskDone(page, "Flaky task");
    const alert = page.locator(".app-action-error");
    await expect(alert).toBeVisible();
    await expect(alert).toHaveAttribute("role", "alert");
    await expect(alert).toContainText("Action failed: Server exploded");

    await page.getByRole("button", { name: "Dismiss error" }).click();
    await expect(alert).not.toBeVisible();
  });
});

test.describe("UI - By date", () => {
  test("should label the sections and tag each task with its header", async ({
    page,
  }) => {
    const work = await createHeader("Work");
    const home = await createHeader("Home");
    await createTask({
      name: "Today task",
      headerId: work._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await createTask({
      name: "Late task",
      headerId: work._id,
      ecd: { type: "date", value: dateKey(-1) },
    });
    await createTask({
      name: "Later task",
      headerId: home._id,
      ecd: { type: "date", value: dateKey(2) },
    });
    await page.reload();
    await waitForPageLoad(page);

    await viewTasksBy(page, "date");
    await expect(page.locator(".bydate-section-label")).toHaveText([
      "Today",
      "Overdue",
      "Upcoming",
    ]);
    await expect(
      getTask(page, "Today task").locator(".task-card__header-tag"),
    ).toHaveText("Work");
    await expect(
      getTask(page, "Later task").locator(".task-card__header-tag"),
    ).toHaveText("Home");
  });

  test("should not tag tasks with their header in the normal list", async ({
    page,
  }) => {
    const work = await createHeader("Work");
    await createTask({ name: "Plain task", headerId: work._id });
    await page.reload();
    await waitForPageLoad(page);

    await expect(
      getTask(page, "Plain task").locator(".task-card__header-tag"),
    ).toHaveCount(0);
  });
});

test.describe("UI - Phone layout", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("should keep five pages in a bottom bar and the rest under More", async ({
    page,
  }) => {
    const bar = page.locator(".app-sidebar");
    const box = (await bar.boundingBox())!;
    expect(Math.round(box.y + box.height)).toBe(844);
    await expect(page.locator(".people-nav-btn")).toBeHidden();

    await page.locator(".app-nav__more-btn").click();
    await page.locator(".people-nav-btn").click();
    await expect(pageTitle(page)).toHaveText("People");
    await expect(page.locator(".people-nav-btn")).toBeHidden();

    for (const view of [
      "today", "todo", "projects", "lists", "goals", "dreams", "counter",
      "patterns", "alltime", "coach", "journal", "away", "reminders",
    ] as const) {
      await openView(page, view);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, view).toBeLessThanOrEqual(0);
    }
  });

  test("should open dialogs as a bottom sheet", async ({ page }) => {
    await page.getByRole("button", { name: "Add header" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // Full width, pinned to the bottom edge (polled: it slides in)
    await expect
      .poll(async () => {
        const box = (await dialog.boundingBox())!;
        return [Math.round(box.width), Math.round(box.y + box.height)];
      })
      .toEqual([390, 844]);
  });
});
