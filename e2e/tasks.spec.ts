/**
 * E2E tests for Tasks functionality
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanDatabase,
  createHeader,
  createTask,
  waitForPageLoad,
  addTaskViaUI,
  deleteTaskViaUI,
  toggleTaskDone,
  getTask,
  getTaskNamesInHeader,
  getGrip,
  dragTaskOnto,
  moveTaskWithKeyboard,
  withDate,
  getArchiveEvents,
  calendarMonthLabel,
  dateEcdLabel,
  yearlyEcdSchedule,
  expectRepeats,
  createProject,
  cleanProjects,
  dateKey,
  getTasks,
  selectTextIn,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await page.goto("/");
  await waitForPageLoad(page);
});

test.describe("Tasks - Create", () => {
  test("should create a new task via UI", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    await addTaskViaUI(page, "Work", "Write report");

    await expect(getTask(page, "Write report")).toBeVisible();
  });

  test("should create task with notes", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Add task").click();

    await page.getByPlaceholder("Task name…").fill("Write report");
    await page.getByPlaceholder("Notes (optional)…").fill("Include Q1 data");
    await page.getByRole("button", { name: "Add task", exact: true }).click();

    const task = getTask(page, "Write report");
    await expect(task.getByText("Include Q1 data")).toBeVisible();
  });

  test("should create task with date ECD", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Add task").click();

    await page.getByPlaceholder("Task name…").fill("Write report");

    // Select "Date" mode
    await page.getByRole("button", { name: "Date", exact: true }).click();

    // Navigate calendar two months forward from the current month
    await page.getByLabel("Next month").click();
    await page.getByLabel("Next month").click();
    await expect(page.locator(".ecd-calendar__month-label")).toHaveText(
      calendarMonthLabel(2),
    );

    // Click day 15
    await page.locator(".ecd-calendar__day", { hasText: /^15$/ }).click();

    await page.getByRole("button", { name: "Add task", exact: true }).click();

    const task = getTask(page, "Write report");
    await expect(task.getByText(dateEcdLabel(2, 15))).toBeVisible();
  });

  test("should create task with weekly ECD", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Add task").click();

    await page.getByPlaceholder("Task name…").fill("Team meeting");

    // Select "Weekly" mode
    await page.getByRole("button", { name: "Weekly" }).click();

    // Select Mon and Fri
    await page.locator(".add-modal__dow-btn", { hasText: "Mon" }).click();
    await page.locator(".add-modal__dow-btn", { hasText: "Fri" }).click();

    await page.getByRole("button", { name: "Add task", exact: true }).click();

    const task = getTask(page, "Team meeting");
    await expectRepeats(task, /Fri.*Mon/);
  });

  test("should create task with monthly ECD", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Add task").click();

    await page.getByPlaceholder("Task name…").fill("Monthly review");

    // Select "Monthly" mode
    await page.getByRole("button", { name: "Monthly" }).click();

    // Select 1st and 15th
    await page.getByRole("button", { name: "1", exact: true }).click();
    await page.getByRole("button", { name: "15", exact: true }).click();

    await page.getByRole("button", { name: "Add task", exact: true }).click();

    const task = getTask(page, "Monthly review");
    await expectRepeats(task, /1st.*15th/);
  });

  test("should create task with yearly ECD", async ({ page }) => {
    await createHeader("Personal");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Personal" });
    await header.getByTitle("Add task").click();

    await page.getByPlaceholder("Task name…").fill("Birthday");

    // Select "Yearly" mode
    await page.getByRole("button", { name: "Yearly" }).click();

    // Navigate calendar two months forward from the current month
    for (let i = 0; i < 2; i++) {
      await page.getByLabel("Next month").click();
    }
    await expect(page.locator(".ecd-calendar__month-label")).toHaveText(
      calendarMonthLabel(2),
    );

    // Click day 25
    await page.locator(".ecd-calendar__day", { hasText: /^25$/ }).click();

    await page.getByRole("button", { name: "Add task", exact: true }).click();

    const task = getTask(page, "Birthday");
    await expectRepeats(task, yearlyEcdSchedule(2, 25));
  });

  test("should focus task name input when modal opens", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Add task").click();

    const input = page.getByPlaceholder("Task name…");
    await expect(input).toBeFocused();
  });

  test("should close modal on cancel", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Add task").click();
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(page.getByPlaceholder("Task name…")).not.toBeVisible();
  });

  test("should close modal on Escape key", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Add task").click();
    await page.getByPlaceholder("Task name…").press("Escape");

    await expect(page.getByPlaceholder("Task name…")).not.toBeVisible();
  });

  test("should submit on Enter key", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Add task").click();
    await page.getByPlaceholder("Task name…").fill("Write report");
    await page.getByPlaceholder("Task name…").press("Enter");

    await expect(getTask(page, "Write report")).toBeVisible();
  });

  test("should disable submit when name is empty", async ({ page }) => {
    await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    const header = page.locator(".readme-section", { hasText: "Work" });
    await header.getByTitle("Add task").click();

    const addButton = page.getByRole("button", {
      name: "Add task",
      exact: true,
    });
    await expect(addButton).toBeDisabled();

    await page.getByPlaceholder("Task name…").fill("Write report");
    await expect(addButton).toBeEnabled();
  });
});

test.describe("Tasks - Read", () => {
  test("should display tasks in priority order", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Task 1", headerId: header._id });
    await createTask({ name: "Task 2", headerId: header._id });
    await createTask({ name: "Task 3", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    const tasks = await getTaskNamesInHeader(page, "Work");
    expect(tasks).toEqual(["Task 1", "Task 2", "Task 3"]);
  });

  test("should display undone tasks before done tasks", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Task 1", headerId: header._id, done: false });
    await createTask({ name: "Task 2", headerId: header._id, done: true });
    await createTask({ name: "Task 3", headerId: header._id, done: false });

    await page.reload();
    await waitForPageLoad(page);

    const tasks = await getTaskNamesInHeader(page, "Work");
    expect(tasks).toEqual(["Task 1", "Task 3", "Task 2"]);
  });

  test("should show task with notes", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Write report",
      headerId: header._id,
      notes: "Include Q1 data",
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Write report");
    await expect(task.locator(".task-card__notes-text")).toBeVisible();
    await expect(task.getByText("Include Q1 data")).toBeVisible();
  });

  test("should show ECD date correctly", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Write report",
      headerId: header._id,
      ecd: { type: "date", value: "2026-06-15" },
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Write report");
    await expect(task.getByText("(6/15)")).toBeVisible();
  });

  test("should show recurring ECD with special icon", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Team meeting",
      headerId: header._id,
      ecd: { type: "day_of_week", value: ["Mon", "Wed"] },
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Team meeting");
    await expectRepeats(task, /Mon.*Wed/);
  });
});

test.describe("Tasks - Update Toggle Done", () => {
  test("should toggle task to done", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Write report", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    await toggleTaskDone(page, "Write report");

    // Wait for the task card to have the done class
    const task = getTask(page, "Write report");
    await expect(task).toHaveClass(/task-card--done/);

    // Should show checkmark
    await expect(task.locator(".task-card__check-icon")).toBeVisible();
  });

  test("should toggle task to undone", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Write report",
      headerId: header._id,
      done: true,
    });

    await page.reload();
    await waitForPageLoad(page);

    await toggleTaskDone(page, "Write report");

    // Wait for the task card to not have the done class
    const task = getTask(page, "Write report");
    await expect(task).not.toHaveClass(/task-card--done/);
  });

  test("should move task to end when marked done", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Task 1", headerId: header._id });
    await createTask({ name: "Task 2", headerId: header._id });
    await createTask({ name: "Task 3", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    // Mark Task 1 as done
    await toggleTaskDone(page, "Task 1");

    // Wait for the task card to have the done class
    await expect(getTask(page, "Task 1")).toHaveClass(/task-card--done/);
    await page.waitForTimeout(500);

    const tasks = await getTaskNamesInHeader(page, "Work");
    expect(tasks).toEqual(["Task 2", "Task 3", "Task 1"]);
  });

  test("should move task before done tasks when marked undone", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Task 1", headerId: header._id, done: false });
    await createTask({ name: "Task 2", headerId: header._id, done: true });
    await createTask({ name: "Task 3", headerId: header._id, done: true });

    await page.reload();
    await waitForPageLoad(page);

    // Mark Task 2 as undone
    await toggleTaskDone(page, "Task 2");
    await page.waitForTimeout(500);

    const tasks = await getTaskNamesInHeader(page, "Work");
    expect(tasks).toEqual(["Task 1", "Task 2", "Task 3"]);
  });
});

test.describe("Tasks - Update Edit", () => {
  test("should edit task name and notes", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Write report",
      headerId: header._id,
      notes: "Old notes",
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Write report");
    await task.getByTitle("Edit notes").click();

    // Update name and notes
    await page.getByPlaceholder("Task name").fill("Submit report");
    await page.getByPlaceholder("Add notes…").fill("New notes");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(getTask(page, "Submit report")).toBeVisible();
    await expect(
      getTask(page, "Submit report").getByText("New notes"),
    ).toBeVisible();
  });

  test("should edit task ECD", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Write report",
      headerId: header._id,
      ecd: { type: "date", value: "2026-06-15" },
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Write report");
    await task.getByTitle("Edit notes").click();

    // Change to weekly
    await page.getByRole("button", { name: "Weekly" }).click();
    await page.locator(".edit-modal__dow-btn", { hasText: "Mon" }).click();
    await page.getByRole("button", { name: "Save" }).click();

    await expectRepeats(task, "Mon");
  });

  test("should capture a reason when postponing a dated task", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Postpone me",
      headerId: header._id,
      ecd: { type: "date", value: "2026-06-15" },
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Postpone me");
    await task.getByTitle("Edit notes").click();

    // The reason field only appears once the selected date is pushed later.
    const reasonInput = page.locator(".edit-modal__reason-input");
    await expect(reasonInput).toBeHidden();

    // Navigate the calendar forward and pick a later day — a postpone.
    for (let i = 0; i < 3; i++) {
      await page.getByLabel("Next month").click();
    }
    await expect(page.locator(".ecd-calendar__month-label")).toHaveText(
      "September 2026",
    );
    await page.locator(".ecd-calendar__day", { hasText: /^20$/ }).click();

    await expect(reasonInput).toBeVisible();
    await reasonInput.fill("blocked on the vendor's reply");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(task.getByText("(9/20)")).toBeVisible();

    // The reason rides along on the task_rescheduled event for the AI insights.
    const events = await getArchiveEvents("task_rescheduled");
    const rescheduled = events.find(
      (e: { taskName: string }) => e.taskName === "Postpone me",
    );
    expect(rescheduled).toBeTruthy();
    expect(rescheduled.pushedLater).toBe(true);
    expect(rescheduled.reason).toBe("blocked on the vendor's reply");
  });

  test("should archive a reason-less postpone with reason=null", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Silent postpone",
      headerId: header._id,
      ecd: { type: "date", value: "2026-06-15" },
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Silent postpone");
    await task.getByTitle("Edit notes").click();

    // Push the date later but leave the (optional) reason blank.
    for (let i = 0; i < 3; i++) {
      await page.getByLabel("Next month").click();
    }
    await expect(page.locator(".ecd-calendar__month-label")).toHaveText(
      "September 2026",
    );
    await page.locator(".ecd-calendar__day", { hasText: /^20$/ }).click();
    await expect(page.locator(".edit-modal__reason-input")).toBeVisible();

    await page.getByRole("button", { name: "Save" }).click();
    await expect(task.getByText("(9/20)")).toBeVisible();

    // No reason → the AI treats this postpone as procrastination.
    const events = await getArchiveEvents("task_rescheduled");
    const rescheduled = events.find(
      (e: { taskName: string }) => e.taskName === "Silent postpone",
    );
    expect(rescheduled).toBeTruthy();
    expect(rescheduled.pushedLater).toBe(true);
    expect(rescheduled.reason).toBeNull();
  });

  test("should clear ECD by selecting None", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Write report",
      headerId: header._id,
      ecd: { type: "date", value: "2026-06-15" },
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Write report");
    await task.getByTitle("Edit notes").click();

    // Select "None"
    await page.getByRole("button", { name: "None" }).click();
    await page.getByRole("button", { name: "Save" }).click();

    await expect(task.locator(".task-card__ecd")).toHaveCount(0);
  });

  test("should show created and updated timestamps in edit modal", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Write report", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Write report");
    await task.getByTitle("Edit notes").click();

    await expect(page.getByText(/Created/)).toBeVisible();
    await expect(page.getByText(/Updated/)).toBeVisible();
  });

  test("should edit done task name and notes", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Completed task",
      headerId: header._id,
      done: true,
      notes: "Original notes",
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Completed task");
    await task.getByTitle("Edit notes").click();

    await page.getByPlaceholder("Task name").fill("Updated completed task");
    await page.getByPlaceholder("Add notes…").fill("Updated notes");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(getTask(page, "Updated completed task")).toBeVisible();
    await expect(
      getTask(page, "Updated completed task").getByText("Updated notes"),
    ).toBeVisible();
    // Should still be marked as done
    await expect(getTask(page, "Updated completed task")).toHaveClass(
      /task-card--done/,
    );
  });

  test("should edit done task ECD", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Completed task",
      headerId: header._id,
      done: true,
      ecd: { type: "date", value: "2026-06-15" },
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Completed task");
    await task.getByTitle("Edit notes").click();

    // Change to monthly
    await page.getByRole("button", { name: "Monthly" }).click();
    await page.getByRole("button", { name: "1", exact: true }).click();
    await page.getByRole("button", { name: "Save" }).click();

    await expectRepeats(task, /1st/);
    // Should still be marked as done
    await expect(task).toHaveClass(/task-card--done/);
  });
});

test.describe("Tasks - Update Move Priority", () => {
  /** Three undone tasks under "Work", optionally followed by done ones. */
  async function seed(
    page: Page,
    names: string[] = ["Task 1", "Task 2", "Task 3"],
    doneNames: string[] = [],
  ) {
    const header = await createHeader("Work");
    for (const name of names) await createTask({ name, headerId: header._id });
    for (const name of doneNames)
      await createTask({ name, headerId: header._id, done: true });
    await page.reload();
    await waitForPageLoad(page);
    return header;
  }

  async function expectOrder(page: Page, order: string[]) {
    await expect(async () => {
      expect(await getTaskNamesInHeader(page, "Work")).toEqual(order);
    }).toPass({ timeout: 5000 });
  }

  test("should show a grip-vertical handle on every task in a header", async ({
    page,
  }) => {
    await seed(page, ["Task 1", "Task 2"], ["Done Task"]);

    for (const name of ["Task 1", "Task 2", "Done Task"]) {
      const grip = getGrip(page, name);
      await expect(grip).toBeVisible();
      await expect(grip).toHaveAttribute("title", "Drag to reorder");
      await expect(grip).toHaveAccessibleName(`Reorder ${name}`);
    }
    // The old one-step arrows are gone from the row actions
    await expect(getTask(page, "Task 1").getByTitle("Move up")).toHaveCount(0);
    await expect(getTask(page, "Task 1").getByTitle("Move down")).toHaveCount(0);
  });

  test("should move a task up several places with one drag", async ({
    page,
  }) => {
    await seed(page);
    await dragTaskOnto(page, "Task 3", "Task 1");
    await expectOrder(page, ["Task 3", "Task 1", "Task 2"]);
  });

  test("should move a task down several places with one drag", async ({
    page,
  }) => {
    await seed(page);
    await dragTaskOnto(page, "Task 1", "Task 3");
    await expectOrder(page, ["Task 2", "Task 3", "Task 1"]);
  });

  test("should save a multi-place drag with a single request", async ({
    page,
  }) => {
    await seed(page, ["Task 1", "Task 2", "Task 3", "Task 4"]);
    const saves: string[] = [];
    page.on("request", (req) => {
      if (req.method() === "PUT" && /\/tasks\/[^/?]+$/.test(req.url()))
        saves.push(req.postData() ?? "");
    });

    await dragTaskOnto(page, "Task 4", "Task 1");
    await expectOrder(page, ["Task 4", "Task 1", "Task 2", "Task 3"]);
    expect(saves).toHaveLength(1);
    expect(JSON.parse(saves[0])).toEqual({ priority: 0 });
  });

  test("should persist a dragged order across a reload", async ({ page }) => {
    await seed(page);
    await dragTaskOnto(page, "Task 3", "Task 1");
    await expectOrder(page, ["Task 3", "Task 1", "Task 2"]);

    await page.reload();
    await waitForPageLoad(page);
    await expectOrder(page, ["Task 3", "Task 1", "Task 2"]);
  });

  test("should move a task up with the keyboard", async ({ page }) => {
    await seed(page);
    await moveTaskWithKeyboard(page, "Task 2", -1);
    await expectOrder(page, ["Task 2", "Task 1", "Task 3"]);
  });

  test("should move a task down with the keyboard and keep focus on its grip", async ({
    page,
  }) => {
    await seed(page);
    await moveTaskWithKeyboard(page, "Task 1", 2);
    await expectOrder(page, ["Task 2", "Task 3", "Task 1"]);
    await expect(getGrip(page, "Task 1")).toBeFocused();
  });

  test("should cancel a keyboard move with Escape", async ({ page }) => {
    await seed(page);
    await moveTaskWithKeyboard(page, "Task 1", 2, "Escape");
    await expect(page.getByText("Move cancelled.", { exact: false })).toBeAttached();
    await expectOrder(page, ["Task 1", "Task 2", "Task 3"]);
  });

  test("should not drag an undone task below a done task", async ({ page }) => {
    await seed(page, ["Task 1"], ["Done Task"]);
    await dragTaskOnto(page, "Task 1", "Done Task");
    await page.waitForTimeout(500);
    await expectOrder(page, ["Task 1", "Done Task"]);
  });

  test("should not drag a done task above an undone task", async ({ page }) => {
    await seed(page, ["Task 1"], ["Done Task"]);
    await dragTaskOnto(page, "Done Task", "Task 1");
    await page.waitForTimeout(500);
    await expectOrder(page, ["Task 1", "Done Task"]);
  });

  test("should stop a keyboard move at the done/undone line", async ({
    page,
  }) => {
    await seed(page, ["Task 1", "Task 2"], ["Done Task"]);
    await getGrip(page, "Task 1").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown"); // would cross into the done tasks
    await expect(
      page.getByText("Tasks that aren't done stay above done ones."),
    ).toBeAttached();
    await page.keyboard.press("Space");
    await expectOrder(page, ["Task 2", "Task 1", "Done Task"]);
  });

  test("should move a done task up within the done section", async ({
    page,
  }) => {
    await seed(page, [], ["Done Task 1", "Done Task 2", "Done Task 3"]);
    await dragTaskOnto(page, "Done Task 2", "Done Task 1");
    await expectOrder(page, ["Done Task 2", "Done Task 1", "Done Task 3"]);
  });

  test("should move a done task down within the done section", async ({
    page,
  }) => {
    await seed(page, ["Undone Task"], ["Done Task 1", "Done Task 2", "Done Task 3"]);
    await moveTaskWithKeyboard(page, "Done Task 1", 2);
    await expectOrder(page, [
      "Undone Task",
      "Done Task 2",
      "Done Task 3",
      "Done Task 1",
    ]);
  });

  test("should reorder a header's tasks inside a By Date group", async ({
    page,
  }) => {
    const work = await createHeader("Work");
    const home = await createHeader("Home");
    for (const name of ["Dated A", "Dated B"]) {
      await createTask({
        name,
        headerId: work._id,
        ecd: { type: "date", value: dateKey(0) },
      });
    }
    await createTask({
      name: "Home task",
      headerId: home._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await page.reload();
    await waitForPageLoad(page);
    await page.locator(".bydate-toggle-btn").click();
    const group = page.locator(".readme-section").first();
    const names = group.locator(".task-card__name");
    await expect(names).toHaveText([
      withDate("Dated A"),
      withDate("Dated B"),
      withDate("Home task"),
    ]);
    await expect(getGrip(page, "Dated B")).toBeVisible();

    // Within Work's tasks a drag works and is saved as Work's order…
    await dragTaskOnto(page, "Dated B", "Dated A");
    await expect(names).toHaveText([
      withDate("Dated B"),
      withDate("Dated A"),
      withDate("Home task"),
    ]);
    await expect
      .poll(async () =>
        (await getTasks(work._id)).map((t: { name: string }) => t.name),
      )
      .toEqual(["Dated B", "Dated A"]);

    // …but Home's task can't move above Work's
    await dragTaskOnto(page, "Home task", "Dated B");
    await page.waitForTimeout(500);
    await expect(names).toHaveText([
      withDate("Dated B"),
      withDate("Dated A"),
      withDate("Home task"),
    ]);
  });
});

