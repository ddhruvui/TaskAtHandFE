/**
 * E2E tests for the Projects view (long-term projects built step by step)
 * and its sync with the todo: a dated project task lives in the todo under
 * the project's own header (linked by projectId, ordered by the server)
 * until the cron completes it.
 */

import { test, expect, type Page } from "@playwright/test";
import {
  cleanDatabase,
  cleanProjects,
  createProject,
  getSection,
  getSectionToggle,
  dragRowOnto,
  moveRowWithKeyboard,
  createHeader,
  deleteProject,
  createTask,
  deleteTaskViaUI,
  getHeaders,
  getTask,
  getTasks,
  getProjects,
  runCron,
  toggleTaskDone,
  openView,
  waitForPageLoad,
  dateKey,
  selectTextIn,
  moveTaskWithKeyboard,
} from "./helpers";

async function openProjectsView(page: Page) {
  await openView(page, "projects");
  await expect(page.locator(".projects-panel")).toBeVisible();
  await expect(page.getByText("Loading projects…")).not.toBeVisible();
}

function taskRow(page: Page, taskName: string) {
  return page.locator(".projects-panel__task-row", { hasText: taskName });
}

/** Add a task via the panel UI; date is optional (YYYY-MM-DD, must be in the currently shown month). */
async function addProjectTaskViaUI(
  page: Page,
  projectName: string,
  taskName: string,
  withDate?: number, // day of the current month to click
  notes?: string,
) {
  await page
    .getByRole("button", { name: `Add task to ${projectName}` })
    .click();
  await page.getByPlaceholder("Task name…").fill(taskName);
  if (withDate !== undefined) {
    await page
      .getByRole("button", { name: "Date", exact: true })
      .click();
    await page
      .locator(".ecd-calendar__day", {
        hasText: new RegExp(`^${withDate}$`),
      })
      .click();
  }
  if (notes !== undefined) {
    await page.getByPlaceholder("Add notes…").fill(notes);
  }
  await page.getByRole("button", { name: "Add task", exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await cleanDatabase();
  await cleanProjects();
  await page.goto("/");
  await waitForPageLoad(page);
});

test.describe("Projects - Panel", () => {
  test("should show empty state when no projects exist", async ({ page }) => {
    await openProjectsView(page);

    await expect(page.getByText("No projects yet — add one!")).toBeVisible();
  });

});

test.describe("Projects - Collapse", () => {
  test("should start open and collapse to a preview of its open tasks", async ({
    page,
  }) => {
    await createProject("Stock Market", [
      { name: "Get data", date: dateKey(3) },
      { name: "Backtest" },
      { name: "Pick broker", done: true },
    ]);
    await createProject("Garden", [{ name: "Plant tomatoes" }]);
    await openProjectsView(page);

    const toggle = getSectionToggle(page, "Stock Market");
    const section = getSection(page, "Stock Market");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(taskRow(page, "Backtest")).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(taskRow(page, "Backtest")).toBeHidden();
    await expect(taskRow(page, "Pick broker")).toBeHidden();
    await expect(section.locator(".readme-section__preview")).toHaveText(
      "Get data · Backtest",
    );
    await expect(section.locator(".projects-panel__progress")).toHaveText(
      "1/3 done",
    );
    await expect(taskRow(page, "Plant tomatoes")).toBeVisible();

    await toggle.click();
    await expect(taskRow(page, "Backtest")).toBeVisible();
  });

  test("should fold a project from a click on its name", async ({ page }) => {
    await createProject("Garden", [{ name: "Plant tomatoes" }]);
    await openProjectsView(page);

    const toggle = getSectionToggle(page, "Garden");
    const name = getSection(page, "Garden").locator(".readme-heading__text");
    await name.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(taskRow(page, "Plant tomatoes")).toBeHidden();
    await name.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(taskRow(page, "Plant tomatoes")).toBeVisible();
  });
});

test.describe("Projects - Create & order", () => {
  test("should create a project via UI", async ({ page }) => {
    await openProjectsView(page);

    await page.getByRole("button", { name: "Add project" }).click();
    await page.getByPlaceholder("Project name…").fill("Automated Stock Market");
    await page.getByRole("button", { name: "Add", exact: true }).click();

    const section = page.locator(".readme-section", {
      hasText: "Automated Stock Market",
    });
    await expect(section).toBeVisible();
    await expect(
      section.getByText("No tasks yet — add the steps that get this project done."),
    ).toBeVisible();
  });

  test("should reorder projects by their grip", async ({ page }) => {
    await createProject("Project A");
    await createProject("Project B");
    await openProjectsView(page);

    const headings = page.locator(".projects-panel .readme-heading__text");
    await expect(headings).toHaveText(["Project A", "Project B"]);
    await expect(page.getByRole("button", { name: /^Move project / })).toHaveCount(0);

    await dragRowOnto(page, getSection(page, "Project B"), getSection(page, "Project A"));
    await expect(headings).toHaveText(["Project B", "Project A"]);

    const projects = await getProjects();
    expect(projects.map((p: { name: string }) => p.name)).toEqual([
      "Project B",
      "Project A",
    ]);
  });

  test("should delete a project and leave its todo tasks alone", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: todoTask._id },
    ]);
    await openProjectsView(page);

    await page
      .getByRole("button", { name: "Delete project Automated Stock Market" })
      .click();
    await expect(
      page.getByText(
        'Delete project "Automated Stock Market"? Tasks already added to the todo stay.',
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(page.getByText("No projects yet — add one!")).toBeVisible();
    const tasks = await getTasks(header._id);
    expect(tasks.map((t: { name: string }) => t.name)).toContain(
      "get data from EODHD",
    );
  });
});

