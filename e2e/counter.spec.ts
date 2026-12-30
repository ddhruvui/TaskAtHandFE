/**
 * Counter: a day's total and a ten-minute average are two separate, optional
 * numbers, typed in from the user's own counting program. Only the average
 * goes into the overall average; both show beside the habit in the Journal.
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
  getTasks,
  openView,
  saveJournalPage,
  waitForPageLoad,
} from "./helpers";

const HABIT = "10 Min Heartfelt Dhun";
const average = (page: Page) => page.locator(".counter-panel__average");
const totals = (page: Page) => page.locator(".counter-panel__totals dd");

let headerId = "";

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await cleanGoals();
  await cleanCounts();
  await saveJournalPage(dateKey(0), { habits: [] });
  await createGoal("One Step Towards God", [
    { name: HABIT, status: "under_progress" },
  ]);
  const header = await createHeader("One Step At A Time");
  headerId = header._id;
  await createTask({
    name: HABIT,
    headerId: header._id,
    ecd: {
      type: "day_of_week",
      value: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    },
  });
  await createCount({ habitName: HABIT, date: dateKey(-3), count: 780, minutes: 10 });
  await page.goto("/");
  await waitForPageLoad(page);
});

test.afterAll(cleanCounts);

test("should keep the day's total out of the ten-minute average", async ({
  page,
}) => {
  await openView(page, "counter");
  await expect(average(page)).toHaveText("About 780");

  await page.getByLabel("Add to count").fill("2,400");
  await page.getByRole("textbox", { name: "10-minute average" }).fill("790");
  await page.getByRole("button", { name: "Save count" }).click();

  await expect(average(page)).toHaveText("About 785");
  await expect(totals(page).last()).toHaveText("22 malas24 counts");
  // Counting it is doing it: the habit is ticked and the Journal says so
  await expect
    .poll(async () => (await getTasks(headerId))[0].done)
    .toBe(true);
  await openView(page, "journal");
  await expect(page.locator(".journal-panel")).toContainText(
    `${HABIT} - 2,400 total · 790 in 10 min`,
  );
});

test("should add every total saved in a day, and take a deleted one out", async ({
  page,
}) => {
  await openView(page, "counter");
  // Never counted is unknown, not zero
  await expect(page.getByText("No totals yet.")).toBeVisible();
  await page.getByLabel("Add to count").fill("3000");
  await page.getByRole("button", { name: "Save count" }).click();
  await expect(totals(page).last()).toHaveText("27 malas84 counts");
  await expect(average(page)).toHaveText("About 780");

  // More on the same day is added to it, never put in its place
  await expect(page.getByText("3,000 so far that day.")).toBeVisible();
  await page.getByLabel("Add to count").fill("100");
  await page.getByRole("button", { name: "Save count" }).click();
  await expect(totals(page).last()).toHaveText("28 malas76 counts");
  await page.getByLabel("Add to count").fill("8");
  await page.getByRole("button", { name: "Save count" }).click();
  await expect(totals(page).last()).toHaveText("28 malas84 counts");
  await expect(average(page)).toHaveText("About 780");
  expect(await getCounts()).toHaveLength(4);
  await openView(page, "journal");
  await expect(page.locator(".journal-panel")).toContainText(`${HABIT} - 3,108 total`);

  // Deleting a wrong one takes it out of the total and the Journal
  await openView(page, "counter");
  await page.getByRole("button", { name: /^Delete 8 counts from/ }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).last().click();
  await expect(totals(page).last()).toHaveText("28 malas76 counts");
  await openView(page, "journal");
  await expect(page.locator(".journal-panel")).toContainText(`${HABIT} - 3,100 total`);
});

test("should refuse anything but whole numbers", async ({ page }) => {
  await openView(page, "counter");
  await page.getByRole("textbox", { name: "10-minute average" }).fill("about 700");
  await expect(page.getByText("Use whole numbers above zero.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save count" })).toBeDisabled();
});
