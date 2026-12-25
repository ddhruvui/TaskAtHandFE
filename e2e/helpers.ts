/**
 * Test helpers and utilities for Playwright tests
 */

import { expect, type Locator, type Page } from "@playwright/test";
import type { ECD } from "../src/types";

// Override with E2E_API_BASE_URL to run against a backend on another port
// (e.g. a USE_TEST_DB instance) without touching the default dev backend.
const API_BASE = process.env.E2E_API_BASE_URL || "http://localhost:3002";

/**
 * Clean all headers and tasks from the database
 */
export async function cleanDatabase() {
  const headers = await fetch(`${API_BASE}/headers`).then((r) => r.json());
  for (const header of headers) {
    await fetch(`${API_BASE}/headers/${header._id}`, { method: "DELETE" });
  }
}

/**
 * Create a header via API
 */
export async function createHeader(name: string, projectId?: string) {
  const res = await fetch(`${API_BASE}/headers`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(projectId ? { name, projectId } : { name }),
  });
  return res.json();
}

/** Delete a project via API (returns `{ deleted, headersUnlinked }`) */
export async function deleteProject(id: string) {
  const res = await fetch(`${API_BASE}/projects/${id}`, { method: "DELETE" });
  return res.json();
}

/**
 * Create a task via API
 */
export async function createTask(params: {
  name: string;
  headerId: string;
  notes?: string;
  ecd?: ECD | null;
  done?: boolean;
}) {
  const res = await fetch(`${API_BASE}/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: params.name,
      headerId: params.headerId,
      notes: params.notes || "",
      ecd: params.ecd || null,
    }),
  });
  const task = await res.json();

  // If done is specified, update the task
  if (params.done !== undefined && params.done !== false) {
    const updated = await fetch(`${API_BASE}/tasks/${task._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: params.done }),
    });
    return updated.json();
  }

  return task;
}

/**
 * Fetch raw TaskArchive events, optionally filtered by type (e.g. "task_deleted").
 */
export async function getArchiveEvents(type?: string) {
  const url = type ? `${API_BASE}/archive?type=${type}` : `${API_BASE}/archive`;
  return fetch(url).then((r) => r.json());
}

/**
 * Clean all events from the database
 */
export async function cleanEvents() {
  const events = await fetch(`${API_BASE}/events`).then((r) => r.json());
  for (const event of events) {
    await fetch(`${API_BASE}/events/${event._id}`, { method: "DELETE" });
  }
}

/**
 * Create an event via API
 */
export async function createEvent(name: string, tasks: string[]) {
  const res = await fetch(`${API_BASE}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, tasks }),
  });
  return res.json();
}

/**
 * Clean all life events from the database
 */
export async function cleanLifeEvents() {
  const lifeEvents = await fetch(`${API_BASE}/lifeevents`).then((r) =>
    r.json(),
  );
  for (const lifeEvent of lifeEvents) {
    await fetch(`${API_BASE}/lifeevents/${lifeEvent._id}`, {
      method: "DELETE",
    });
  }
}

/**
 * Create a life event via API (`date` is a "D/M" string, e.g. "7/3")
 */
export async function createLifeEvent(name: string, date: string) {
  const res = await fetch(`${API_BASE}/lifeevents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, date }),
  });
  return res.json();
}

/**
 * Get all life events from API
 */
export async function getLifeEvents() {
  const res = await fetch(`${API_BASE}/lifeevents`);
  return res.json();
}

/**
 * Clean all goals from the database
 */
export async function cleanGoals() {
  const goals = await fetch(`${API_BASE}/goals`).then((r) => r.json());
  for (const goal of goals) {
    await fetch(`${API_BASE}/goals/${goal._id}`, { method: "DELETE" });
  }
}

/**
 * Create a goal via API
 */
export async function createGoal(
  name: string,
  steps: {
    name: string;
    status?: "pending" | "active" | "under_progress";
  }[] = [],
) {
  const res = await fetch(`${API_BASE}/goals`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, steps }),
  });
  return res.json();
}

/**
 * Clean all projects from the database
 */
export async function cleanProjects() {
  const projects = await fetch(`${API_BASE}/projects`).then((r) => r.json());
  for (const project of projects) {
    await fetch(`${API_BASE}/projects/${project._id}`, { method: "DELETE" });
  }
}

/**
 * Create a project via API
 */