test.describe("Projects - Tasks", () => {
  test("should add an undated task (panel only, no todo entry)", async ({
    page,
  }) => {
    await createProject("Automated Stock Market");
    await openProjectsView(page);

    await addProjectTaskViaUI(page, "Automated Stock Market", "deploy to cpu");

    await expect(taskRow(page, "deploy to cpu")).toBeVisible();
    await expect(
      taskRow(page, "deploy to cpu").locator(".projects-panel__task-date"),
    ).not.toBeVisible();
    // No header was created in the todo
    const headers = await getHeaders();
    expect(headers).toHaveLength(0);
  });

  test("should mirror a dated task into the todo under the project header", async ({
    page,
  }) => {
    await createProject("Automated Stock Market");
    await openProjectsView(page);

    const day = new Date().getDate();
    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "get data from EODHD",
      day,
    );

    await expect(taskRow(page, "get data from EODHD")).toBeVisible();
    await expect(
      taskRow(page, "get data from EODHD").locator(
        ".projects-panel__task-date",
      ),
    ).toBeVisible();

    // The todo now has a header named after the project with the task in it
    const headers = await getHeaders();
    expect(headers.map((h: { name: string }) => h.name)).toEqual([
      "Automated Stock Market",
    ]);
    const tasks = await getTasks(headers[0]._id);
    expect(tasks).toHaveLength(1);
    expect(tasks[0].name).toBe("get data from EODHD");
    expect(tasks[0].ecd).toEqual({ type: "date", value: dateKey(0) });

    // The project task is linked to the created todo task
    const projects = await getProjects();
    expect(projects[0].tasks[0].todoTaskId).toBe(tasks[0]._id);

    // And it shows in the main todo view under the project header
    await openView(page, "todo");
    const todoSection = page.locator(".readme-section", {
      hasText: "Automated Stock Market",
    });
    await expect(todoSection.getByText("get data from EODHD")).toBeVisible();
  });

  test("does not create a duplicate todo task when the confirm button is clicked repeatedly during a save", async ({
    page,
  }) => {
    await createProject("Automated Stock Market");
    await openProjectsView(page);

    // Hold the todo-task creation open so the save stays in flight — the
    // window a fast double-click would exploit to spawn a duplicate.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/tasks", async (route) => {
      if (route.request().method() === "POST") await gate;
      await route.continue();
    });

    const day = new Date().getDate();
    await page
      .getByRole("button", { name: "Add task to Automated Stock Market" })
      .click();
    await page.getByPlaceholder("Task name…").fill("get data from EODHD");
    await page.getByRole("button", { name: "Date", exact: true }).click();
    await page
      .locator(".ecd-calendar__day", { hasText: new RegExp(`^${day}$`) })
      .click();

    const confirm = page.getByRole("button", { name: "Add task", exact: true });
    await confirm.click();

    // While the save is in flight the button is disabled, so a second click
    // (forced past the disabled state) cannot queue another save.
    await expect(confirm).toBeDisabled();
    await confirm.click({ force: true });

    // Let the create finish and the modal close.
    release();
    await expect(page.getByPlaceholder("Task name…")).not.toBeVisible();

    // Exactly one header, one todo task, and one project task — no duplicate.
    const headers = await getHeaders();
    expect(headers).toHaveLength(1);
    const tasks = await getTasks(headers[0]._id);
    expect(tasks).toHaveLength(1);
    const projects = await getProjects();
    expect(projects[0].tasks).toHaveLength(1);
  });

  test("should add a task with notes shown in the panel", async ({ page }) => {
    await createProject("Automated Stock Market");
    await openProjectsView(page);

    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "deploy to cpu",
      undefined,
      "use the v2 API key",
    );

    await expect(
      taskRow(page, "deploy to cpu").locator(".projects-panel__task-notes"),
    ).toHaveText("use the v2 API key");
    // Persisted on the project task
    const projects = await getProjects();
    expect(projects[0].tasks[0].notes).toBe("use the v2 API key");
  });

  test("should bold and underline project task notes and mirror the markup", async ({
    page,
  }) => {
    await createProject("Automated Stock Market");
    await openProjectsView(page);

    const day = new Date().getDate();
    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "get data from EODHD",
      day,
      "use the v2 API key",
    );
    await page
      .getByRole("button", { name: "Edit task get data from EODHD" })
      .click();
    const notes = page.getByPlaceholder("Add notes…");
    await selectTextIn(notes, "v2");
    await page.getByRole("button", { name: "Bold", exact: true }).click();
    await selectTextIn(notes, "API key");
    await page.getByRole("button", { name: "Underline", exact: true }).click();
    await page.getByRole("button", { name: "Save" }).click();

    const rowNotes = taskRow(page, "get data from EODHD").locator(
      ".projects-panel__task-notes",
    );
    await expect(rowNotes.locator("b")).toHaveText("v2");
    await expect(rowNotes.locator("u")).toHaveText("API key");

    const projects = await getProjects();
    expect(projects[0].tasks[0].notes).toBe("use the **v2** __API key__");
    const headers = await getHeaders();
    const tasks = await getTasks(headers[0]._id);
    expect(tasks[0].notes).toBe("use the **v2** __API key__");
  });

  test("should mirror project task notes onto the linked todo task", async ({
    page,
  }) => {
    await createProject("Automated Stock Market");
    await openProjectsView(page);

    const day = new Date().getDate();
    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "get data from EODHD",
      day,
      "use the v2 API key",
    );
    await expect(taskRow(page, "get data from EODHD")).toBeVisible();

    const headers = await getHeaders();
    const tasks = await getTasks(headers[0]._id);
    expect(tasks[0].notes).toBe("use the v2 API key");
  });

  test("should name the project in the linked todo task's edit dialog instead of a note when the project task has none", async ({
    page,
  }) => {
    await createProject("Automated Stock Market");
    await openProjectsView(page);

    const day = new Date().getDate();
    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "get data from EODHD",
      day,
    );
    await expect(taskRow(page, "get data from EODHD")).toBeVisible();

    const headers = await getHeaders();
    const tasks = await getTasks(headers[0]._id);
    expect(tasks[0].notes).toBe("");

    // Back on the todo the task has no note; its edit dialog names the project
    await openView(page, "todo");
    const todoTask = getTask(page, "get data from EODHD");
    await expect(todoTask.locator(".task-card__notes-text")).toHaveCount(0);
    await todoTask.getByTitle("Edit notes").click();
    await expect(page.locator(".edit-modal__origin")).toHaveText(
      "From project Automated Stock Market",
    );
  });

  test("should edit a task's notes and keep the linked todo task in step", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: todoTask._id },
    ]);
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    await page
      .getByRole("button", { name: "Edit task get data from EODHD" })
      .click();
    await page.getByPlaceholder("Add notes…").fill("prefer the REST feed");
    await page.getByRole("button", { name: "Save" }).click();

    // Panel shows the note
    await expect(
      taskRow(page, "get data from EODHD").locator(
        ".projects-panel__task-notes",
      ),
    ).toHaveText("prefer the REST feed");

    // Linked todo task is kept in step
    await expect
      .poll(async () => {
        const tasks = await getTasks(header._id);
        return tasks[0].notes;
      })
      .toBe("prefer the REST feed");
  });

  test("should adopt an existing header (case-insensitive) for dated tasks", async ({
    page,
  }) => {
    await createHeader("automated stock market");
    await createProject("Automated Stock Market");
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    const day = new Date().getDate();
    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "get data from EODHD",
      day,
    );
    await expect(taskRow(page, "get data from EODHD")).toBeVisible();

    // The pre-projectId header is adopted (keeping its own casing), not duplicated
    const headers = await getHeaders();
    expect(headers).toHaveLength(1);
    expect(headers[0].name).toBe("automated stock market");
    const projects = await getProjects();
    expect(headers[0].projectId).toBe(projects[0]._id);
  });

  test("should move done tasks to the bottom when toggled in the panel", async ({
    page,
  }) => {
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD" },
      { name: "get data from Nasdaq" },
      { name: "deploy to cpu" },
    ]);
    await openProjectsView(page);

    await page
      .getByRole("button", { name: "Toggle task get data from EODHD" })
      .click();

    await expect(
      page.locator(".projects-panel__task-name"),
    ).toHaveText([
      "get data from Nasdaq",
      "deploy to cpu",
      "get data from EODHD",
    ]);
    await expect(taskRow(page, "get data from EODHD")).toHaveClass(
      /projects-panel__task-row--done/,
    );
    // Progress badge reflects the change
    await expect(page.getByText("1/3 done")).toBeVisible();
  });

  test("should mark the linked todo task done when toggled in the panel", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: todoTask._id },
    ]);
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    await page
      .getByRole("button", { name: "Toggle task get data from EODHD" })
      .click();
    await expect(taskRow(page, "get data from EODHD")).toHaveClass(
      /projects-panel__task-row--done/,
    );

    const tasks = await getTasks(header._id);
    expect(tasks[0].done).toBe(true);
  });

  test("should mark the project task done when its todo task is toggled in the todo", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: todoTask._id },
      { name: "get data from Nasdaq" },
    ]);
    await page.reload();
    await waitForPageLoad(page);

    await toggleTaskDone(page, "get data from EODHD");

    // The todo→project sync runs after the toggle; wait for it to land
    // before mounting the panel (it loads projects once on open)
    await expect
      .poll(async () => {
        const projects = await getProjects();
        return projects[0].tasks.find(
          (t: { name: string }) => t.name === "get data from EODHD",
        )?.done;
      })
      .toBe(true);

    await openProjectsView(page);
    await expect(taskRow(page, "get data from EODHD")).toHaveClass(
      /projects-panel__task-row--done/,
    );
    // Done task re-sorted to the bottom of the project
    await expect(page.locator(".projects-panel__task-name")).toHaveText([
      /^get data from Nasdaq( \(\d+\/\d+(\/\d+)?\))?$/,
      /^get data from EODHD( \(\d+\/\d+(\/\d+)?\))?$/,
    ]);
  });

  test("should reorder tasks by their grip but not across the done barrier", async ({
    page,
  }) => {
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD" },
      { name: "get data from Nasdaq" },
      { name: "deploy to cpu", done: true },
    ]);
    await openProjectsView(page);

    await expect(page.getByRole("button", { name: /^Move task / })).toHaveCount(0);
    await dragRowOnto(page, taskRow(page, "get data from Nasdaq"), taskRow(page, "get data from EODHD"));
    await expect(page.locator(".projects-panel__task-name")).toHaveText([
      /^get data from Nasdaq( \(\d+\/\d+(\/\d+)?\))?$/,
      /^get data from EODHD( \(\d+\/\d+(\/\d+)?\))?$/,
      /^deploy to cpu( \(\d+\/\d+(\/\d+)?\))?$/,
    ]);

    // The done task can't be dragged up into the undone zone
    await dragRowOnto(page, taskRow(page, "deploy to cpu"), taskRow(page, "get data from Nasdaq"));
    await page.waitForTimeout(500);
    await expect(page.locator(".projects-panel__task-name")).toHaveText([
      /^get data from Nasdaq( \(\d+\/\d+(\/\d+)?\))?$/,
      /^get data from EODHD( \(\d+\/\d+(\/\d+)?\))?$/,
      /^deploy to cpu( \(\d+\/\d+(\/\d+)?\))?$/,
    ]);
  });

  test("should sort undone dated tasks above undated ones", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    // Sent undated-first and with the dated task done last — the server
    // returns dated undone, undated undone, done
    await createProject("Automated Stock Market", [
      { name: "deploy to cpu" },
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: todoTask._id },
      { name: "write the README", date: dateKey(2), done: true },
    ]);
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    await expect(page.locator(".projects-panel__task-name")).toHaveText([
      /^get data from EODHD( \(\d+\/\d+(\/\d+)?\))?$/,
      /^deploy to cpu( \(\d+\/\d+(\/\d+)?\))?$/,
      /^write the README( \(\d+\/\d+(\/\d+)?\))?$/,
    ]);
  });

  test("should not let moves cross the dated/undated barrier", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const t1 = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    const t2 = await createTask({
      name: "get data from Nasdaq",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(2) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: t1._id },
      { name: "get data from Nasdaq", date: dateKey(2), todoTaskId: t2._id },
      { name: "deploy to cpu" },
      { name: "write the README" },
    ]);
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    // Moves inside each group still work
    await dragRowOnto(page, taskRow(page, "get data from Nasdaq"), taskRow(page, "get data from EODHD"));
    await expect(page.locator(".projects-panel__task-name")).toHaveText([
      /^get data from Nasdaq( \(\d+\/\d+(\/\d+)?\))?$/,
      /^get data from EODHD( \(\d+\/\d+(\/\d+)?\))?$/,
      /^deploy to cpu( \(\d+\/\d+(\/\d+)?\))?$/,
      /^write the README( \(\d+\/\d+(\/\d+)?\))?$/,
    ]);

    // …but the first undated task can't move up into the dated zone. Grips
    // ignore keys until the drag is fully saved (the project, then the linked
    // todo order), which ends after the new order shows, so press Space until
    // the row is picked up. "networkidle" can't tell: it returns at once if
    // the page was already idle before the drag.
    const grip = taskRow(page, "deploy to cpu").locator(".grip-btn");
    await expect(async () => {
      await grip.press("Space");
      await expect(grip).toHaveAttribute("aria-pressed", "true", {
        timeout: 500,
      });
    }).toPass({ timeout: 10_000 });
    await page.keyboard.press("ArrowUp");
    await expect(
      page.getByText("Undated tasks stay between the dated and the done ones."),
    ).toBeAttached();
    await page.keyboard.press("Space");
    await expect(page.locator(".projects-panel__task-name")).toHaveText([
      /^get data from Nasdaq( \(\d+\/\d+(\/\d+)?\))?$/,
      /^get data from EODHD( \(\d+\/\d+(\/\d+)?\))?$/,
      /^deploy to cpu( \(\d+\/\d+(\/\d+)?\))?$/,
      /^write the README( \(\d+\/\d+(\/\d+)?\))?$/,
    ]);
  });

  test("should lift a task above the undated ones once it is given a date", async ({
    page,
  }) => {
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD" },
      { name: "get data from Nasdaq" },
      { name: "deploy to cpu" },
    ]);
    await openProjectsView(page);

    await page
      .getByRole("button", { name: "Edit task deploy to cpu" })
      .click();
    await page.getByRole("button", { name: "Date", exact: true }).click();
    await page
      .locator(".ecd-calendar__day", {
        hasText: new RegExp(`^${new Date().getDate()}$`),
      })
      .click();
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.locator(".projects-panel__task-name")).toHaveText([
      /^deploy to cpu( \(\d+\/\d+(\/\d+)?\))?$/,
      /^get data from EODHD( \(\d+\/\d+(\/\d+)?\))?$/,
      /^get data from Nasdaq( \(\d+\/\d+(\/\d+)?\))?$/,
    ]);
  });

  test("should drop a task below the dated ones once its date is removed", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: todoTask._id },
      { name: "get data from Nasdaq", date: dateKey(2) },
      { name: "deploy to cpu" },
    ]);
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    await page
      .getByRole("button", { name: "Edit task get data from EODHD" })
      .click();
    await page.getByRole("button", { name: "None", exact: true }).click();
    await page.getByRole("button", { name: "Save" }).click();

    // It falls below the still-dated task, but the sort is stable within the
    // undated group, so it keeps its position relative to "deploy to cpu"
    // rather than being pushed to the end of the list.
    await expect(page.locator(".projects-panel__task-name")).toHaveText([
      /^get data from Nasdaq( \(\d+\/\d+(\/\d+)?\))?$/,
      /^get data from EODHD( \(\d+\/\d+(\/\d+)?\))?$/,
      /^deploy to cpu( \(\d+\/\d+(\/\d+)?\))?$/,
    ]);
    // Losing the date also removed its todo entry
    await expect
      .poll(async () => (await getTasks(header._id)).length)
      .toBe(0);
  });

  test("should delete the linked todo task when the project task is deleted", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: todoTask._id },
    ]);
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    await page
      .getByRole("button", { name: "Delete task get data from EODHD" })
      .click();
    await expect(
      page.getByText(/Its todo entry is removed too\./),
    ).toBeVisible();
    await page.getByRole("button", { name: "Delete", exact: true }).click();

    await expect(taskRow(page, "get data from EODHD")).not.toBeVisible();
    const tasks = await getTasks(header._id);
    expect(tasks).toHaveLength(0);
  });

  test("should unlink the project task when its todo task is deleted from the todo", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: todoTask._id },
    ]);
    await page.reload();
    await waitForPageLoad(page);

    // Delete the todo task from the todo view
    await deleteTaskViaUI(page, "get data from EODHD");
    await expect(
      page.locator(".task-card", { hasText: "get data from EODHD" }),
    ).not.toBeVisible();

    // The project task lost both its link and its date. The card leaves the
    // DOM when the header reloads, *before* the follow-up unlink request
    // lands, so poll the API instead of reading it once.
    await expect
      .poll(async () => (await getProjects())[0].tasks[0])
      .toEqual({
        name: "get data from EODHD",
        notes: "",
        date: null,
        done: false,
        todoTaskId: null,
      });
  });
});