test.describe("Tasks - Delete", () => {
  test("should delete task via UI", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Write report", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    await deleteTaskViaUI(page, "Write report");

    await expect(getTask(page, "Write report")).not.toBeVisible();
    await expect(
      page
        .locator(".readme-section", { hasText: "Work" })
        .getByText("No tasks yet — add one!"),
    ).toBeVisible();
  });

  test("should show confirmation modal before deleting", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Write report", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Write report");
    await task.getByTitle("Delete").click();

    await expect(page.getByText('Delete task "Write report"?')).toBeVisible();
  });

  test("should require a reason when deleting an undone task", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Abandon me", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Abandon me");
    await task.getByTitle("Delete").click();

    const reasonInput = page.locator(".confirm-modal__reason-input");
    await expect(reasonInput).toBeVisible();

    // Delete stays disabled until a reason is entered
    const deleteBtn = page.getByRole("button", { name: "Delete", exact: true });
    await expect(deleteBtn).toBeDisabled();

    await reasonInput.fill("no longer needed");
    await expect(deleteBtn).toBeEnabled();
    await deleteBtn.click();

    await expect(task).not.toBeVisible();

    // The reason is archived as a task_deleted event for the AI insights
    const events = await getArchiveEvents("task_deleted");
    const deleted = events.find(
      (e: { taskName: string }) => e.taskName === "Abandon me",
    );
    expect(deleted).toBeTruthy();
    expect(deleted.reason).toBe("no longer needed");
  });

  test("should delete a no-longer-required task without a reason or archive", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Not needed", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Not needed");
    await task.getByTitle("Delete").click();

    const deleteBtn = page.getByRole("button", { name: "Delete", exact: true });
    await expect(deleteBtn).toBeDisabled();

    // Ticking "No longer required" hides the reason and enables Delete
    await page.getByLabel(/No longer required/).check();
    await expect(page.locator(".confirm-modal__reason-input")).toHaveCount(0);
    await expect(deleteBtn).toBeEnabled();
    await deleteBtn.click();

    await expect(task).not.toBeVisible();

    // A valid delete is not archived
    const events = await getArchiveEvents("task_deleted");
    expect(
      events.find((e: { taskName: string }) => e.taskName === "Not needed"),
    ).toBeUndefined();
  });

  test("should not ask for a reason when deleting a done task", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Finished", headerId: header._id, done: true });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Finished");
    await task.getByTitle("Delete").click();

    await expect(page.locator(".confirm-modal__reason-input")).toHaveCount(0);
    // Delete is immediately actionable for a done task
    await expect(
      page.getByRole("button", { name: "Delete", exact: true }),
    ).toBeEnabled();
  });

  test("should cancel delete on cancel button", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Write report", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Write report");
    await task.getByTitle("Delete").click();
    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(getTask(page, "Write report")).toBeVisible();
  });

  test("should maintain priority order after deletion", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Task 1", headerId: header._id });
    await createTask({ name: "Task 2", headerId: header._id });
    await createTask({ name: "Task 3", headerId: header._id });
    await createTask({ name: "Task 4", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    await deleteTaskViaUI(page, "Task 2");

    const tasks = await getTaskNamesInHeader(page, "Work");
    expect(tasks).toEqual(["Task 1", "Task 3", "Task 4"]);
  });

  test("should delete done task", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Done task", headerId: header._id, done: true });

    await page.reload();
    await waitForPageLoad(page);

    await deleteTaskViaUI(page, "Done task");

    await expect(getTask(page, "Done task")).not.toBeVisible();
  });

  test("should maintain order after deleting done task", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Active 1", headerId: header._id, done: false });
    await createTask({ name: "Active 2", headerId: header._id, done: false });
    await createTask({ name: "Completed 1", headerId: header._id, done: true });
    await createTask({ name: "Completed 2", headerId: header._id, done: true });
    await createTask({ name: "Completed 3", headerId: header._id, done: true });

    await page.reload();
    await waitForPageLoad(page);

    await deleteTaskViaUI(page, "Completed 2");

    const tasks = await getTaskNamesInHeader(page, "Work");
    expect(tasks).toEqual([
      "Active 1",
      "Active 2",
      "Completed 1",
      "Completed 3",
    ]);
  });

  test("should show empty message when all done tasks are deleted", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Done task 1", headerId: header._id, done: true });
    await createTask({ name: "Done task 2", headerId: header._id, done: true });

    await page.reload();
    await waitForPageLoad(page);

    await deleteTaskViaUI(page, "Done task 1");
    await deleteTaskViaUI(page, "Done task 2");

    await expect(
      page
        .locator(".readme-section", { hasText: "Work" })
        .getByText("No tasks yet — add one!"),
    ).toBeVisible();
  });
});

