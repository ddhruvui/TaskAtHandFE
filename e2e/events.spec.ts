/**
 * E2E tests for the Events view (reusable task bundles)
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanDatabase,
  cleanEvents,
  createEvent,
  waitForPageLoad,
  getHeaders,
  getTaskNamesInHeader,
  dateKey,
  withDate,
  dragRowOnto,
  moveRowWithKeyboard,
} from "./helpers";
import { formatDateKey } from "../src/utils/ecd";

async function openEventsView(page: Page) {
  await page.locator(".events-toggle-btn").click();
  await expect(page.locator(".events-panel")).toBeVisible();
  await expect(page.getByText("Loading events…")).not.toBeVisible();
}

/** Ticks every task of the event from its heading's select-all checkbox,
    then opens the date dialog with the heading's "+". */
async function addAllToTodo(page: Page, eventName: string) {
  await page
    .getByRole("checkbox", { name: `Select all tasks in ${eventName}` })
    .click();
  await page.getByRole("button", { name: `Add ${eventName} to todo` }).click();
}

/** The task rows' checkboxes (the heading's select-all is a "Select …" too). */
const taskBoxes = (page: Page) =>
  page.locator(".events-panel__task-row").getByRole("checkbox");

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await cleanEvents();
  await page.goto("/");
  await waitForPageLoad(page);
});

test.describe("Events - Panel", () => {
  test("should show empty state when no events exist", async ({ page }) => {
    await openEventsView(page);

    await expect(page.getByText("No events yet — add one!")).toBeVisible();
  });

  test("should toggle events button pressed state", async ({ page }) => {
    const btn = page.locator(".events-toggle-btn");
    await expect(btn).toHaveAttribute("aria-pressed", "false");

    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "true");
    await expect(btn).toHaveClass(/events-toggle-btn--active/);

    await btn.click();
    await expect(btn).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".events-panel")).not.toBeVisible();
  });
});

test.describe("Events - Create", () => {
  test("should create an event via UI", async ({ page }) => {
    await openEventsView(page);

    await page.getByRole("button", { name: "Add event" }).click();
    await page
      .getByPlaceholder("Event name… (e.g. Burger Night)")
      .fill("Burger Night");
    await page
      .locator(".event-modal__textarea")
      .fill("Procure onion\nProcure bun\nProcure patty");
    await page.getByRole("button", { name: "Add", exact: true }).click();

    const section = page.locator(".readme-section", {
      hasText: "Burger Night",
    });
    await expect(section).toBeVisible();
    await expect(section.locator(".events-panel__task-name")).toHaveText([
      "Procure onion",
      "Procure bun",
      "Procure patty",
    ]);
    await expect(page.getByText("No events yet — add one!")).not.toBeVisible();
  });

  test("should update the task count hint while typing", async ({ page }) => {
    await openEventsView(page);
    await page.getByRole("button", { name: "Add event" }).click();

    await expect(page.getByText("One task per line — 0 tasks")).toBeVisible();

    await page.locator(".event-modal__textarea").fill("Task A");
    await expect(page.getByText("One task per line — 1 task")).toBeVisible();

    // Blank lines are ignored
    await page.locator(".event-modal__textarea").fill("Task A\n\n  \nTask B");
    await expect(page.getByText("One task per line — 2 tasks")).toBeVisible();
  });

  test("should disable Add button until name and tasks are filled", async ({
    page,
  }) => {
    await openEventsView(page);
    await page.getByRole("button", { name: "Add event" }).click();

    const addBtn = page.getByRole("button", { name: "Add", exact: true });
    await expect(addBtn).toBeDisabled();

    await page
      .getByPlaceholder("Event name… (e.g. Burger Night)")
      .fill("Burger Night");
    await expect(addBtn).toBeDisabled();

    await page.locator(".event-modal__textarea").fill("Procure onion");
    await expect(addBtn).toBeEnabled();
  });

  test("should cancel the add event modal", async ({ page }) => {
    await openEventsView(page);
    await page.getByRole("button", { name: "Add event" }).click();
    await page
      .getByPlaceholder("Event name… (e.g. Burger Night)")
      .fill("Burger Night");

    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(
      page.getByPlaceholder("Event name… (e.g. Burger Night)"),
    ).not.toBeVisible();
    await expect(page.getByText("No events yet — add one!")).toBeVisible();
  });

  test("should close the add event modal on Escape", async ({ page }) => {
    await openEventsView(page);
    await page.getByRole("button", { name: "Add event" }).click();

    await page
      .getByPlaceholder("Event name… (e.g. Burger Night)")
      .press("Escape");

    await expect(
      page.getByPlaceholder("Event name… (e.g. Burger Night)"),
    ).not.toBeVisible();
  });
});

