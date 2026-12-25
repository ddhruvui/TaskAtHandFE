/**
 * E2E tests for the Goals view (habit backlogs built one step at a time)
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanDatabase,
  cleanGoals,
  createGoal,
  getSection,
  getSectionToggle,
  dragRowOnto,
  moveRowWithKeyboard,
  createHeader,
  createTask,
  deleteTaskViaUI,
  deleteHeaderViaUI,
  openView,
  waitForPageLoad,
  getHeaders,
  getTask,
  getTasks,
  getTaskNamesInHeader,
  toggleTaskDone,
  runCron,
  expectRepeats,
  getArchiveEvents,
  viewTasksBy,
  expectSavedDone,
} from "./helpers";

const ONE_STEP_HEADER = "One Step At A Time";

async function openGoalsView(page: Page) {
  await openView(page, "goals");
  await expect(page.locator(".goals-panel")).toBeVisible();
  await expect(page.getByText("Loading goals…")).not.toBeVisible();
}

function stepRow(page: Page, stepName: string) {
  return page.locator(".goals-panel__step-row", { hasText: stepName });
}

/**
 * Step rows render like todo tasks: the lifecycle shows as a checkbox plus a
 * status badge in the slot the todo uses for the ECD, not as a numbered marker.
 */
function stepStatus(page: Page, stepName: string) {
  return stepRow(page, stepName).locator(".goals-panel__step-status");
}

const UNDER_PROGRESS = "↻ Daily";
const NOT_STARTED = "Not started";

const ALL_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** The day picker that Start and "Change days" both open. */
function daysModal(page: Page) {
  return page.locator(".add-modal");
}

/**
 * Pick exactly `days` in an open day picker. Starts from the "Every day"
 * preset so the selection is absolute rather than relative to whatever the
 * step already had.
 */
async function pickDays(page: Page, days: string[]) {
  const modal = daysModal(page);
  await modal.getByRole("button", { name: "Every day" }).click();
  for (const day of ALL_DAYS) {
    if (!days.includes(day)) {
      await modal.getByRole("button", { name: `Toggle ${day}` }).click();
    }
  }
}

/**
 * Start a step through the day picker its checkbox now opens. Omitting `days`
 * confirms the default (all seven), which is what starting a step did
 * implicitly before the days were selectable.
 */
async function startStep(page: Page, stepName: string, days?: string[]) {
  await stepRow(page, stepName)
    .getByRole("button", { name: `Start step ${stepName}` })
    .click();
  await expect(daysModal(page)).toBeVisible();
  if (days) await pickDays(page, days);
  await daysModal(page)
    .getByRole("button", { name: "Start step", exact: true })
    .click();
  await expect(daysModal(page)).toBeHidden();
}

/** Reschedule an already-started step through the same picker. */
async function changeStepDays(page: Page, stepName: string, days: string[]) {
  await stepRow(page, stepName)
    .getByRole("button", { name: `Change days for step ${stepName}` })
    .click();
  await expect(daysModal(page)).toBeVisible();
  await pickDays(page, days);
  await daysModal(page).getByRole("button", { name: "Save days" }).click();
  await expect(daysModal(page)).toBeHidden();
}

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await cleanGoals();
  await page.goto("/");
  await waitForPageLoad(page);
});

test.describe("Goals - Panel", () => {
  test("should show empty state when no goals exist", async ({ page }) => {
    await openGoalsView(page);

    await expect(page.getByText("No goals yet — add one!")).toBeVisible();
  });

});

test.describe("Goals - Collapse", () => {
  test("should start open and collapse to a preview of its steps", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Walk 20 min" },
      { name: "Sleep by 11" },
    ]);
    await createGoal("Learn Spanish", [{ name: "Duolingo daily" }]);
    await openGoalsView(page);

    const toggle = getSectionToggle(page, "Improve Health");
    const section = getSection(page, "Improve Health");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(stepRow(page, "Walk 20 min")).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(stepRow(page, "Walk 20 min")).toBeHidden();
    await expect(section.locator(".readme-section__preview")).toHaveText(
      "Walk 20 min · Sleep by 11",
    );
    // Progress and the add-step button stay on the heading
    await expect(section.locator(".goals-panel__progress")).toHaveText(
      "0/2 under progress",
    );
    await expect(
      page.getByRole("button", { name: "Add step to Improve Health" }),
    ).toBeVisible();
    // Other goals stay open
    await expect(stepRow(page, "Duolingo daily")).toBeVisible();

    await toggle.click();
    await expect(stepRow(page, "Walk 20 min")).toBeVisible();
  });

  test("should fold a goal from a click on its name", async ({ page }) => {
    await createGoal("Improve Health", [{ name: "Walk 20 min" }]);
    await openGoalsView(page);

    const toggle = getSectionToggle(page, "Improve Health");
    const name = getSection(page, "Improve Health").locator(
      ".readme-heading__text",
    );
    await name.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(stepRow(page, "Walk 20 min")).toBeHidden();
    await name.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(stepRow(page, "Walk 20 min")).toBeVisible();
  });
});

