# Today View E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the **Today** view — the page the app opens on. It is one flat list of the open tasks that need doing today or earlier: undone tasks dated today or in the past, plus recurring tasks whose pattern hits today. There are no headers, dates, edit, delete, move or repeat info and no re-sorting — each row is a checkbox and the task name, in the todo's own order (header order, then task order). Ticking a row marks the task done and drops it from the list.

## Test File Location

`e2e/today.spec.ts`

## Purpose

These tests verify, from a user's perspective, that the app lands on Today, that exactly the right tasks are listed (and nothing else about them is shown), and that marking a task done from Today persists it and removes it from the list. Which-tasks logic is also unit-tested in `src/utils/today.test.ts` (see `TEST_REFERENCE.md`).

Tests create tasks relative to the real system date via `dateKey(offset)` and today's weekday, so they can be date-boundary sensitive — do not hardcode dates.

---

## Test Categories

### 1. Today - Landing page (3 tests)

#### Test: "should open on Today"

- **Description**: The app opens on the Today view
- **Steps**: Load `/` and wait with `waitForPageLoad(page, { view: "today" })`
- **Expected Output**: The page header title reads "Today"; `.today-nav-btn` has `aria-current="page"`

#### Test: "should show the lawn mower quote at the top"

- **Description**: Today opens with its standing quote, every day
- **Steps**: Open Today
- **Expected Output**: `.today-list__quote` reads "“If you want to be a lawn mower, be the best lawn mower”"

#### Test: "should show an empty state when nothing is due"

- **Description**: With only a future task, Today is empty
- **Steps**: Create a "Work" header with a task dated two days from now; open Today
- **Expected Output**: "Nothing left for today." is visible; there are no `.today-list__row` rows; the page description contains "0 to do"

### 2. Today - Which tasks (2 tests)

#### Test: "should list open tasks due today or earlier and nothing else"

- **Description**: Only undone tasks due today or overdue are listed, in todo order
- **Steps**: Under "Work" create tasks dated today, three days ago, tomorrow, and with no date; under "Home" create a weekly task on today's weekday, a weekly task on another weekday, and a done task dated today; open Today
- **Expected Output**: `.today-list__name` texts are exactly "Due today", "Overdue", "Weekly today"; the Today sidebar count reads "3"; the page description contains "3 to do"

#### Test: "should show only the name and a checkbox — no headers, dates or actions"

- **Description**: A row carries nothing but the task name and its checkbox
- **Steps**: Create an overdue task with notes; open Today
- **Expected Output**: The row's text is exactly the task name; the row has one button, named `Mark "Write report" as done`; there are no header headings, no `.task-card__ecd` date chips and no "Add header" button on the page

### 3. Today - Mark done (2 tests)

#### Test: "should mark a task done and drop it from the list"

- **Description**: Ticking a row marks the task done and removes it from Today
- **Steps**: Create two tasks dated today; open Today; click `Mark "First" as done`
- **Expected Output**: Only "Second" remains listed; the API reports "First" as `done: true`; on the Tasks page "First" has the `task-card--done` class

#### Test: "should return to Today from Tasks and from a panel"

- **Description**: The Today sidebar item brings the view back from anywhere
- **Steps**: Open Today; click Tasks, then Today; open Goals, then click Today
- **Expected Output**: The title reads "Tasks" after clicking Tasks; Today lists the task again; after Goals → Today the title reads "Today" and the Goals toggle's `aria-pressed` is "false"

---

### 4. Today - Restart line (3 tests)

#### Test: "should show the restart date in bold after a restart"

- **Description**: After a real history wipe, Today shows when the fresh start began
- **Steps**: Create a task dated today; call `restartHistory()` (`POST /restart`); open Today
- **Expected Output**: `.today-list__restart` contains "Restarted from"; its `strong` reads the restart's date as "Mon D, YYYY"; a "Day N" count and a non-empty encouragement are shown; the task list is unaffected

#### Test: "should count the days since the restart and show that day's message"

- **Description**: The day count and message follow the days since the restart, and the line shows on the empty state too
- **Steps**: Mock `GET /restart` (`page.route`) with a restart dated two days ago; open Today with nothing due
- **Expected Output**: "Nothing left for today." is visible; the bold date is two days ago; `.today-list__restart-day` reads " · Day 3"; the message is the third one ("You don't have to be perfect, just consistent.")

#### Test: "should show no restart line when there has never been a restart"

- **Description**: Without a restart there is no line
- **Steps**: Mock `GET /restart` to return `null`; open Today
- **Expected Output**: No `.today-list__restart` element

---

### Helper Functions Used

- `cleanDatabase()` — removes all headers/tasks before each test
- `createHeader(name)` / `createTask({...})` — API-level data setup (`done: true` supported)
- `getTasks(headerId)` — reads a header's tasks from the API
- `dateKey(offset)` — YYYY-MM-DD relative to the real system date
- `restartHistory()` — `POST /restart { confirm: true }` on the e2e backend (wipes its history collections)
- `restartDateLabel(key)` — "Mon D, YYYY", the restart line's date label
- `waitForPageLoad(page, { view: "today" })` — waits for the brand `h1` and for "Loading…" to clear, staying on Today

## Technology Stack

- **Playwright** for browser automation, run serially (`workers: 1`) against the real backend and database on port 3002

## Summary

10 tests total: 3 landing-page tests (opens on Today, the standing quote, empty state), 2 which-tasks tests (today/overdue/recurring-due-today only, in todo order with the sidebar and header counts; rows show only name and checkbox) and 2 mark-done tests (done persists and drops the row; Today reachable from Tasks and from a panel) and 3 restart-line tests (bold restart date after a real restart; day count and message; no line without a restart).