test.describe("Events - Update", () => {
  test("should rename an event via UI, leaving its tasks alone", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion", "Procure bun"]);
    await openEventsView(page);

    // A tick survives the rename
    await page.getByRole("checkbox", { name: "Select Procure bun" }).click();
    await page.getByRole("button", { name: "Edit event Burger Night" }).click();
    await expect(page.getByText("Edit Event")).toBeVisible();
    // Edit is name only: no task list in the dialog
    await expect(page.locator(".event-modal__textarea")).toHaveCount(0);

    const nameInput = page.getByPlaceholder("Event name… (e.g. Burger Night)");
    await expect(nameInput).toHaveValue("Burger Night");
    await nameInput.fill("Pizza Night");
    await page.getByRole("button", { name: "Save" }).click();

    const section = page.locator(".readme-section", { hasText: "Pizza Night" });
    await expect(section).toBeVisible();
    await expect(section.locator(".events-panel__task-name")).toHaveText([
      "Procure onion",
      "Procure bun",
    ]);
    await expect(
      page.getByRole("checkbox", { name: "Select Procure bun" }),
    ).toBeChecked();
    await expect(
      page.locator(".readme-section", { hasText: "Burger Night" }),
    ).not.toBeVisible();
  });
});

test.describe("Events - Delete", () => {
  test("should delete an event with confirmation", async ({ page }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await page
      .getByRole("button", { name: "Delete event Burger Night" })
      .click();
    await expect(
      page.getByText(
        'Delete event "Burger Night"? Tasks already added to the todo stay.',
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(page.getByText("No events yet — add one!")).toBeVisible();
  });

  test("should keep the event when deletion is cancelled", async ({ page }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await page
      .getByRole("button", { name: "Delete event Burger Night" })
      .click();
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(
      page.locator(".readme-section", { hasText: "Burger Night" }),
    ).toBeVisible();
  });
});

test.describe("Events - Add to todo", () => {
  test("should keep the + disabled until a task is ticked", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion", "Procure bun"]);
    await openEventsView(page);

    // No per-task Add, no "Add N to todo", no "N selected" — just checkboxes
    await expect(
      page.getByRole("button", { name: 'Add "Procure onion" to todo' }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Add \d+ to todo/ })).toHaveCount(0);
    await expect(taskBoxes(page)).toHaveCount(2);

    const add = page.getByRole("button", { name: "Add Burger Night to todo" });
    await expect(add).toBeDisabled();
    await page.getByRole("checkbox", { name: "Select Procure bun" }).click();
    await expect(add).toBeEnabled();
    await expect(page.getByText(/\d selected/)).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Select Procure bun" }).click();
    await expect(add).toBeDisabled();
  });

  test("should ask only for the date, listing nothing to tick", async ({
    page,
  }) => {
    await createEvent("Burger Night", [
      "Procure onion",
      "Procure bun",
      "Procure patty",
    ]);
    await openEventsView(page);
    await page.getByRole("checkbox", { name: "Select Procure onion" }).click();
    await page.getByRole("checkbox", { name: "Select Procure patty" }).click();
    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();

    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Add to todo — Burger Night")).toBeVisible();
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    await expect(dialog.locator(".schedule-modal__summary")).toHaveText(
      "Procure onion · Procure patty",
    );
    await expect(
      dialog.getByRole("button", { name: "Add 2 tasks" }),
    ).toBeEnabled();
  });

  test("should add all event tasks under a header named after the event", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion", "Procure bun"]);
    await openEventsView(page);

    await addAllToTodo(page, "Burger Night");
    await page.getByRole("button", { name: "Add 2 tasks" }).click();

    await expect(
      page.getByText(
        `Added 2 tasks under "Burger Night" for ${formatDateKey(dateKey(0))}.`,
      ),
    ).toBeVisible();

    // Event template is not consumed
    await expect(
      page.locator(".readme-section", { hasText: "Burger Night" }),
    ).toBeVisible();

    // Switch back to the todo view and verify the tasks landed
    await page.locator(".events-toggle-btn").click();
    const names = await getTaskNamesInHeader(page, "Burger Night");
    expect(names).toEqual([withDate("Procure onion"), withDate("Procure bun")]);
  });

  test("should add only the ticked tasks", async ({ page }) => {
    await createEvent("Burger Night", [
      "Procure onion",
      "Procure bun",
      "Grill patties",
    ]);
    await openEventsView(page);

    await page.getByRole("checkbox", { name: "Select Procure onion" }).click();
    // Clicking a row's name ticks it too
    await page
      .locator(".events-panel__task-row", { hasText: "Grill patties" })
      .locator(".events-panel__task-name")
      .click();
    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();
    await page.getByRole("button", { name: "Add 2 tasks" }).click();
    // The modal closes only once the tasks have been created
    await expect(
      page.getByText("Add to todo — Burger Night"),
    ).not.toBeVisible();

    // The ticks clear once added, so the + waits again
    await expect(taskBoxes(page).and(page.locator('[aria-checked="true"]'))).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Add Burger Night to todo" }),
    ).toBeDisabled();

    await page.locator(".events-toggle-btn").click();
    const section = page.locator(".readme-section", {
      hasText: "Burger Night",
    });
    await expect(section.locator(".task-card")).toHaveCount(2);
    const names = await getTaskNamesInHeader(page, "Burger Night");
    expect(names).toEqual([withDate("Procure onion"), withDate("Grill patties")]);
  });

  test("should tick every task with the heading's select-all checkbox", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion", "Procure bun"]);
    await openEventsView(page);

    // It sits in the heading, right after the grip, before the name
    const head = page.locator(".events-panel__event-head");
    const selectAll = head.getByRole("checkbox", {
      name: "Select all tasks in Burger Night",
    });
    await expect(head.locator(":scope > *").nth(1)).toHaveClass(
      /events-panel__select-all/,
    );
    await expect(page.locator(".events-panel__select-bar")).toHaveCount(0);

    await expect(selectAll).toHaveAttribute("aria-checked", "false");
    await selectAll.click();
    await expect(
      taskBoxes(page).and(page.locator('[aria-checked="true"]')),
    ).toHaveCount(2);
    await expect(selectAll).toHaveAttribute("aria-checked", "true");

    // One unticked shows a dash ("mixed"); a click then ticks them all
    await page.getByRole("checkbox", { name: "Select Procure bun" }).click();
    await expect(selectAll).toHaveAttribute("aria-checked", "mixed");
    await selectAll.click();
    await expect(selectAll).toHaveAttribute("aria-checked", "true");

    // …and once all are ticked it clears them
    await selectAll.click();
    await expect(
      taskBoxes(page).and(page.locator('[aria-checked="true"]')),
    ).toHaveCount(0);
  });

  test("should tick a run of tasks by pressing and dragging across them", async ({
    page,
  }) => {
    await createEvent("Burger Night", [
      "Procure onion",
      "Procure bun",
      "Procure patty",
      "Grill patties",
    ]);
    await openEventsView(page);

    const name = (task: string) =>
      page
        .locator(".events-panel__task-row", { hasText: task })
        .locator(".events-panel__task-name");
    const centre = async (task: string) => {
      const box = (await name(task).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const ticked = taskBoxes(page).and(page.locator('[aria-checked="true"]'));

    // Press on the second task, drag to the fourth, release
    const from = await centre("Procure bun");
    const to = await centre("Grill patties");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();

    await expect(ticked).toHaveCount(3);
    await expect(
      page.getByRole("checkbox", { name: "Select Procure onion" }),
    ).not.toBeChecked();

    // Starting on a ticked task and dragging back unticks the run
    await page.mouse.move(to.x, to.y);
    await page.mouse.down();
    const patty = await centre("Procure patty");
    await page.mouse.move(patty.x, patty.y, { steps: 6 });
    await page.mouse.up();
    await expect(ticked).toHaveCount(1);
    await expect(
      page.getByRole("checkbox", { name: "Select Procure bun" }),
    ).toBeChecked();
  });

  test("should reuse the existing header when scheduling twice", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await addAllToTodo(page, "Burger Night");
    await page.getByRole("button", { name: "Add 1 task", exact: true }).click();
    await expect(page.getByText('under "Burger Night"')).toBeVisible();

    await addAllToTodo(page, "Burger Night");
    await page.getByRole("button", { name: "Add 1 task", exact: true }).click();
    // The modal closes only once the tasks have been created
    await expect(
      page.getByText("Add to todo — Burger Night"),
    ).not.toBeVisible();

    const headers = await getHeaders();
    const eventHeaders = headers.filter(
      (h: { name: string }) => h.name === "Burger Night",
    );
    expect(eventHeaders).toHaveLength(1);

    await page.locator(".events-toggle-btn").click();
    const section = page.locator(".readme-section", {
      hasText: "Burger Night",
    });
    await expect(section.locator(".task-card")).toHaveCount(2);
    const names = await getTaskNamesInHeader(page, "Burger Night");
    expect(names).toEqual([withDate("Procure onion"), withDate("Procure onion")]);
  });
});