test.describe("Projects - AI suggestion", () => {
  test("should fill a new project task from a description, and not offer it when editing", async ({
    page,
  }) => {
    await createProject("Garden", [{ name: "Weed the beds" }]);
    // The model is mocked: no test reaches Gemini
    await page.route("**/tasks/suggest", (route) =>
      route.fulfill({ json: { name: "Plant the bulbs", notes: "40 tulips\nBack bed" } }),
    );
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    await page.getByRole("button", { name: "Add task to Garden" }).click();
    await page
      .getByLabel("Tell AI what you want to get done")
      .fill("bulbs, 40 tulips, back bed");
    const suggested = page.waitForRequest("**/tasks/suggest");
    await page.getByRole("button", { name: "Suggest name and notes" }).click();
    expect((await suggested).postDataJSON()).toMatchObject({ headerName: "Garden" });
    await expect(page.getByPlaceholder("Task name…")).toHaveValue("Plant the bulbs");
    await page.getByRole("button", { name: "Add task", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();

    await expect
      .poll(async () => (await getProjects())[0].tasks)
      .toContainEqual(
        expect.objectContaining({ name: "Plant the bulbs", notes: "40 tulips\nBack bed" }),
      );

    await taskRow(page, "Weed the beds")
      .getByRole("button", { name: "Edit task Weed the beds" })
      .click();
    await expect(page.getByPlaceholder("Task name…")).toHaveValue("Weed the beds");
    await expect(page.getByLabel("Tell AI what you want to get done")).toHaveCount(0);
  });
});

test.describe("Projects - Copy task", () => {
  test("should copy a task into a prefilled Add task dialog and add it as a new task", async ({
    page,
  }) => {
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", notes: "use the v2 key", date: dateKey(2) },
      { name: "deploy to cpu" },
    ]);
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    await taskRow(page, "get data from EODHD")
      .getByRole("button", { name: "Copy task get data from EODHD" })
      .click();

    // The add dialog opens prefilled with the task's name, notes and date
    const dialog = page.getByRole("dialog");
    await expect(dialog.locator(".project-task-modal__title")).toContainText("Add task");
    const nameInput = page.getByPlaceholder("Task name…");
    await expect(nameInput).toHaveValue("get data from EODHD");
    await expect(page.getByPlaceholder("Add notes…")).toHaveText("use the v2 key");

    // Typing replaces the (selected) name
    await page.keyboard.type("get data from Nasdaq");
    await page.getByRole("button", { name: "Add task", exact: true }).click();
    await expect(dialog).toBeHidden();

    await expect
      .poll(async () => (await getProjects())[0].tasks.length)
      .toBe(3);
    const [project] = await getProjects();
    const original = project.tasks.find(
      (t: { name: string }) => t.name === "get data from EODHD",
    );
    const copy = project.tasks.find(
      (t: { name: string }) => t.name === "get data from Nasdaq",
    );
    // A new, undone task with the same notes and date, mirrored into the todo
    expect(copy).toMatchObject({
      notes: "use the v2 key",
      date: dateKey(2),
      done: false,
    });
    expect(copy.todoTaskId).toBeTruthy();
    // The original is untouched
    expect(original).toMatchObject({ notes: "use the v2 key", date: dateKey(2) });
  });
});

