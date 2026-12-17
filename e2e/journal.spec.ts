/**
 * E2E tests for the Journal view (one paper page per day: habits, short
 * tasks, long tasks and notes, with bold / underline / strikethrough)
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanDatabase,
  cleanJournal,
  createHeader,
  createTask,
  saveJournalPage,
  getJournalPage,
  fileJournalSummary,
  dateKey,
  toggleTaskDone,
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
  await page.locator(".journal-toggle-btn").click();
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
  test("should toggle the journal nav item", async ({ page }) => {
    const btn = page.locator(".journal-toggle-btn");
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await expect(btn).toHaveClass(/journal-toggle-btn--active/);
    await expect(page.locator(".page-header__title")).toHaveText("Journal");
    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".journal-panel")).not.toBeVisible();
  });

  test("should open on today's blank page with the date top right", async ({ page }) => {
    await openJournal(page);
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(0));
    await expect(liveSheet(page).locator(".journal-sheet__stamp")).toHaveText("Today");
    await expect(liveSheet(page).locator(".journal-section__title")).toHaveText([
      "Habits",
      "Short tasks",
      "Long tasks",
      "Notes",
    ]);
    for (const section of ["Habits", "Short tasks", "Long tasks"]) {
      await expect(line(page, section, 1)).toHaveText("");
    }
    await expect(liveSheet(page).locator(".journal-line__dash").first()).toHaveText("–");
  });

  test("should show a stored page with its formatting", async ({ page }) => {
    await saveJournalPage(dateKey(0), {
      habits: ["**Dhun** - 100ct"],
      longTasks: ["__Tax__ documents"],
      notes: "Quiet day.\n~~Gym~~ tomorrow",
    });
    await openJournal(page);
    await expect(line(page, "Habits", 1).locator("b")).toHaveText("Dhun");
    await expect(line(page, "Long tasks", 1).locator("u")).toHaveText("Tax");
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
    await line(page, "Short tasks", 1).click();
    await page.keyboard.type("Call the bank");

    await expectSaved(
      dateKey(0),
      (p) =>
        JSON.stringify(p.habits) === JSON.stringify(["Dhun - 100ct", "Morning walk"]) &&
        JSON.stringify(p.shortTasks) === JSON.stringify(["Call the bank"]),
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
    await saveJournalPage(dateKey(0), { longTasks: ["Tax"] });
    await openJournal(page);
    await page.getByRole("button", { name: "+ Add a long task" }).click();
    await expect(line(page, "Long tasks", 2)).toBeFocused();
    await page.keyboard.type("Garage");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.longTasks) === JSON.stringify(["Tax", "Garage"]));
  });

  test("should delete the stored page when everything is cleared", async ({ page }) => {
    await saveJournalPage(dateKey(0), { shortTasks: ["Call"] });
    await openJournal(page);
    await line(page, "Short tasks", 1).hover();
    await page.getByRole("button", { name: "Delete short tasks line 1" }).click();
    await expectSaved(dateKey(0), (p) => p._id === null);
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
    await saveJournalPage(dateKey(0), { shortTasks: ["Book dentist"] });
    await openJournal(page);
    await selectText(page, "Short tasks line 1", 0, 4);
    const bubble = page.getByRole("toolbar", { name: "Format selection" });
    await expect(bubble).toBeVisible();
    await bubble.getByRole("button", { name: "Strikethrough" }).click();
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.shortTasks) === JSON.stringify(["~~Book~~ dentist"]));
  });

  test("should apply strikethrough with Cmd/Ctrl+Shift+X", async ({ page }) => {
    await saveJournalPage(dateKey(0), { longTasks: ["Garage"] });
    await openJournal(page);
    await selectText(page, "Long tasks line 1", 0, 6);
    await page.keyboard.press("ControlOrMeta+Shift+X");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.longTasks) === JSON.stringify(["~~Garage~~"]));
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
    await saveJournalPage(dateKey(-1), { habits: ["Walk"], longTasks: ["Tax"] });
    await openJournal(page);
    await expect(line(page, "Habits", 1)).toHaveText("");
    await expect(line(page, "Long tasks", 1)).toHaveText("");
    await page.getByRole("button", { name: "Previous day" }).first().click();
    await expect(line(page, "Habits", 1)).toHaveText("Walk");
    await expect(line(page, "Long tasks", 1)).toHaveText("Tax");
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
    await page.getByRole("button", { name: "Pick a page" }).click();
    const calendar = page.getByRole("dialog", { name: "Pick a journal page" });
    await expect(calendar).toBeVisible();
    if (new Date().getDate() === 1) {
      await calendar.getByRole("button", { name: "Previous month" }).click();
    }
    const yesterday = calendar.locator(".journal-calendar__day--written");
    await expect(yesterday).toHaveCount(1);
    await yesterday.click();
    await expect(calendar).not.toBeVisible();
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(-1));
    await expect(page.getByRole("textbox", { name: "Notes" })).toHaveText("Written yesterday");
  });

  test("should persist across a reload", async ({ page }) => {
    await openJournal(page);
    await line(page, "Short tasks", 1).click();
    await page.keyboard.type("Pay bill");
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.shortTasks) === JSON.stringify(["Pay bill"]));
    await page.reload();
    await waitForPageLoad(page);
    await openJournal(page);
    await expect(line(page, "Short tasks", 1)).toHaveText("Pay bill");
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
    await expectSaved(dateKey(0), (p) => JSON.stringify(p.habits) === JSON.stringify(["Dhun - 100ct"]));

    await openJournal(page);
    await expect(line(page, "Habits", 1)).toHaveText("Dhun - 100ct");
    await expect(page.locator(".journal-tray")).toHaveCount(0);
  });

  test("should ask short or long for other tasks ticked done", async ({ page }) => {
    const header = await createHeader("Home");
    await createTask({ name: "Call the bank", headerId: header._id, ecd: { type: "date", value: dateKey(0) } });
    await createTask({ name: "Finish tax documents", headerId: header._id });
    await page.reload();
    await waitForPageLoad(page);
    await toggleTaskDone(page, "Call the bank");
    await expectSaved(dateKey(0), (p) => (p.unsorted as unknown[]).length === 1);
    await toggleTaskDone(page, "Finish tax documents");
    await expectSaved(dateKey(0), (p) => (p.unsorted as unknown[]).length === 2);

    await openJournal(page);
    const tray = page.getByRole("region", { name: "Done tasks to file" });
    await expect(tray.locator(".journal-tray__title")).toHaveText("Done today — short or long?");
    await expect(tray.locator(".journal-tray__text")).toHaveText(["Call the bank", "Finish tax documents"]);

    await page.getByRole("button", { name: 'File "Call the bank" as a short task' }).click();
    await expect(line(page, "Short tasks", 1)).toHaveText("Call the bank");
    await page.getByRole("button", { name: 'File "Finish tax documents" as a long task' }).click();
    await expect(line(page, "Long tasks", 1)).toHaveText("Finish tax documents");
    await expect(page.locator(".journal-tray")).toHaveCount(0);
    await expectSaved(
      dateKey(0),
      (p) =>
        JSON.stringify(p.shortTasks) === JSON.stringify(["Call the bank"]) &&
        JSON.stringify(p.longTasks) === JSON.stringify(["Finish tax documents"]),
    );
  });

  test("should leave a done task out when skipped", async ({ page }) => {
    const header = await createHeader("Home");
    await createTask({ name: "Water plants", headerId: header._id });
    await page.reload();
    await waitForPageLoad(page);
    await toggleTaskDone(page, "Water plants");
    await expectSaved(dateKey(0), (p) => (p.unsorted as unknown[]).length === 1);

    await openJournal(page);
    await page.getByRole("button", { name: 'Leave "Water plants" out of the journal' }).click();
    await expect(page.locator(".journal-tray")).toHaveCount(0);
    await expectSaved(dateKey(0), (p) => p._id === null);
  });

  test("should keep lines written while a done task is filed", async ({ page }) => {
    const header = await createHeader("Home");
    await createTask({ name: "Call the bank", headerId: header._id });
    await page.reload();
    await waitForPageLoad(page);
    await toggleTaskDone(page, "Call the bank");
    await expectSaved(dateKey(0), (p) => (p.unsorted as unknown[]).length === 1);

    await openJournal(page);
    await line(page, "Short tasks", 1).click();
    await page.keyboard.type("Groceries");
    await page.getByRole("button", { name: 'File "Call the bank" as a short task' }).click();
    await expect(line(page, "Short tasks", 1)).toHaveText("Groceries");
    await expect(line(page, "Short tasks", 2)).toHaveText("Call the bank");
  });
});

/* The AI itself is the backend's business (and is never called from e2e):
 * `POST /journal/:date/summary` is routed here and answered with what the
 * server would have filed. */
