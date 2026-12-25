# Today View E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the **Today** view — the page the app opens on. It is one flat list of the open tasks that need doing today or earlier: undone tasks dated today or in the past, plus recurring tasks whose pattern hits today. There are no headers, dates, edit, delete, move or repeat info and no re-sorting — each row is a checkbox and the task name, in the todo's own order (header order, then task order). The sky above the page has one bead per task due and a sun that climbs with every tick; when there are goal habits, a **Habits this week** strip shows below. Ticking a row marks the task done: the bead lights at once, the row stays checked for a moment, then moves to **Done today**, where a click undoes it. Ticking the last one turns the list into a **Day complete** card and the sidebar count into an orange check. A "One Step At A Time" habit row also shows its streak (an unlit flame until it is ticked) and the next target ("1 day to 7") and, while its missed day is still open for a make-up, "Do it twice today to save this streak"; ticking it then first asks **Did you do yesterday's too?** — "Yes, I did both" ticks it and records the make-up, "No, just today" only ticks it, Escape leaves it untouched.

## Test File Location

`e2e/today.spec.ts`

## Purpose

These tests verify, from a user's perspective, that the app lands on Today, that exactly the right tasks are listed (and nothing else about them is shown), and that a row's grip reorders it among its own header's tasks, and that marking a task done from Today persists it, shows as progress and can be undone. Which-tasks logic is also unit-tested in `src/utils/today.test.ts`, and streaks, milestones and the week strip in `src/utils/progress.test.ts` (see `TEST_REFERENCE.md`).

Tests create tasks relative to the real system date via `dateKey(offset)` and today's weekday, so they can be date-boundary sensitive — do not hardcode dates.

---

## Test Categories

### 1. Today - Landing page (3 tests)

#### Test: "should open on Today"

- **Description**: The app opens on the Today view
- **Steps**: Load `/` and wait with `waitForPageLoad(page, { view: "today" })`
- **Expected Output**: The page header title reads "Today"; `.today-nav-btn` has `aria-current="page"`

#### Test: "should show the lawn mower quote"

- **Description**: Today carries its standing quote, every day (under the list; inside the card once the day is complete)
- **Steps**: Open Today
- **Expected Output**: `.today-list__quote` reads "“If you want to be a lawn mower, be the best lawn mower”"

#### Test: "should show an empty state when nothing is due"

- **Description**: With only a future task, Today is empty
- **Steps**: Create a "Work" header with a task dated two days from now; open Today
- **Expected Output**: "Nothing due today." is visible; there are no `.today-list__row` rows and no beads in the sky

### 2. Today - Which tasks (2 tests)

#### Test: "should list open tasks due today or earlier and nothing else"

- **Description**: Only undone tasks due today or overdue are listed, in todo order
- **Steps**: Under "Work" create tasks dated today, three days ago, tomorrow, and with no date; under "Home" create a weekly task on today's weekday, a weekly task on another weekday, and a done task dated today; open Today
- **Expected Output**: `.today-list__name` texts are exactly "Due today", "Overdue", "Weekly today"; the Today sidebar count reads "3"; the progress headline reads "3 more to go" with four beads, one of them lit for the task already done today

#### Test: "should show only a grip, a checkbox and the name — no headers, dates or actions"

- **Description**: A row carries nothing but its grip-vertical handle, the task name and its checkbox
- **Steps**: Create an overdue task with notes; open Today
- **Expected Output**: The row's text is exactly the task name; the row has two buttons, "Reorder Write report" and `Mark "Write report" as done`; there are no header headings, no `.task-card__ecd` date chips and no "Add header" button on the page

### 3. Today - Reorder (2 tests)

