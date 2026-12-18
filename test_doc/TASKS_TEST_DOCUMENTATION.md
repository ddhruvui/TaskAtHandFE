# Tasks E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the Tasks functionality in the Task At Hand application. Tasks are individual to-do items that belong to Headers and can have names, notes, completion status, priority ordering, and Expected Completion Dates (ECDs).

## Test File Location

`e2e/tasks.spec.ts`

## Purpose

These tests verify that users can create, view, edit, reorder, toggle completion status, and delete tasks through the user interface. The tests ensure tasks work correctly within their headers and handle various types of completion dates.

---

## Test Categories

### 1. Tasks - Create (12 tests)

These tests verify that users can create new tasks with various configurations.

#### Test: "should create a new task via UI"

- **Description**: Verifies basic task creation through the interface
- **Steps**:
  1. Create a header "Work"
  2. Click add task button
  3. Enter "Write report"
  4. Submit
- **Expected Output**: The task "Write report" appears under the Work header

#### Test: "should create task with notes"

- **Description**: Confirms tasks can include additional notes
- **Steps**:
  1. Create header
  2. Add task with name "Write report" and notes "Include Q1 data"
- **Expected Output**: Task appears with notes visible below the name

#### Test: "should create task with date ECD"

- **Description**: Tasks can have a one-time date as completion target
- **Steps**:
  1. Open add task modal
  2. Enter name "Write report"
  3. Select "Date" mode
  4. Choose date 2026-06-15
- **Expected Output**: Task displays "06/15" showing the target date

#### Test: "should create task with weekly ECD"

- **Description**: Tasks can recur on specific days of the week
- **Steps**:
  1. Enter name "Team meeting"
  2. Select "Weekly" mode
  3. Choose Mon and Fri
- **Expected Output**: Task shows the `↻` chip (no days on it) with tooltip "Repeats Fri, Mon"

#### Test: "should create task with monthly ECD"

- **Description**: Tasks can recur on specific days of each month
- **Steps**:
  1. Enter name "Monthly review"
  2. Select "Monthly" mode
  3. Choose 1st and 15th
- **Expected Output**: Task shows the `↻` chip with tooltip "Repeats 1st, 15th"

#### Test: "should create task with yearly ECD"

- **Description**: Tasks can recur on a specific date each year
- **Steps**:
  1. Enter name "Birthday"
  2. Select "Yearly" mode
  3. Enter date 25/12/2026
- **Expected Output**: Task shows the `↻` chip with tooltip "Repeats 25/12/2026"

#### Test: "should focus task name input when modal opens"

- **Description**: Makes it easy to start typing immediately
- **Steps**: Click "Add task" button
- **Expected Output**: The cursor is automatically in the task name field

#### Test: "should close modal on cancel"

- **Description**: Users can dismiss the modal without creating a task
- **Steps**: Open add task modal, click Cancel
- **Expected Output**: Modal closes, no task created

#### Test: "should close modal on Escape key"

- **Description**: Keyboard shortcut to close the modal
- **Steps**: Open modal, press Escape key
- **Expected Output**: Modal closes

#### Test: "should submit on Enter key"

- **Description**: Quick keyboard shortcut to create task
- **Steps**: Enter task name, press Enter
- **Expected Output**: Task is created without clicking the button

#### Test: "should disable submit when name is empty"

- **Description**: Prevents creating tasks without names
- **Steps**:
  1. Open modal (name field empty)
  2. Type a name
- **Expected Output**:
  - Add button disabled when empty
  - Add button enabled when name is entered

---

### 2. Tasks - Read (5 tests)

These tests verify that tasks display correctly with their information.

#### Test: "should display tasks in priority order"

- **Description**: Tasks appear in the order they were created
- **Steps**: Create three tasks in sequence
- **Expected Output**: Tasks appear in order: "Task 1", "Task 2", "Task 3"

#### Test: "should display undone tasks before done tasks"

