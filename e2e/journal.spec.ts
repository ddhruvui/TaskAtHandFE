/**
 * E2E tests for the Journal view (one paper page per day: habits, achieved
 * today and notes, with bold / underline / strikethrough)
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanDatabase,
  cleanJournal,
  createHeader,
  createTask,
  saveJournalPage,
  getJournalPage,
  dateKey,
  toggleTaskDone,
  openView,
  waitForPageLoad,
} from "./helpers";

function longDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

const liveSheet = (page: Page) => page.locator(".journal-sheet--live");
const line = (page: Page, section: string, n: number) =>
  page.getByRole("textbox", { name: `${section} line ${n}` });

async function openJournal(page: Page) {
  await openView(page, "journal");
  await expect(liveSheet(page)).toBeVisible();
}

/** Wait until the page stored on the server matches `check`. */
async function expectSaved(date: string, check: (p: Record<string, unknown>) => boolean) {
  await expect.poll(async () => check(await getJournalPage(date)), { timeout: 5000 }).toBe(true);
}

async function selectText(page: Page, label: string, start: number, end: number) {
  await page.evaluate(
    ({ label, start, end }) => {
      const el = document.querySelector(`[aria-label="${label}"]`) as HTMLElement;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let offset = 0;
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const len = node.textContent!.length;
        if (offset <= start && start <= offset + len) range.setStart(node, start - offset);
        if (offset <= end && end <= offset + len) {
          range.setEnd(node, end - offset);
          break;
        }
        offset += len;
      }
      el.focus();
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
    },
    { label, start, end },
  );
}

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await cleanJournal();
  await page.goto("/");
  await waitForPageLoad(page);
});

test.describe("Journal - Page", () => {
  test("should open on today's blank page with the date top right", async ({ page }) => {
    await openJournal(page);
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(0));
    await expect(liveSheet(page).locator(".journal-sheet__stamp")).toHaveText("Today");
    await expect(liveSheet(page).locator(".journal-section__title")).toHaveText([
      "Habits",
      "Achieved Today",
      "Notes",
    ]);
    for (const section of ["Habits", "Achieved Today"]) {
      await expect(line(page, section, 1)).toHaveText("");
    }
    await expect(liveSheet(page).locator(".journal-line__dash").first()).toHaveText("–");
  });

  test("should show a stored page with its formatting", async ({ page }) => {
    await saveJournalPage(dateKey(0), {
      habits: ["**Dhun** - 100ct"],
      achieved: ["__Tax__ documents"],
      notes: "Quiet day.\n~~Gym~~ tomorrow",
    });
    await openJournal(page);
    await expect(line(page, "Habits", 1).locator("b")).toHaveText("Dhun");
    await expect(line(page, "Achieved Today", 1).locator("u")).toHaveText("Tax");
    await expect(page.getByRole("textbox", { name: "Notes" }).locator("s")).toHaveText("Gym");
  });
});

