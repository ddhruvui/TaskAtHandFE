# View Modes E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the **By Date** view mode in the Task At Hand application — undone tasks grouped by calendar date, ordered today first, then past dates, then future dates, with dividers between the present, past and future sections (labelled Today / Overdue / Upcoming — those labels are covered in `UI_TEST_DOCUMENTATION.md`) — and for **panel-toggle exclusivity**: activating one panel toggle — a sidebar nav item (Insights, Events, Life Events, Goals, Projects, Affirmations, Calls, Vacation, On-call) — deactivates the others, while By Date remains an independent todo-list filter.

## Test File Location

`e2e/viewmodes.spec.ts`

## Purpose

These tests verify that choosing Date in the "View by" dropdown regroups the task list correctly from a user's perspective: the dropdown starts on Headers, groups are ordered today → past → future (each section internally ascending), the present/past/future sections are separated by thick dividers, done tasks are excluded, and undated tasks collect in a trailing "No date" group.

Several tests depend on the real system date (tasks are created relative to today via `dateKey(offset)`), so they can be date-boundary sensitive — do not hardcode dates.

---

## Test Categories

### 1. View Modes - By Date (10 tests)

These tests verify the "View by" dropdown, which regroups undone tasks under date headings ordered today first, then past, then future.

#### Test: "should group by headers by default and by date from the dropdown"

- **Description**: Tasks has one "View by" dropdown: Headers (default) or Date
- **Steps**: Seed a task due today under "Work"; open Tasks; choose Date, then Headers
- **Expected Output**: Starts on Headers with "Work" and Add header showing; Date shows the Today label and hides both; Headers brings them back

#### Test: "should order groups as today first, then past, then future"

- **Description**: Checks that today's group comes first, followed by past dates (oldest first), followed by future dates
- **Steps**: Create tasks dated two days from now, three days ago, five days ago, and today; reload; choose View by → Date
- **Expected Output**:
  - Group headings read today's formatted date, then five days ago, then three days ago, then two days from now (via `formatDateKey`)
  - The today task appears inside today's group

#### Test: "should divide present, past and future with thick dividers"

- **Description**: Verifies the thick divider rule between the present, past and future sections
- **Steps**: Create tasks dated today, three days ago, and two days from now; reload; choose View by → Date
- **Expected Output**: Exactly two `.bydate-divider` elements (one between present and past, one between past and future)

#### Test: "should not render dividers when only one section has tasks"

- **Description**: Confirms dividers only appear between populated sections
- **Steps**: Create a single future-dated task; reload; choose View by → Date
- **Expected Output**: The future task is visible and no `.bydate-divider` elements are rendered

#### Test: "should show undated tasks under a No date group last"

- **Description**: Verifies undated tasks collect in a "No date" group after all dated groups
- **Steps**: Create an undated task and a task dated today; reload; choose View by → Date
- **Expected Output**: Headings are today's date then "No date", and the undated task is inside the "No date" group

#### Test: "should exclude done tasks from the by date view"

- **Description**: Confirms completed tasks never appear in the By Date view
- **Steps**: Create a done task and an open task, both dated today; reload; choose View by → Date
- **Expected Output**: The open task is visible; the done task is not

#### Test: "should group recurring tasks due today under today's date"

- **Description**: Verifies recurring tasks surface under today's group when due today, and are hidden otherwise (they have no single calendar date)
- **Steps**: Create a weekly task on today's weekday and one on another weekday; reload; choose View by → Date
- **Expected Output**: The weekly-today task appears in today's group; the other-day weekly task is not visible

#### Test: "should collapse and expand a date group, starting open"

- **Description**: A date group's heading folds its tasks away like a header's, and every group starts open
- **Steps**: Create a task dated today and one dated in two days; reload; choose View by → Date; click the chevron at the far right of today's group heading twice
- **Expected Output**: Today's heading starts `aria-expanded="true"`; after one click it is `false`, today's task is hidden, the preview line reads "Today task" and the future task stays visible; after the second click today's task is visible again

#### Test: "should show empty state when there are no dated tasks"

- **Description**: Checks the empty-state message with no data
- **Steps**: Choose View by → Date on an empty database
- **Expected Output**: The text "No dated tasks to show." is displayed

#### Test: "should fold a date group from a click on its name"

- **Description**: A By Date group's label folds it like the chevron
- **Steps**: With a task due today, choose View by → Date and click today's group name twice
- **Expected Output**: Collapsed (`aria-expanded="false"`, task hidden), then open again


### 2. View Modes - Panel switching (1 test)

These tests verify that the panel toggles are mutually exclusive — clicking one always shows that panel and deactivates whichever panel was open — while By Date stays independent.

#### Test: "should keep the chosen view while visiting other pages"

- **Description**: The View by choice belongs to Tasks and survives leaving it
- **Steps**: Choose Date; open and close Life Events; go to Today and back to Tasks
- **Expected Output**: The dropdown is absent on Life Events and still reads Date each time Tasks shows

## Test Setup

### Before Each Test

- `cleanDatabase()` removes every header (and its tasks) via the API
- The page is loaded and `waitForPageLoad(page)` waits for the app to render

### Helper Functions Used

- `createHeader(name)` / `createTask({...})` — API-level data setup
- `getTask(page, name)` — locates a task card by name
- `dateKey(offset)` — YYYY-MM-DD key relative to the real system date (negative offsets give past dates)
- `formatDateKey(key)` — the app's own date-heading formatter (imported from `src/utils/ecd`), keeping heading assertions in sync with the UI

## Technology Stack

- **Playwright** for browser automation, run serially (`workers: 1`) against the real backend and database on port 3002

## Summary

11 tests total: 10 By Date tests covering the View by dropdown, collapsing a date group (open by default; from its chevron or its name), today→past→future group ordering, present/past/future dividers, date grouping (one-time and recurring), done-task exclusion, the trailing "No date" group, and the empty state; plus 1 test that the View by choice survives visiting another page.