test.describe("Events - Edit tasks", () => {
  test("should add a task to the event with the heading's +", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await page.getByRole("button", { name: "Add task to Burger Night" }).click();
    await expect(page.getByText("Add task — Burger Night")).toBeVisible();
    await page.getByPlaceholder("Task name…").fill("Buy cheese");
    await page.getByPlaceholder("Task name…").press("Enter");

    await expect(page.locator(".events-panel__task-name")).toHaveText([
      "Procure onion",
      "Buy cheese",
    ]);
    await expect(page.locator(".events-panel__event-count")).toHaveText("2");

    // It's stored on the event
    await page.reload();
    await waitForPageLoad(page);
    await openEventsView(page);
    await expect(page.locator(".events-panel__task-name")).toHaveText([
      "Procure onion",
      "Buy cheese",
    ]);
  });

  test("should delete a task from its row, keeping the other ticks", async ({
    page,
  }) => {
    await createEvent("Burger Night", [
      "Procure onion",
      "Procure bun",
      "Grill patties",
    ]);
    await openEventsView(page);

    await page.getByRole("checkbox", { name: "Select Grill patties" }).click();
    await page
      .locator(".events-panel__task-row", { hasText: "Procure onion" })
      .hover();
    await page
      .getByRole("button", { name: "Delete task Procure onion" })
      .click();

    await expect(page.locator(".events-panel__task-name")).toHaveText([
      "Procure bun",
      "Grill patties",
    ]);
    // The delete didn't tick anything, and the tick stayed on its task
    await expect(
      page.getByRole("checkbox", { name: "Select Grill patties" }),
    ).toBeChecked();
    await expect(
      page.getByRole("checkbox", { name: "Select Procure bun" }),
    ).not.toBeChecked();

    await page.reload();
    await waitForPageLoad(page);
    await openEventsView(page);
    await expect(page.locator(".events-panel__task-name")).toHaveText([
      "Procure bun",
      "Grill patties",
    ]);
  });

  test("should not delete an event's last task", async ({ page }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await expect(
      page.getByRole("button", { name: "Delete task Procure onion" }),
    ).toBeDisabled();
  });

  test("should add to the todo from the calendar button", async ({ page }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    // The calendar (not the +) adds ticked tasks on a date
    const calendar = page.getByRole("button", {
      name: "Add Burger Night to todo",
    });
    await expect(calendar.locator("svg")).toHaveCount(1);
    await expect(calendar).toHaveClass(/events-panel__schedule-btn/);
    await page.getByRole("checkbox", { name: "Select Procure onion" }).click();
    await calendar.click();
    await expect(page.getByText("Add to todo — Burger Night")).toBeVisible();
  });
});