- **Description**: Incomplete tasks are shown before completed ones
- **Steps**: Create mix of done and undone tasks
- **Expected Output**: All undone tasks appear first, then done tasks

#### Test: "should show task with notes"

- **Description**: Notes appear below task name with arrow indicator
- **Steps**: Create task with notes "Include Q1 data"
- **Expected Output**:
  - Task shows the notes line (`.task-card__notes-text`) under the name
  - Notes text is visible

#### Test: "should show ECD date correctly"

- **Description**: One-time dates display in short format
- **Steps**: Create task with date ECD 2026-06-15
- **Expected Output**: Task shows "06/15"

#### Test: "should show recurring ECD with special icon"

- **Description**: Recurring dates show with rotation symbol
- **Steps**: Create task with weekly ECD (Mon, Wed)
- **Expected Output**: Task shows the `↻` chip with tooltip "Repeats Mon, Wed"

---

### 3. Tasks - Update Toggle Done (4 tests)

These tests verify the completion status toggle functionality.

#### Test: "should toggle task to done"

- **Description**: Marking a task complete changes its appearance
- **Steps**: Click the checkbox on an undone task
- **Expected Output**:
  - Task card gets "done" styling
  - Checkmark icon appears

#### Test: "should toggle task to undone"

- **Description**: Can un-complete a task
- **Steps**: Click checkbox on a done task
- **Expected Output**: Task returns to normal styling, checkmark disappears

#### Test: "should move task to end when marked done"

- **Description**: Completed tasks automatically move to the bottom
- **Steps**:
  1. Have three tasks: Task 1, Task 2, Task 3
  2. Mark Task 1 as done
- **Expected Output**: Order becomes: Task 2, Task 3, Task 1

#### Test: "should move task before done tasks when marked undone"

- **Description**: Un-completing a task moves it back to the active section
- **Steps**:
  1. Have Task 1 (undone), Task 2 (done), Task 3 (done)
  2. Mark Task 2 as undone
- **Expected Output**: Task 2 moves before Task 3 in the list

---

### 4. Tasks - Update Edit (8 tests)

These tests verify editing task details.

#### Test: "should edit task name and notes"

- **Description**: Users can update task information
- **Steps**:
  1. Click edit button on task
  2. Change name to "Submit report"
  3. Change notes to "New notes"
  4. Save
- **Expected Output**: Task shows updated name and notes

#### Test: "should edit task ECD"

- **Description**: Can change the completion date type
- **Steps**:
  1. Edit task with date ECD
  2. Switch to "Weekly" mode
  3. Select Mon
- **Expected Output**: Task now shows the `↻` chip (tooltip "Repeats Mon") instead of a date

#### Test: "should capture a reason when postponing a dated task"

- **Description**: Pushing a dated task to a later date is a postpone; the edit modal reveals an optional reason field, and the reason is archived on the reschedule event for the AI coach
- **Steps**:
  1. Create a task with date ECD `2026-06-15` and open its edit modal
  2. Confirm the reason field is hidden initially
  3. Navigate the calendar forward to September 2026 and pick the 20th (a later date)
  4. Confirm the reason field appears; type "blocked on the vendor's reply" and Save
- **Expected Output**:
  - Task shows `09/20`
  - Backend logs a `task_rescheduled` event with `pushedLater: true` and `reason` matching the entered text

#### Test: "should archive a reason-less postpone with reason=null"

- **Description**: The postpone reason is optional; skipping it records the postpone as unexcused (procrastination)
- **Steps**:
  1. Create a task with date ECD `2026-06-15` and open its edit modal
  2. Navigate the calendar forward to September 2026 and pick the 20th
  3. Leave the (visible) reason field blank and Save
- **Expected Output**:
  - Task shows `09/20`
  - Backend logs a `task_rescheduled` event with `pushedLater: true` and `reason: null`

#### Test: "should clear ECD by selecting None"

- **Description**: Can remove the completion date
- **Steps**:
  1. Edit task with a date
  2. Select "None" mode
  3. Save