test.describe("Journal - Writing", () => {
  test("should save lines typed into each section", async ({ page }) => {
    await openJournal(page);
    await line(page, "Habits", 1).click();
    await page.keyboard.type("Dhun - 100ct");
    await page.keyboard.press("Enter");
    await expect(line(page, "Habits", 2)).toBeFocused();
    await page.keyboard.type("Morning walk");
    await line(page, "Achieved Today", 1).click();
    await page.keyboard.type("Call the bank");

    await expectSaved(
      dateKey(0),
      (p) =>
        JSON.stringify(p.habits) === JSON.stringify(["Dhun - 100ct", "Morning walk"]) &&
        JSON.stringify(p.achieved) === JSON.stringify(["Call the bank"]),
    );
  });

  test("should save multi-line notes", async ({ page }) => {
    await openJournal(page);
    await page.getByRole("textbox", { name: "Notes" }).click();
    await page.keyboard.type("Quiet day.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Gym tomorrow");
    await expectSaved(dateKey(0), (p) => p.notes === "Quiet day.\nGym tomorrow");
  });

  test("should remove an empty line with Backspace", async ({ page }) => {
    await saveJournalPage(dateKey(0), { habits: ["Walk"] });
    await openJournal(page);
    await line(page, "Habits", 1).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await expect(line(page, "Habits", 2)).toBeFocused();
    await page.keyboard.press("Backspace");
    await expect(line(page, "Habits", 2)).toHaveCount(0);
    await expect(line(page, "Habits", 1)).toBeFocused();
  });

  test("should delete a line with its delete button", async ({ page }) => {
    await saveJournalPage(dateKey(0), { habits: ["Walk", "Read"] });
    await openJournal(page);
    await line(page, "Habits", 1).hover();
    await page.getByRole("button", { name: "Delete habits line 1" }).click();
    await expect(line(page, "Habits", 1)).toHaveText("Read");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.habits) === JSON.stringify(["Read"]));
  });

  test("should add a line from the section's add row", async ({ page }) => {
    await saveJournalPage(dateKey(0), { achieved: ["Tax"] });
    await openJournal(page);
    await page.getByRole("button", { name: "+ Add an achievement" }).click();
    await expect(line(page, "Achieved Today", 2)).toBeFocused();
    await page.keyboard.type("Garage");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.achieved) === JSON.stringify(["Tax", "Garage"]));
  });

  test("should delete the stored page when everything is cleared", async ({ page }) => {
    await saveJournalPage(dateKey(0), { achieved: ["Call"] });
    await openJournal(page);
    await line(page, "Achieved Today", 1).hover();
    await page.getByRole("button", { name: "Delete achieved today line 1" }).click();
    await expectSaved(dateKey(0), (p) => p._id === null);
  });
});

test.describe("Journal - Nesting", () => {
  const markers = (page: Page, section: string) =>
    liveSheet(page)
      .locator(`[data-section="${section}"] .journal-line`)
      .evaluateAll((lis) =>
        lis.map((li) => li.querySelector(".journal-line__marker")?.textContent || li.querySelector(".journal-line__dash")?.textContent),
      );

  test("should show stored nested lines as 1. and a. under their pointer", async ({ page }) => {
    await saveJournalPage(dateKey(0), {
      achieved: ["Project", "\tWeb", "\t\tDates", "\t\tCopy", "\tPhone", "Other", "\tSheet"],
    });
    await openJournal(page);
    await expect(line(page, "Achieved Today", 7)).toHaveText("Sheet");
    await expect.poll(() => markers(page, "achieved")).toEqual(["–", "1.", "a.", "b.", "2.", "–", "1."]);
    await expect(line(page, "Achieved Today", 3)).toHaveAccessibleName("Achieved Today line 3, point a.");
  });

  test("should move a line in with Tab and out with Shift+Tab", async ({ page }) => {
    await openJournal(page);
    await line(page, "Achieved Today", 1).click();
    await page.keyboard.type("Task At Hand");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.type("Web");
    await page.keyboard.press("Enter"); // a new line keeps the level
    await page.keyboard.press("Tab");
    await page.keyboard.type("Dates");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.type("Phone");
    await expect(line(page, "Achieved Today", 4)).toBeFocused();
    await expect.poll(() => markers(page, "achieved")).toEqual(["–", "1.", "a.", "2."]);
    await expectSaved(
      dateKey(0),
      (p) => JSON.stringify(p.achieved) === JSON.stringify(["Task At Hand", "\tWeb", "\t\tDates", "\tPhone"]),
    );
  });

  test("should never go more than one level below the line above", async ({ page }) => {
    await saveJournalPage(dateKey(0), { habits: ["Walk", "Read"] });
    await openJournal(page);
    await line(page, "Habits", 1).click();
    await page.keyboard.press("Tab"); // the first line stays a pointer
    await line(page, "Habits", 2).click();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect.poll(() => markers(page, "habits")).toEqual(["–", "1."]);
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.habits) === JSON.stringify(["Walk", "\tRead"]));
  });

  test("should move the focused line from the toolbar buttons", async ({ page }) => {
    await saveJournalPage(dateKey(0), { achieved: ["Tax", "Forms"] });
    await openJournal(page);
    await line(page, "Achieved Today", 2).click();
    await page.getByRole("button", { name: "Move line in" }).click();
    await expect(line(page, "Achieved Today", 2)).toBeFocused();
    await expect.poll(() => markers(page, "achieved")).toEqual(["–", "1."]);
    await page.getByRole("button", { name: "Move line out" }).click();
    await expect.poll(() => markers(page, "achieved")).toEqual(["–", "–"]);
  });

  test("should move an empty nested line out before Backspace removes it", async ({ page }) => {
    await saveJournalPage(dateKey(0), { habits: ["Walk", "\tFar"] });
    await openJournal(page);
    await line(page, "Habits", 2).click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Backspace");
    await expect.poll(() => markers(page, "habits")).toEqual(["–", "1.", "–"]);
    await page.keyboard.press("Backspace");
    await expect(line(page, "Habits", 3)).toHaveCount(0);
  });
});

