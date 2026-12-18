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
  test("should edit an event via UI", async ({ page }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await page.getByRole("button", { name: "Edit event Burger Night" }).click();
    await expect(page.getByText("Edit Event")).toBeVisible();

    const nameInput = page.getByPlaceholder("Event name… (e.g. Burger Night)");
    await expect(nameInput).toHaveValue("Burger Night");
    await nameInput.fill("Pizza Night");
    await page
      .locator(".event-modal__textarea")
      .fill("Procure dough\nProcure cheese");
    await page.getByRole("button", { name: "Save" }).click();

    const section = page.locator(".readme-section", { hasText: "Pizza Night" });
    await expect(section).toBeVisible();
    await expect(section.locator(".events-panel__task-name")).toHaveText([
      "Procure dough",
      "Procure cheese",
    ]);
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
  test("should open the schedule modal with all tasks preselected", async ({
    page,
  }) => {
    await createEvent("Burger Night", [
      "Procure onion",
      "Procure bun",
      "Procure patty",
    ]);
    await openEventsView(page);

    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();

    await expect(page.getByText("Add to todo — Burger Night")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Add 3 tasks" }),
    ).toBeVisible();
    await expect(
      page.locator(".schedule-modal__checkbox--checked"),
    ).toHaveCount(3);
  });

  test("should add all event tasks under a header named after the event", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion", "Procure bun"]);
    await openEventsView(page);

    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();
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

  test("should only add the selected tasks", async ({ page }) => {
    await createEvent("Burger Night", ["Procure onion", "Procure bun"]);
    await openEventsView(page);

    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();
    await page.getByRole("button", { name: "Unmark Procure onion" }).click();
    await page.getByRole("button", { name: "Add 1 task", exact: true }).click();
    // The modal closes only once the tasks have been created
    await expect(
      page.getByText("Add to todo — Burger Night"),
    ).not.toBeVisible();

    await page.locator(".events-toggle-btn").click();
    const section = page.locator(".readme-section", {
      hasText: "Burger Night",
    });
    await expect(section.locator(".task-card")).toHaveCount(1);
    const names = await getTaskNamesInHeader(page, "Burger Night");
    expect(names).toEqual([withDate("Procure bun")]);
  });

  test("should toggle all tasks with the select all button", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion", "Procure bun"]);
    await openEventsView(page);

    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();

    await page.getByRole("button", { name: "Unselect all" }).click();
    await expect(
      page.getByRole("button", { name: "Add 0 tasks" }),
    ).toBeDisabled();

    await page.getByRole("button", { name: "Select all" }).click();
    await expect(
      page.getByRole("button", { name: "Add 2 tasks" }),
    ).toBeEnabled();
  });

  test("should quick add a single task from its row", async ({ page }) => {
    await createEvent("Burger Night", ["Procure onion", "Procure bun"]);
    await openEventsView(page);

    await page
      .getByRole("button", { name: 'Add "Procure onion" to todo' })
      .click();

    await expect(
      page.getByRole("button", { name: "Add 1 task", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Add 1 task", exact: true }).click();
    // The modal closes only once the tasks have been created
    await expect(
      page.getByText("Add to todo — Burger Night"),
    ).not.toBeVisible();

    await page.locator(".events-toggle-btn").click();
    const section = page.locator(".readme-section", {
      hasText: "Burger Night",
    });
    await expect(section.locator(".task-card")).toHaveCount(1);
    const names = await getTaskNamesInHeader(page, "Burger Night");
    expect(names).toEqual([withDate("Procure onion")]);
  });

  test("should reuse the existing header when scheduling twice", async ({
    page,
  }) => {
    await createEvent("Burger Night", ["Procure onion"]);
    await openEventsView(page);

    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();
    await page.getByRole("button", { name: "Add 1 task", exact: true }).click();
    await expect(page.getByText('under "Burger Night"')).toBeVisible();

    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();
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

    // The collapsed event shows its task count and a one-line preview
    const collapsed = page.locator(".readme-section", {
      has: page.locator('.events-panel__toggle[aria-expanded="false"]'),
    });
    await expect(collapsed.locator(".events-panel__event-count")).toHaveText(
      "2 tasks",
    );
    await expect(
      collapsed.locator(".events-panel__event-preview"),
    ).toBeVisible();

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
    await expect(
      row("Grill patties").getByRole("button", { name: "Reorder Grill patties" }),
    ).toBeVisible();

    // One drag moves the last task to the top
    await dragRowOnto(page, row("Grill patties"), row("Procure onion"));
    await expect(names).toHaveText(["Grill patties", "Procure onion", "Procure bun"]);
    // The numbers follow the new order
    await expect(page.locator(".events-panel__task-num")).toHaveText(["1", "2", "3"]);

    // …and the keyboard on a grip moves one down
    await moveRowWithKeyboard(page, row("Procure onion"), 1);
    await expect(names).toHaveText(["Grill patties", "Procure bun", "Procure onion"]);

    // The event's stored task list changed with it
    await page.reload();
    await waitForPageLoad(page);
    await openEventsView(page);
    await expect(names).toHaveText(["Grill patties", "Procure bun", "Procure onion"]);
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

    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();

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

    await page
      .getByRole("button", { name: "Add Burger Night to todo" })
      .click();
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