test.describe("Goals - Create", () => {
  test("should create a goal with steps via UI", async ({ page }) => {
    await openGoalsView(page);

    await page.getByRole("button", { name: "Add goal" }).click();
    await page
      .getByPlaceholder("Goal name… (e.g. Improve Health)")
      .fill("Improve Health");
    await page
      .locator(".goal-modal__textarea")
      .fill("Wake up at 6\nHave 1 fruit a day");
    await page.getByRole("button", { name: "Add", exact: true }).click();

    const section = page.locator(".readme-section", {
      hasText: "Improve Health",
    });
    await expect(section).toBeVisible();
    await expect(section.locator(".goals-panel__step-name")).toHaveText([
      "Wake up at 6",
      "Have 1 fruit a day",
    ]);
    // New steps are pending: unchecked boxes, "Not started" badge, Start action
    await expect(section.locator(".goals-panel__step-status")).toHaveText([
      NOT_STARTED,
      NOT_STARTED,
    ]);
    await expect(section.locator(".task-card__checkbox--checked")).toHaveCount(
      0,
    );
    await expect(section.getByRole("button", { name: "Start" })).toHaveCount(2);
    await expect(page.getByText("No goals yet — add one!")).not.toBeVisible();
  });

  test("should update the step count hint while typing", async ({ page }) => {
    await openGoalsView(page);
    await page.getByRole("button", { name: "Add goal" }).click();

    await expect(page.getByText(/0 steps/)).toBeVisible();

    await page.locator(".goal-modal__textarea").fill("Wake up at 6");
    await expect(page.getByText(/1 step\b/)).toBeVisible();

    // Blank lines are ignored
    await page
      .locator(".goal-modal__textarea")
      .fill("Wake up at 6\n\n  \nHave 1 fruit a day");
    await expect(page.getByText(/2 steps/)).toBeVisible();
  });

  test("should allow creating a goal without steps", async ({ page }) => {
    await openGoalsView(page);
    await page.getByRole("button", { name: "Add goal" }).click();

    const addBtn = page.getByRole("button", { name: "Add", exact: true });
    await expect(addBtn).toBeDisabled();

    await page
      .getByPlaceholder("Goal name… (e.g. Improve Health)")
      .fill("Better Finances");
    await expect(addBtn).toBeEnabled();
    await addBtn.click();

    const section = page.locator(".readme-section", {
      hasText: "Better Finances",
    });
    await expect(section).toBeVisible();
    await expect(page.getByText("No steps yet — add one!")).toBeVisible();
  });

  test("should add a step from the goal heading like adding a task", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Wake up at 6" }]);
    await openGoalsView(page);

    await page
      .getByRole("button", { name: "Add step to Improve Health" })
      .click();
    await expect(page.locator(".add-modal__title")).toHaveText(
      "Add step — Improve Health",
    );
    await page
      .getByPlaceholder("Step name… (e.g. Wake up at 6)")
      .fill("Have 1 fruit a day");
    await page.getByRole("button", { name: "Add step", exact: true }).click();

    const section = page.locator(".readme-section", {
      hasText: "Improve Health",
    });
    // Appended to the end of the backlog, pending like any new step
    await expect(section.locator(".goals-panel__step-name")).toHaveText([
      "Wake up at 6",
      "Have 1 fruit a day",
    ]);
    await expect(stepStatus(page, "Have 1 fruit a day")).toHaveText(
      NOT_STARTED,
    );
  });

  test("should add the first step to a goal that has none", async ({
    page,
  }) => {
    await createGoal("Better Finances", []);
    await openGoalsView(page);
    await expect(page.getByText("No steps yet — add one!")).toBeVisible();

    await page
      .getByRole("button", { name: "Add step to Better Finances" })
      .click();
    await page
      .getByPlaceholder("Step name… (e.g. Wake up at 6)")
      .fill("Track every expense");
    await page.getByRole("button", { name: "Add step", exact: true }).click();

    await expect(page.getByText("No steps yet — add one!")).not.toBeVisible();
    await expect(stepStatus(page, "Track every expense")).toHaveText(
      NOT_STARTED,
    );
  });

  test("should submit a new step on Enter", async ({ page }) => {
    await createGoal("Improve Health", []);
    await openGoalsView(page);

    await page
      .getByRole("button", { name: "Add step to Improve Health" })
      .click();
    await page
      .getByPlaceholder("Step name… (e.g. Wake up at 6)")
      .fill("Walk 20 min");
    await page
      .getByPlaceholder("Step name… (e.g. Wake up at 6)")
      .press("Enter");

    await expect(stepStatus(page, "Walk 20 min")).toHaveText(NOT_STARTED);
  });

  test("should say why a step with a taken name isn't added", async ({
    page,
  }) => {
    await createGoal("Health", [{ name: "Walk" }]);
    await openGoalsView(page);
    await page.getByRole("button", { name: "Add step to Health" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByPlaceholder(/Step name/).fill("walk");
    await dialog.getByRole("button", { name: "Add step" }).click();
    await expect(dialog.getByRole("alert")).toContainText("can't share a name");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(page.locator(".goals-panel__step-row")).toHaveCount(1);
  });

  test("should not add a step when the name is blank", async ({ page }) => {
    await createGoal("Improve Health", []);
    await openGoalsView(page);

    await page
      .getByRole("button", { name: "Add step to Improve Health" })
      .click();
    await expect(
      page.getByRole("button", { name: "Add step", exact: true }),
    ).toBeDisabled();

    await page.getByPlaceholder("Step name… (e.g. Wake up at 6)").fill("   ");
    await expect(
      page.getByRole("button", { name: "Add step", exact: true }),
    ).toBeDisabled();
  });

  test("should close the add step modal on Escape without adding", async ({
    page,
  }) => {
    await createGoal("Improve Health", []);
    await openGoalsView(page);

    await page
      .getByRole("button", { name: "Add step to Improve Health" })
      .click();
    await page
      .getByPlaceholder("Step name… (e.g. Wake up at 6)")
      .fill("Discarded step");
    await page
      .getByPlaceholder("Step name… (e.g. Wake up at 6)")
      .press("Escape");

    await expect(
      page.getByPlaceholder("Step name… (e.g. Wake up at 6)"),
    ).not.toBeVisible();
    await expect(page.getByText("No steps yet — add one!")).toBeVisible();
  });

  test("should cancel the add goal modal", async ({ page }) => {
    await openGoalsView(page);
    await page.getByRole("button", { name: "Add goal" }).click();
    await page
      .getByPlaceholder("Goal name… (e.g. Improve Health)")
      .fill("Improve Health");

    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(
      page.getByPlaceholder("Goal name… (e.g. Improve Health)"),
    ).not.toBeVisible();
    await expect(page.getByText("No goals yet — add one!")).toBeVisible();
  });

  test("should close the add goal modal on Escape", async ({ page }) => {
    await openGoalsView(page);
    await page.getByRole("button", { name: "Add goal" }).click();

    await page
      .getByPlaceholder("Goal name… (e.g. Improve Health)")
      .press("Escape");

    await expect(
      page.getByPlaceholder("Goal name… (e.g. Improve Health)"),
    ).not.toBeVisible();
  });
});

test.describe("Goals - Ordering", () => {
  test("should move a goal by its grip like a todo header", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Wake up at 6" }]);
    await createGoal("Better Finances", [{ name: "Track every expense" }]);
    await createGoal("Learn Spanish", [{ name: "Duolingo daily" }]);
    await openGoalsView(page);

    const goalNames = page.locator(".goals-panel .readme-heading__text");
    // Goals are ordered by priority, i.e. creation order — not by name
    await expect(goalNames).toHaveText([
      "Improve Health",
      "Better Finances",
      "Learn Spanish",
    ]);

    // One drag moves Learn Spanish two places up…
    await dragRowOnto(
      page,
      getSection(page, "Learn Spanish"),
      getSection(page, "Improve Health"),
    );
    await expect(goalNames).toHaveText([
      "Learn Spanish",
      "Improve Health",
      "Better Finances",
    ]);

    // …and the keyboard on a grip moves one down
    await moveRowWithKeyboard(page, getSection(page, "Learn Spanish"), 1);
    await expect(goalNames).toHaveText([
      "Improve Health",
      "Learn Spanish",
      "Better Finances",
    ]);
  });

  test("should show a grip on every goal, and no goal arrows", async ({
    page,
  }) => {
    await createGoal("Improve Health", []);
    await createGoal("Better Finances", []);
    await openGoalsView(page);

    for (const name of ["Improve Health", "Better Finances"]) {
      await expect(
        page.getByRole("button", { name: `Reorder goal ${name}` }),
      ).toBeVisible();
    }
    await expect(page.getByRole("button", { name: /^Move goal / })).toHaveCount(
      0,
    );
  });

  test("should keep the new goal order after a reload", async ({ page }) => {
    await createGoal("Improve Health", []);
    await createGoal("Better Finances", []);
    await openGoalsView(page);

    await dragRowOnto(
      page,
      getSection(page, "Better Finances"),
      getSection(page, "Improve Health"),
    );
    const goalNames = page.locator(".goals-panel .readme-heading__text");
    await expect(goalNames).toHaveText(["Better Finances", "Improve Health"]);

    await page.reload();
    await waitForPageLoad(page);
    await openGoalsView(page);
    await expect(goalNames).toHaveText(["Better Finances", "Improve Health"]);
  });

  test("should move a step up and down within its goal", async ({ page }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6" },
      { name: "Have 1 fruit a day" },
      { name: "Walk 20 min" },
    ]);
    await openGoalsView(page);

    const steps = page.locator(".goals-panel__step-name");
    await expect(steps).toHaveText([
      "Wake up at 6",
      "Have 1 fruit a day",
      "Walk 20 min",
    ]);

    // One drag moves a step two places up
    await dragRowOnto(
      page,
      stepRow(page, "Walk 20 min"),
      stepRow(page, "Wake up at 6"),
    );
    await expect(steps).toHaveText([
      "Walk 20 min",
      "Wake up at 6",
      "Have 1 fruit a day",
    ]);

    // …and the keyboard on the grip moves one down
    await moveRowWithKeyboard(page, stepRow(page, "Wake up at 6"), 1);
    await expect(steps).toHaveText([
      "Walk 20 min",
      "Have 1 fruit a day",
      "Wake up at 6",
    ]);

    // The order is the goal's stored order
    await page.reload();
    await waitForPageLoad(page);
    await openGoalsView(page);
    await expect(steps).toHaveText([
      "Walk 20 min",
      "Have 1 fruit a day",
      "Wake up at 6",
    ]);
  });

  test("should show a grip on every step, and no step arrows", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6" },
      { name: "Have 1 fruit a day" },
    ]);
    await openGoalsView(page);

    for (const name of ["Wake up at 6", "Have 1 fruit a day"]) {
      await expect(
        stepRow(page, name).getByRole("button", {
          name: `Reorder step ${name}`,
        }),
      ).toBeVisible();
    }
    await expect(page.getByRole("button", { name: /^Move step / })).toHaveCount(
      0,
    );
  });

  test("should sort under-progress steps above the pending backlog", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6" },
      { name: "Have 1 fruit a day" },
      { name: "Walk 20 min", status: "under_progress" },
    ]);
    await openGoalsView(page);

    // The started step renders first even though it was created last
    await expect(page.locator(".goals-panel__step-name")).toHaveText([
      "Walk 20 min",
      "Wake up at 6",
      "Have 1 fruit a day",
    ]);
  });

  test("should move a step to the top group when it starts", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6" },
      { name: "Have 1 fruit a day" },
      { name: "Walk 20 min" },
    ]);
    await openGoalsView(page);

    await startStep(page, "Walk 20 min");

    const steps = page.locator(".goals-panel__step-name");
    await expect(steps).toHaveText([
      "Walk 20 min",
      "Wake up at 6",
      "Have 1 fruit a day",
    ]);
    await expect(stepStatus(page, "Walk 20 min")).toHaveText(UNDER_PROGRESS);

    // Order survives a reload — the sorted list is what got persisted
    await page.reload();
    await waitForPageLoad(page);
    await openGoalsView(page);
    await expect(steps).toHaveText([
      "Walk 20 min",
      "Wake up at 6",
      "Have 1 fruit a day",
    ]);
  });

  test("should not move steps across the started/pending barrier", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6", status: "under_progress" },
      { name: "Have 1 fruit a day" },
    ]);
    await openGoalsView(page);

    // Neither row may cross the boundary between the started block and the
    // pending backlog below it — a drag stops at the line…
    const steps = page.locator(".goals-panel__step-name");
    await dragRowOnto(
      page,
      stepRow(page, "Have 1 fruit a day"),
      stepRow(page, "Wake up at 6"),
    );
    await page.waitForTimeout(500);
    await expect(steps).toHaveText(["Wake up at 6", "Have 1 fruit a day"]);

    // …and the keyboard explains why
    await stepRow(page, "Wake up at 6").locator(".grip-btn").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await expect(
      page.getByText("Steps under progress stay above the backlog."),
    ).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(steps).toHaveText(["Wake up at 6", "Have 1 fruit a day"]);
  });

  test("should not offer an Edit control on the goal heading", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Wake up at 6" }]);
    await openGoalsView(page);

    await expect(
      page.getByRole("button", { name: "Edit goal Improve Health" }),
    ).toHaveCount(0);
  });
});