- **Expected Output**: Task shows "No date"

#### Test: "should show created and updated timestamps in edit modal"

- **Description**: Edit modal displays when task was created and last modified
- **Steps**: Open edit modal for any task
- **Expected Output**:
  - "Created" timestamp visible
  - "Updated" timestamp visible

#### Test: "should edit done task name and notes"

- **Description**: Completed tasks can still be edited while maintaining their done status
- **Steps**:
  1. Click edit button on a done task
  2. Change name to "Updated completed task"
  3. Change notes to "Updated notes"
  4. Save
- **Expected Output**:
  - Task shows updated name and notes
  - Task remains marked as done with done styling

#### Test: "should edit done task ECD"

- **Description**: Can change the completion date on done tasks
- **Steps**:
  1. Edit a done task with date ECD
  2. Switch to "Monthly" mode
  3. Select 1st
  4. Save
- **Expected Output**:
  - Task shows the `↻` chip (tooltip "Repeats 1st") instead of a date
  - Task remains marked as done

---

### 5. Tasks - Update Move Priority (14 tests)

These tests verify reordering tasks by their grip-vertical drag handle — with
the mouse (`dragTaskOnto`) and with the keyboard on the grip
(`moveTaskWithKeyboard`: Space, arrow keys, Space/Escape) — and that a move
never crosses the done/undone line.

#### Test: "should show a grip-vertical handle on every task in a header"

- **Description**: Every task row in a header list carries the drag handle; the old one-step arrows are gone
- **Steps**: Have two undone tasks and one done task
- **Expected Output**: Each row has a visible `.task-card__grip` titled "Drag to reorder" and named "Reorder <task>"; no "Move up"/"Move down" buttons remain

#### Test: "should move a task up several places with one drag"

- **Description**: One drag moves a task past several others
- **Steps**:
  1. Have Task 1, Task 2, Task 3
  2. Drag Task 3's grip onto Task 1
- **Expected Output**: Order becomes: Task 3, Task 1, Task 2

#### Test: "should move a task down several places with one drag"

- **Description**: Dragging works downwards too
- **Steps**:
  1. Have Task 1, Task 2, Task 3
  2. Drag Task 1's grip onto Task 3
- **Expected Output**: Order becomes: Task 2, Task 3, Task 1

#### Test: "should save a multi-place drag with a single request"

- **Description**: A drag over several places is saved once, not once per place
- **Steps**:
  1. Have four tasks
  2. Record `PUT /tasks/:id` requests
  3. Drag Task 4 onto Task 1
- **Expected Output**: Order becomes Task 4, Task 1, Task 2, Task 3; exactly one PUT was sent, with body `{ "priority": 0 }`

#### Test: "should persist a dragged order across a reload"

- **Description**: The new order is the server's order
- **Steps**:
  1. Drag Task 3 onto Task 1
  2. Reload the page
- **Expected Output**: Order is still Task 3, Task 1, Task 2

#### Test: "should move a task up with the keyboard"

- **Description**: The grip works from the keyboard
- **Steps**: Focus Task 2's grip, press Space, ↑, Space
- **Expected Output**: Order becomes: Task 2, Task 1, Task 3

#### Test: "should move a task down with the keyboard and keep focus on its grip"

- **Description**: Several arrow presses move several places; focus follows the moved task
- **Steps**: Focus Task 1's grip, press Space, ↓, ↓, Space
- **Expected Output**: Order becomes Task 2, Task 3, Task 1, and Task 1's grip is focused

#### Test: "should cancel a keyboard move with Escape"

- **Description**: Escape puts the task back and saves nothing
- **Steps**: Focus Task 1's grip, press Space, ↓, ↓, Escape
- **Expected Output**: "Move cancelled." is announced; order stays Task 1, Task 2, Task 3

#### Test: "should not drag an undone task below a done task"