test.describe("Journal - AI summary", () => {
  const SUMMARY = ["__Home__:", "Called the bank and finished the tax documents."];
  const summariseBtn = (page: Page) => page.getByRole("button", { name: "Summarise done tasks with AI" });

  async function tickTwoTasks(page: Page) {
    const header = await createHeader("Home");
    await createTask({ name: "Call the bank", headerId: header._id, ecd: { type: "date", value: dateKey(0) } });
    await createTask({ name: "Finish tax documents", headerId: header._id });
    await page.reload();
    await waitForPageLoad(page);
    await toggleTaskDone(page, "Call the bank");
    await expectSaved(dateKey(0), (p) => (p.unsorted as unknown[]).length === 1);
    await toggleTaskDone(page, "Finish tax documents");
    await expectSaved(dateKey(0), (p) => (p.unsorted as unknown[]).length === 2);
  }

  test("should replace the tray with a summary under an underlined header", async ({ page }) => {
    await tickTwoTasks(page);
    let calls = 0;
    await page.route("**/journal/*/summary", async (route) => {
      calls += 1;
      expect(route.request().method()).toBe("POST");
      await route.fulfill({ json: await fileJournalSummary(dateKey(0), SUMMARY) });
    });

    await openJournal(page);
    await expect(summariseBtn(page)).toHaveText("Summarise all");
    await summariseBtn(page).click();

    await expect(page.locator(".journal-tray")).toHaveCount(0);
    await expect(line(page, "Short tasks", 1)).toHaveText("Home:");
    await expect(line(page, "Short tasks", 1).locator("u")).toHaveText("Home");
    await expect(line(page, "Short tasks", 2)).toHaveText("Called the bank and finished the tax documents.");
    expect(calls).toBe(1);
    await expectSaved(
      dateKey(0),
      (p) => JSON.stringify(p.shortTasks) === JSON.stringify(SUMMARY) && (p.unsorted as unknown[]).length === 0,
    );
  });

  test("should save what was just written before summarising, and keep it", async ({ page }) => {
    await tickTwoTasks(page);
    await page.route("**/journal/*/summary", async (route) => {
      // The line typed a moment ago must already be on the server.
      const stored = await getJournalPage(dateKey(0));
      expect(stored.shortTasks).toEqual(["Groceries"]);
      await route.fulfill({ json: await fileJournalSummary(dateKey(0), SUMMARY) });
    });

    await openJournal(page);
    await line(page, "Short tasks", 1).click();
    await page.keyboard.type("Groceries");
    await summariseBtn(page).click();

    await expect(line(page, "Short tasks", 1)).toHaveText("Groceries");
    await expect(line(page, "Short tasks", 2)).toHaveText("Home:");
    await expect(line(page, "Short tasks", 3)).toHaveText("Called the bank and finished the tax documents.");
    // Later edits save on top of the summary, not over it.
    await line(page, "Short tasks", 3).click();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Walk");
    await expectSaved(
      dateKey(0),
      (p) => JSON.stringify(p.shortTasks) === JSON.stringify(["Groceries", ...SUMMARY, "Walk"]),
    );
  });

  test("should hold the page still while the summary is being written", async ({ page }) => {
    await tickTwoTasks(page);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/journal/*/summary", async (route) => {
      await held;
      await route.fulfill({ json: await fileJournalSummary(dateKey(0), SUMMARY) });
    });

    await openJournal(page);
    await summariseBtn(page).click();

    await expect(summariseBtn(page)).toHaveText("Summarising…");
    await expect(summariseBtn(page)).toBeDisabled();
    await expect(liveSheet(page)).toHaveAttribute("aria-busy", "true");
    await expect(liveSheet(page)).toHaveAttribute("inert", "");
    await expect(page.locator(".journal-panel__next")).toBeDisabled();
    await expect(page.locator(".journal-panel__prev")).toBeDisabled();
    // The arrow keys turn pages too — not while the summary is out.
    await page.keyboard.press("ArrowRight");
    await expect(liveSheet(page).locator(".journal-sheet__dmy")).toHaveText(longDate(0));

    release();
    await expect(page.locator(".journal-tray")).toHaveCount(0);
    await expect(liveSheet(page)).not.toHaveAttribute("aria-busy", "true");
    await expect(page.locator(".journal-panel__next")).toBeEnabled();
    await expect(line(page, "Short tasks", 1)).toHaveText("Home:");
  });

  test("should keep the tray and say why when the summary fails", async ({ page }) => {
    await tickTwoTasks(page);
    await page.route("**/journal/*/summary", (route) =>
      route.fulfill({
        status: 503,
        json: { error: "The AI model is busy right now — nothing was changed. Try again in a minute." },
      }),
    );

    await openJournal(page);
    await summariseBtn(page).click();

    await expect(page.getByRole("alert")).toHaveText(
      "Couldn't summarise: The AI model is busy right now — nothing was changed. Try again in a minute.",
    );
    await expect(page.locator(".journal-tray__text")).toHaveText(["Call the bank", "Finish tax documents"]);
    await expect(summariseBtn(page)).toBeEnabled();
    await expect(summariseBtn(page)).toHaveText("Summarise all");
    // The tasks can still be filed by hand.
    await page.getByRole("button", { name: 'File "Call the bank" as a short task' }).click();
    await expect(line(page, "Short tasks", 1)).toHaveText("Call the bank");
  });
});
