/**
 * E2E tests for Headers functionality
 */

import { test, expect } from "@playwright/test";
import {
  cleanDatabase,
  createHeader,
  createTask,
  getTask,
  getHeaderGrip,
  getSection,
  getSectionToggle,
  dragHeaderOnto,
  moveHeaderWithKeyboard,
  waitForPageLoad,
  addHeaderViaUI,
  deleteHeaderViaUI,
  getHeaderNames,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await page.goto("/");
  await waitForPageLoad(page);
});

test.describe("Headers - Create", () => {
  test("should show empty state when no headers exist", async ({ page }) => {
    await expect(page.getByText("No headers yet — add one!")).toBeVisible();
  });

  test("should create a new header via UI", async ({ page }) => {
    await addHeaderViaUI(page, "Work");

    await expect(page.locator("h2", { hasText: "Work" })).toBeVisible();
    await expect(page.getByText("No headers yet — add one!")).not.toBeVisible();
  });

  test("should create multiple headers in sequence", async ({ page }) => {
    await addHeaderViaUI(page, "Work");
    await addHeaderViaUI(page, "Personal");
    await addHeaderViaUI(page, "Shopping");

    const headers = await getHeaderNames(page);
    expect(headers).toEqual(["Work", "Personal", "Shopping"]);
  });

  test("should focus input and clear on open modal", async ({ page }) => {
    await page.getByRole("button", { name: "Add header" }).click();

    const input = page.getByPlaceholder("Header name…");
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
  });

  test("should close modal on cancel", async ({ page }) => {
    await page.getByRole("button", { name: "Add header" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(page.getByPlaceholder("Header name…")).not.toBeVisible();
  });

  test("should close modal on Escape key", async ({ page }) => {
    await page.getByRole("button", { name: "Add header" }).click();
    await page.getByPlaceholder("Header name…").press("Escape");

    await expect(page.getByPlaceholder("Header name…")).not.toBeVisible();
  });

  test("should close modal on overlay click", async ({ page }) => {
    await page.getByRole("button", { name: "Add header" }).click();
    await page
      .locator(".header-modal__overlay")
      .click({ position: { x: 0, y: 0 } });

    await expect(page.getByPlaceholder("Header name…")).not.toBeVisible();
  });

  test("should submit on Enter key", async ({ page }) => {
    await page.getByRole("button", { name: "Add header" }).click();
    await page.getByPlaceholder("Header name…").fill("Work");
    await page.getByPlaceholder("Header name…").press("Enter");

    await expect(page.locator("h2", { hasText: "Work" })).toBeVisible();
  });

  test("should disable submit button when name is empty", async ({ page }) => {
    await page.getByRole("button", { name: "Add header" }).click();

    const addButton = page.getByRole("button", { name: "Add", exact: true });
    await expect(addButton).toBeDisabled();

    await page.getByPlaceholder("Header name…").fill("Work");
    await expect(addButton).toBeEnabled();
  });

  test("should trim whitespace from header name", async ({ page }) => {
    await page.getByRole("button", { name: "Add header" }).click();
    await page.getByPlaceholder("Header name…").fill("  Work  ");
    await page.getByRole("button", { name: "Add", exact: true }).click();

    await expect(page.locator("h2", { hasText: "Work" })).toBeVisible();
  });
});

test.describe("Headers - Read", () => {
  test("should display headers in priority order", async ({ page }) => {
    await createHeader("Work");
    await createHeader("Personal");
    await createHeader("Shopping");

    await page.reload();
    await waitForPageLoad(page);

    const headers = await getHeaderNames(page);
    expect(headers).toEqual(["Work", "Personal", "Shopping"]);
  });

  test("should show empty task state for header without tasks", async ({
    page,
  }) => {
    await addHeaderViaUI(page, "Work");

    const header = page.locator(".readme-section", { hasText: "Work" });
    await expect(header.getByText("No tasks yet — add one!")).toBeVisible();
  });
});

test.describe("Headers - Collapse", () => {
  test("should start every header open", async ({ page }) => {
    const work = await createHeader("Work");
    const home = await createHeader("Home");
    await createTask({ name: "Write report", headerId: work._id });
    await createTask({ name: "Fix sink", headerId: home._id });

    await page.reload();
    await waitForPageLoad(page);

    for (const name of ["Work", "Home"]) {
      const toggle = getSectionToggle(page, name);
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await expect(toggle).toHaveAccessibleName(`Collapse ${name}`);
    }
    await expect(getTask(page, "Write report")).toBeVisible();
    await expect(getTask(page, "Fix sink")).toBeVisible();
  });

  test("should collapse a header to a preview of its open tasks and expand it again", async ({
    page,
  }) => {
    const work = await createHeader("Work");
    const home = await createHeader("Home");
    await createTask({ name: "Write report", headerId: work._id });
    await createTask({ name: "Plan sprint", headerId: work._id });
    await createTask({ name: "Old task", headerId: work._id, done: true });
    await createTask({ name: "Fix sink", headerId: home._id });

    await page.reload();
    await waitForPageLoad(page);

    const toggle = getSectionToggle(page, "Work");
    const section = getSection(page, "Work");
    // The chevron is the heading's last control, at the far right
    await expect(
      section.locator(".readme-heading > :last-child"),
    ).toHaveClass(/section-toggle/);
    await toggle.click();

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toHaveAccessibleName("Expand Work");
    await expect(section).toHaveClass(/readme-section--collapsed/);
    await expect(getTask(page, "Write report")).toBeHidden();
    await expect(getTask(page, "Old task")).toBeHidden();
    // The open tasks, in order, on one line under the heading
    await expect(section.locator(".readme-section__preview")).toHaveText(
      "Write report · Plan sprint",
    );
    // The heading keeps its count and actions; other headers stay open
    await expect(section.locator(".readme-heading__count")).toHaveText("2");
    await expect(
      page.getByRole("button", { name: "Add task to Work" }),
    ).toBeVisible();
    await expect(getTask(page, "Fix sink")).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(getTask(page, "Write report")).toBeVisible();
    await expect(section.locator(".readme-section__preview")).toHaveCount(0);
  });

  test("should fold a header from a click on its name only", async ({
    page,
  }) => {
    const work = await createHeader("Work");
    await createTask({ name: "Write report", headerId: work._id });

    await page.reload();
    await waitForPageLoad(page);

    const toggle = getSectionToggle(page, "Work");
    const section = getSection(page, "Work");
    const name = section.locator(".readme-heading__text");

    await name.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(getTask(page, "Write report")).toBeHidden();
    // The heading text is still exactly the name
    await expect(name).toHaveText("Work");

    // The count next to it doesn't fold anything — only the name does
    await section.locator(".readme-heading__count").click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await name.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(getTask(page, "Write report")).toBeVisible();
  });
});

test.describe("Headers - Update", () => {
  test("should edit header name", async ({ page }) => {
    await addHeaderViaUI(page, "Work");

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Edit header").click();

    const input = page.getByPlaceholder("Header name…");
    await expect(input).toHaveValue("Work");
    await expect(input).toBeFocused();

    await input.fill("Office");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.locator("h2", { hasText: "Office" })).toBeVisible();
    await expect(page.locator("h2", { hasText: "Work" })).not.toBeVisible();
  });

  test("should select all text when editing header", async ({ page }) => {
    await addHeaderViaUI(page, "Work");

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Edit header").click();

    // Type immediately - should replace selected text
    await page.keyboard.type("Office");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.locator("h2", { hasText: "Office" })).toBeVisible();
  });

  test("should show a grip on every header, and no move arrows", async ({
    page,
  }) => {
    await createHeader("Work");
    await createHeader("Personal");
    await page.reload();
    await waitForPageLoad(page);

    for (const name of ["Work", "Personal"]) {
      const grip = getHeaderGrip(page, name);
      await expect(grip).toBeVisible();
      await expect(grip).toHaveAttribute("title", "Drag to reorder");
      await expect(grip).toHaveAccessibleName(`Reorder header ${name}`);
    }
    await expect(page.getByTitle("Move header up")).toHaveCount(0);
    await expect(page.getByTitle("Move header down")).toHaveCount(0);
  });

  test("should move a header up several places with one drag", async ({
    page,
  }) => {
    await createHeader("Work");
    await createHeader("Personal");
    await createHeader("Shopping");
    await page.reload();
    await waitForPageLoad(page);

    await dragHeaderOnto(page, "Shopping", "Work");

    await expect
      .poll(() => getHeaderNames(page))
      .toEqual(["Shopping", "Work", "Personal"]);
  });

  test("should move a header down with one drag, in a single request", async ({
    page,
  }) => {
    const work = await createHeader("Work");
    await createHeader("Personal");
    await createHeader("Shopping");
    await page.reload();
    await waitForPageLoad(page);
    const saves: string[] = [];
    page.on("request", (req) => {
      if (req.method() === "PUT" && req.url().endsWith(`/headers/${work._id}`))
        saves.push(req.postData() ?? "");
    });

    await dragHeaderOnto(page, "Work", "Shopping");

    await expect
      .poll(() => getHeaderNames(page))
      .toEqual(["Personal", "Shopping", "Work"]);
    expect(saves).toHaveLength(1);
    expect(JSON.parse(saves[0])).toEqual({ priority: 2 });

    // The server's order, not just the screen's
    await page.reload();
    await waitForPageLoad(page);
    expect(await getHeaderNames(page)).toEqual(["Personal", "Shopping", "Work"]);
  });

  test("should move a header with the keyboard on its grip", async ({
    page,
  }) => {
    await createHeader("Work");
    await createHeader("Personal");
    await createHeader("Shopping");
    await page.reload();
    await waitForPageLoad(page);

    await moveHeaderWithKeyboard(page, "Personal", -1);

    await expect
      .poll(() => getHeaderNames(page))
      .toEqual(["Personal", "Work", "Shopping"]);
    await expect(getHeaderGrip(page, "Personal")).toBeFocused();
  });

  test("should stop a keyboard move at the top and bottom", async ({
    page,
  }) => {
    await createHeader("Work");
    await createHeader("Personal");
    await page.reload();
    await waitForPageLoad(page);

    await getHeaderGrip(page, "Work").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await expect(page.getByText("Work can't move further up.")).toBeAttached();
    await page.keyboard.press("Escape");

    expect(await getHeaderNames(page)).toEqual(["Work", "Personal"]);
  });
});