test.describe("Goals - Delete step", () => {
  test("should delete a pending step after confirmation", async ({ page }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6" },
      { name: "Have 1 fruit a day" },
    ]);
    await openGoalsView(page);

    await page
      .getByRole("button", { name: "Delete step Have 1 fruit a day" })
      .click();
    await expect(
      page.getByText('Delete step "Have 1 fruit a day" from "Improve Health"?'),
    ).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(page.locator(".goals-panel__step-name")).toHaveText([
      "Wake up at 6",
    ]);
  });

  test("should keep the step when the delete is cancelled", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Wake up at 6" }]);
    await openGoalsView(page);

    await page
      .getByRole("button", { name: "Delete step Wake up at 6" })
      .click();
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(page.locator(".goals-panel__step-name")).toHaveText([
      "Wake up at 6",
    ]);
  });

  test("should remove the daily task when an under-progress step is deleted", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Wake up at 6" }]);
    await openGoalsView(page);

    await startStep(page, "Wake up at 6");
    await expect(stepStatus(page, "Wake up at 6")).toHaveText(UNDER_PROGRESS);

    await page
      .getByRole("button", { name: "Delete step Wake up at 6" })
      .click();
    // The confirmation warns that the daily task goes too
    await expect(
      page.getByText(/Its daily task in "One Step At A Time" is removed too/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(page.getByText("No steps yet — add one!")).toBeVisible();

    // ...and the todo no longer carries the orphaned habit
    await openView(page, "todo");
    await expect(async () => {
      const names = await getTaskNamesInHeader(page, ONE_STEP_HEADER);
      expect(names).toEqual([]);
    }).toPass({ timeout: 5000 });
  });
});