test.describe("Projects - Todo edit & order sync", () => {
  test("should update the project task date when the linked todo task's date is edited", async ({
    page,
  }) => {
    // Needs an earlier day in the same month, so no paging the calendar
    test.skip(new Date().getDate() === 1, "no earlier day this month");

    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(0) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(0), todoTaskId: todoTask._id },
    ]);
    await page.reload();
    await waitForPageLoad(page);

    // Edit the todo task's date to the 1st of the current month
    const task = page.locator(".task-card", { hasText: "get data from EODHD" });
    await task.getByTitle("Edit notes").click();
    await page.locator(".ecd-calendar__day", { hasText: /^1$/ }).click();
    await page.getByRole("button", { name: "Save" }).click();

    const firstOfMonth = dateKey(1 - new Date().getDate());
    await expect
      .poll(async () => (await getProjects())[0].tasks[0].date)
      .toBe(firstOfMonth);
    const projects = await getProjects();
    expect(projects[0].tasks[0].todoTaskId).toBe(todoTask._id);
  });

  test("should clear the project task date when the todo task's date is removed", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: todoTask._id },
    ]);
    await page.reload();
    await waitForPageLoad(page);

    // Clear the date from the todo side (Due → None)
    const task = page.locator(".task-card", { hasText: "get data from EODHD" });
    await task.getByTitle("Edit notes").click();
    await page.getByRole("button", { name: "None", exact: true }).click();
    await page.getByRole("button", { name: "Save" }).click();

    await expect
      .poll(async () => (await getProjects())[0].tasks[0].date)
      .toBeNull();
    // The link is kept — only the date is gone
    const projects = await getProjects();
    expect(projects[0].tasks[0].todoTaskId).toBe(todoTask._id);
  });

  test("should mirror edited todo notes onto the project task", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      notes: "old notes",
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      {
        name: "get data from EODHD",
        notes: "old notes",
        date: dateKey(1),
        todoTaskId: todoTask._id,
      },
    ]);
    await page.reload();
    await waitForPageLoad(page);

    const task = page.locator(".task-card", { hasText: "get data from EODHD" });
    await task.getByTitle("Edit notes").click();
    await page.getByPlaceholder("Add notes…").fill("fresh notes");
    await page.getByRole("button", { name: "Save" }).click();

    await expect
      .poll(async () => (await getProjects())[0].tasks[0].notes)
      .toBe("fresh notes");
  });

  test("should not copy the todo's placeholder note into the project", async ({
    page,
  }) => {
    // A project task without notes carries `Step towards "<project>"` in the
    // todo; a todo-side edit must not turn that placeholder into real notes.
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      notes: 'Step towards "Automated Stock Market"',
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Automated Stock Market", [
      {
        name: "get data from EODHD",
        notes: "",
        date: dateKey(1),
        todoTaskId: todoTask._id,
      },
    ]);
    await page.reload();
    await waitForPageLoad(page);

    // Rename the todo task, leaving the placeholder note untouched
    const task = page.locator(".task-card", { hasText: "get data from EODHD" });
    await task.getByTitle("Edit notes").click();
    await page.getByPlaceholder("Task name").fill("get data from EODHD v2");
    await page.getByRole("button", { name: "Save" }).click();

    await expect
      .poll(async () => (await getProjects())[0].tasks[0].name)
      .toBe("get data from EODHD v2");
    expect((await getProjects())[0].tasks[0].notes).toBe("");
  });

  test("should mirror a project task reorder into the todo", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const t1 = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    const t2 = await createTask({
      name: "get data from Nasdaq",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(2) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: t1._id },
      { name: "get data from Nasdaq", date: dateKey(2), todoTaskId: t2._id },
    ]);
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    await dragRowOnto(page, taskRow(page, "get data from Nasdaq"), taskRow(page, "get data from EODHD"));
    await expect(page.locator(".projects-panel__task-name")).toHaveText([
      /^get data from Nasdaq( \(\d+\/\d+(\/\d+)?\))?$/,
      /^get data from EODHD( \(\d+\/\d+(\/\d+)?\))?$/,
    ]);

    // The linked todo tasks swapped priorities too
    await expect
      .poll(async () =>
        (await getTasks(header._id)).map((t: { name: string }) => t.name),
      )
      .toEqual(["get data from Nasdaq", "get data from EODHD"]);
  });

  test("should mirror a todo reorder of linked tasks into the project", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const t1 = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    const t2 = await createTask({
      name: "get data from Nasdaq",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(2) },
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(1), todoTaskId: t1._id },
      { name: "get data from Nasdaq", date: dateKey(2), todoTaskId: t2._id },
    ]);
    await page.reload();
    await waitForPageLoad(page);

    // Move the second todo task up in the todo view (keyboard on its grip)
    await moveTaskWithKeyboard(page, "get data from Nasdaq", -1);

    await expect
      .poll(async () =>
        (await getProjects())[0].tasks.map((t: { name: string }) => t.name),
      )
      .toEqual(["get data from Nasdaq", "get data from EODHD"]);
  });
});

