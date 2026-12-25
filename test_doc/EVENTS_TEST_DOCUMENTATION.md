# Events E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the Events functionality in the Task At Hand application. An event is a reusable bundle of tasks (like "Burger Night" with its shopping list). The Events view lists them as an accordion: each heading shows the grip, a select-all checkbox for the event's tasks ("Select all tasks in <event>", a dash/`aria-checked="mixed"` while only some are ticked), the event name, a task-count badge (the Tasks header's `.readme-heading__count`), a one-line preview when collapsed, edit/delete icons (revealed on hover) a calendar ("Add <event> to todo") and a "+" ("Add task to <event>", appends a task); expanding a row shows its tasks as checkbox rows (no numbering), each with a delete. Edit renames only. Rows tick by click or by pressing on one and dragging across the others. The calendar adds only the ticked tasks and is disabled until one is: it opens a modal that only asks for the date — Today / Tomorrow / Saturday shortcuts and a calendar, with the ticked tasks summarised on one line. Confirming creates them, in template order, as one-time date tasks under a header named after the event (reused case-insensitively, created otherwise) and clears the ticks. The template is never consumed.

## Test File Location

`e2e/events.spec.ts`

## Purpose

These tests verify that users can create, edit and delete events; that the accordion opens the right event and toggles independently; that scheduling adds the selected tasks under the event's header (reusing it on repeat); that the date shortcuts set the task date; and that the success notice links back to the todo list.

---

## Test Categories

### 1. Events - Panel (1 test)

These tests verify the Events view toggle and empty state.

#### Test: "should show empty state when no events exist"

- **Description**: Checks that a helpful message appears when there are no events
- **Steps**: Open the Events view with an empty database
- **Expected Output**: The text "No events yet — add one!" is displayed

### 2. Events - Create (5 tests)

These tests verify the add-event modal.

#### Test: "should create an event via UI"

- **Description**: Creates an event with three tasks through the modal
- **Steps**: Click "Add event", enter "Burger Night" and three task lines, click "Add"
- **Expected Output**: The event's section lists the three tasks in order and the empty state is gone

#### Test: "should update the task count hint while typing"

- **Description**: Checks the live task-count hint under the textarea
- **Steps**: Open the add modal, type one task, then two tasks separated by blank lines
- **Expected Output**: The hint reads "0 tasks", then "1 task", then "2 tasks" (blank lines ignored)

#### Test: "should disable Add button until name and tasks are filled"

- **Description**: Verifies the confirm button's enabled state
- **Steps**: Open the add modal, fill the name, then fill a task
- **Expected Output**: "Add" stays disabled until both the name and at least one task are filled

#### Test: "should cancel the add event modal"

- **Description**: Verifies Cancel discards the draft
- **Steps**: Open the add modal, type a name, click "Cancel"
- **Expected Output**: The modal closes and the empty state is still shown

#### Test: "should close the add event modal on Escape"

- **Description**: Verifies Escape closes the modal
- **Steps**: Open the add modal and press Escape in the name field
- **Expected Output**: The modal closes

### 3. Events - Update (1 test)

#### Test: "should rename an event via UI, leaving its tasks alone"

- **Description**: Edit is name only — the dialog has no task list and the tasks and ticks are untouched
- **Steps**: Create "Burger Night" (Procure onion, Procure bun) via the API, tick "Procure bun", click "Edit event Burger Night", rename to "Pizza Night", click "Save"
- **Expected Output**: The dialog shows no `.event-modal__textarea`; the "Pizza Night" section still lists Procure onion, Procure bun with "Procure bun" ticked, and "Burger Night" is gone

### 4. Events - Delete (2 tests)

#### Test: "should delete an event with confirmation"

- **Description**: Deletes an event through the confirm dialog
- **Steps**: Click "Delete event Burger Night", confirm with "Delete"
- **Expected Output**: The confirm message mentions tasks already in the todo stay; afterwards the empty state shows

#### Test: "should keep the event when deletion is cancelled"

- **Description**: Cancelling the confirm dialog keeps the event
- **Steps**: Click "Delete event Burger Night", click "Cancel"
- **Expected Output**: The event's section is still visible

### 5. Events - Add to todo (7 tests)