test.describe("Goals - Delete", () => {
  test("should delete a goal with confirmation", async ({ page }) => {
    await createGoal("Improve Health", [{ name: "Wake up at 6" }]);
    await openGoalsView(page);

    await page
      .getByRole("button", { name: "Delete goal Improve Health" })
      .click();
    await expect(
      page.getByText(
        'Delete goal "Improve Health"? Tasks already added to the todo stay.',
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(page.getByText("No goals yet — add one!")).toBeVisible();
  });

  test("should keep the goal when deletion is cancelled", async ({ page }) => {
    await createGoal("Improve Health", [{ name: "Wake up at 6" }]);
    await openGoalsView(page);

    await page
      .getByRole("button", { name: "Delete goal Improve Health" })
      .click();
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(
      page.locator(".readme-section", { hasText: "Improve Health" }),
    ).toBeVisible();
  });
});

test.describe("Goals - One Step At A Time", () => {
  test("should start a step and add it as a daily task under the One Step At A Time header", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6" },
      { name: "Have 1 fruit a day" },
    ]);
    await openGoalsView(page);

    await startStep(page, "Wake up at 6");

    await expect(
      page.getByText(
        `Started "Wake up at 6" — under progress every Sun, Mon, Tue, Wed, Thu, Fri, Sat`,
      ),
    ).toBeVisible();
    // Start puts the step straight under progress: checked box + Pause action
    await expect(stepStatus(page, "Wake up at 6")).toHaveText(UNDER_PROGRESS);
    await expect(
      stepRow(page, "Wake up at 6").locator(".task-card__checkbox--checked"),
    ).toBeVisible();
    await expect(
      stepRow(page, "Wake up at 6").getByRole("button", { name: "Pause" }),
    ).toBeVisible();
    // ...and raises the under-progress count right away
    await expect(page.getByText("1/2 under progress")).toBeVisible();

    // Switch back to the todo view and verify the task landed. Starting a
    // step triggers a background refetch of the todo; wait for it to land
    // rather than reading the header once and racing the reload.
    await openView(page, "todo");
    await expect(async () => {
      const names = await getTaskNamesInHeader(page, ONE_STEP_HEADER);
      expect(names).toEqual(["Wake up at 6"]);
    }).toPass({ timeout: 5000 });
    // No "Step towards …" note: the card is plain and the edit dialog names
    // the goal instead
    const todoTask = getTask(page, "Wake up at 6");
    await expect(todoTask.locator(".task-card__notes-text")).toHaveCount(0);
    await todoTask.getByTitle("Edit notes").click();
    await expect(page.locator(".edit-modal__origin")).toHaveText("From a goal");
    await page.getByRole("button", { name: "Cancel" }).click();
    const headers = await getHeaders();
    const tasks = await getTasks(headers[0]._id);
    expect(tasks[0].notes).toBe("");
  });

  test("should reuse the One Step At A Time header when starting a second step", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6" },
      { name: "Have 1 fruit a day" },
    ]);
    await openGoalsView(page);

    await startStep(page, "Wake up at 6");
    await expect(stepStatus(page, "Wake up at 6")).toHaveText(UNDER_PROGRESS);

    await startStep(page, "Have 1 fruit a day");
    await expect(stepStatus(page, "Have 1 fruit a day")).toHaveText(
      UNDER_PROGRESS,
    );
    await expect(page.getByText("2/2 under progress")).toBeVisible();

    const headers = await getHeaders();
    const oneStepHeaders = headers.filter(
      (h: { name: string }) => h.name === ONE_STEP_HEADER,
    );
    expect(oneStepHeaders).toHaveLength(1);

    await openView(page, "todo");
    // Starting a step triggers a background refetch of the todo; wait for it to
    // land rather than reading the header once and racing the reload.
    await expect(async () => {
      const names = await getTaskNamesInHeader(page, ONE_STEP_HEADER);
      expect(names).toEqual(["Wake up at 6", "Have 1 fruit a day"]);
    }).toPass({ timeout: 5000 });
  });

  test("should pause the step when its daily task is deleted from the todo", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6" },
      { name: "Have 1 fruit a day" },
    ]);
    await openGoalsView(page);

    await startStep(page, "Wake up at 6");
    await expect(page.getByText("1/2 under progress")).toBeVisible();

    // Delete the daily task from the todo view like any other task
    await openView(page, "todo");
    await deleteTaskViaUI(page, "Wake up at 6");

    // Back in the goals view the step has moved back to paused/pending
    await openGoalsView(page);
    await expect(
      stepRow(page, "Wake up at 6").getByRole("button", { name: "Start" }),
    ).toBeVisible();
    await expect(stepStatus(page, "Wake up at 6")).toHaveText(NOT_STARTED);
    await expect(page.getByText("0/2 under progress")).toBeVisible();
  });

  test("should pause all started steps when the One Step At A Time header is deleted", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6" },
      { name: "Have 1 fruit a day" },
    ]);
    await openGoalsView(page);

    await startStep(page, "Wake up at 6");
    await expect(page.getByText("1/2 under progress")).toBeVisible();
    await startStep(page, "Have 1 fruit a day");
    await expect(page.getByText("2/2 under progress")).toBeVisible();

    // Delete the whole header (and its daily tasks) from the todo view
    await openView(page, "todo");
    await deleteHeaderViaUI(page, ONE_STEP_HEADER);

    // Every step is back to paused/pending
    await openGoalsView(page);
    await expect(page.getByText("0/2 under progress")).toBeVisible();
    await expect(
      page.locator(".goals-panel").getByRole("button", { name: "Start" }),
    ).toHaveCount(2);
  });

  test("should retire an under-progress habit via pause and remove its daily task", async ({
    page,
  }) => {
    await createGoal("Improve Health", [
      { name: "Wake up at 6", status: "under_progress" },
    ]);
    // Seed the daily task the same way Start would have
    const header = await createHeader(ONE_STEP_HEADER);
    await createTask({
      name: "Wake up at 6",
      headerId: header._id,
      ecd: {
        type: "day_of_week",
        value: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      },
    });
    await page.reload();
    await openGoalsView(page);

    await expect(stepStatus(page, "Wake up at 6")).toHaveText(UNDER_PROGRESS);
    await expect(page.getByText("1/1 under progress")).toBeVisible();
    await stepRow(page, "Wake up at 6")
      .getByRole("button", { name: "Pause" })
      .click();

    await expect(
      page.getByText(/paused — moved back to the backlog/),
    ).toBeVisible();
    await expect(
      stepRow(page, "Wake up at 6").getByRole("button", { name: "Start" }),
    ).toBeVisible();
    // Pausing lowers the under-progress count
    await expect(page.getByText("0/1 under progress")).toBeVisible();

    await openView(page, "todo");
    const names = await getTaskNamesInHeader(page, ONE_STEP_HEADER);
    expect(names).toEqual([]);
  });

  test("should pause a step back to the backlog and remove its daily task", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Wake up at 6" }]);
    await openGoalsView(page);

    await startStep(page, "Wake up at 6");
    await expect(stepStatus(page, "Wake up at 6")).toHaveText(UNDER_PROGRESS);
    await expect(page.getByText("1/1 under progress")).toBeVisible();

    await stepRow(page, "Wake up at 6")
      .getByRole("button", { name: "Pause" })
      .click();

    await expect(
      page.getByText(/paused — moved back to the backlog/),
    ).toBeVisible();
    await expect(
      stepRow(page, "Wake up at 6").getByRole("button", { name: "Start" }),
    ).toBeVisible();
    // Pausing lowers the under-progress count
    await expect(page.getByText("0/1 under progress")).toBeVisible();

    await openView(page, "todo");
    const names = await getTaskNamesInHeader(page, ONE_STEP_HEADER);
    expect(names).toEqual([]);
  });
});