- **Description**: The drag stops at the done/undone line
- **Steps**: Have Task 1 (undone) and Done Task; drag Task 1 onto Done Task
- **Expected Output**: Order stays Task 1, Done Task

#### Test: "should not drag a done task above an undone task"

- **Description**: Done tasks stay in their own section
- **Steps**: Have Task 1 (undone) and Done Task; drag Done Task onto Task 1
- **Expected Output**: Order stays Task 1, Done Task

#### Test: "should stop a keyboard move at the done/undone line"

- **Description**: An arrow press that would cross the line is refused and explained
- **Steps**:
  1. Have Task 1, Task 2 (undone) and Done Task
  2. Focus Task 1's grip, press Space, ↓, ↓ (the second would cross), Space
- **Expected Output**: "Tasks that aren't done stay above done ones." is announced; order becomes Task 2, Task 1, Done Task

#### Test: "should move a done task up within the done section"

- **Description**: Done tasks can be reordered among themselves by dragging
- **Steps**: Have three done tasks; drag Done Task 2 onto Done Task 1
- **Expected Output**: Order becomes: Done Task 2, Done Task 1, Done Task 3

#### Test: "should move a done task down within the done section"

- **Description**: Done tasks can be moved down with the keyboard, staying below the undone task
- **Steps**: Have Undone Task and three done tasks; focus Done Task 1's grip, press Space, ↓, ↓, Space
- **Expected Output**: Order becomes: Undone Task, Done Task 2, Done Task 3, Done Task 1

#### Test: "should reorder a header's tasks inside a By Date group"

- **Description**: In By Date a task moves only among its own header's tasks (each group lists them together), saved as that header's order
- **Steps**: Under Work create "Dated A" and "Dated B", under Home "Home task", all dated today; switch on By date; drag Dated B onto Dated A; then drag Home task onto Dated B
- **Expected Output**: Every row has a grip; the first drag gives Dated B, Dated A, Home task and `GET /tasks?headerId=<Work>` returns Dated B, Dated A; the second drag changes nothing

---

### 6. Tasks - Delete (10 tests)

These tests verify safe deletion of tasks.

#### Test: "should delete task via UI"

- **Description**: Users can remove tasks they don't need
- **Steps**:
  1. Create task "Write report"
  2. Click delete button
  3. Confirm deletion
- **Expected Output**:
  - Task disappears
  - Empty state message appears if no tasks remain

#### Test: "should show confirmation modal before deleting"

- **Description**: Prevents accidental deletions
- **Steps**: Click delete button on a task
- **Expected Output**: Confirmation popup asks 'Delete task "Write report"?'

#### Test: "should require a reason when deleting an undone task"

- **Description**: Deleting an unfinished task captures **why**, so the AI insights can analyze abandoned tasks
- **Steps**:
  1. Create an undone task "Abandon me"
  2. Click delete button
  3. Observe the required reason field and disabled Delete button
  4. Type a reason ("no longer needed") and confirm
- **Expected Output**:
  - Reason textarea is visible; Delete button is disabled until a reason is typed, then enabled
  - Task disappears
  - Backend logs a `task_deleted` archive event whose `reason` matches the entered text

#### Test: "should delete a no-longer-required task without a reason or archive"

- **Description**: "No longer required" is a valid delete — it needs no reason and is not archived
- **Steps**:
  1. Create an undone task "Not needed"
  2. Click delete button; Delete is disabled
  3. Tick "No longer required" and confirm
- **Expected Output**:
  - The reason field disappears and Delete becomes enabled
  - Task disappears
  - No `task_deleted` archive event is logged for it

#### Test: "should not ask for a reason when deleting a done task"

- **Description**: Completed tasks were accomplished, so no reason is requested
- **Steps**:
  1. Create a done task "Finished"
  2. Click delete button
- **Expected Output**: No reason field is shown; the Delete button is immediately enabled

#### Test: "should cancel delete on cancel button"

- **Description**: Users can change their mind
- **Steps**:
  1. Click delete
  2. Click Cancel in confirmation