These tests verify picking tasks on the list, the date-only modal and how tasks land in the todo. `addAllToTodo` ticks the heading's select-all, then clicks "+".

#### Test: "should keep the + disabled until a task is ticked"

- **Description**: The "+" adds ticked tasks only, and there's no other add control
- **Steps**: Open a two-task event; tick and untick "Procure bun"
- **Expected Output**: No `Add "Procure onion" to todo` or "Add N to todo" button and no "N selected" text; two task checkboxes; "+" is disabled, enabled once a task is ticked, disabled again when unticked

#### Test: "should ask only for the date, listing nothing to tick"

- **Description**: The modal doesn't repeat the checklist
- **Steps**: Tick "Procure onion" and "Procure patty", click "+"
- **Expected Output**: The dialog reads "Add to todo — Burger Night", has no checkboxes, its summary reads "Procure onion · Procure patty" and "Add 2 tasks" is enabled

#### Test: "should add all event tasks under a header named after the event"

- **Description**: Schedules every task for today
- **Steps**: `addAllToTodo`, then "Add 2 tasks"
- **Expected Output**: The notice reads `Added 2 tasks under "Burger Night" for <today>.`, the event is still listed, and the todo's "Burger Night" header holds both tasks in order, each named with today's date as the card shows it ("Procure onion (M/D)", `withDate`)

#### Test: "should add only the ticked tasks"

- **Description**: Unticked tasks are skipped; ticks clear after adding
- **Steps**: Tick "Procure onion" by its checkbox and "Grill patties" by its name, click "+", then "Add 2 tasks"
- **Expected Output**: The modal closes, no task is ticked and "+" is disabled again; the todo header holds "Procure onion (M/D)" and "Grill patties (M/D)"

#### Test: "should tick every task with the heading's select-all checkbox"

- **Description**: The select-all sits in the heading and is tri-state
- **Steps**: Click the select-all; untick "Procure bun"; click select-all twice
- **Expected Output**: It is the heading's second child (right after the grip) and no `.events-panel__select-bar` row exists; it goes false → true (both ticked) → "mixed" → true → false (none ticked)

#### Test: "should tick a run of tasks by pressing and dragging across them"

- **Description**: Press on one row and pass over the others
- **Steps**: Open an event; press on its first row, drag over the rest, release
- **Expected Output**: Every row passed is ticked; starting on a ticked row unticks them

#### Test: "should reuse the existing header when scheduling twice"

- **Description**: A second schedule joins the existing header
- **Steps**: `addAllToTodo` and add, twice
- **Expected Output**: Exactly one "Burger Night" header exists, holding two tasks, both "Procure onion (M/D)"

### 6. Events - Edit tasks (7 tests)

These tests verify changing an event's task list from the Events view: the heading's "+" adds a task, each row's delete removes one, and the calendar (not the "+") adds ticked tasks to the todo.

#### Test: "should add a task to the event with the heading's +"

- **Description**: "+" appends one task through the "Add task — <event>" dialog
- **Steps**: Click "Add task to Burger Night", type "Buy cheese", press Enter; reload
- **Expected Output**: The rows read Procure onion, Buy cheese; the count badge reads 2; the same after the reload

#### Test: "should delete a task from its row, keeping the other ticks"

- **Description**: A row's delete removes just that task; ticks follow their tasks
- **Steps**: Tick "Grill patties", hover "Procure onion" and click "Delete task Procure onion"; reload
- **Expected Output**: The rows read Procure bun, Grill patties; "Grill patties" is still ticked and "Procure bun" isn't; the same list after the reload

#### Test: "should not delete an event's last task"

- **Description**: An event keeps at least one task (the backend requires it)
- **Steps**: Open a one-task event
- **Expected Output**: "Delete task Procure onion" is disabled

#### Test: "should add to the todo from the calendar button"

- **Description**: The calendar button is what adds ticked tasks on a date
- **Steps**: Tick the task, click "Add Burger Night to todo"
- **Expected Output**: It carries `.events-panel__schedule-btn` and one icon; the "Add to todo — Burger Night" dialog opens

#### Test: "should lay short tasks out in columns, filled top to bottom"

- **Description**: Short rows share the card's width
- **Steps**: Open an event with several short tasks on a desktop width
- **Expected Output**: Rows fill the first column, then the next