test.describe("Projects - Header order sync", () => {
  test("places a new project header below the top header (priority 1), in project order", async ({
    page,
  }) => {
    // A pre-existing non-project header holds the top slot
    await createHeader("Groceries");
    await createProject("Home Improvement"); // higher priority (0)
    await createProject("Automated Stock Market"); // lower priority (1)
    await openProjectsView(page);

    const day = new Date().getDate();
    await addProjectTaskViaUI(page, "Home Improvement", "paint the fence", day);
    await expect(taskRow(page, "paint the fence")).toBeVisible();
    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "get data from EODHD",
      day,
    );
    await expect(taskRow(page, "get data from EODHD")).toBeVisible();

    // Groceries keeps slot 0; the two project headers follow in project order
    await expect
      .poll(async () =>
        (await getHeaders()).map((h: { name: string }) => h.name),
      )
      .toEqual([
        "Groceries",
        "Home Improvement",
        "Automated Stock Market",
      ]);
  });

  test("orders project headers by project priority (starts at 0 with no other headers)", async ({
    page,
  }) => {
    await createProject("Home Improvement"); // higher priority (0)
    await createProject("Automated Stock Market"); // lower priority (1)
    await openProjectsView(page);

    // Add the lower-priority project's task first to prove ordering follows
    // the project priority, not the order tasks were added
    const day = new Date().getDate();
    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "get data from EODHD",
      day,
    );
    await expect(taskRow(page, "get data from EODHD")).toBeVisible();
    await addProjectTaskViaUI(page, "Home Improvement", "paint the fence", day);
    await expect(taskRow(page, "paint the fence")).toBeVisible();

    await expect
      .poll(async () =>
        (await getHeaders()).map((h: { name: string }) => h.name),
      )
      .toEqual(["Home Improvement", "Automated Stock Market"]);
  });

  test("reorders the todo header when the project is moved", async ({
    page,
  }) => {
    const hiHeader = await createHeader("Home Improvement");
    const asmHeader = await createHeader("Automated Stock Market");
    const hiTask = await createTask({
      name: "paint the fence",
      headerId: hiHeader._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    const asmTask = await createTask({
      name: "get data from EODHD",
      headerId: asmHeader._id,
      ecd: { type: "date", value: dateKey(1) },
    });
    await createProject("Home Improvement", [
      { name: "paint the fence", date: dateKey(1), todoTaskId: hiTask._id },
    ]);
    await createProject("Automated Stock Market", [
      {
        name: "get data from EODHD",
        date: dateKey(1),
        todoTaskId: asmTask._id,
      },
    ]);
    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);

    // Initially Home Improvement is the higher-priority project → header first
    await expect(
      page.locator(".projects-panel .readme-heading__text"),
    ).toHaveText(["Home Improvement", "Automated Stock Market"]);

    // Promote Automated Stock Market above Home Improvement
    await moveRowWithKeyboard(page, getSection(page, "Automated Stock Market"), -1);

    // The todo headers follow the new project order
    await expect
      .poll(async () =>
        (await getHeaders()).map((h: { name: string }) => h.name),
      )
      .toEqual(["Automated Stock Market", "Home Improvement"]);
  });

  test("adding a second dated task reuses the project header instead of duplicating it", async ({
    page,
  }) => {
    await createProject("Automated Stock Market");
    await openProjectsView(page);

    const day = new Date().getDate();
    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "get data from EODHD",
      day,
    );
    await expect(taskRow(page, "get data from EODHD")).toBeVisible();
    await addProjectTaskViaUI(
      page,
      "Automated Stock Market",
      "get data from Nasdaq",
      day,
    );
    await expect(taskRow(page, "get data from Nasdaq")).toBeVisible();

    await expect
      .poll(async () =>
        (await getHeaders()).map((h: { name: string }) => h.name),
      )
      .toEqual(["Automated Stock Market"]);
  });

  test("deleting a project unlinks its header, which keeps its tasks and leaves the block", async () => {
    await createHeader("Groceries");
    const hi = await createProject("Home Improvement");
    const asm = await createProject("Automated Stock Market");
    const hiHeader = await createHeader("Home Improvement", hi._id);
    await createHeader("Automated Stock Market", asm._id);
    await createTask({
      name: "paint the fence",
      headerId: hiHeader._id,
      ecd: { type: "date", value: dateKey(1) },
    });

    expect((await getHeaders()).map((h: { name: string }) => h.name)).toEqual([
      "Groceries",
      "Home Improvement",
      "Automated Stock Market",
    ]);

    const res = await deleteProject(hi._id);
    expect(res.headersUnlinked).toBe(1);

    // The header survives with its task; it just leaves the project block
    const headers = await getHeaders();
    expect(headers.map((h: { name: string }) => h.name)).toEqual([
      "Groceries",
      "Automated Stock Market",
      "Home Improvement",
    ]);
    expect(
      headers.find((h: { name: string }) => h.name === "Home Improvement")
        .projectId,
    ).toBeNull();
    expect(await getTasks(hiHeader._id)).toHaveLength(1);
  });
});

