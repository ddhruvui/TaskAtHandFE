/**
 * E2E tests for the Dream Board's pictures: at full size, in edit mode, and in
 * the same grid under the goal they belong to.
 * The pictures are made up here: no test reaches ImageKit.
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanDatabase,
  dragRowOnto,
  moveRowWithKeyboard,
  openView,
  waitForPageLoad,
} from "./helpers";

const PIXEL =
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'/>";
const photo = (n: number, caption: string, goalId: string | null = null) => ({
  _id: `p${n}`,
  url: PIXEL,
  fileId: `f${n}`,
  caption,
  goalId,
  width: 400,
  height: 300,
  priority: n,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
});

/** A finger dragged over the picture by dx, dy. */
async function drag(page: Page, dx: number, dy = 0, pointerType = "touch") {
  const stage = page.locator(".photo-viewer__stage");
  const at = { pointerType, clientX: 300, clientY: 300, bubbles: true };
  await stage.dispatchEvent("pointerdown", at);
  await stage.dispatchEvent("pointerup", {
    ...at,
    clientX: 300 + dx,
    clientY: 300 + dy,
  });
}

const tiles = (page: Page) => page.locator(".dream-board__tiles > li");
const viewer = (page: Page) =>
  page.getByRole("dialog", { name: "Dream Board picture" });
const shown = (page: Page, caption: string) =>
  expect(viewer(page).getByRole("img", { name: caption })).toBeVisible();

/** The board as the made-up server has it; writes change it. */
let board: ReturnType<typeof photo>[];
let writes: string[];

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  board = [
    photo(0, "The sea"),
    photo(1, "A quiet hut", "g1"),
    photo(2, "The hills", "g1"),
  ];
  writes = [];
  await page.route(/\/photos$/, (route) => route.fulfill({ json: board }));
  await page.route(/\/photos\/p\d$/, async (route) => {
    const req = route.request();
    const id = req.url().split("/").pop();
    const at = board.findIndex((p) => p._id === id);
    const [found] = board.splice(at, 1);
    if (req.method() === "DELETE") writes.push(`DELETE ${id}`);
    else {
      const { priority } = req.postDataJSON();
      writes.push(`PUT ${id} ${JSON.stringify(req.postDataJSON())}`);
      board.splice(priority ?? at, 0, found);
    }
    board = board.map((p, i) => ({ ...p, priority: i }));
    await route.fulfill({ json: { ...found, deleted: id } });
  });
  await page.goto("/");
  await waitForPageLoad(page);
  await openView(page, "dreams");
});

test.describe("Dream Board - Full size", () => {
  test.beforeEach(({ page }) =>
    page.getByRole("button", { name: "Open The sea" }).click(),
  );

  test("should turn to another picture with a swipe", async ({ page }) => {
    await shown(page, "The sea");
    await drag(page, -120);
    await shown(page, "A quiet hut");
    await drag(page, 120);
    await shown(page, "The sea");
  });

  test("should stay on a tap, a scroll or a mouse drag", async ({ page }) => {
    await drag(page, -10);
    await drag(page, -60, 200);
    await drag(page, -120, 0, "mouse");
    await shown(page, "The sea");
  });

  test("should turn with the arrows", async ({ page }) => {
    await page.getByRole("button", { name: "Next picture" }).click();
    await shown(page, "A quiet hut");
  });

  test("should turn with the left and right arrow keys", async ({ page }) => {
    await page.keyboard.press("ArrowRight");
    await shown(page, "A quiet hut");
    await page.keyboard.press("ArrowLeft");
    await shown(page, "The sea");
    // Round to the last one, and from the goal list too, whose choice stays
    const goal = viewer(page).getByLabel("Goal it belongs to");
    await goal.focus();
    await page.keyboard.press("ArrowLeft");
    await shown(page, "The hills");
    expect(writes).toEqual([]);
  });

  test("should turn with the up and down arrow keys", async ({ page }) => {
    await page.keyboard.press("ArrowDown");
    await shown(page, "A quiet hut");
    await page.keyboard.press("ArrowUp");
    await shown(page, "The sea");
    await page.keyboard.press("ArrowUp");
    await shown(page, "The hills");
    // In the goal list they are the list's own keys
    await viewer(page).getByLabel("Goal it belongs to").focus();
    await page.keyboard.press("ArrowDown");
    await shown(page, "The hills");
  });

  test("should show only the picture and its goal, and close on a click", async ({
    page,
  }) => {
    await expect(viewer(page).getByLabel("Goal it belongs to")).toBeVisible();
    await expect(viewer(page).getByRole("textbox")).toHaveCount(0);
    // Only the two arrows are left
    await expect(viewer(page).getByRole("button")).toHaveCount(2);
    await viewer(page).getByRole("img", { name: "The sea" }).click();
    await expect(viewer(page)).toHaveCount(0);
  });
});

test.describe("Dream Board - Edit mode", () => {
  const pencil = (page: Page) =>
    page.getByRole("button", { name: "Edit pictures" });

  test("should start and stop with the pencil", async ({ page }) => {
    await expect(page.getByRole("button", { name: /^Reorder / })).toHaveCount(0);
    await pencil(page).click();
    await expect(pencil(page)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /^Reorder / })).toHaveCount(3);
    await expect(page.getByRole("button", { name: /^Open / })).toHaveCount(0);
    await pencil(page).click();
    await expect(page.getByRole("button", { name: /^Reorder / })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Open / })).toHaveCount(3);
  });

  test("should move a picture by its grip", async ({ page }) => {
    await pencil(page).click();
    await dragRowOnto(page, tiles(page).nth(0), tiles(page).nth(2));
    await expect(tiles(page).nth(2)).toContainText("The sea");
    await expect(tiles(page).nth(0)).toContainText("A quiet hut");
    expect(writes).toEqual(['PUT p0 {"priority":2}']);
  });

  test("should move a picture with the keyboard", async ({ page }) => {
    await pencil(page).click();
    await moveRowWithKeyboard(page, tiles(page).nth(2), -1);
    await expect(tiles(page).nth(1)).toContainText("The hills");
    expect(writes).toEqual(['PUT p2 {"priority":1}']);
  });

  test("should ask before deleting a picture", async ({ page }) => {
    await pencil(page).click();
    await page.getByRole("button", { name: "Delete The sea" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    expect(writes).toEqual([]);
    await page.getByRole("button", { name: "Delete The sea" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(tiles(page)).toHaveCount(2);
    expect(writes).toEqual(["DELETE p0"]);
  });
});

test.describe("Dream Board - In Goals", () => {
  test("should show all of a goal's pictures in the same grid", async ({
    page,
  }) => {
    await page.route(/\/goals$/, (route) =>
      route.fulfill({
        json: [
          { _id: "g1", name: "Slow down", steps: [], priority: 0 },
          { _id: "g2", name: "Read more", steps: [], priority: 1 },
        ],
      }),
    );
    await openView(page, "goals");
    const card = page.locator(".readme-section", { hasText: "Slow down" });
    await expect(card.locator(".dream-board__tiles > li")).toHaveCount(2);
    await expect(card.getByRole("img", { name: "A quiet hut" })).toBeVisible();
    // The goal with no pictures has no grid
    await expect(tiles(page)).toHaveCount(2);
  });
});