test.describe("Headers - Delete", () => {
  test("should delete header via UI", async ({ page }) => {
    await addHeaderViaUI(page, "Work");

    await deleteHeaderViaUI(page, "Work");

    await expect(page.locator("h2", { hasText: "Work" })).not.toBeVisible();
    await expect(page.getByText("No headers yet — add one!")).toBeVisible();
  });

  test("should show confirmation modal before deleting", async ({ page }) => {
    await addHeaderViaUI(page, "Work");

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Delete header").click();

    await expect(
      page.getByText('Delete header "Work" and all its tasks?'),
    ).toBeVisible();
  });

  test("should cancel delete on cancel button", async ({ page }) => {
    await addHeaderViaUI(page, "Work");

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Delete header").click();
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(page.locator("h2", { hasText: "Work" })).toBeVisible();
  });

  test("should delete multiple headers", async ({ page }) => {
    await addHeaderViaUI(page, "Work");
    await addHeaderViaUI(page, "Personal");
    await addHeaderViaUI(page, "Shopping");

    await deleteHeaderViaUI(page, "Personal");

    const headers = await getHeaderNames(page);
    expect(headers).toEqual(["Work", "Shopping"]);
  });

  test("should maintain priority order after deletion", async ({ page }) => {
    await addHeaderViaUI(page, "First");
    await addHeaderViaUI(page, "Second");
    await addHeaderViaUI(page, "Third");
    await addHeaderViaUI(page, "Fourth");

    // Delete the second header
    await deleteHeaderViaUI(page, "Second");

    const headers = await getHeaderNames(page);
    expect(headers).toEqual(["First", "Third", "Fourth"]);
  });
});

test.describe("Headers - Error Handling", () => {
  test("should show error when backend is unavailable", async ({
    page,
    context,
  }) => {
    // Block API requests
    await context.route("**/headers", (route) => route.abort());

    await page.goto("/");

    await expect(page.getByText(/Failed to load/)).toBeVisible();
    await expect(page.getByText(/Is the backend running/)).toBeVisible();
  });
});