These tests verify reordering Today's rows by their grip: a task moves only among its own header's tasks (Today lists each header's tasks together) and the move is saved as that header's task order.

#### Test: "should reorder a header's tasks by their grip, saved as that header's order"

- **Description**: One drag moves a task several places within its header's run of rows
- **Steps**: Under Work create "Write report", "Plan sprint", "Send invoice", under Home "Fix sink", all dated today; open Today; drag Send invoice's grip onto Write report (`dragRowOnto`)
- **Expected Output**: Today lists Send invoice, Write report, Plan sprint, Fix sink, and `GET /tasks?headerId=<Work>` returns Send invoice, Write report, Plan sprint

#### Test: "should keep a task among its own header's tasks"

- **Description**: A task can't move into another header's rows
- **Steps**: Under Work create "Write report", under Home "Fix sink", both dated today; open Today; drag Fix sink onto Write report; then pick up Fix sink's grip with Space, press ↑, then Escape
- **Expected Output**: The drag changes nothing; the keyboard move announces "Fix sink moves only among the other Home tasks." and the order stays Write report, Fix sink

---

### 4. Today - Mark done (5 tests)

#### Test: "should mark a task done and move it to Done today"

- **Description**: Ticking a row shows as progress, moves the row and persists
- **Steps**: Create two tasks dated today; open Today; tick "First"; then open Tasks
- **Expected Output**: One bead is lit and the headline reads "Last one"; "First" leaves the open rows and is listed under Done today; the API reports it done (polled); on the Tasks page its card has `task-card--done`

#### Test: "should undo a tick from Done today"

- **Description**: A click on a Done today row reopens the task
- **Steps**: Create a done task dated today; open Today; click `Undo "Call bank"`
- **Expected Output**: The task is an open row again, Done today is gone, no bead is lit, and the API reports it undone (polled)

#### Test: "should turn the list into Day complete on the last tick"

- **Description**: Two quick ticks finish the day without either row coming back
- **Steps**: Create two tasks dated today; open Today; tick both straight after each other; reload; undo "Second"
- **Expected Output**: `.today-complete` lists "First" and "Second"; the headline reads "All two done"; the Today sidebar item shows `.app-nav__complete` and no count; the card survives the reload; the undo brings "Second" back as an open row

#### Test: "should put the row back when the save fails"

- **Description**: The tick shows before the save, so a failed save has to undo it
- **Steps**: Create a task dated today; open Today; abort `PUT /tasks/*` (`page.route`); tick it
- **Expected Output**: The action-error alert shows; the task is an open row again and no bead is lit

#### Test: "should return to Today from Tasks and from a panel"

- **Description**: Today is reachable from the Tasks page and from an open panel
- **Steps**: Create a task dated today; open Today; go to Tasks and back; open Goals and go back
- **Expected Output**: Today lists the task each time; the page title follows the view; Goals' nav item is no longer pressed

### 5. Today - Make-up (4 tests)

Each missed-day test builds a daily habit under "One Step At A Time" (name suffixed with `Date.now()`, since streaks are matched by name and the archive outlives `cleanDatabase`) and calls `runCron()`, which archives yesterday as a miss and leaves the habit due and undone today.

#### Test: "should offer the rescue on the row, ask on the tick and record the make-up"

- **Description**: The row shows the streak at stake and how to save it; ticking asks, and "Yes, I did both" does both
- **Steps**: Create the missed habit; open Today; check the row; tick it; click "Yes, I did both"
- **Expected Output**: `.today-list__streak` reads "1" (what the make-up brings back, never "0") and `.today-list__rescue` reads "Do it twice today to save this streak"; `.makeup-modal` shows the habit name and the title "Did you do yesterday's too?" (or a weekday); after confirming the dialog and the row are gone and Day complete shows "1 → 2"; the API reports the task `done: true`; exactly one `habit_makeup` archive event exists for the task (polled), with `dueDate` = yesterday (UTC)

#### Test: "should tick only today on No, just today"

- **Description**: "No, just today" ticks the habit without covering the miss
- **Steps**: Create the missed habit; open Today; tick it; click "No, just today"
- **Expected Output**: Dialog and row gone; Day complete shows "New start: 1"; the task is `done: true`; no `habit_makeup` event for the task

#### Test: "should leave the habit untouched when the dialog is dismissed"

- **Description**: Escape cancels the tick altogether
- **Steps**: Create the missed habit; open Today; tick it; press Escape
- **Expected Output**: Dialog gone; the habit is still listed and `done: false`; no `habit_makeup` event

#### Test: "should not ask when the habit has no missed day open"

- **Description**: A habit with nothing to cover ticks straight away
- **Steps**: Create a daily habit under "One Step At A Time" with no cron run; open Today; tick it
- **Expected Output**: The row has no `.today-list__rescue` line; after the tick the row is gone and no `.makeup-modal` ever appears

---

### 6. Today - Streaks and the week (3 tests)

The clock is fixed to Thursday Jun 18 2026 and `GET /insights/stats` is mocked with one habit on a 6-day streak, so the numbers and the weekdays are known.

#### Test: "should show the next target before the tick and grow the streak on it"

- **Description**: The streak counts today as soon as the habit is ticked, before the nightly run scores it
- **Steps**: Open Today; check the row; tick the habit (the save and the refetch are mocked with the fixed time); go to Tasks
- **Expected Output**: Before: "6", an unlit flame and "1 day to 7". After: Day complete shows "6 → 7" with a Milestone tag, and "Every streak is safe tonight."; the task's badge on the Tasks page reads "🔥 7"

#### Test: "should show the habits kept on each day of this week"

- **Description**: The strip runs Monday to Sunday: past days from the archive, today live
- **Steps**: Open Today
- **Expected Output**: Seven marks; Monday is labelled "1 of 1 habits kept", Today "0 of 1 habits kept", Friday "still to come"

#### Test: "should show no week strip without a habit"

- **Description**: The strip is about habits, so ordinary tasks alone do not show it
- **Steps**: Mock stats with no habits; create a task dated today; open Today
- **Expected Output**: The headline shows; there is no `.today-week`

---

### 7. Today - Restart line (3 tests)

#### Test: "should show the restart date in bold after a restart"

- **Description**: After a fresh start (mocked), Today shows when the fresh start began
- **Steps**: Create a task dated today; call `restartHistory()` (`POST /restart`); open Today
- **Expected Output**: `.today-list__restart` contains "Restarted from"; its `strong` reads the restart's date as "Mon D, YYYY"; a "Day N" count and a non-empty encouragement are shown; the task list is unaffected

#### Test: "should count the days since the restart and show that day's message"

- **Description**: The day count and message follow the days since the restart, and the line shows on the empty state too
- **Steps**: Mock `GET /restart` (`page.route`) with a restart dated two days ago; open Today with nothing due
- **Expected Output**: "Nothing due today." is visible; the bold date is two days ago; `.today-list__restart-day` reads " · Day 3"; the message is the third one ("You don't have to be perfect, just consistent.")

#### Test: "should show no restart line when there has never been a restart"

- **Description**: Without a restart there is no line
- **Steps**: Mock `GET /restart` to return `null`; open Today
- **Expected Output**: No `.today-list__restart` element

### 8. Today - The rest of the day (3 tests)

#### Test: "should tick the next task from any page"

- **Description**: Off Today, the sky carries the next task
- **Steps**: With one task due, open Goals and click the round button in `.sky__next`
- **Expected Output**: The bar read "Next: Call bank", then goes away; the task is done

#### Test: "should add a task for today without leaving the page"

- **Description**: "Add something" adds straight to today
- **Steps**: Click it, type "Buy milk", confirm
- **Expected Output**: Today lists Buy milk

#### Test: "should lead a finished day on to Goals and the Journal"

- **Description**: Day complete is a doorway, not an end
- **Steps**: With today's only task done, click "See what it built", go back, click "Close the day"
- **Expected Output**: Goals opens, then the Journal

---

### Helper Functions Used

- `cleanDatabase()` — removes all headers/tasks before each test
- `createHeader(name)` / `createTask({...})` — API-level data setup (`done: true` supported)
- `getTasks(headerId)` — reads a header's tasks from the API
- `dateKey(offset)` — YYYY-MM-DD relative to the real system date
- `runCron()` — `POST /cron/run { skipInsights: true }`, scores yesterday for the make-up tests
- `getArchiveEvents(type)` — reads `GET /archive?type=…` (the make-up tests check `habit_makeup`)
- `restartDateLabel(key)` — "Mon D, YYYY", the restart line's date label
- `waitForPageLoad(page, { view: "today" })` — waits for the brand `h1` and for "Loading…" to clear, staying on Today

## Technology Stack

- **Playwright** for browser automation, run serially (`workers: 1`) against the real backend and database on port 3002

## Summary

25 tests total: 3 landing-page tests (opens on Today, the standing quote, empty state), 2 which-tasks tests (today/overdue/recurring-due-today only, in todo order with the sidebar count and beads; rows show only a grip, the name and the checkbox), 2 reorder tests (a grip drag moves a task within its header and saves the header order; never into another header), 5 mark-done tests (progress and Done today, undo, Day complete, a failed save, navigation), 4 make-up tests (the rescue line, accept records the tick and the make-up; "No, just today" ticks only; Escape changes nothing; no dialog without an open miss), 3 streak and week tests (live streak and milestone, the week strip, no strip without habits) and 3 restart-line tests (bold restart date after a real restart; day count and message; no line without a restart), and 3 tests on the rest of the day (the next task from any page, adding for today, Day complete leading on).