- **Expected Output**: Task remains visible

#### Test: "should maintain priority order after deletion"

- **Description**: Deleting a task doesn't scramble remaining tasks
- **Steps**:
  1. Create four tasks
  2. Delete Task 2
- **Expected Output**: Remaining tasks in order: Task 1, Task 3, Task 4

#### Test: "should delete done task"

- **Description**: Completed tasks can be deleted
- **Steps**:
  1. Create a done task
  2. Click delete button
  3. Confirm deletion
- **Expected Output**: Done task is removed from the list

#### Test: "should maintain order after deleting done task"

- **Description**: Deleting a done task doesn't affect other tasks' positions
- **Steps**:
  1. Create two undone tasks and three done tasks
  2. Delete the middle done task (Completed 2)
- **Expected Output**: Remaining tasks in order: Active 1, Active 2, Completed 1, Completed 3

#### Test: "should show empty message when all done tasks are deleted"

- **Description**: Deleting all tasks shows the empty state
- **Steps**:
  1. Create two done tasks
  2. Delete both tasks
- **Expected Output**: "No tasks yet — add one!" message appears

---

### 7. Tasks - Copy (4 tests)

These tests verify the card's **Copy task** button: it opens the add-task dialog for the task's header prefilled with the task's name, notes and ECD, and adding creates a new, undone task while the original stays as it was.

#### Test: "should open Add task prefilled from the copied task and create a new one"

- **Description**: Copy prefills every field and Add task creates a second, identical task
- **Steps**: Create a "Work" header and a task "Write report" with notes `Ship the **report**` due in 3 days via API; reload; click its "Copy task" button; click Add task
- **Expected Output**:
  - The add dialog names "Work", the name field holds "Write report", the notes editor shows "report" in `<b>`, and the **Date** mode is pressed
  - The dialog closes and two "Write report" cards show
  - Both stored tasks have the same name, notes and `date` ECD, and `done: false`

#### Test: "should let the copy be edited, and keep a recurring schedule"

- **Description**: The prefilled dialog is editable and a weekly schedule carries over
- **Steps**: Create a task "Team meeting" repeating Mon, Fri; copy it; the hint reads "Repeats every …"; rename the copy "Team retro"; add
- **Expected Output**: "Team retro" repeats on Mon and Fri (chip tooltip and stored `day_of_week` ECD); "Team meeting" is still there once

#### Test: "should add nothing on cancel, and open the header's + blank afterwards"

- **Description**: Cancelling a copy creates nothing and doesn't leak the prefill into a later add
- **Steps**: Create "Write report" with notes; copy it; Cancel; open the header's "Add task" button
- **Expected Output**: The dialog closes with still one stored task; the new dialog's name field is empty and **None** is the pressed due mode

#### Test: "should offer no copy on a goal-managed habit"

- **Description**: A habit under "One Step At A Time" can't be copied — its goal links to it by name, so a same-named twin would break the link
- **Steps**: Create the "One Step At A Time" header with a weekly task via API; reload
- **Expected Output**: The card has its Delete button but no "Copy task" button

### 8. Tasks - Display and Styling (4 tests)

These tests verify that done tasks display correctly with appropriate visual styling.

#### Test: "should display done task with done class"

- **Description**: Done tasks have distinct styling applied on page load
- **Steps**: Create a done task and reload the page
- **Expected Output**: Task card has the "task-card--done" CSS class

#### Test: "should display checkmark icon for done task on load"

- **Description**: Done tasks show a checkmark when the page loads
- **Steps**: Create a done task and reload the page
- **Expected Output**: Checkmark icon is visible on the task card

#### Test: "should display done tasks with notes correctly"

- **Description**: Done tasks with notes show both the done styling and the notes
- **Steps**: Create a done task with notes and reload
- **Expected Output**:
  - Task has done styling
  - The notes line (`.task-card__notes-text`) is visible
  - Notes text is displayed