test.describe("Projects - Cron completion", () => {
  test("done dated task leaves the todo but is retained as done in the project", async ({
    page,
  }) => {
    const header = await createHeader("Automated Stock Market");
    const todoTask = await createTask({
      name: "get data from EODHD",
      headerId: header._id,
      ecd: { type: "date", value: dateKey(-1) },
      done: true,
    });
    await createProject("Automated Stock Market", [
      { name: "get data from EODHD", date: dateKey(-1), todoTaskId: todoTask._id },
      { name: "get data from Nasdaq" },
    ]);

    const stats = await runCron();
    expect(stats.projectTasksCompleted).toBe(1);

    // Gone from the todo — the header was its only task, so the same run
    // deletes the now-empty header too
    const headers = await getHeaders();
    expect(headers.map((h: { _id: string }) => h._id)).not.toContain(
      header._id,
    );

    // Retained in the project: done, date kept, link consumed, at the bottom
    const projects = await getProjects();
    expect(projects[0].tasks).toEqual([
      {
        name: "get data from Nasdaq",
        notes: "",
        date: null,
        done: false,
        todoTaskId: null,
      },
      {
        name: "get data from EODHD",
        notes: "",
        date: dateKey(-1),
        done: true,
        todoTaskId: null,
      },
    ]);

    await page.reload();
    await waitForPageLoad(page);
    await openProjectsView(page);
    await expect(taskRow(page, "get data from EODHD")).toHaveClass(
      /projects-panel__task-row--done/,
    );
    await expect(page.getByText("1/2 done")).toBeVisible();
  });
});