test.describe("Goals - Habit days", () => {
  /** The ECD of the started step's task, straight from the API. */
  async function oneStepTaskEcd(taskName: string) {
    const headers = await getHeaders();
    const header = headers.find(
      (h: { name: string }) => h.name === ONE_STEP_HEADER,
    );
    if (!header) return null;
    const tasks = await getTasks(header._id);
    const task = tasks.find((t: { name: string }) => t.name === taskName);
    return task ? task.ecd : null;
  }

  test("should start a step only on the days picked in the modal", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);

    await startStep(page, "Gym", ["Mon", "Wed", "Fri"]);

    // The badge lists the days instead of collapsing to "Daily"
    await expect(stepStatus(page, "Gym")).toHaveText("↻ Mon, Wed, Fri");
    await expect(
      page.getByText(`Started "Gym" — under progress every Mon, Wed, Fri`),
    ).toBeVisible();

    // ...and the habit's task carries exactly those days, in week order
    await expect(async () => {
      expect(await oneStepTaskEcd("Gym")).toEqual({
        type: "day_of_week",
        value: ["Mon", "Wed", "Fri"],
      });
    }).toPass({ timeout: 5000 });
  });

  test("should show the picked days on the habit's todo task too", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);
    await startStep(page, "Gym", ["Sat", "Sun"]);

    await openView(page, "todo");
    // Week order is Sunday-first, matching what the backend stores
    await expectRepeats(getTask(page, "Gym"), "Sun, Sat");
  });

  test("should default the picker to every day", async ({ page }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);

    await stepRow(page, "Gym")
      .getByRole("button", { name: "Start step Gym" })
      .click();
    await expect(
      daysModal(page).getByText("Due every Sun, Mon, Tue, Wed, Thu, Fri, Sat"),
    ).toBeVisible();
    for (const day of ALL_DAYS) {
      await expect(
        daysModal(page).getByRole("button", { name: `Toggle ${day}` }),
      ).toHaveAttribute("aria-pressed", "true");
    }

    await daysModal(page)
      .getByRole("button", { name: "Start step", exact: true })
      .click();
    // The full week collapses back to the "Daily" badge
    await expect(stepStatus(page, "Gym")).toHaveText(UNDER_PROGRESS);
  });

  test("should offer weekday and weekend presets", async ({ page }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);

    await stepRow(page, "Gym")
      .getByRole("button", { name: "Start step Gym" })
      .click();
    await daysModal(page).getByRole("button", { name: "Weekdays" }).click();
    await daysModal(page)
      .getByRole("button", { name: "Start step", exact: true })
      .click();

    await expect(stepStatus(page, "Gym")).toHaveText(
      "↻ Mon, Tue, Wed, Thu, Fri",
    );
  });

  test("should not let a step start with no day selected", async ({ page }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);

    await stepRow(page, "Gym")
      .getByRole("button", { name: "Start step Gym" })
      .click();
    for (const day of ALL_DAYS) {
      await daysModal(page)
        .getByRole("button", { name: `Toggle ${day}` })
        .click();
    }

    await expect(
      daysModal(page).getByText("Pick at least one day"),
    ).toBeVisible();
    await expect(
      daysModal(page).getByRole("button", { name: "Start step", exact: true }),
    ).toBeDisabled();
  });

  test("should leave the step pending when the picker is cancelled", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);

    await stepRow(page, "Gym")
      .getByRole("button", { name: "Start step Gym" })
      .click();
    await daysModal(page).getByRole("button", { name: "Cancel" }).click();

    await expect(daysModal(page)).toBeHidden();
    await expect(stepStatus(page, "Gym")).toHaveText(NOT_STARTED);
    await expect(page.getByText("0/1 under progress")).toBeVisible();
    expect(await oneStepTaskEcd("Gym")).toBeNull();
  });

  test("should not offer a days control on a pending step", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);

    await expect(
      stepRow(page, "Gym").getByRole("button", {
        name: "Change days for step Gym",
      }),
    ).toHaveCount(0);
  });

  test("should change a started step's days and rewrite its task ECD", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);
    await startStep(page, "Gym", ["Mon", "Wed", "Fri"]);

    await changeStepDays(page, "Gym", ["Tue", "Thu"]);

    await expect(stepStatus(page, "Gym")).toHaveText("↻ Tue, Thu");
    await expect(
      page.getByText(`"Gym" is now due every Tue, Thu`),
    ).toBeVisible();
    await expect(async () => {
      expect(await oneStepTaskEcd("Gym")).toEqual({
        type: "day_of_week",
        value: ["Tue", "Thu"],
      });
    }).toPass({ timeout: 5000 });
  });

  test("should keep the chosen days after a reload", async ({ page }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);
    await startStep(page, "Gym", ["Mon", "Wed", "Fri"]);

    await page.reload();
    await waitForPageLoad(page);
    await openGoalsView(page);

    await expect(stepStatus(page, "Gym")).toHaveText("↻ Mon, Wed, Fri");
  });

  test("should restore the chosen days when a paused step is started again", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Gym" }]);
    await openGoalsView(page);
    await startStep(page, "Gym", ["Mon", "Wed", "Fri"]);

    await stepRow(page, "Gym").getByRole("button", { name: "Pause" }).click();
    await expect(stepStatus(page, "Gym")).toHaveText(NOT_STARTED);

    // Pausing keeps the schedule on the step, so the picker reopens on it
    await stepRow(page, "Gym")
      .getByRole("button", { name: "Start step Gym" })
      .click();
    await expect(
      daysModal(page).getByText("Due every Mon, Wed, Fri"),
    ).toBeVisible();
    await daysModal(page)
      .getByRole("button", { name: "Start step", exact: true })
      .click();

    await expect(stepStatus(page, "Gym")).toHaveText("↻ Mon, Wed, Fri");
  });
});