test.describe("Journal - Formatting", () => {
  test("should bold, underline and strike through from the toolbar", async ({ page }) => {
    await saveJournalPage(dateKey(0), { habits: ["Dhun - 100ct"] });
    await openJournal(page);
    const toolbar = page.locator(".journal-panel__toolbar");

    await selectText(page, "Habits line 1", 0, 4);
    await toolbar.getByRole("button", { name: "Bold" }).click();
    await expect(toolbar.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.habits) === JSON.stringify(["**Dhun** - 100ct"]));

    await selectText(page, "Habits line 1", 7, 12);
    await toolbar.getByRole("button", { name: "Underline" }).click();
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.habits) === JSON.stringify(["**Dhun** - __100ct__"]));

    await selectText(page, "Habits line 1", 7, 12);
    await toolbar.getByRole("button", { name: "Strikethrough" }).click();
    await expectSaved(
      dateKey(0),
      (p) => JSON.stringify(p.habits) === JSON.stringify(["**Dhun** - __~~100ct~~__"]),
    );
  });

  test("should show a format bubble over a selection", async ({ page }) => {
    await saveJournalPage(dateKey(0), { achieved: ["Book dentist"] });
    await openJournal(page);
    await selectText(page, "Achieved Today line 1", 0, 4);
    const bubble = page.getByRole("toolbar", { name: "Format selection" });
    await expect(bubble).toBeVisible();
    await bubble.getByRole("button", { name: "Strikethrough" }).click();
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.achieved) === JSON.stringify(["~~Book~~ dentist"]));
  });

  test("should apply strikethrough with Cmd/Ctrl+Shift+X", async ({ page }) => {
    await saveJournalPage(dateKey(0), { achieved: ["Garage"] });
    await openJournal(page);
    await selectText(page, "Achieved Today line 1", 0, 6);
    await page.keyboard.press("ControlOrMeta+Shift+X");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.achieved) === JSON.stringify(["~~Garage~~"]));
  });
});