test.describe("Tasks - Copy", () => {
  test("should open Add task prefilled from the copied task and create a new one", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    const due = dateKey(3);
    await createTask({
      name: "Write report",
      headerId: header._id,
      notes: "Ship the **report**",
      ecd: { type: "date", value: due },
    });
    await page.reload();
    await waitForPageLoad(page);

    await getTask(page, "Write report").getByRole("button", { name: "Copy task" }).click();

    const modal = page.locator(".add-modal");
    await expect(modal).toBeVisible();
    await expect(modal.locator(".add-modal__title-folder")).toContainText("Work");
    await expect(page.getByPlaceholder("Task name…")).toHaveValue("Write report");
    await expect(page.locator(".add-modal__textarea b")).toHaveText("report");
    await expect(
      modal.getByRole("button", { name: "Date", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { name: "Add task", exact: true }).click();
    await expect(modal).toHaveCount(0);

    await expect(getTask(page, "Write report")).toHaveCount(2);
    const tasks = await getTasks(header._id);
    expect(tasks).toHaveLength(2);
    for (const t of tasks) {
      expect(t.name).toBe("Write report");
      expect(t.notes).toBe("Ship the **report**");
      expect(t.ecd).toEqual({ type: "date", value: due });
      expect(t.done).toBe(false);
    }
  });

  test("should let the copy be edited, and keep a recurring schedule", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Team meeting",
      headerId: header._id,
      ecd: { type: "day_of_week", value: ["Mon", "Fri"] },
    });
    await page.reload();
    await waitForPageLoad(page);

    await getTask(page, "Team meeting").getByRole("button", { name: "Copy task" }).click();
    await expect(page.locator(".add-modal__ecd-hint")).toContainText(
      "Repeats every",
    );
    await page.getByPlaceholder("Task name…").fill("Team retro");
    await page.getByRole("button", { name: "Add task", exact: true }).click();

    await expectRepeats(getTask(page, "Team retro"), /Mon.*Fri|Fri.*Mon/);
    await expect(getTask(page, "Team meeting")).toHaveCount(1);
    const copy = (await getTasks(header._id)).find(
      (t: { name: string }) => t.name === "Team retro",
    );
    expect(copy.ecd.type).toBe("day_of_week");
    expect([...copy.ecd.value].sort()).toEqual(["Fri", "Mon"]);
  });

  test("should add nothing on cancel, and open the header's + blank afterwards", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Write report", headerId: header._id, notes: "Draft" });
    await page.reload();
    await waitForPageLoad(page);

    await getTask(page, "Write report").getByRole("button", { name: "Copy task" }).click();
    await page.locator(".add-modal__btn--cancel").click();
    await expect(page.locator(".add-modal")).toHaveCount(0);
    expect(await getTasks(header._id)).toHaveLength(1);

    await page
      .locator(".readme-section", { hasText: "Work" })
      .getByTitle("Add task")
      .click();
    await expect(page.getByPlaceholder("Task name…")).toHaveValue("");
    await expect(
      page.getByRole("button", { name: "None", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  test("should offer no copy on a goal-managed habit", async ({ page }) => {
    const header = await createHeader("One Step At A Time");
    await createTask({
      name: "Walk 20 min",
      headerId: header._id,
      ecd: { type: "day_of_week", value: ["Mon", "Wed"] },
    });
    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Walk 20 min");
    await expect(task.getByTitle("Delete")).toHaveCount(1);
    await expect(task.getByRole("button", { name: "Copy task" })).toHaveCount(0);
  });
});

test.describe("Tasks - Display and Styling", () => {
  test("should display done task with done class", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Completed task",
      headerId: header._id,
      done: true,
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Completed task");
    await expect(task).toHaveClass(/task-card--done/);
  });

  test("should display checkmark icon for done task on load", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Completed task",
      headerId: header._id,
      done: true,
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Completed task");
    await expect(task.locator(".task-card__check-icon")).toBeVisible();
  });

  test("should display done tasks with notes correctly", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Completed task",
      headerId: header._id,
      done: true,
      notes: "Task notes",
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Completed task");
    await expect(task).toHaveClass(/task-card--done/);
    await expect(task.locator(".task-card__notes-text")).toBeVisible();
    await expect(task.getByText("Task notes")).toBeVisible();
  });

  test("should display done tasks with ECD correctly", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Completed task",
      headerId: header._id,
      done: true,
      ecd: { type: "date", value: "2026-06-15" },
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Completed task");
    await expect(task).toHaveClass(/task-card--done/);
    await expect(task.getByText("(6/15)")).toBeVisible();
  });
});