test.describe("Events - Accordion", () => {
  test("should expand exactly one event on load and toggle others", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion", "Procure bun"]);
    await createEvent("Pizza Night", ["Procure dough", "Procure cheese"]);
    await openEventsView(page);

    const toggles = page.locator(".events-panel__toggle");
    await expect(toggles).toHaveCount(2);
    await expect(
      page.locator('.events-panel__toggle[aria-expanded="true"]'),
    ).toHaveCount(1);
    await expect(page.locator(".events-panel__task-list")).toHaveCount(1);

    // The collapsed event shows its task count — the same number badge as
    // a Tasks header — and a one-line preview
    const collapsed = page.locator(".readme-section", {
      has: page.locator('.events-panel__toggle[aria-expanded="false"]'),
    });
    const count = collapsed.locator(".events-panel__event-count");
    await expect(count).toHaveText("2");
    await expect(count).toHaveClass(/readme-heading__count/);
    await expect(count).toHaveAttribute("title", "2 tasks");
    await expect(
      collapsed.locator(".events-panel__event-preview"),
    ).toBeVisible();
    // …which names its tasks as chips
    await expect(
      collapsed.locator(".events-panel__preview-chip"),
    ).toHaveText(["Procure dough", "Procure cheese"]);

    // Expanding it shows its tasks and hides the preview
    await collapsed.locator(".events-panel__toggle").click();
    await expect(
      page.locator('.events-panel__toggle[aria-expanded="true"]'),
    ).toHaveCount(2);
    await expect(page.locator(".events-panel__task-list")).toHaveCount(2);
    await expect(page.locator(".events-panel__event-preview")).toHaveCount(0);

    // Collapsing one event leaves the other open
    await toggles.first().click();
    await expect(page.locator(".events-panel__task-list")).toHaveCount(1);
  });

  test("should open a newly created event", async ({ page }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await page.getByRole("button", { name: "Add event" }).click();
    await page
      .getByPlaceholder("Event name… (e.g. Burger Night)")
      .fill("Pizza Night");
    await page.locator(".event-modal__textarea").fill("Procure dough");
    await page.getByRole("button", { name: "Add", exact: true }).click();

    const section = page.locator(".readme-section", { hasText: "Pizza Night" });
    await expect(section.locator(".events-panel__toggle")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(section.locator(".events-panel__task-name")).toHaveText([
      "Procure dough",
    ]);
  });

  test("should fold an event from a click on its name only", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    const section = page.locator(".readme-section", { hasText: "Burger Night" });
    const toggle = section.locator(".events-panel__toggle");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    await section.locator(".events-panel__event-name").click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator(".events-panel__task-list")).toHaveCount(0);

    // The count badge doesn't fold anything — only the name does
    await section.locator(".events-panel__event-count").click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await section.locator(".events-panel__event-name").click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  });
});