export async function createProject(
  name: string,
  tasks: {
    name: string;
    notes?: string;
    date?: string | null;
    done?: boolean;
    todoTaskId?: string | null;
  }[] = [],
) {
  const res = await fetch(`${API_BASE}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, tasks }),
  });
  return res.json();
}

/**
 * Fetch all projects via API (sorted by priority)
 */
export async function getProjects() {
  return fetch(`${API_BASE}/projects`).then((r) => r.json());
}

/**
 * Trigger the backend cron manually (all steps, today's UTC date).
 * skipInsights keeps the run fast and free: without it, a backend started
 * with a real ANTHROPIC_API_KEY would make a real Claude API call for the
 * daily insight report and blow the 30s test timeout.
 */
export async function runCron() {
  const res = await fetch(`${API_BASE}/cron/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ skipInsights: true }),
  });
  return res.json();
}

/** "2026-12-11" → "Dec 11, 2026", the Today view's restart date label. */
export function restartDateLabel(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const short = MONTH_NAMES[m - 1].slice(0, 3);
  return `${short} ${d}, ${y}`;
}

/**
 * Clean all vacations from the database
 */
export async function cleanOnCall() {
  const shifts = await fetch(`${API_BASE}/oncall`).then((r) => r.json());
  for (const shift of shifts) {
    await fetch(`${API_BASE}/oncall/${shift._id}`, { method: "DELETE" });
  }
}