test.describe("Journal - Pages", () => {
  test("should turn to the next and previous day", async ({ page }) => {
    await openJournal(page);
    await page.getByRole("button", { name: "Next day" }).first().click();
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(1));
    await expect(liveSheet(page).locator(".journal-sheet__stamp")).toHaveCount(0);
    await expect(page.locator(".journal-leaf")).toHaveCount(0);

    await page.getByRole("button", { name: "Previous day" }).first().click();
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(0));
    await expect(page.locator(".journal-leaf")).toHaveCount(0);
    await page.getByRole("button", { name: "Previous day" }).first().click();
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(-1));
    await expect(liveSheet(page).locator(".journal-sheet__stamp")).toHaveText("Yesterday");

    await expect(page.locator(".journal-leaf")).toHaveCount(0);
    await page.locator(".journal-panel__today").click();
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(0));
  });

  test("should start every day blank (nothing carries over)", async ({ page }) => {
    await saveJournalPage(dateKey(-1), { habits: ["Walk"], achieved: ["Tax"] });
    await openJournal(page);
    await expect(line(page, "Habits", 1)).toHaveText("");
    await expect(line(page, "Achieved Today", 1)).toHaveText("");
    await page.getByRole("button", { name: "Previous day" }).first().click();
    await expect(line(page, "Habits", 1)).toHaveText("Walk");
    await expect(line(page, "Achieved Today", 1)).toHaveText("Tax");
  });

  test("should turn pages with the arrow keys when not typing", async ({ page }) => {
    await openJournal(page);
    await page.locator(".journal-sheet__page-number").click();
    await page.keyboard.press("ArrowRight");
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(1));
    await expect(page.locator(".journal-leaf")).toHaveCount(0);
    await page.keyboard.press("ArrowLeft");
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(0));
  });

  test("should keep writing when turning away and back", async ({ page }) => {
    await openJournal(page);
    await line(page, "Habits", 1).click();
    await page.keyboard.type("Dhun - 100ct");
    await page.getByRole("button", { name: "Next day" }).first().click();
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(1));
    await expect(page.locator(".journal-leaf")).toHaveCount(0);
    await page.getByRole("button", { name: "Previous day" }).first().click();
    await expect(line(page, "Habits", 1)).toHaveText("Dhun - 100ct");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.habits) === JSON.stringify(["Dhun - 100ct"]));
  });

  test("should mark written days in the calendar and jump to one", async ({ page }) => {
    await saveJournalPage(dateKey(-1), { notes: "Written yesterday" });
    await openJournal(page);
    const calendar = page.getByRole("region", { name: "Journal pages" });
    if (new Date().getDate() === 1) {
      await calendar.getByRole("button", { name: "Previous month" }).click();
    }
    const yesterday = calendar.locator(".month__day--written");
    await expect(yesterday).toHaveCount(1);
    await yesterday.click();
    await expect(yesterday).toHaveClass(/month__day--picked/);
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(-1));
    await expect(page.getByRole("textbox", { name: "Notes" })).toHaveText("Written yesterday");
  });

  test("should persist across a reload", async ({ page }) => {
    await openJournal(page);
    await line(page, "Achieved Today", 1).click();
    await page.keyboard.type("Pay bill");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.achieved) === JSON.stringify(["Pay bill"]));
    await page.reload();
    await waitForPageLoad(page);
    await openJournal(page);
    await expect(line(page, "Achieved Today", 1)).toHaveText("Pay bill");
  });
});