test.describe("Tasks - Edge Cases with Done Tasks", () => {
  test("should handle all tasks being done", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Done 1", headerId: header._id, done: true });
    await createTask({ name: "Done 2", headerId: header._id, done: true });
    await createTask({ name: "Done 3", headerId: header._id, done: true });

    await page.reload();
    await waitForPageLoad(page);

    const tasks = await getTaskNamesInHeader(page, "Work");
    expect(tasks).toEqual(["Done 1", "Done 2", "Done 3"]);

    // All should have done class
    for (const taskName of tasks) {
      await expect(getTask(page, taskName)).toHaveClass(/task-card--done/);
    }
  });

  test("should preserve done status through edit operations", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Completed task",
      headerId: header._id,
      done: true,
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Completed task");
    await task.getByTitle("Edit notes").click();
    await page.getByPlaceholder("Task name").fill("Updated task");
    await page.getByRole("button", { name: "Save" }).click();

    // Should still be done after edit
    await expect(getTask(page, "Updated task")).toHaveClass(/task-card--done/);
  });

  test("should handle toggling multiple tasks to done", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Task 1", headerId: header._id });
    await createTask({ name: "Task 2", headerId: header._id });
    await createTask({ name: "Task 3", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    await toggleTaskDone(page, "Task 1");
    await expect(getTask(page, "Task 1")).toHaveClass(/task-card--done/);
    await page.waitForTimeout(500);

    await toggleTaskDone(page, "Task 2");
    await expect(getTask(page, "Task 2")).toHaveClass(/task-card--done/);
    await page.waitForTimeout(500);

    const tasks = await getTaskNamesInHeader(page, "Work");
    expect(tasks).toEqual(["Task 3", "Task 1", "Task 2"]);
  });

  test("should handle toggling all tasks between done and undone", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Task 1", headerId: header._id });
    await createTask({ name: "Task 2", headerId: header._id });

    await page.reload();
    await waitForPageLoad(page);

    // Mark all as done
    await toggleTaskDone(page, "Task 1");
    await expect(getTask(page, "Task 1")).toHaveClass(/task-card--done/);
    await toggleTaskDone(page, "Task 2");
    await expect(getTask(page, "Task 2")).toHaveClass(/task-card--done/);

    await expect(async () => {
      const t = await getTaskNamesInHeader(page, "Work");
      expect(t).toEqual(["Task 1", "Task 2"]);
    }).toPass({ timeout: 5000 });

    // Both should be done
    await expect(getTask(page, "Task 1")).toHaveClass(/task-card--done/);
    await expect(getTask(page, "Task 2")).toHaveClass(/task-card--done/);

    // Mark all as undone
    await toggleTaskDone(page, "Task 1");
    await expect(getTask(page, "Task 1")).not.toHaveClass(/task-card--done/);
    await toggleTaskDone(page, "Task 2");
    await expect(getTask(page, "Task 2")).not.toHaveClass(/task-card--done/);

    await expect(async () => {
      const t = await getTaskNamesInHeader(page, "Work");
      expect(t).toEqual(["Task 1", "Task 2"]);
    }).toPass({ timeout: 5000 });

    // Both should be undone
    await expect(getTask(page, "Task 1")).not.toHaveClass(/task-card--done/);
    await expect(getTask(page, "Task 2")).not.toHaveClass(/task-card--done/);
  });

  test("should maintain done/undone separation with multiple operations", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Task 1", headerId: header._id, done: false });
    await createTask({ name: "Task 2", headerId: header._id, done: false });
    await createTask({ name: "Task 3", headerId: header._id, done: true });
    await createTask({ name: "Task 4", headerId: header._id, done: true });

    await page.reload();
    await waitForPageLoad(page);

    // Wait for each toggle to land instead of a fixed sleep: the PUT plus
    // list reload can take longer than any fixed timeout on a slow run.
    const names = () => getTaskNamesInHeader(page, "Work");

    // Toggle Task 1 to done
    await toggleTaskDone(page, "Task 1");
    await expect.poll(names).toEqual(["Task 2", "Task 3", "Task 4", "Task 1"]);

    // Toggle Task 3 to undone
    await toggleTaskDone(page, "Task 3");
    // Same order either way, so wait on Task 3's own state before the order
    await expect(getTask(page, "Task 3")).not.toHaveClass(/task-card--done/);
    await expect.poll(names).toEqual(["Task 2", "Task 3", "Task 4", "Task 1"]);
  });
});

