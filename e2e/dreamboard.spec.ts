/**
 * E2E tests for turning between pictures at full size on the Dream Board.
 * The pictures are made up here: no test reaches ImageKit.
 */

import { test, expect, type Page } from "@playwright/test";
import { cleanDatabase, openView, waitForPageLoad } from "./helpers";

const PIXEL =
  "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'/>";
const photo = (n: number, caption: string) => ({
  _id: `p${n}`,
  url: PIXEL,
  fileId: `f${n}`,
  caption,
  goalId: null,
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

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await page.route(/\/photos$/, (route) =>
    route.fulfill({ json: [photo(0, "The sea"), photo(1, "A quiet hut")] }),
  );
  await page.goto("/");
  await waitForPageLoad(page);
  await openView(page, "dreams");
  await page.getByRole("button", { name: "Open The sea" }).click();
});

test.describe("Dream Board - Full size", () => {
  test("should turn to another picture with a swipe", async ({ page }) => {
    const words = page.getByLabel("What it stands for");
    await expect(words).toHaveValue("The sea");
    await drag(page, -120);
    await expect(words).toHaveValue("A quiet hut");
    await drag(page, 120);
    await expect(words).toHaveValue("The sea");
  });

  test("should stay on a tap, a scroll or a mouse drag", async ({ page }) => {
    const words = page.getByLabel("What it stands for");
    await drag(page, -10);
    await drag(page, -60, 200);
    await drag(page, -120, 0, "mouse");
    await expect(words).toHaveValue("The sea");
  });

  test("should turn with the arrows", async ({ page }) => {
    await page.getByRole("button", { name: "Next picture" }).click();
    await expect(page.getByLabel("What it stands for")).toHaveValue(
      "A quiet hut",
    );
  });
});
