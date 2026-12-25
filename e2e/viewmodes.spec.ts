/**
 * E2E tests for the By Date view mode and panel-toggle exclusivity
 */

import { test, expect } from "@playwright/test";
import {
  cleanDatabase,
  createHeader,
  createTask,
  openView,
  waitForPageLoad,
  getTask,
  dateKey,
  getSection,
  getSectionToggle,
  viewTasksBy,
} from "./helpers";
import { formatDateKey } from "../src/utils/ecd";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const todayDow = DOW[new Date().getDay()];
const otherDow = DOW[(new Date().getDay() + 3) % 7];

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await page.goto("/");
  await waitForPageLoad(page);
});

test.describe("View Modes - By Date", () => {
  test("should group by headers by default and by date from the dropdown", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Today task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await page.reload();
    await waitForPageLoad(page);

    const viewBy = page.getByLabel("View by");
    await expect(viewBy).toHaveValue("headers");
    await expect(viewBy.locator("option")).toHaveText(["Headers", "Date"]);
    await expect(getSection(page, "Work")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add header" }),
    ).toBeVisible();

    await viewTasksBy(page, "date");
    await expect(page.locator(".bydate-section-label")).toHaveText(["Today"]);
    await expect(getSection(page, "Work")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Add header" })).toHaveCount(
      0,
    );

    await viewTasksBy(page, "headers");
    await expect(getSection(page, "Work")).toBeVisible();
  });

  test("should order groups as today first, then past, then future", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Future task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(2) },
    });
    await createTask({
      name: "Old task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(-3) },
    });
    await createTask({
      name: "Older task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(-5) },
    });
    await createTask({
      name: "Today task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await page.reload();
    await waitForPageLoad(page);

    await viewTasksBy(page, "date");

    const groupLabels = page.locator(".readme-heading__text");
    await expect(groupLabels).toHaveText([
      formatDateKey(dateKey(0)),
      formatDateKey(dateKey(-5)),
      formatDateKey(dateKey(-3)),
      formatDateKey(dateKey(2)),
    ]);

    const todayGroup = page.locator(".readme-section", {
      hasText: formatDateKey(dateKey(0)),
    });
    await expect(todayGroup.getByText("Today task")).toBeVisible();
  });

  test("should divide present, past and future with thick dividers", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Today task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await createTask({
      name: "Old task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(-3) },
    });
    await createTask({
      name: "Future task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(2) },
    });
    await page.reload();
    await waitForPageLoad(page);

    await viewTasksBy(page, "date");

    // Three populated sections → two dividers between them
    await expect(page.locator(".bydate-divider")).toHaveCount(2);
  });

  test("should not render dividers when only one section has tasks", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Future task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(2) },
    });
    await page.reload();
    await waitForPageLoad(page);

    await viewTasksBy(page, "date");

    await expect(getTask(page, "Future task")).toBeVisible();
    await expect(page.locator(".bydate-divider")).toHaveCount(0);
  });

  test("should show undated tasks under a No date group last", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Undated task", headerId: header._id });
    await createTask({
      name: "Dated task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await page.reload();
    await waitForPageLoad(page);

    await viewTasksBy(page, "date");

    const groupLabels = page.locator(".readme-heading__text");
    await expect(groupLabels).toHaveText([
      formatDateKey(dateKey(0)),
      "No date",
    ]);

    const noDateGroup = page.locator(".readme-section", { hasText: "No date" });
    await expect(noDateGroup.getByText("Undated task")).toBeVisible();
  });

  test("should exclude done tasks from the by date view", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Done task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
      done: true,
    });
    await createTask({
      name: "Open task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await page.reload();
    await waitForPageLoad(page);

    await viewTasksBy(page, "date");

    await expect(getTask(page, "Open task")).toBeVisible();
    await expect(getTask(page, "Done task")).not.toBeVisible();
  });

  test("should group recurring tasks due today under today's date", async ({
    page,
  }) => {
    const header = await createHeader("Habits");
    await createTask({
      name: "Weekly today",
      headerId: header._id,
      ecd: { type: "day_of_week", value: [todayDow] },
    });
    await createTask({
      name: "Weekly other day",
      headerId: header._id,
      ecd: { type: "day_of_week", value: [otherDow] },
    });
    await page.reload();
    await waitForPageLoad(page);

    await viewTasksBy(page, "date");

    const todayGroup = page.locator(".readme-section", {
      hasText: formatDateKey(dateKey(0)),
    });
    await expect(todayGroup.getByText("Weekly today")).toBeVisible();
    // Recurring tasks not due today have no calendar date and are hidden
    await expect(getTask(page, "Weekly other day")).not.toBeVisible();
  });

  test("should collapse and expand a date group, starting open", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Today task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await createTask({
      name: "Future task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(2) },
    });

    await page.reload();
    await waitForPageLoad(page);
    await viewTasksBy(page, "date");

    const toggle = getSectionToggle(page, formatDateKey(dateKey(0)));
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(getTask(page, "Today task")).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(getTask(page, "Today task")).toBeHidden();
    await expect(
      getSection(page, formatDateKey(dateKey(0))).locator(
        ".readme-section__preview",
      ),
    ).toHaveText("Today task");
    await expect(getTask(page, "Future task")).toBeVisible();

    await toggle.click();
    await expect(getTask(page, "Today task")).toBeVisible();
  });

  test("should show empty state when there are no dated tasks", async ({
    page,
  }) => {
    await viewTasksBy(page, "date");

    await expect(page.getByText("No dated tasks to show.")).toBeVisible();
  });

  test("should fold a date group from a click on its name", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Today task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });

    await page.reload();
    await waitForPageLoad(page);
    await viewTasksBy(page, "date");

    const label = formatDateKey(dateKey(0));
    const toggle = getSectionToggle(page, label);
    const name = getSection(page, label).locator(".readme-heading__text");
    await name.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(getTask(page, "Today task")).toBeHidden();
    await name.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(getTask(page, "Today task")).toBeVisible();
  });
});

test.describe("View Modes - Panel switching", () => {
  test("should keep the chosen view while visiting other pages", async ({
    page,
  }) => {
    await viewTasksBy(page, "date");

    await openView(page, "people");
    await expect(page.locator(".lifeevents-panel")).toBeVisible();
    await expect(page.getByLabel("View by")).toHaveCount(0);

    await openView(page, "todo");
    await expect(page.locator(".lifeevents-panel")).toHaveCount(0);
    await expect(page.getByLabel("View by")).toHaveValue("date");

    await openView(page, "today");
    await openView(page, "todo");
    await expect(page.getByLabel("View by")).toHaveValue("date");
    await expect(page.getByText("No dated tasks to show.")).toBeVisible();
  });
});