#### Test: "should display done tasks with ECD correctly"

- **Description**: Done tasks with dates maintain both done styling and date display
- **Steps**: Create a done task with date ECD and reload
- **Expected Output**:
  - Task has done styling
  - Date "06/15" is visible

---

### 9. Tasks - Edge Cases with Done Tasks (6 tests)

These tests verify complex scenarios involving done tasks.

#### Test: "should handle all tasks being done"

- **Description**: Application works correctly when every task is completed
- **Steps**: Create three tasks and mark all as done
- **Expected Output**: All three tasks display with done styling

#### Test: "should preserve done status through edit operations"

- **Description**: Editing a done task doesn't accidentally mark it as undone
- **Steps**:
  1. Edit a done task's name
  2. Save changes
- **Expected Output**: Task shows new name but remains marked as done

#### Test: "should handle toggling multiple tasks to done"

- **Description**: Multiple tasks can be marked done in sequence
- **Steps**:
  1. Have three tasks
  2. Mark Task 1 as done
  3. Mark Task 2 as done
- **Expected Output**: Final order is Task 3 (undone), Task 1 (done), Task 2 (done)

#### Test: "should handle toggling all tasks between done and undone"

- **Description**: Tasks can be toggled back and forth multiple times
- **Steps**:
  1. Mark all tasks as done
  2. Mark all tasks as undone again
- **Expected Output**: All tasks return to undone state with correct styling

#### Test: "should maintain done/undone separation with multiple operations"

- **Description**: Done and undone sections stay separate during complex operations
- **Steps**:
  1. Start with 2 undone and 2 done tasks
  2. Mark an undone task as done
  3. Mark a done task as undone
- **Expected Output**: Undone tasks appear first, then done tasks

---

### 10. Tasks - Multiple Headers (2 tests)

These tests verify task isolation between different headers.

#### Test: "should isolate tasks per header"

- **Description**: Tasks in different headers don't mix
- **Steps**:
  1. Create "Work" and "Personal" headers
  2. Add tasks to each
- **Expected Output**:
  - Work header shows only its tasks
  - Personal header shows only its tasks

#### Test: "should allow same task name in different headers"

- **Description**: Different headers can have tasks with identical names
- **Steps**:
  1. Create task "Review" in Work header
  2. Create task "Review" in Personal header
- **Expected Output**: Both "Review" tasks exist independently

### 11. Tasks - Goal-Managed Tasks (3 tests)

These tests verify that habit tasks under the "One Step At A Time" header — linked to their goal step by name — have name and schedule locked in the edit modal, while notes stay editable. The goal owns the weekday schedule, so the static schedule line is read off the task's ECD: the whole week reads "Every day", anything narrower lists the days.

#### Test: "should lock name and schedule for One Step At A Time tasks"

- **Description**: The edit modal locks the identity fields of a goal-managed task
- **Steps**:
  1. Create the "One Step At A Time" header with an every-day weekly task via API
  2. Open the task's edit modal
- **Expected Output**:
  - The name input has the `readonly` attribute
  - No ECD mode buttons render; a static "↻ Every day, for life" line shows instead (a habit started on fewer days would list them, e.g. "↻ Mon, Wed, Fri, for life")
  - The hint "Habit managed by its goal — name and schedule are locked. Change its days in the Goals view." is visible

#### Test: "should still allow editing notes on a goal-managed task"

- **Description**: Notes remain editable on a locked task and saving changes nothing else
- **Steps**:
  1. Create the "One Step At A Time" header with an every-day weekly task with notes
  2. Open edit, change the notes, save
- **Expected Output**: The new notes show on the card; the name and the schedule (chip tooltip "Repeats Sun, Mon, Tue, Wed, Thu, Fri, Sat") are unchanged

#### Test: "should not lock tasks under other headers"

- **Description**: The lock applies only to the "One Step At A Time" header, not to recurring tasks elsewhere
- **Steps**:
  1. Create a "Work" header with an every-day weekly task
  2. Open the task's edit modal