test.describe("Goals - Habit streak", () => {
  /**
   * Streaks come from the nightly archive, which only records a result for a
   * task on the days its ECD covers — so these run the cron once to produce
   * yesterday's outcome. Step names are unique per test because the archive
   * is kept between tests and habits are matched by name.
   */
  test("should show a zero streak for a habit missed yesterday", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Streak miss habit" }]);
    await openGoalsView(page);
    await startStep(page, "Streak miss habit");

    // Never ticked off, so last night's run archives it as a miss
    await runCron();
    await page.reload();
    await waitForPageLoad(page);
    await openGoalsView(page);

    await expect(
      stepRow(page, "Streak miss habit").locator(".goals-panel__step-streak"),
    ).toHaveCount(0);
  });

  test("should count a day the habit was completed", async ({ page }) => {
    await createGoal("Improve Health", [{ name: "Streak hit habit" }]);
    await openGoalsView(page);
    await startStep(page, "Streak hit habit");

    // Tick it off in the todo, then let the nightly run score the day. The
    // cron reads the task straight from the DB, so wait for the done write to
    // land before triggering it rather than racing the refetch.
    await openView(page, "todo");
    await expect(getTask(page, "Streak hit habit")).toBeVisible();
    await toggleTaskDone(page, "Streak hit habit");
    await expect(getTask(page, "Streak hit habit")).toHaveClass(
      /task-card--done/,
    );
    await expectSavedDone("Streak hit habit");
    await runCron();

    await page.reload();
    await waitForPageLoad(page);
    await openGoalsView(page);

    await expect(
      stepRow(page, "Streak hit habit").locator(".goals-panel__step-streak"),
    ).toHaveText("🔥 1");
  });

  test("should not show a streak on a pending step", async ({ page }) => {
    await createGoal("Improve Health", [{ name: "Streak pending habit" }]);
    await openGoalsView(page);

    await expect(
      stepRow(page, "Streak pending habit").locator(
        ".goals-panel__step-streak",
      ),
    ).toHaveCount(0);
  });

  test("should show the same streak on the habit's task in the todo", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Streak todo habit" }]);
    await openGoalsView(page);
    await startStep(page, "Streak todo habit");

    // Tick it off in the todo, then let the nightly run score the day
    await openView(page, "todo");
    await expect(getTask(page, "Streak todo habit")).toBeVisible();
    await toggleTaskDone(page, "Streak todo habit");
    await expect(getTask(page, "Streak todo habit")).toHaveClass(
      /task-card--done/,
    );
    await expectSavedDone("Streak todo habit");
    await runCron();

    await page.reload();
    await waitForPageLoad(page);

    // The habit's card under "One Step At A Time" carries the badge…
    await expect(
      getTask(page, "Streak todo habit").locator(".task-card__streak"),
    ).toHaveText("🔥 1");

    // …reading the same as the step it belongs to in the Goals view
    await openGoalsView(page);
    await expect(
      stepRow(page, "Streak todo habit").locator(".goals-panel__step-streak"),
    ).toHaveText("🔥 1");
  });

  test("should show the habit's streak in the By Date view too", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Streak bydate habit" }]);
    await openGoalsView(page);
    await startStep(page, "Streak bydate habit");

    await openView(page, "todo");
    await expect(getTask(page, "Streak bydate habit")).toBeVisible();
    await toggleTaskDone(page, "Streak bydate habit");
    await expect(getTask(page, "Streak bydate habit")).toHaveClass(
      /task-card--done/,
    );
    await expectSavedDone("Streak bydate habit");
    await runCron();

    await page.reload();
    await waitForPageLoad(page);
    // The nightly run unticks the habit for its new day, so By Date lists it
    await viewTasksBy(page, "date");

    await expect(
      getTask(page, "Streak bydate habit").locator(".task-card__streak"),
    ).toHaveText("🔥 1");
  });

  test("should make up a habit missed yesterday and keep the streak", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Makeup habit" }]);
    await openGoalsView(page);
    await startStep(page, "Makeup habit");

    // Never ticked off, so last night's run archives it as a miss
    await runCron();
    await page.reload();
    await waitForPageLoad(page);

    const card = getTask(page, "Makeup habit");
    await expect(card.locator(".task-card__streak")).toHaveCount(0);
    const makeUp = card.locator(".task-card__makeup");
    await expect(makeUp).toHaveText(/^Make up \w{3}$/);

    // The dialog confirms before the permanent write
    await makeUp.click();
    const dialog = page.locator(".makeup-modal");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Makeup habit");
    await dialog.getByRole("button", { name: "I made it up" }).click();
    await expect(dialog).toHaveCount(0);

    // The covered day keeps the streak, and there is nothing left to cover
    await expect(card.locator(".task-card__streak")).toHaveText("🔥 1");
    await expect(card.locator(".task-card__makeup")).toHaveCount(0);

    // The Goals view reads the same streak
    await openGoalsView(page);
    await expect(
      stepRow(page, "Makeup habit").locator(".goals-panel__step-streak"),
    ).toHaveText("🔥 1");
  });

  test("should leave the miss open when the make-up dialog is cancelled", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Makeup cancel habit" }]);
    await openGoalsView(page);
    await startStep(page, "Makeup cancel habit");
    await runCron();
    await page.reload();
    await waitForPageLoad(page);

    const card = getTask(page, "Makeup cancel habit");
    await card.locator(".task-card__makeup").click();
    await page
      .locator(".makeup-modal")
      .getByRole("button", { name: "Cancel" })
      .click();

    await expect(page.locator(".makeup-modal")).toHaveCount(0);
    await expect(card.locator(".task-card__streak")).toHaveCount(0);
    await expect(card.locator(".task-card__makeup")).toBeVisible();
  });

  /**
   * A daily habit straight under "One Step At A Time" that last night's run
   * scored as a miss. Named uniquely: streaks are matched by name and the
   * archive outlives cleanDatabase.
   */
  async function missedHabitTask(base: string) {
    const name = `${base} ${Date.now()}`;
    const header = await createHeader("One Step At A Time");
    const task = await createTask({
      name,
      headerId: header._id,
      ecd: {
        type: "day_of_week",
        value: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      },
    });
    await runCron();
    return { name, header, task };
  }

  /** The streaks load after the tasks: tick once the row knows of the miss. */
  const missShown = (page: Page) =>
    expect(page.locator(".task-card__makeup")).toBeVisible();

  const makeUpsFor = async (taskId: string) =>
    (await getArchiveEvents("habit_makeup")).filter(
      (e: { taskId: string }) => e.taskId === taskId,
    );

  test("should ask to make up the missed day when ticking the habit on Tasks", async ({
    page,
  }) => {
    const { name, header, task } = await missedHabitTask("Tick makeup habit");
    await page.reload();
    await waitForPageLoad(page);

    const card = getTask(page, name);
    await missShown(page);
    await expect(card.locator(".task-card__streak")).toHaveCount(0);
    await toggleTaskDone(page, name);
    const dialog = page.locator(".makeup-modal");
    await expect(dialog.locator("#makeup-modal-title")).toHaveText(
      /^Did you do (yesterday|\w{3})'s too\?$/,
    );
    await dialog.getByRole("button", { name: /^Yes, I did both/ }).click();

    await expect(dialog).toHaveCount(0);
    await expect(card).toHaveClass(/task-card--done/);
    // The covered day plus today's own tick
    await expect(card.locator(".task-card__streak")).toHaveText("🔥 2");
    await expect(card.locator(".task-card__makeup")).toHaveCount(0);
    const [stored] = await getTasks(header._id);
    expect(stored.done).toBe(true);
    expect(await makeUpsFor(task._id)).toHaveLength(1);
  });

  test("should tick only today on No, just today and keep the make-up open", async ({
    page,
  }) => {
    const { name, task } = await missedHabitTask("Tick decline habit");
    await page.reload();
    await waitForPageLoad(page);

    const card = getTask(page, name);
    await missShown(page);
    await toggleTaskDone(page, name);
    await page
      .locator(".makeup-modal")
      .getByRole("button", { name: /^No, just today/ })
      .click();

    await expect(card).toHaveClass(/task-card--done/);
    await expect(card.locator(".task-card__makeup")).toBeVisible();
    expect(await makeUpsFor(task._id)).toHaveLength(0);
  });

  test("should leave the habit unticked when the tick's dialog is dismissed", async ({
    page,
  }) => {
    const { name, task } = await missedHabitTask("Tick dismiss habit");
    await page.reload();
    await waitForPageLoad(page);

    const card = getTask(page, name);
    await missShown(page);
    await toggleTaskDone(page, name);
    await expect(page.locator(".makeup-modal")).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(page.locator(".makeup-modal")).toHaveCount(0);
    await expect(card).not.toHaveClass(/task-card--done/);
    expect(await makeUpsFor(task._id)).toHaveLength(0);
  });

  test("should ask on the tick in By date too", async ({ page }) => {
    const { name, task } = await missedHabitTask("Bydate makeup habit");
    await page.reload();
    await waitForPageLoad(page);
    await viewTasksBy(page, "date");

    await missShown(page);
    await toggleTaskDone(page, name);
    await page
      .locator(".makeup-modal")
      .getByRole("button", { name: /^Yes, I did both/ })
      .click();

    await expect(page.locator(".makeup-modal")).toHaveCount(0);
    // The make-up is sent after the tick settles: poll rather than race it
    await expect.poll(async () => (await makeUpsFor(task._id)).length).toBe(1);
  });

  test("should not offer a make-up when the habit was done", async ({
    page,
  }) => {
    await createGoal("Improve Health", [{ name: "Makeup done habit" }]);
    await openGoalsView(page);
    await startStep(page, "Makeup done habit");

    await openView(page, "todo");
    await expect(getTask(page, "Makeup done habit")).toBeVisible();
    await toggleTaskDone(page, "Makeup done habit");
    await expect(getTask(page, "Makeup done habit")).toHaveClass(
      /task-card--done/,
    );
    await expectSavedDone("Makeup done habit");
    await runCron();
    await page.reload();
    await waitForPageLoad(page);

    const card = getTask(page, "Makeup done habit");
    await expect(card.locator(".task-card__streak")).toHaveText("🔥 1");
    await expect(card.locator(".task-card__makeup")).toHaveCount(0);
  });

  test("should not show a streak on an ordinary task", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Ordinary task", headerId: header._id });
    await page.reload();
    await waitForPageLoad(page);

    await expect(
      getTask(page, "Ordinary task").locator(".task-card__streak"),
    ).toHaveCount(0);
  });
});