test.describe("Events - Reorder tasks", () => {
  test("should reorder an event's tasks by their grip, and keep the order", async ({
    page,
  }) => {
    await createEvent("Burger Night", [
      "Procure onion",
      "Procure bun",
      "Grill patties",
    ]);
    await openEventsView(page);

    const row = (name: string) =>
      page.locator(".events-panel__task-row", { hasText: name });
    const names = page.locator(".events-panel__task-name");
    const grip = row("Grill patties").getByRole("button", {
      name: "Reorder Grill patties",
    });
    const reorderBtn = page.getByRole("button", {
      name: "Reorder tasks in Burger Night",
    });

    // Rows are checkbox rows with no grip until reorder mode is on
    await expect(grip).toHaveCount(0);
    await expect(taskBoxes(page)).toHaveCount(3);
    await reorderBtn.click();
    await expect(reorderBtn).toHaveAttribute("aria-pressed", "true");

    // In reorder mode each checkbox is a grip; ticking and deleting wait
    await expect(grip).toBeVisible();
    await expect(taskBoxes(page)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Delete task Grill patties" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("checkbox", { name: "Select all tasks in Burger Night" }),
    ).toBeDisabled();

    // One drag moves the last task to the top
    await dragRowOnto(page, row("Grill patties"), row("Procure onion"));
    await expect(names).toHaveText(["Grill patties", "Procure onion", "Procure bun"]);
    // Rows carry no numbering
    await expect(page.locator(".events-panel__task-num")).toHaveCount(0);

    // …and the keyboard on a grip moves one down
    await moveRowWithKeyboard(page, row("Procure onion"), 1);
    await expect(names).toHaveText(["Grill patties", "Procure bun", "Procure onion"]);

    // Done brings the checkboxes back
    await page.getByRole("button", { name: "Done", exact: true }).click();
    await expect(reorderBtn).toHaveAttribute("aria-pressed", "false");
    await expect(grip).toHaveCount(0);
    await expect(taskBoxes(page)).toHaveCount(3);

    // The event's stored task list changed with it
    await page.reload();
    await waitForPageLoad(page);
    await openEventsView(page);
    await expect(names).toHaveText(["Grill patties", "Procure bun", "Procure onion"]);
  });
});