#### Test: "should drag a task across columns by its grip"

- **Description**: Reordering follows both directions
- **Steps**: Turn on "Reorder tasks in <event>"; drag a row into another column
- **Expected Output**: The new order is saved and survives a reload

#### Test: "should show one column on a phone"

- **Description**: No side-by-side rows on a narrow screen
- **Steps**: Open the same event at phone width
- **Expected Output**: All rows share one left edge

### 7. Events - Accordion (3 tests)

These tests verify the expand/collapse behaviour of the event list. Each card's toggle (`.events-panel__toggle`) is the chevron at the far right of its head, after the "+" button.

#### Test: "should expand exactly one event on load and toggle others"

- **Description**: Only the first event starts open; others toggle independently
- **Steps**: Create two events via the API, open the view, expand the collapsed one, then collapse the first
- **Expected Output**:
  - On load exactly one toggle has `aria-expanded="true"` and one task list is shown
  - The collapsed event's count badge reads "2" (class `readme-heading__count`, title "2 tasks") and it shows a preview line
  - After expanding it, both lists show and no preview remains
  - After collapsing the first, one list remains

#### Test: "should open a newly created event"

- **Description**: A newly created event opens so its tasks are in view
- **Steps**: With one event already listed, add "Pizza Night" through the modal
- **Expected Output**: "Pizza Night" has `aria-expanded="true"` and lists "Procure dough"

#### Test: "should fold an event from a click on its name only"

- **Description**: The event's name folds it like the chevron; the count badge doesn't
- **Steps**: Click "Burger Night", then its count badge, then the name again
- **Expected Output**: Collapsed (no task list), the count click changes nothing, then open again


### 8. Events - Reorder tasks (1 test)

#### Test: "should reorder an event's tasks by their grip, and keep the order"

- **Description**: An event's tasks move by their grip-vertical handle (no barrier) and the event stores the new task list
- **Steps**: Create "Burger Night" with Procure onion, Procure bun, Grill patties; open Events; drag Grill patties' grip onto Procure onion; move Procure onion down one with the keyboard; reload
- **Expected Output**: Grill patties, Procure onion, Procure bun after the drag, with no row numbering (`.events-panel__task-num` gone); Grill patties, Procure bun, Procure onion after the keyboard move and after the reload

---

### 9. Events - Reorder events (1 test)

#### Test: "should reorder event cards by their grip, and keep the order"

- **Description**: Events carry a collection-wide priority (no longer sorted by name); the grip in a card's head moves it
- **Steps**: Create Taco Night, Burger Night, Pizza Night (in that order) via API; open Events; drag Pizza Night's card grip onto Taco Night; move Taco Night down one with the keyboard on its grip; reload
- **Expected Output**: Initial order is creation order (not alphabetical); Pizza Night, Taco Night, Burger Night after the drag; Pizza Night, Burger Night, Taco Night after the keyboard move and after the reload

---

### 10. Events - Date shortcuts and notice (2 tests)

#### Test: "should schedule for tomorrow with the date shortcut"

- **Description**: The Tomorrow shortcut sets the task date
- **Steps**: Open the schedule modal, check "Today" is pressed, click "Tomorrow", click "Add 1 task"
- **Expected Output**: "Tomorrow" becomes pressed and "Today" unpressed; the notice reads `Added 1 task under "Burger Night" for <tomorrow>.`

#### Test: "should go back to the todo from the notice"

- **Description**: The notice's "View in todo" leaves the Events view
- **Steps**: Schedule the event, click "View in todo"
- **Expected Output**: The Events panel is hidden, the Tasks page is current, and the todo's "Burger Night" header holds the task ("Procure onion (M/D)", today's date)

---

## Summary

| Category                           | Tests  |
| ---------------------------------- | ------ |
| Events - Panel                     | 1      |
| Events - Create                    | 5      |
| Events - Update                    | 1      |
| Events - Delete                    | 2      |
| Events - Add to todo               | 7      |
| Events - Edit tasks                | 7      |
| Events - Accordion                 | 3      |
| Events - Reorder tasks             | 1      |
| Events - Reorder events            | 1      |
| Events - Date shortcuts and notice | 2      |
| **Total**                          | **30** |
