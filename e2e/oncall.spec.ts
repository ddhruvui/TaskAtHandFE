/**
 * E2E tests for the On-call view — shifts recorded separately from tasks.
 *
 * Primary is the default and renders solid red; secondary is a dashed
 * outline. The quick-add field takes "M/D start-end" with an optional
 * trailing "s" for secondary. Ended shifts are hidden on the local clock.
 * The view is one agenda: shifts with "Not on call from … to …" gaps between
 * them (no week paging); its wording comes from `formatMoment`/`formatSpan`
 * in src/utils/oncall, imported here so the assertions follow the app.
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanDatabase,
  cleanOnCall,
  createOnCall,
  getOnCall,
  createHeader,
  createTask,
  getTasks,
  waitForPageLoad,
  dateKey,
} from "./helpers";
import { formatMoment, formatSpan } from "../src/utils/oncall";
import { formatDateKey } from "../src/utils/ecd";

async function openOnCallView(page: Page) {
  await page.locator(".oncall-toggle-btn").click();
  await expect(page.locator(".oncall-panel")).toBeVisible();
  await expect(page.getByText("Loading on-call shifts…")).not.toBeVisible();
}

function rows(page: Page) {
  return page.locator(".oncall-panel__row");
}

function gaps(page: Page) {
  return page.locator(".oncall-panel__gap");
}

/** Local Date for a date key + "HH:mm" (parsed by component, timezone safe). */
function at(key: string, time: string) {
  const [y, m, d] = key.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  return new Date(y, m - 1, d, h, min);
}

/** "M/D" for a date key, as the quick-add shorthand takes it. */
function shorthand(key: string) {
  const [, m, d] = key.split("-").map(Number);
  return `${m}/${d}`;
}