test.describe("Events - Task columns", () => {
  const TASKS = [
    "Onion",
    "Tomato",
    "Patty",
    "Cheese",
    "Bread",
    "Chips",
    "Soda",
    "Salt",
  ];

  test("should lay short tasks out in columns, filled top to bottom", async ({
    page,
  }) => {
    await createEvent("Burger Night", TASKS);
    await openEventsView(page);

    const box = async (name: string) =>
      (await page
        .locator(".events-panel__task-row", { hasText: name })
        .boundingBox())!;
    const onion = await box("Onion");
    const tomato = await box("Tomato");
    const salt = await box("Salt");
    // The second task sits under the first, in the same column…
    expect(Math.abs(tomato.x - onion.x)).toBeLessThan(2);
    expect(tomato.y).toBeGreaterThan(onion.y);
    // …and the list spreads into more columns instead of one long column
    expect(salt.x).toBeGreaterThan(onion.x + onion.width / 2);
    expect(salt.y).toBeLessThan(onion.y + onion.height * 4);
  });

  test("should drag a task across columns by its grip", async ({ page }) => {
    await createEvent("Burger Night", TASKS);
    await openEventsView(page);

    const row = (name: string) =>
      page.locator(".events-panel__task-row", { hasText: name });
    const names = page.locator(".events-panel__task-name");

    // Salt (last column) onto Onion's place (first column)
    await page
      .getByRole("button", { name: "Reorder tasks in Burger Night" })
      .click();
    await dragRowOnto(page, row("Salt"), row("Onion"));
    await expect(names).toHaveText(["Salt", ...TASKS.slice(0, -1)]);

    // Folding the event ends reorder mode
    const toggle = page.locator(".events-panel__toggle");
    await toggle.click();
    await toggle.click();
    await expect(page.locator(".events-panel__task-grip")).toHaveCount(0);

    // Drag-select still paints a run across columns: Onion, Tomato, Patty
    const centre = async (name: string) => {
      const b = (await row(name).locator(".events-panel__task-name").boundingBox())!;
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const from = await centre("Onion");
    const to = await centre("Patty");
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();
    const ticked = taskBoxes(page).and(page.locator('[aria-checked="true"]'));
    await expect(ticked).toHaveCount(3);
    await expect(
      page.getByRole("checkbox", { name: "Select Salt" }),
    ).not.toBeChecked();
  });

  test("should show one column on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await createEvent("Burger Night", TASKS);
    await openEventsView(page);

    const rows = page.locator(".events-panel__task-row");
    await expect(rows).toHaveCount(TASKS.length);
    const first = (await rows.first().boundingBox())!;
    const last = (await rows.last().boundingBox())!;
    expect(Math.abs(last.x - first.x)).toBeLessThan(2);
    expect(first.height).toBeGreaterThanOrEqual(44);
  });
});