- **Expected Output**: The name input is editable (no `readonly`) and all 5 ECD mode buttons render

### 12. Tasks - Goal/Project Origin (3 tests)

These tests verify that a task owned by a goal or project is named as such at the top of its edit dialog (in place of the old "Step towards …" note), while the card itself stays plain.

#### Test: "should name the goal in the edit dialog and hide the old Step towards note"

- **Description**: A habit under "One Step At A Time" shows no origin mark or legacy note on the card; the edit dialog says "From a goal"
- **Steps**: Create the "One Step At A Time" header with a weekly task whose notes are `Step towards "Improve Health"` via API; reload; open its edit dialog
- **Expected Output**:
  - The card has no "Step towards" text and no notes line (`.task-card__meta`)
  - `.edit-modal__origin` reads "From a goal"; the notes field is empty

#### Test: "should name the project in the edit dialog and hide the old Step towards note"

- **Description**: A task under a project's header hides the legacy placeholder; the edit dialog names the project
- **Steps**: Create a project and its header (`projectId` set), plus a dated task with notes `Step towards "Automated Stock Market"`, via API; reload; open its edit dialog
- **Expected Output**:
  - The card has no "Step towards" text
  - `.edit-modal__origin` reads "From project Automated Stock Market"; the notes field is empty

#### Test: "should show no origin, and keep the notes, under other headers"

- **Description**: Ordinary tasks get no origin line and their notes are never hidden, even if they read like the placeholder
- **Steps**: Create a "Work" header with a task whose notes are `Step towards "something"`; reload; open its edit dialog
- **Expected Output**: The notes show on the card; the dialog has no `.edit-modal__origin` and the notes field keeps the text

### 13. Tasks - Row Layout (1 test)

#### Test: "should put the due chip left of the name and add a second line only for notes"

- **Description**: A todo row is one line — due chip, then name — and only grows a second line for notes
- **Steps**: Create a "Work" header with two dated tasks, one with notes "Bring the charger"; reload
- **Expected Output**:
  - On "Plain task" the `.task-card__ecd` chip sits left of `.task-card__name` on the same line, and there is no `.task-card__meta` line
  - "Noted task" has one `.task-card__meta` line holding "Bring the charger"

### 14. Tasks - Notes Formatting (4 tests)

#### Test: "should bold and underline selected notes text when adding a task"

- **Description**: The add-task dialog's notes editor marks the selected text bold / underlined, it is stored as markup and the card shows it styled
- **Steps**: Create a "Work" header; open Add task, name it "Write report", fill the notes with "Ship the report today"; select "report" (`selectTextIn`) and click **Bold**, select "today" and click **Underline**; add the task
- **Expected Output**:
  - The editor shows `<b>report</b>` and `<u>today</u>` before saving
  - The stored `notes` is `Ship the **report** __today__`
  - The card's `.task-card__notes-text` reads "Ship the report today" with "report" in `<b>` and "today" in `<u>`

#### Test: "should unmark bold and underline in the edit dialog"

- **Description**: Styled notes load styled into the edit dialog; the toolbar shows the active style and toggles it off
- **Steps**: Create a task with notes `**Important** and __later__`; reload; open its edit dialog; select "Important", check **Bold** is pressed, click it; select "later", check **Underline** is pressed, click it; Save
- **Expected Output**: The buttons flip `aria-pressed` true → false; the editor has no `<b>`/`<u>` left; the stored `notes` is "Important and later" and the card has no styled runs

#### Test: "should toggle bold and underline with the keyboard shortcuts"

- **Description**: ⌘B / ⌘U (Ctrl on other platforms) style the selection like the toolbar buttons
- **Steps**: Create a task with notes "Plain words"; open its edit dialog; select "Plain" and press `ControlOrMeta+b`; select "words" and press `ControlOrMeta+u`; Save
- **Expected Output**: The stored `notes` is `**Plain** __words__`