test.describe("Tasks - Multiple Headers", () => {
  test("should isolate tasks per header", async ({ page }) => {
    const work = await createHeader("Work");
    const personal = await createHeader("Personal");

    await createTask({ name: "Work Task 1", headerId: work._id });
    await createTask({ name: "Work Task 2", headerId: work._id });
    await createTask({ name: "Personal Task 1", headerId: personal._id });

    await page.reload();
    await waitForPageLoad(page);

    const workTasks = await getTaskNamesInHeader(page, "Work");
    const personalTasks = await getTaskNamesInHeader(page, "Personal");

    expect(workTasks).toEqual(["Work Task 1", "Work Task 2"]);
    expect(personalTasks).toEqual(["Personal Task 1"]);
  });

  test("should allow same task name in different headers", async ({ page }) => {
    const work = await createHeader("Work");
    const personal = await createHeader("Personal");

    await createTask({ name: "Review", headerId: work._id });
    await createTask({ name: "Review", headerId: personal._id });

    await page.reload();
    await waitForPageLoad(page);

    const workHeader = page.locator(".readme-section", { hasText: "Work" });
    const personalHeader = page.locator(".readme-section", {
      hasText: "Personal",
    });

    await expect(
      workHeader.locator(".task-card", { hasText: "Review" }),
    ).toBeVisible();
    await expect(
      personalHeader.locator(".task-card", { hasText: "Review" }),
    ).toBeVisible();
  });
});