test.describe("Journal - Done tasks", () => {
  test("should add a repeating task ticked done to Habits", async ({ page }) => {
    const header = await createHeader("Home");
    await createTask({
      name: "Dhun - 100ct",
      headerId: header._id,
      ecd: { type: "day_of_week", value: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] },
    });
    await page.reload();
    await waitForPageLoad(page);
    await toggleTaskDone(page, "Dhun - 100ct");
    await expectSaved(
      dateKey(0),
      (p) =>
        JSON.stringify(p.habits) === JSON.stringify(["Dhun - 100ct"]) &&
        JSON.stringify(p.achieved) === JSON.stringify([]),
    );

    await openJournal(page);
    await expect(line(page, "Habits", 1)).toHaveText("Dhun - 100ct");
    await expect(line(page, "Achieved Today", 1)).toHaveText("");
  });

  test("should not write a one-time task ticked done into Achieved Today", async ({ page }) => {
    await saveJournalPage(dateKey(0), { achieved: ["Groceries"] });
    const header = await createHeader("Home");
    await createTask({ name: "Call the bank", headerId: header._id, ecd: { type: "date", value: dateKey(0) } });
    await createTask({ name: "Dhun - 100ct", headerId: header._id, ecd: { type: "day_of_week", value: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] } });
    await page.reload();
    await waitForPageLoad(page);
    await toggleTaskDone(page, "Call the bank");
    await toggleTaskDone(page, "Dhun - 100ct");
    // The habit is there, so the tick before it has been handled too
    await expectSaved(
      dateKey(0),
      (p) =>
        JSON.stringify(p.habits) === JSON.stringify(["Dhun - 100ct"]) &&
        JSON.stringify(p.achieved) === JSON.stringify(["Groceries"]),
    );

    await openJournal(page);
    await expect(line(page, "Achieved Today", 1)).toHaveText("Groceries");
    await expect(line(page, "Achieved Today", 2)).toHaveCount(0);
  });

  test("should show a habit ticked from the Next bar on the open page", async ({ page }) => {
    const header = await createHeader("Home");
    await createTask({ name: "Dhun - 100ct", headerId: header._id, ecd: { type: "day_of_week", value: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] } });
    await page.reload();
    await waitForPageLoad(page);
    await openJournal(page);
    await expect(line(page, "Habits", 1)).toHaveText("");

    await page.locator(".sky__next-btn").click();
    await expect(line(page, "Habits", 1)).toHaveText("Dhun - 100ct");

    // Writing now keeps it
    await line(page, "Achieved Today", 1).click();
    await page.keyboard.type("Groceries");
    await expectSaved(
      dateKey(0),
      (p) =>
        JSON.stringify(p.habits) === JSON.stringify(["Dhun - 100ct"]) &&
        JSON.stringify(p.achieved) === JSON.stringify(["Groceries"]),
    );
  });

  test("should keep and show a habit ticked elsewhere while typing on the open page", async ({ page }) => {
    await saveJournalPage(dateKey(0), { habits: ["Walk"] });
    await openJournal(page);
    await expect(line(page, "Habits", 1)).toHaveText("Walk");

    // Another device adds a line this page never read
    await saveJournalPage(dateKey(0), { habits: ["Walk", "Dhun"] });

    // Notes leave it alone
    await page.getByRole("textbox", { name: "Notes" }).click();
    await page.keyboard.type("Quiet day");
    await expectSaved(dateKey(0), (p) => p.notes === "Quiet day" && JSON.stringify(p.habits) === JSON.stringify(["Walk", "Dhun"]));

    // So does typing in Habits, which also shows it without moving the caret
    await line(page, "Habits", 1).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" far");
    await expect(page.locator(".journal-sheet--live")).toContainText("Dhun");
    await page.keyboard.type(" away");
    await expect(line(page, "Habits", 1)).toHaveText("Walk far away");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.habits) === JSON.stringify(["Walk far away", "Dhun"]));

    // Deleting the line here still deletes it
    await page.getByRole("button", { name: "Delete habits line 2" }).click();
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.habits) === JSON.stringify(["Walk far away"]));
  });

  test("should show lines the server added when coming back to an open page", async ({ page }) => {
    await saveJournalPage(dateKey(0), { achieved: ["Groceries"] });
    await openJournal(page);
    await expect(line(page, "Achieved Today", 1)).toHaveText("Groceries");

    // What the nightly run does while the page sits open
    await saveJournalPage(dateKey(0), { achieved: ["Groceries", "__Home__:", "\tFixed the tap."] });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(line(page, "Achieved Today", 3)).toHaveText("Fixed the tap.");

    // Writing now keeps them
    await line(page, "Achieved Today", 1).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" and milk");
    await expectSaved(
      dateKey(0),
      (p) =>
        JSON.stringify(p.achieved) ===
        JSON.stringify(["Groceries and milk", "__Home__:", "\tFixed the tap."]),
    );
  });
});

test.describe("Journal - End of the day", () => {
  test("should keep what worked, and start tomorrow with the task picked", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Call the bank",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await page.reload();
    await waitForPageLoad(page);
    await openJournal(page);
    const evening = page.getByRole("region", { name: "End of the day" });

    await evening.getByLabel("What made today work?").fill("Phone in the other room");
    await evening.getByLabel("What made today work?").blur();
    await expectSaved(dateKey(0), (p) => p.worked === "Phone in the other room");

    // Still typing: it saves without leaving the field, and on a reload
    const line = evening.getByLabel("What made today work?");
    await line.fill("Early start");
    await expectSaved(dateKey(0), (p) => p.worked === "Early start");
    await line.fill("Early start and a walk");
    await page.reload();
    await waitForPageLoad(page);
    await expectSaved(
      dateKey(0),
      (p) => p.worked === "Early start and a walk",
    );
    await openJournal(page);

    await evening.getByRole("button", { name: "Call the bank" }).click();
    await evening
      .getByRole("group", { name: "When will you do it?" })
      .getByRole("button")
      .first()
      .click();
    await expect(evening.getByRole("status")).toContainText("Call the bank");
    await expectSaved(
      dateKey(0),
      (p) => (p.tomorrow as { name?: string } | null)?.name === "Call the bank",
    );
  });
});