#### Test: "should keep multi-line notes and escape stored HTML"

- **Description**: Stored notes are text, never HTML, and opening + saving the editor doesn't rewrite them
- **Steps**: Create a task with notes `<img src=x> **one**\ntwo`; reload; check the card; open the edit dialog and Save without editing
- **Expected Output**: Neither the card nor the editor contains an `<img>`; the card shows the literal `<img src=x>` text and "one" in `<b>`; the stored `notes` is unchanged

---

## Test Setup

### Before Each Test

- **Database Cleanup**: All data is cleared for a fresh start
- **Page Load**: Application loads at root URL "/"
- **Wait**: Ensures page is fully ready before testing begins

### Helper Functions Used

- `cleanDatabase()`: Removes all data
- `createHeader()`: Creates header via API (fast setup)
- `createTask()`: Creates task via API (fast setup)
- `waitForPageLoad()`: Ensures app is ready
- `addTaskViaUI()`: Creates task through the interface
- `deleteTaskViaUI()`: Deletes task through the interface
- `toggleTaskDone()`: Toggles task completion status
- `getTask()`: Gets a task element by name
- `getGrip()`: Gets a task's grip-vertical drag handle
- `dragTaskOnto()`: Drags a task by its grip until it just passes another task's centre, then drops it
- `moveTaskWithKeyboard()`: Focuses a task's grip and moves it with Space, ↑/↓ and Space (or Escape)
- `isTaskDone()`: Checks if task is marked complete
- `getTaskNamesInHeader()`: Gets list of all task names in a header
- `selectTextIn()`: Selects a word inside a contenteditable (the notes editor) like a drag-select

---

## Technology Stack

- **Testing Framework**: Playwright
- **Test Type**: End-to-End (E2E)
- **Browser**: Tests run in actual browser environments

---

## Summary

These 78 tests comprehensively verify that:

1. ✅ Tasks can be created with various ECD types (date, weekly, monthly, yearly, none)
2. ✅ Tasks display correctly with all their information
3. ✅ Tasks can be toggled between done and undone states
4. ✅ Task information can be edited (name, notes, ECD), including done tasks; postponing a dated task offers an optional reason that is archived on the reschedule event (a reason-less postpone records `reason: null`)
5. ✅ Tasks can be reordered by dragging their grip-vertical handle (or with the keyboard on it), several places in one move saved with one request
6. ✅ Done tasks can be reordered within the done section, and no move crosses the done/undone line
7. ✅ Tasks can be safely deleted with confirmation, including done tasks; deleting an undone task requires a reason that is archived for AI insights, unless it is marked "No longer required" (a valid delete, not archived)
8. ✅ Tasks remain isolated within their respective headers
9. ✅ The UI provides appropriate keyboard shortcuts and focus management
10. ✅ Done and undone tasks maintain proper separation
11. ✅ All modal interactions work correctly (open, close, cancel, submit)
12. ✅ Done tasks display with appropriate styling and visual indicators
13. ✅ Done status is preserved through edit and reload operations
14. ✅ Complex scenarios with multiple done/undone toggles work correctly
15. ✅ Rows are one line (due chip left of the name) with a notes line only when needed; recurring tasks show only the ↻ marker (days in the tooltip); goal/project tasks are named in the edit dialog instead of a "Step towards …" note
16. ✅ Edge cases like all tasks being done are handled properly
17. ✅ A task can be copied: the add dialog opens prefilled with its name, notes and schedule and creates a new task (never for a goal-managed habit)
16. ✅ Notes can be marked and unmarked bold / underlined (toolbar and ⌘B / ⌘U), are stored as `**…**` / `__…__` markup, render styled on the card and never as HTML
17. ✅ Goal-managed daily habit tasks ("One Step At A Time") lock name and schedule edits while keeping notes editable, protecting the goal↔todo name link

The tests ensure a robust and user-friendly task management experience within the Task At Hand application, with comprehensive coverage of both active and completed task workflows.