test.describe("Tasks - Goal-Managed Tasks", () => {
  const DAILY_ECD = {
    type: "day_of_week" as const,
    value: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  };

  test("should lock name and schedule for One Step At A Time tasks", async ({
    page,
  }) => {
    const header = await createHeader("One Step At A Time");
    await createTask({
      name: "Morning run",
      headerId: header._id,
      ecd: DAILY_ECD,
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Morning run");
    await task.getByTitle("Edit notes").click();

    // Name input is read-only, the ECD pickers are replaced by a static line
    const nameInput = page.getByPlaceholder("Task name");
    await expect(nameInput).toHaveAttribute("readonly", "");
    await expect(page.locator(".edit-modal__mode-btn")).toHaveCount(0);
    await expect(page.getByText("↻ Every day, for life")).toBeVisible();
    await expect(
      page.getByText(
        "Habit managed by its goal — name and schedule are locked. Change its days in the Goals view.",
      ),
    ).toBeVisible();
  });

  test("should still allow editing notes on a goal-managed task", async ({
    page,
  }) => {
    const header = await createHeader("One Step At A Time");
    await createTask({
      name: "Morning run",
      headerId: header._id,
      notes: "Old notes",
      ecd: DAILY_ECD,
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Morning run");
    await task.getByTitle("Edit notes").click();
    await page.getByPlaceholder("Add notes…").fill("New notes");
    await page.getByRole("button", { name: "Save" }).click();

    // Notes saved; name and daily schedule untouched
    await expect(task.getByText("New notes")).toBeVisible();
    await expect(getTask(page, "Morning run")).toBeVisible();
    await expectRepeats(task, "Sun, Mon, Tue, Wed, Thu, Fri, Sat");
  });

  test("should not lock tasks under other headers", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Normal task",
      headerId: header._id,
      ecd: DAILY_ECD,
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Normal task");
    await task.getByTitle("Edit notes").click();

    await expect(page.getByPlaceholder("Task name")).not.toHaveAttribute(
      "readonly",
    );
    await expect(page.locator(".edit-modal__mode-btn")).toHaveCount(5);
  });
});

test.describe("Tasks - Goal/Project Origin", () => {
  test.beforeEach(async () => {
    await cleanProjects();
  });

  test("should name the goal in the edit dialog and hide the old Step towards note", async ({
    page,
  }) => {
    const header = await createHeader("One Step At A Time");
    await createTask({
      name: "Morning run",
      headerId: header._id,
      notes: 'Step towards "Improve Health"',
      ecd: { type: "day_of_week", value: ["Mon"] },
    });

    await page.reload();
    await waitForPageLoad(page);

    // The card stays plain: no origin mark, no legacy note, so no notes line
    const task = getTask(page, "Morning run");
    await expect(task.getByText("Step towards")).toHaveCount(0);
    await expect(task.locator(".task-card__meta")).toHaveCount(0);

    await task.getByTitle("Edit notes").click();
    await expect(page.locator(".edit-modal__origin")).toHaveText("From a goal");
    await expect(page.getByPlaceholder("Add notes…")).toHaveText("");
  });

  test("should name the project in the edit dialog and hide the old Step towards note", async ({
    page,
  }) => {
    const project = await createProject("Automated Stock Market");
    const header = await createHeader("Automated Stock Market", project._id);
    await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      notes: 'Step towards "Automated Stock Market"',
      ecd: { type: "date", value: dateKey(5) },
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "get data from EODHD");
    await expect(task.getByText("Step towards")).toHaveCount(0);

    await task.getByTitle("Edit notes").click();
    await expect(page.locator(".edit-modal__origin")).toHaveText(
      "From project Automated Stock Market",
    );
    await expect(page.getByPlaceholder("Add notes…")).toHaveText("");
  });

  test("should show no origin, and keep the notes, under other headers", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Normal task",
      headerId: header._id,
      notes: 'Step towards "something"',
      ecd: null,
    });

    await page.reload();
    await waitForPageLoad(page);

    const task = getTask(page, "Normal task");
    await expect(task.getByText('Step towards "something"')).toBeVisible();

    await task.getByTitle("Edit notes").click();
    await expect(page.locator(".edit-modal__origin")).toHaveCount(0);
    await expect(page.getByPlaceholder("Add notes…")).toHaveText(
      'Step towards "something"',
    );
  });
});