test.describe("On-call view", () => {
  test.beforeEach(async ({ page }) => {
    await cleanDatabase();
    await cleanOnCall();
    await page.goto("/");
    await waitForPageLoad(page);
  });

  test.afterAll(async () => {
    await cleanOnCall();
  });

  test("shows the empty message with no shifts", async ({ page }) => {
    await openOnCallView(page);
    await expect(
      page.getByText("No upcoming on-call shifts — add one!"),
    ).toBeVisible();
  });

  test("the toggle is exclusive with the other panels", async ({ page }) => {
    await openOnCallView(page);
    await page.locator(".vacation-toggle-btn").click();
    await expect(page.locator(".oncall-panel")).not.toBeVisible();
    await expect(page.locator(".vacation-panel")).toBeVisible();
  });

  test("quick add creates a primary shift by default", async ({ page }) => {
    const day = dateKey(3);
    await openOnCallView(page);
    await page.getByRole("button", { name: "Add on-call shift" }).click();
    await page
      .getByLabel("Quick add on-call shift")
      .fill(`${shorthand(day)} 9-22`);
    await expect(page.locator(".oncall-modal__preview")).toContainText(
      "9 AM → 10 PM · 13h · primary",
    );
    await page.getByRole("button", { name: "Add", exact: true }).click();

    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toHaveClass(/oncall-panel__row--primary/);
    await expect(rows(page).first()).toContainText("9 AM – 10 PM");
    const stored = await getOnCall();
    expect(stored).toMatchObject([
      { date: day, start: "09:00", end: "22:00", type: "primary" },
    ]);
  });

  test("a new shift defaults to 10 AM–10 PM and takes AM/PM times", async ({
    page,
  }) => {
    const day = dateKey(0);
    await openOnCallView(page);
    await page.getByRole("button", { name: "Add on-call shift" }).click();
    const modal = page.locator(".oncall-modal");
    await expect(modal.getByLabel("Start time")).toHaveValue("10 AM");
    await expect(modal.getByLabel("End time")).toHaveValue("10 PM");
    await modal.getByLabel("Start time").fill("9:30 pm");
    await modal.getByLabel("End time").fill("6am");
    await expect(modal.locator(".oncall-modal__summary")).toContainText(
      "8h 30m · ends next day",
    );
    await modal.getByRole("button", { name: "Add", exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect(rows(page).first()).toContainText("9:30 PM – 6 AM +1");
    expect(await getOnCall()).toMatchObject([
      { date: day, start: "21:30", end: "06:00" },
    ]);
  });

  test("a trailing s makes the shift secondary", async ({ page }) => {
    const day = dateKey(4);
    await openOnCallView(page);
    await page.getByRole("button", { name: "Add on-call shift" }).click();
    await page
      .getByLabel("Quick add on-call shift")
      .fill(`${shorthand(day)} 10-18 s`);
    await expect(
      page.getByRole("radio", { name: "Secondary" }),
    ).toHaveAttribute("aria-checked", "true");
    await page.getByRole("button", { name: "Add", exact: true }).click();

    await expect(rows(page).first()).toHaveClass(
      /oncall-panel__row--secondary/,
    );
    await expect(rows(page).first()).toContainText("secondary");
  });

  test("an overnight shift shows +1 and frees up the next morning", async ({
    page,
  }) => {
    await createOnCall({ date: dateKey(2), start: "22:00", end: "06:00" });
    await openOnCallView(page);
    await expect(rows(page).first()).toContainText("+1");
    await expect(page.locator(".oncall-panel__end")).toHaveText(
      `Nothing scheduled after ${formatMoment(at(dateKey(3), "06:00"), new Date())}`,
    );
  });

  test("quick add takes a range of days as one multi-day shift", async ({
    page,
  }) => {
    const from = dateKey(3);
    const to = dateKey(6);
    await openOnCallView(page);
    await page.getByRole("button", { name: "Add on-call shift" }).click();
    await page
      .getByLabel("Quick add on-call shift")
      .fill(`${shorthand(from)}-${shorthand(to)} 18-9`);
    await expect(page.locator(".oncall-modal__preview")).toContainText(
      `${formatDateKey(from)} 6 PM → ${formatDateKey(to)} 9 AM · 2d 15h · primary`,
    );
    await expect(
      page.locator(".oncall-modal__range-btn--end .oncall-modal__range-day"),
    ).not.toHaveText("Same day");
    await expect(page.locator(".oncall-modal__summary")).toContainText("2d 15h");
    await page.getByRole("button", { name: "Add", exact: true }).click();

    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText("6 PM – 9 AM +3");
    await expect(rows(page).first()).toContainText(
      `${formatDateKey(from)} → ${formatDateKey(to)}`,
    );
    // One continuous shift: no gap inside it
    await expect(gaps(page)).toHaveCount(1);
    expect(await getOnCall()).toMatchObject([
      { date: from, endDate: to, start: "18:00", end: "09:00" },
    ]);
  });

  test("picks the end day in the calendar after choosing Ends", async ({
    page,
  }) => {
    const to = dateKey(3);
    await openOnCallView(page);
    await page.getByRole("button", { name: "Add on-call shift" }).click();
    const modal = page.locator(".oncall-modal");
    await expect(
      modal.getByRole("radio", { name: /^Ends/ }),
    ).toContainText("Same day");

    await modal.getByRole("radio", { name: /^Ends/ }).click();
    if (to.slice(0, 7) !== dateKey(0).slice(0, 7)) {
      await modal.getByRole("button", { name: "Next month" }).click();
    }
    await modal
      .locator(".ecd-calendar__day", {
        hasText: new RegExp(`^${Number(to.slice(8))}$`),
      })
      .click();
    // The days in between are tinted as part of the range
    await expect(modal.locator(".ecd-calendar__day--in-range")).not.toHaveCount(0);
    await expect(modal.locator(".oncall-modal__summary")).toContainText(
      "3d 12h",
    );
    await modal.getByRole("button", { name: "Add", exact: true }).click();
    await expect(modal).toHaveCount(0);

    expect(await getOnCall()).toMatchObject([
      { date: dateKey(0), endDate: to, start: "10:00", end: "22:00" },
    ]);
  });

  test("moving the start keeps a multi-day shift's length", async ({
    page,
  }) => {
    const from = dateKey(3);
    await createOnCall({
      date: from,
      endDate: dateKey(5),
      start: "18:00",
      end: "09:00",
    });
    await openOnCallView(page);
    await page
      .getByRole("button", { name: `Edit on-call shift ${from} 18:00` })
      .click();
    const modal = page.locator(".oncall-modal");
    await expect(
      modal.locator(".oncall-modal__range-btn--end .oncall-modal__range-day"),
    ).not.toHaveText("Same day");

    // Starts is the default: pick the day after, inside the month on show.
    const next = dateKey(4);
    if (next.slice(0, 7) !== from.slice(0, 7)) {
      await modal.getByRole("button", { name: "Next month" }).click();
    }
    await modal
      .locator(".ecd-calendar__day", {
        hasText: new RegExp(`^${Number(next.slice(8))}$`),
      })
      .click();
    await modal.getByRole("button", { name: "Save" }).click();
    await expect(modal).toHaveCount(0);

    expect(await getOnCall()).toMatchObject([
      { date: next, endDate: dateKey(6), start: "18:00", end: "09:00" },
    ]);
  });

  test("a multi-day shift that started days ago is on now, until its end day", async ({
    page,
  }) => {
    await createOnCall({
      date: dateKey(-3),
      endDate: dateKey(2),
      start: "00:00",
      end: "09:00",
    });
    await page.reload();
    await waitForPageLoad(page);
    const banner = page.locator(".app-oncall-banner");
    await expect(banner).toContainText("Primary on call now");
    await expect(banner).toContainText(
      `until ${formatMoment(at(dateKey(2), "09:00"), new Date())}`,
    );
    await openOnCallView(page);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first()).toContainText("+5");
  });

  test("shows the gap between shifts as 'Not on call from … to …'", async ({
    page,
  }) => {
    await createOnCall({ date: dateKey(2), start: "09:00", end: "22:00" });
    await createOnCall({ date: dateKey(10), start: "09:00", end: "17:00" });
    await openOnCallView(page);

    // the "now" gap, then the one between the two shifts
    await expect(gaps(page)).toHaveCount(2);
    const now = new Date();
    const between = gaps(page).nth(1);
    await expect(between).toContainText("Not on call");
    await expect(between).toContainText(
      `from ${formatMoment(at(dateKey(2), "22:00"), now)} to ${formatMoment(at(dateKey(10), "09:00"), now)}`,
    );
    // 22:00 → 09:00 eight days later
    await expect(between).toContainText(formatSpan(7 * 24 * 60 + 11 * 60));
    // agenda order: gap, shift, gap, shift
    await expect(
      page.locator(".oncall-panel__list > li:not(.oncall-panel__end)"),
    ).toHaveClass([
      /oncall-panel__gap--now/,
      /oncall-panel__row/,
      /oncall-panel__gap/,
      /oncall-panel__row/,
    ]);
  });

  test("shows no 'Not on call' row for the night between consecutive dates", async ({
    page,
  }) => {
    await createOnCall({ date: dateKey(2), start: "09:00", end: "22:00" });
    await createOnCall({ date: dateKey(3), start: "09:00", end: "22:00" });
    await createOnCall({ date: dateKey(3), start: "23:00", end: "24:00" });
    await openOnCallView(page);
    await expect(rows(page)).toHaveCount(3);
    // Only the "now" gap and the hour inside day 3 (22:00 → 23:00)
    await expect(gaps(page)).toHaveCount(2);
    await expect(gaps(page).nth(1)).toContainText(
      `from ${formatMoment(at(dateKey(3), "22:00"), new Date())}`,
    );
  });

  test("opens with 'Not on call now' when no shift is running", async ({
    page,
  }) => {
    await createOnCall({ date: dateKey(3), start: "09:00", end: "17:00" });
    await openOnCallView(page);
    const first = page.locator(".oncall-panel__list > li").first();
    await expect(first).toHaveClass(/oncall-panel__gap--now/);
    await expect(first).toContainText("Not on call now");
    await expect(first).toContainText(
      `until ${formatMoment(at(dateKey(3), "09:00"), new Date())}`,
    );
  });

  test("back-to-back shifts leave no gap between them", async ({ page }) => {
    await createOnCall({ date: dateKey(2), start: "09:00", end: "17:00" });
    await createOnCall({
      date: dateKey(2),
      start: "17:00",
      end: "22:00",
      type: "secondary",
    });
    await openOnCallView(page);
    await expect(rows(page)).toHaveCount(2);
    // only the "now" gap — cover runs unbroken 09:00–22:00
    await expect(gaps(page)).toHaveCount(1);
    await expect(gaps(page).first()).toHaveClass(/oncall-panel__gap--now/);
  });

  test("a running shift opens the agenda without a 'now' gap", async ({
    page,
  }) => {
    await createOnCall({ date: dateKey(0), start: "00:00", end: "24:00" });
    await openOnCallView(page);
    const first = page.locator(".oncall-panel__list > li").first();
    await expect(first).toHaveClass(/oncall-panel__row--active/);
    await expect(first).toContainText("now");
    await expect(page.locator(".oncall-panel__gap--now")).toHaveCount(0);
  });

  test("has no week paging", async ({ page }) => {
    await createOnCall({ date: dateKey(2), start: "09:00", end: "22:00" });
    await openOnCallView(page);
    await expect(page.getByRole("button", { name: "Next week" })).toHaveCount(
      0,
    );
    await expect(
      page.getByRole("button", { name: "Previous week" }),
    ).toHaveCount(0);
  });

  test("shows an overlap error from the server", async ({ page }) => {
    const day = dateKey(5);
    await createOnCall({ date: day, start: "09:00", end: "22:00" });
    await openOnCallView(page);
    await page.getByRole("button", { name: "Add on-call shift" }).click();
    await page
      .getByLabel("Quick add on-call shift")
      .fill(`${shorthand(day)} 20-23`);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByText(/Action failed: Shift overlaps/)).toBeVisible();
  });

  test("edits a shift's type", async ({ page }) => {
    const day = dateKey(6);
    await createOnCall({ date: day, start: "09:00", end: "22:00" });
    await openOnCallView(page);
    await page
      .getByRole("button", { name: `Edit on-call shift ${day} 09:00` })
      .click();
    await page.getByRole("radio", { name: "Secondary" }).click();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(rows(page).first()).toHaveClass(
      /oncall-panel__row--secondary/,
    );
  });

  test("copies a shift's hours, type and note to the next day", async ({
    page,
  }) => {
    const day = dateKey(6);
    const next = dateKey(7);
    await createOnCall({
      date: day,
      start: "09:00",
      end: "22:00",
      type: "secondary",
      note: "handover",
    });
    await openOnCallView(page);
    await page
      .getByRole("button", { name: `Copy on-call shift ${day} 09:00` })
      .click();

    const modal = page.locator(".oncall-modal");
    await expect(modal.locator(".oncall-modal__title")).toHaveText(
      "Add On-call Shift",
    );
    await expect(modal.locator(".oncall-modal__copied")).toContainText(
      "pick the new date",
    );
    await expect(modal.locator(".ecd-calendar__day--selected")).toHaveText(
      String(Number(next.slice(8))),
    );
    await expect(modal.getByLabel("Start time")).toHaveValue("9 AM");
    await expect(modal.getByLabel("End time")).toHaveValue("10 PM");
    await expect(modal.getByLabel("Note")).toHaveValue("handover");
    await expect(modal.getByRole("radio", { name: "Secondary" })).toBeChecked();

    await modal.getByRole("button", { name: "Add", exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect(rows(page)).toHaveCount(2);
    const all = await getOnCall();
    const copy = all.find((x: { date: string }) => x.date === next);
    expect(copy).toMatchObject({
      start: "09:00",
      end: "22:00",
      type: "secondary",
      note: "handover",
    });
  });

  test("a copied shift can go on any date picked in the calendar", async ({
    page,
  }) => {
    const day = dateKey(6);
    await createOnCall({ date: day, start: "22:00", end: "06:00" });
    await openOnCallView(page);
    await page
      .getByRole("button", { name: `Copy on-call shift ${day} 22:00` })
      .click();

    // Pick a day two away from the prefilled one, inside the month on show.
    const prefilled = Number(dateKey(7).slice(8));
    const offset = prefilled <= 26 ? 9 : 5;
    const target = dateKey(offset);
    await page
      .locator(".oncall-modal .ecd-calendar__day", {
        hasText: new RegExp(`^${Number(target.slice(8))}$`),
      })
      .click();
    await page.getByRole("button", { name: "Add", exact: true }).click();

    await expect(rows(page)).toHaveCount(2);
    const all = await getOnCall();
    expect(all.find((x: { date: string }) => x.date === target)).toMatchObject({
      start: "22:00",
      end: "06:00",
      type: "primary",
    });
    // The original is untouched.
    expect(all.find((x: { date: string }) => x.date === day)).toMatchObject({
      start: "22:00",
      end: "06:00",
    });
  });

  test("deletes a shift after confirming", async ({ page }) => {
    const day = dateKey(6);
    await createOnCall({ date: day, start: "09:00", end: "22:00" });
    await openOnCallView(page);
    await page
      .getByRole("button", { name: `Delete on-call shift ${day} 09:00` })
      .click();
    await page.locator(".confirm-modal button").last().click();
    await expect(rows(page)).toHaveCount(0);
    expect(await getOnCall()).toEqual([]);
  });

  test("a running shift shows the banner in every view", async ({ page }) => {
    await createOnCall({ date: dateKey(0), start: "00:00", end: "24:00" });
    await page.reload();
    await waitForPageLoad(page);
    const banner = page.locator(".app-oncall-banner");
    await expect(banner).toContainText("Primary on call now");
    await page.getByRole("button", { name: "Manage on-call" }).click();
    await expect(page.locator(".oncall-panel")).toBeVisible();
    await expect(banner).toBeVisible();
  });

  test("on-call never touches tasks", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ headerId: header._id, name: "Ship it" });
    await createOnCall({ date: dateKey(2), start: "09:00", end: "22:00" });
    await openOnCallView(page);
    await page
      .getByRole("button", { name: `Delete on-call shift ${dateKey(2)} 09:00` })
      .click();
    await page.locator(".confirm-modal button").last().click();
    const tasks = await getTasks(header._id);
    expect(tasks.map((t: { name: string }) => t.name)).toEqual(["Ship it"]);
  });
});