/** Create an on-call shift via API. `type` defaults to primary server-side. */
export async function createOnCall(body: {
  date: string;
  endDate?: string | null;
  start: string;
  end: string;
  type?: "primary" | "secondary";
  note?: string;
}) {
  const res = await fetch(`${API_BASE}/oncall`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export async function getOnCall() {
  return fetch(`${API_BASE}/oncall`).then((r) => r.json());
}

export async function cleanVacations() {
  const vacations = await fetch(`${API_BASE}/vacations`).then((r) => r.json());
  for (const vacation of vacations) {
    await fetch(`${API_BASE}/vacations/${vacation._id}`, { method: "DELETE" });
  }
}

/**
 * Create a vacation via API. Both dates are inclusive.
 */
export async function createVacation(
  startDate: string,
  endDate: string,
  note = "",
) {
  const res = await fetch(`${API_BASE}/vacations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ startDate, endDate, note }),
  });
  return res.json();
}

/**
 * All vacations via API
 */
export async function getVacations() {
  return fetch(`${API_BASE}/vacations`).then((r) => r.json());
}

/**
 * Archive events of a type, via API — used to assert the vacationMove flag.
 */
export async function getRescheduleEvents() {
  return fetch(`${API_BASE}/archive?type=task_rescheduled`).then((r) =>
    r.json(),
  );
}

/**
 * Clean all affirmations from the database
 */
export async function cleanAffirmations() {
  const affirmations = await fetch(`${API_BASE}/affirmations`).then((r) =>
    r.json(),
  );
  for (const affirmation of affirmations) {
    await fetch(`${API_BASE}/affirmations/${affirmation._id}`, {
      method: "DELETE",
    });
  }
}

/**
 * Create an affirmation via API
 */
export async function createAffirmation(name: string) {
  const res = await fetch(`${API_BASE}/affirmations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return res.json();
}

/**
 * Clean every journal page from the database
 */
export async function cleanJournal() {
  const pages = await fetch(`${API_BASE}/journal`).then((r) => r.json());
  for (const page of pages) {
    await fetch(`${API_BASE}/journal/${page.date}`, { method: "DELETE" });
  }
}

/**
 * Save a journal page via API
 */
export async function saveJournalPage(
  date: string,
  body: { habits?: string[]; achieved?: string[]; notes?: string },
) {
  const res = await fetch(`${API_BASE}/journal/${date}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

/**
 * Read a journal page via API (blank page with _id null when none is stored)
 */
export async function getJournalPage(date: string) {
  return fetch(`${API_BASE}/journal/${date}`).then((r) => r.json());
}

/**
 * Clean all calls from the database
 */
export async function cleanCalls() {
  const calls = await fetch(`${API_BASE}/calls`).then((r) => r.json());
  for (const call of calls) {
    await fetch(`${API_BASE}/calls/${call._id}`, { method: "DELETE" });
  }
}

/**
 * Create a call via API
 */
export async function createCall(
  name: string,
  frequency: "biweekly" | "monthly",
) {
  const res = await fetch(`${API_BASE}/calls`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, frequency }),
  });
  return res.json();
}

/**
 * Local date key (YYYY-MM-DD) offset from today by the given number of days
 */
export function dateKey(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * First day of the month `offsetMonths` after the current month
 */
export function monthAt(offsetMonths: number): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
}

/**
 * EcdCalendar heading ("July 2026") for the month `offsetMonths` from now
 */
export function calendarMonthLabel(offsetMonths: number): string {
  const d = monthAt(offsetMonths);
  return `${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * TaskCard label for a date ECD on the given day of the month
 * `offsetMonths` from now: "M/D", plus "/YY" when not the current year
 */
export function dateEcdLabel(offsetMonths: number, day: number): string {
  const d = monthAt(offsetMonths);
  const mm = String(d.getMonth() + 1);
  const dd = String(day);
  const yearSuffix =
    d.getFullYear() === new Date().getFullYear()
      ? ""
      : `/${String(d.getFullYear()).slice(-2)}`;
  return `${mm}/${dd}${yearSuffix}`;
}

/**
 * Schedule of a day_of_year ECD ("D/M/YYYY") on the given day of the month
 * `offsetMonths` from now — what `expectRepeats` matches in the chip tooltip
 */
export function yearlyEcdSchedule(offsetMonths: number, day: number): string {
  const d = monthAt(offsetMonths);
  return `${day}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

/**
 * Assert a todo TaskCard shows a recurring ECD: the chip is just the "↻"
 * marker (plus the "Today" flag when due) — the days it repeats on are NOT
 * on the chip — and its tooltip ends "Repeats <schedule>". A string schedule
 * matches exactly ("Mon", "1st, 15th"); a RegExp is matched as-is after
 * "Repeats " and must reach the end of the tooltip.
 */
export async function expectRepeats(
  task: Locator,
  schedule: string | RegExp,
): Promise<void> {
  const chip = task.locator(".task-card__ecd");
  const pattern =
    typeof schedule === "string"
      ? schedule.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      : schedule.source;
  await expect(chip).toHaveText(/^(Today\s*)?↻$/);
  await expect(chip).toHaveAttribute(
    "title",
    new RegExp(`Repeats ${pattern}$`),
  );
}

/**
 * Get all headers from API
 */
export async function getHeaders() {
  const res = await fetch(`${API_BASE}/headers`);
  return res.json();
}

/**
 * Get all tasks for a header from API
 */
export async function getTasks(headerId: string) {
  const res = await fetch(`${API_BASE}/tasks?headerId=${headerId}`);
  return res.json();
}

/**
 * Wait for the page to load and show no loading state. The app opens on
 * Today; most specs exercise the Tasks page, so by default this then opens
 * Tasks. Pass `{ view: "today" }` to stay on the landing page.
 */
export async function waitForPageLoad(
  page: Page,
  { view = "tasks" }: { view?: "tasks" | "today" } = {},
) {
  await page.waitForSelector("h1:has-text('Task At Hand')");
  await expect(page.getByText("Loading…")).not.toBeVisible();
  if (view === "tasks") {
    await page.locator(".tasks-nav-btn").click();
    await expect(page.locator(".page-header__title")).toHaveText("Tasks");
  }
}

/** Counts: a day's total (`minutes: null`) or a ten-minute average. */
export async function getCounts() {
  return fetch(`${API_BASE}/counts`).then((r) => r.json());
}

export async function createCount(body: {
  habitName: string;
  date: string;
  count: number;
  minutes: number | null;
}) {
  const res = await fetch(`${API_BASE}/counts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export async function cleanCounts() {
  for (const count of await getCounts()) {
    await fetch(`${API_BASE}/counts/${count._id}`, { method: "DELETE" });
  }
}

/** Today's page title: "Thursday, December 24". */
export const todayTitle = () =>
  new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

/** Every view, and the page (menu item) it lives on. */
const VIEW_PAGES = {
  today: "today",
  todo: "tasks",
  projects: "tasks",
  lists: "tasks",
  goals: "goals",
  dreams: "goals",
  counter: "goals",
  patterns: "insights",
  alltime: "insights",
  coach: "insights",
  journal: "journal",
  people: "people",
  away: "away",
  reminders: "reminders",
} as const;

/** Open a view: its page from the menu, then its tab when the page has tabs. */
export async function openView(page: Page, view: keyof typeof VIEW_PAGES) {
  const item = page.locator(`.${VIEW_PAGES[view]}-nav-btn`);
  // On a phone the quieter pages sit behind "More"
  if (!(await item.isVisible())) await page.locator(".app-nav__more-btn").click();
  await item.click();
  const tab = page.locator(`.${view}-tab-btn`);
  if ((await tab.count()) > 0) await tab.click();
  await expect(page.locator(`.app-view--${view}`)).toBeVisible();
}

/** Regroup the Tasks page with its "View by" dropdown. */
export async function viewTasksBy(page: Page, view: "headers" | "date") {
  await page.getByLabel("View by").selectOption(view);
}

/**
 * Wait until a task's tick is saved. The card shows a tick at once and saves
 * behind it, so anything that reads the database next (the nightly run, a
 * reload) must wait for the save rather than for the card.
 */
export async function expectSavedDone(taskName: string, done = true) {
  await expect
    .poll(async () => {
      const headers = await fetch(`${API_BASE}/headers`).then((r) => r.json());
      const lists = await Promise.all(
        headers.map((h: { _id: string }) => getTasks(h._id)),
      );
      return lists.flat().find((t: { name: string }) => t.name === taskName)
        ?.done;
    })
    .toBe(done);
}

/**
 * Add a header via UI
 */
export async function addHeaderViaUI(page: Page, name: string) {
  await page.getByRole("button", { name: "Add header" }).click();
  await page.getByPlaceholder("Header name…").fill(name);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  // Wait for the header to appear
  await page.locator(".readme-section", { hasText: name }).waitFor();
}

/**
 * Add a task via UI with minimal info (name only)
 */
export async function addTaskViaUI(
  page: Page,
  headerName: string,
  taskName: string,
) {
  // Find the header section
  const header = page.locator(".readme-section", { hasText: headerName });
  await header.getByTitle("Add task").click();

  // Fill task name
  await page.getByPlaceholder("Task name…").fill(taskName);
  await page.getByRole("button", { name: "Add task", exact: true }).click();
}

/**
 * Delete a header via UI
 */
export async function deleteHeaderViaUI(page: Page, headerName: string) {
  const header = page.locator(".readme-section", { hasText: headerName });
  await header.getByTitle("Delete header").click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  // Wait for the header to disappear
  await page
    .locator(".readme-section", { hasText: headerName })
    .waitFor({ state: "detached" });
}

/**
 * Delete a task via UI. Undone tasks require a deletion reason (the confirm
 * modal shows a required textarea), so fill it whenever the field is present.
 */
export async function deleteTaskViaUI(
  page: Page,
  taskName: string,
  reason = "e2e cleanup",
) {
  const task = page.locator(".task-card", { hasText: taskName });
  await task.getByTitle("Delete").click();
  await page.locator(".confirm-modal").waitFor({ state: "visible" });
  const reasonInput = page.locator(".confirm-modal__reason-input");
  if (await reasonInput.count()) {
    await reasonInput.fill(reason);
  }
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  // Wait for the task to be removed from the DOM
  await task.waitFor({ state: "detached" });
}

/**
 * Toggle task done/undone
 */
export async function toggleTaskDone(page: Page, taskName: string) {
  const task = page.locator(".task-card", { hasText: taskName });
  await task.locator(".task-card__checkbox").click();
}

/**
 * Get task element
 */
export function getTask(page: Page, taskName: string) {
  return page.locator(".task-card", { hasText: taskName });
}

/**
 * A dated task's name as its card shows it: the name, then the date in
 * brackets — "M/D", plus "/YY" outside the current year. Defaults to today.
 */
export function withDate(name: string, key: string = dateKey(0)): string {
  const [y, m, d] = key.split("-");
  const sameYear = Number(y) === new Date().getFullYear();
  return `${name} (${Number(m)}/${Number(d)}${sameYear ? "" : `/${y.slice(-2)}`})`;
}

/**
 * A task's drag handle (the grip-vertical button left of its checkbox).
 */
export function getGrip(page: Page, taskName: string) {
  return getTask(page, taskName).locator(".task-card__grip");
}

/**
 * Drag `row` by `grip` until its centre just passes the centre of `target`,
 * then drop it there — the way a person drags. Rows in one column move
 * straight up or down; rows in columns (an event's tasks) move across too.
 */
export async function dragByGrip(
  page: Page,
  grip: Locator,
  row: Locator,
  target: Locator,
) {
  const gripBox = await grip.boundingBox();
  const rowBox = await row.boundingBox();
  const targetBox = await target.boundingBox();
  if (!gripBox || !rowBox || !targetBox) throw new Error("Row not visible");
  const rowCentre = rowBox.y + rowBox.height / 2;
  const targetCentre = targetBox.y + targetBox.height / 2;
  const dy = targetCentre - rowCentre + Math.sign(targetCentre - rowCentre) * 4;
  const dx = targetBox.x + targetBox.width / 2 - (rowBox.x + rowBox.width / 2);
  const x = gripBox.x + gripBox.width / 2;
  const y = gripBox.y + gripBox.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

/**
 * Drag a task by its grip until its centre just passes the centre of
 * `targetName`'s row, then drop it there.
 */
export async function dragTaskOnto(
  page: Page,
  taskName: string,
  targetName: string,
) {
  await dragByGrip(
    page,
    getGrip(page, taskName),
    getTask(page, taskName),
    getTask(page, targetName),
  );
}

/**
 * Drag any reorderable row (Today row, goal step, project task, event task,
 * life event, call) by its grip (`.grip-btn`) onto another row's place.
 */
export async function dragRowOnto(page: Page, row: Locator, target: Locator) {
  await dragByGrip(page, row.locator(".grip-btn").first(), row, target);
}

/**
 * Move any reorderable row with the keyboard on its grip: Space, `steps`
 * presses of ↓ (negative: ↑), then Space (save) or Escape (cancel).
 */
export async function moveRowWithKeyboard(
  page: Page,
  row: Locator,
  steps: number,
  drop: "Space" | "Escape" = "Space",
) {
  await row.locator(".grip-btn").first().focus();
  await page.keyboard.press("Space");
  for (let i = 0; i < Math.abs(steps); i++) {
    await page.keyboard.press(steps < 0 ? "ArrowUp" : "ArrowDown");
  }
  await page.keyboard.press(drop);
}

/**
 * A section card (Tasks header, By Date group, goal, project) by its exact
 * heading text.
 */
export function getSection(page: Page, name: string) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const exact = new RegExp(`^${escaped}$`);
  return page.locator(".readme-section", {
    has: page.locator(".readme-heading__text", { hasText: exact }),
  });
}

/** A section's expand/collapse button — the chevron at the far right. */
export function getSectionToggle(page: Page, name: string) {
  return getSection(page, name).locator(".section-toggle");
}

/** A Tasks header's grip-vertical drag handle. */
export function getHeaderGrip(page: Page, headerName: string) {
  return getSection(page, headerName).locator(".readme-heading__grip");
}

/** Drag a Tasks header by its grip onto another header's place. */
export async function dragHeaderOnto(
  page: Page,
  headerName: string,
  targetName: string,
) {
  await dragByGrip(
    page,
    getHeaderGrip(page, headerName),
    getSection(page, headerName),
    getSection(page, targetName),
  );
}

/**
 * Move a Tasks header with the keyboard on its grip: Space, `steps` presses
 * of ↓ (negative: ↑), then Space (save) or Escape (cancel).
 */
export async function moveHeaderWithKeyboard(
  page: Page,
  headerName: string,
  steps: number,
  drop: "Space" | "Escape" = "Space",
) {
  await getHeaderGrip(page, headerName).focus();
  await page.keyboard.press("Space");
  for (let i = 0; i < Math.abs(steps); i++) {
    await page.keyboard.press(steps < 0 ? "ArrowUp" : "ArrowDown");
  }
  await page.keyboard.press(drop);
}

/**
 * Move a task with the keyboard on its grip: Space to pick it up, then
 * `steps` presses of ↓ (negative: ↑), then `drop` ("Space" saves the move,
 * "Escape" cancels it).
 */
export async function moveTaskWithKeyboard(
  page: Page,
  taskName: string,
  steps: number,
  drop: "Space" | "Escape" = "Space",
) {
  const grip = getGrip(page, taskName);
  await grip.focus();
  await page.keyboard.press("Space");
  for (let i = 0; i < Math.abs(steps); i++) {
    await page.keyboard.press(steps < 0 ? "ArrowUp" : "ArrowDown");
  }
  await page.keyboard.press(drop);
}

/**
 * Check if task is marked as done
 */
export async function isTaskDone(page: Page, taskName: string) {
  const task = getTask(page, taskName);
  return (
    (await task.getAttribute("class"))?.includes("task-card--done") || false
  );
}

/**
 * Get all task names in a header
 */
export async function getTaskNamesInHeader(page: Page, headerName: string) {
  const header = page.locator(".readme-section", { hasText: headerName });
  const tasks = header.locator(".task-card__name");
  return tasks.allTextContents();
}

/**
 * Get all header names
 */
export async function getHeaderNames(page: Page) {
  const headers = page.locator(".readme-heading__text");
  return headers.allTextContents();
}

/**
 * Select the first occurrence of `text` inside a contenteditable (e.g. the
 * notes editor), the way a reader would drag across it. The text must sit in
 * one text node — i.e. not straddle two styles.
 */
export async function selectTextIn(editor: Locator, text: string) {
  await editor.evaluate((el, needle) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = (n.textContent ?? "").indexOf(needle);
      if (at === -1) continue;
      (el as HTMLElement).focus();
      const range = document.createRange();
      range.setStart(n, at);
      range.setEnd(n, at + needle.length);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    throw new Error(`"${needle}" not found in editor`);
  }, text);
}