test.describe("Tasks - Row Layout", () => {
  test("should suffix the date on the name and add a second line only for notes", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Plain task",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(5) },
    });
    await createTask({
      name: "Noted task",
      headerId: header._id,
      notes: "Bring the charger",
      ecd: { type: "date", value: dateKey(5) },
    });

    await page.reload();
    await waitForPageLoad(page);

    const plain = getTask(page, "Plain task");
    // A plain future date has no chip; it reads as a "(M/D)" name suffix
    await expect(plain.locator(".task-card__ecd")).toHaveCount(0);
    await expect(plain.locator(".task-card__name")).toHaveText(
      /^Plain task \(\d+\/\d+(\/\d{2})?\)$/,
    );
    await expect(plain.locator(".task-card__meta")).toHaveCount(0);

    const noted = getTask(page, "Noted task");
    await expect(noted.locator(".task-card__meta")).toHaveCount(1);
    await expect(noted.locator(".task-card__notes-text")).toHaveText(
      "Bring the charger",
    );
  });
});

test.describe("Tasks - Notes Formatting", () => {
  test("should bold and underline selected notes text when adding a task", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await page.reload();
    await waitForPageLoad(page);

    await page
      .locator(".readme-section", { hasText: "Work" })
      .getByTitle("Add task")
      .click();
    await page.getByPlaceholder("Task name…").fill("Write report");
    const notes = page.getByPlaceholder("Notes (optional)…");
    await notes.fill("Ship the report today");

    await selectTextIn(notes, "report");
    await page.getByRole("button", { name: "Bold", exact: true }).click();
    await selectTextIn(notes, "today");
    await page.getByRole("button", { name: "Underline", exact: true }).click();
    await expect(notes.locator("b")).toHaveText("report");
    await expect(notes.locator("u")).toHaveText("today");

    await page.getByRole("button", { name: "Add task", exact: true }).click();

    // The card shows the styles, and the plain text reads as before
    const notesText = getTask(page, "Write report").locator(
      ".task-card__notes-text",
    );
    await expect(notesText).toHaveText("Ship the report today");
    await expect(notesText.locator("b")).toHaveText("report");
    await expect(notesText.locator("u")).toHaveText("today");

    // Stored as markup, never HTML
    const tasks = await getTasks(header._id);
    expect(tasks[0].notes).toBe("Ship the **report** __today__");
  });

  test("should unmark bold and underline in the edit dialog", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Write report",
      headerId: header._id,
      notes: "**Important** and __later__",
    });
    await page.reload();
    await waitForPageLoad(page);

    await getTask(page, "Write report").getByTitle("Edit notes").click();
    const notes = page.getByPlaceholder("Add notes…");
    await expect(notes.locator("b")).toHaveText("Important");

    // The buttons light up for styled text and toggle it off again
    const bold = page.getByRole("button", { name: "Bold", exact: true });
    const underline = page.getByRole("button", { name: "Underline", exact: true });
    await selectTextIn(notes, "Important");
    await expect(bold).toHaveAttribute("aria-pressed", "true");
    await bold.click();
    await expect(bold).toHaveAttribute("aria-pressed", "false");
    await selectTextIn(notes, "later");
    await expect(underline).toHaveAttribute("aria-pressed", "true");
    await underline.click();
    await expect(notes.locator("b, u")).toHaveCount(0);

    await page.getByRole("button", { name: "Save" }).click();

    // The refreshed card has no styled runs left (wait for it before reading the API)
    await expect(
      getTask(page, "Write report").locator(".task-card__notes-text b, .task-card__notes-text u"),
    ).toHaveCount(0);
    const tasks = await getTasks(header._id);
    expect(tasks[0].notes).toBe("Important and later");
  });

  test("should toggle bold and underline with the keyboard shortcuts", async ({
    page,
  }) => {
    const header = await createHeader("Work");
    await createTask({ name: "Write report", headerId: header._id, notes: "Plain words" });
    await page.reload();
    await waitForPageLoad(page);

    await getTask(page, "Write report").getByTitle("Edit notes").click();
    const notes = page.getByPlaceholder("Add notes…");
    await selectTextIn(notes, "Plain");
    await page.keyboard.press("ControlOrMeta+b");
    await selectTextIn(notes, "words");
    await page.keyboard.press("ControlOrMeta+u");
    await page.getByRole("button", { name: "Save" }).click();

    const notesText = getTask(page, "Write report").locator(".task-card__notes-text");
    await expect(notesText.locator("b")).toHaveText("Plain");
    await expect(notesText.locator("u")).toHaveText("words");
    const tasks = await getTasks(header._id);
    expect(tasks[0].notes).toBe("**Plain** __words__");
  });

  test("should keep multi-line notes and escape stored HTML", async ({ page }) => {
    const header = await createHeader("Work");
    await createTask({
      name: "Write report",
      headerId: header._id,
      notes: "<img src=x> **one**\ntwo",
    });
    await page.reload();
    await waitForPageLoad(page);

    const notesText = getTask(page, "Write report").locator(".task-card__notes-text");
    await expect(notesText.locator("img")).toHaveCount(0);
    await expect(notesText).toContainText("<img src=x>");
    await expect(notesText.locator("b")).toHaveText("one");

    // Opening and saving without edits leaves the stored text unchanged
    await getTask(page, "Write report").getByTitle("Edit notes").click();
    await expect(page.getByPlaceholder("Add notes…").locator("img")).toHaveCount(0);
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.locator(".edit-modal")).toHaveCount(0);
    const tasks = await getTasks(header._id);
    expect(tasks[0].notes).toBe("<img src=x> **one**\ntwo");
  });
});