test.describe("Projects - Finishing one", () => {
  test("should mark the moment, then keep the project on the shelf in Goals", async ({
    page,
  }) => {
    await createProject("Kitchen shelves", [
      { name: "Measure", done: true },
      { name: "Hang them" },
    ]);
    await openProjectsView(page);
    await page.getByRole("button", { name: "Toggle task Hang them" }).click();

    const moment = page.locator(".moment");
    await expect(moment).toContainText("Kitchen shelves is finished");
    await moment.getByRole("button", { name: "Put it on the shelf" }).click();

    await expect(page.locator(".app-view--goals")).toBeVisible();
    await expect(page.locator(".goals-panel")).toContainText("Kitchen shelves");
    await openView(page, "projects");
    await expect(page.locator(".projects-panel")).not.toContainText(
      "Kitchen shelves",
    );
  });

  test("should fold a long finished project down to its place on the shelf", async ({
    page,
  }) => {
    await createProject(
      "Kitchen organizer",
      [1, 2, 3, 4, 5].map((n) => ({ name: `Step ${n}`, done: true })),
    );
    await openProjectsView(page);
    const card = page.locator(".projects-panel .readme-section");
    await expect(card.getByText("Step 1")).toHaveCount(0);
    await card.getByRole("button", { name: "Show all 5 steps" }).click();
    await expect(card.getByText("Step 1")).toBeVisible();
    await card.getByRole("button", { name: "Hide the steps" }).click();
    await card.getByRole("button", { name: "Put it on the shelf" }).click();
    await openView(page, "goals");
    await expect(page.locator(".goals-panel")).toContainText("Kitchen organizer");
  });

  test("should offer to spread out steps that all land on one day", async ({
    page,
  }) => {
    const project = await createProject("Photo Selector");
    const header = await createHeader("Photo Selector", project._id);
    for (let i = 1; i <= 5; i++) {
      await createTask({
        name: `Step ${i}`,
        headerId: header._id,
        ecd: { type: "date", value: dateKey(10) },
      });
    }
    await page.reload();
    await waitForPageLoad(page);

    const alert = page.locator(".plan-alert");
    await expect(alert).toContainText("5 steps of Photo Selector all land on");
    await alert.getByRole("button", { name: "Spread them out" }).click();
    await expect(alert).toHaveCount(0);
    const dates = (await getTasks(header._id)).map(
      (t: { ecd: { value: string } }) => t.ecd.value,
    );
    expect(dates).toEqual([6, 7, 8, 9, 10].map((n) => dateKey(n)));
  });
});