test.describe("Events - Reorder events", () => {
  test("should reorder event cards by their grip, and keep the order", async ({
    page,
  }) => {
    // Created out of alphabetical order: events are listed by priority now
    await createEvent("Taco Night", ["Shells"]);
    await createEvent("Burger Night", ["Buns"]);
    await createEvent("Pizza Night", ["Dough"]);
    await openEventsView(page);

    const names = page.locator(".events-panel__event-name");
    await expect(names).toHaveText(["Taco Night", "Burger Night", "Pizza Night"]);
    const card = (name: string) =>
      page.locator(".events-panel__event", { hasText: name });
    await expect(
      card("Pizza Night").getByRole("button", { name: "Reorder event Pizza Night" }),
    ).toBeVisible();

    // One drag moves Pizza Night to the top
    await dragRowOnto(page, card("Pizza Night"), card("Taco Night"));
    await expect(names).toHaveText(["Pizza Night", "Taco Night", "Burger Night"]);

    // …the keyboard on a grip moves Taco Night down one
    await moveRowWithKeyboard(page, card("Taco Night"), 1);
    await expect(names).toHaveText(["Pizza Night", "Burger Night", "Taco Night"]);

    await page.reload();
    await waitForPageLoad(page);
    await openEventsView(page);
    await expect(names).toHaveText(["Pizza Night", "Burger Night", "Taco Night"]);
  });
});

test.describe("Events - Date shortcuts and notice", () => {
  test("should schedule for tomorrow with the date shortcut", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await addAllToTodo(page, "Burger Night");

    // Scoped to the dialog: the sidebar's "Today" item would match too.
    const dialog = page.getByRole("dialog");
    const today = dialog.getByRole("button", { name: /^Today/ });
    const tomorrow = dialog.getByRole("button", { name: /^Tomorrow/ });
    await expect(today).toHaveAttribute("aria-pressed", "true");
    await tomorrow.click();
    await expect(tomorrow).toHaveAttribute("aria-pressed", "true");
    await expect(today).toHaveAttribute("aria-pressed", "false");

    await page.getByRole("button", { name: "Add 1 task", exact: true }).click();
    await expect(
      page.getByText(
        `Added 1 task under "Burger Night" for ${formatDateKey(dateKey(1))}.`,
      ),
    ).toBeVisible();
  });

  test("should go back to the todo from the notice", async ({ page }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await addAllToTodo(page, "Burger Night");
    await page.getByRole("button", { name: "Add 1 task", exact: true }).click();
    await page.getByRole("button", { name: "View in todo" }).click();

    await expect(page.locator(".events-panel")).not.toBeVisible();
    await expect(page.locator(".events-toggle-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    const section = page.locator(".readme-section", {
      hasText: "Burger Night",
    });
    await expect(section.locator(".task-card")).toHaveCount(1);
    const names = await getTaskNamesInHeader(page, "Burger Night");
    expect(names).toEqual([withDate("Procure onion")]);
  });
});
