# Journal E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the Journal view in the Task At Hand application. The Journal is one ruled paper page per local day with four sections — **Habits**, **Short tasks** and **Long tasks** (each line a "–" pointer) and free-form **Notes**. Every page starts blank and nothing written carries over between days; tasks ticked done in the app are added to that day's page (repeating tasks and Goal habits to Habits, anything else into a "short or long?" tray). Lines nest under the line above as an outline ("1.", then "a."), stored as leading tabs. Text can be made bold, underlined or struck through; it is stored on the backend (`/journal/:date`) as `**bold**`, `__underline__` and `~~strike~~` markers. Turning to another day animates a page turn.

## Test File Location

`e2e/journal.spec.ts`

## Purpose

These tests verify that users can open the Journal, write in every section, format text, turn between days, and that what they write is saved to the backend in the shared marker format.

Each test starts with `cleanDatabase()` and `cleanJournal()` (every header and stored page deleted via the API). `expectSaved` polls `GET /journal/:date` until the stored page matches, because edits are saved after a short pause rather than immediately. Dates are computed from the real system date, never hardcoded.

---

## Test Categories

### 1. Journal - Page (3 tests)

These tests verify the nav item and what a page shows.

#### Test: "should toggle the journal nav item"

- **Description**: Verifies the Journal nav item opens and closes the view
- **Steps**: Click the Journal nav item, then click it again
- **Expected Output**:
  - After the first click `aria-pressed` is "true", the item gets `journal-toggle-btn--active` and the page title reads "Journal"
  - After the second click `aria-pressed` is "false" and the panel is gone

#### Test: "should open on today's blank page with the date top right"

- **Description**: Checks the page opened for today with nothing written
- **Steps**: Open the Journal with no stored pages
- **Expected Output**:
  - The date reads today in "4 December 2026" form, with a "Today" stamp
  - Section titles read Habits, Short tasks, Long tasks, Notes
  - Each list section has one empty line, prefixed with "–"

#### Test: "should show a stored page with its formatting"

- **Description**: Confirms stored markers render as formatting
- **Steps**: Seed today's page via API with `**Dhun** - 100ct`, `__Tax__ documents` and notes containing `~~Gym~~`; open the Journal
- **Expected Output**: "Dhun" is bold, "Tax" is underlined and "Gym" is struck through

### 2. Journal - Writing (6 tests)

These tests verify typing, adding and removing lines, and saving.

#### Test: "should save lines typed into each section"

- **Description**: Verifies typing and Enter in the list sections
- **Steps**: Type "Dhun - 100ct" in the first habit line, press Enter, type "Morning walk", then type "Call the bank" in the first short-task line
- **Expected Output**: Enter focuses a new second habit line; the stored page has habits `["Dhun - 100ct", "Morning walk"]` and short tasks `["Call the bank"]`

#### Test: "should save multi-line notes"

- **Description**: Verifies Enter makes a new line in Notes and the line break is saved
- **Steps**: Type "Quiet day.", press Enter, type "Gym tomorrow" in Notes
- **Expected Output**: The stored notes are `"Quiet day.\nGym tomorrow"`

#### Test: "should remove an empty line with Backspace"

- **Description**: Verifies Backspace on an empty pointer removes it
- **Steps**: Seed habits `["Walk"]`; at the end of line 1 press Enter, then Backspace
- **Expected Output**: Line 2 is created and then removed; focus returns to line 1

#### Test: "should delete a line with its delete button"

- **Description**: Verifies a line's delete button
- **Steps**: Seed habits `["Walk", "Read"]`; hover line 1 and click "Delete habits line 1"
- **Expected Output**: Line 1 now reads "Read"; the stored habits are `["Read"]`

#### Test: "should add a line from the section's add row"

- **Description**: Verifies the "+ Add …" row
- **Steps**: Seed long tasks `["Tax"]`; click "+ Add a long task" and type "Garage"
- **Expected Output**: A new focused second line; the stored long tasks are `["Tax", "Garage"]`

#### Test: "should delete the stored page when everything is cleared"

- **Description**: Verifies an emptied page is removed from the backend
- **Steps**: Seed short tasks `["Call"]`; delete that line
- **Expected Output**: `GET /journal/:date` returns the blank page (`_id: null`)

### 3. Journal - Nesting (5 tests)

These tests verify outline nesting: a line moved in under the one above is numbered "1.", "2.", one level further lettered "a.", "b.", and the level is stored as leading tabs on the line.

#### Test: "should show stored nested lines as 1. and a. under their pointer"

- **Description**: Verifies stored levels render as an outline whose numbering restarts under each parent
- **Steps**: Seed short tasks `["Project", "\tWeb", "\t\tDates", "\t\tCopy", "\tPhone", "Other", "\tSheet"]`; open the Journal
- **Expected Output**: Pointers read `– 1. a. b. 2. – 1.`; line 3's accessible name is "Short tasks line 3, point a."

#### Test: "should move a line in with Tab and out with Shift+Tab"

- **Description**: Verifies the keyboard nesting flow and that Enter keeps the level
- **Steps**: Type "Task At Hand", Enter, Tab, "Web", Enter, Tab, "Dates", Enter, Shift+Tab, "Phone"
- **Expected Output**: Pointers `– 1. a. 2.`; stored short tasks are `["Task At Hand", "\tWeb", "\t\tDates", "\tPhone"]`

#### Test: "should never go more than one level below the line above"

- **Description**: Verifies the nesting limits
- **Steps**: Seed habits `["Walk", "Read"]`; Tab on line 1; Tab twice on line 2
- **Expected Output**: Pointers `– 1.` (the first line stays a "–", the second goes only one level in); stored habits `["Walk", "\tRead"]`

#### Test: "should move the focused line from the toolbar buttons"

- **Description**: Verifies the toolbar's "Move line in" / "Move line out" buttons act on the line being edited
- **Steps**: Seed long tasks `["Tax", "Forms"]`; click line 2; click "Move line in", then "Move line out"
- **Expected Output**: The line keeps focus; pointers go `– 1.` then back to `– –`

#### Test: "should move an empty nested line out before Backspace removes it"

- **Description**: Verifies Backspace on an empty nested line moves it out first
- **Steps**: Seed habits `["Walk", "\tFar"]`; Enter at the end of line 2 (a new "2." line); Backspace; Backspace
- **Expected Output**: After the first Backspace the pointers are `– 1. –`; after the second the third line is gone

### 4. Journal - Formatting (3 tests)

These tests verify bold, underline and strikethrough.

#### Test: "should bold, underline and strike through from the toolbar"

- **Description**: Verifies the toolbar's B / U / S buttons
- **Steps**: Seed habits `["Dhun - 100ct"]`; select "Dhun" and click Bold; select "100ct" and click Underline, then Strikethrough
- **Expected Output**:
  - Bold shows as pressed while the selection is bold
  - The stored line becomes `**Dhun** - 100ct`, then `**Dhun** - __100ct__`, then `**Dhun** - __~~100ct~~__`

#### Test: "should show a format bubble over a selection"

- **Description**: Verifies the floating bubble that appears over selected text
- **Steps**: Seed short tasks `["Book dentist"]`; select "Book"; click Strikethrough in the "Format selection" bubble
- **Expected Output**: The bubble is visible; the stored line becomes `~~Book~~ dentist`

#### Test: "should apply strikethrough with Cmd/Ctrl+Shift+X"

- **Description**: Verifies the strikethrough keyboard shortcut
- **Steps**: Seed long tasks `["Garage"]`; select the whole line; press Cmd/Ctrl+Shift+X
- **Expected Output**: The stored line becomes `~~Garage~~`

### 5. Journal - Pages (6 tests)

These tests verify turning between days, the calendar and persistence.

#### Test: "should turn to the next and previous day"

- **Description**: Verifies the arrows and the Today button
- **Steps**: Click Next day; then Previous day twice (waiting for each page turn to finish); then Today
- **Expected Output**:
  - Tomorrow's page shows its date and no stamp, and the turning leaf is removed when the animation ends
  - Yesterday's page shows the "Yesterday" stamp
  - Today returns to today's date

#### Test: "should start every day blank (nothing carries over)"

- **Description**: Confirms yesterday's lines are not copied to today
- **Steps**: Seed yesterday with habits `["Walk"]` and long tasks `["Tax"]`; open the Journal, then turn back a day
- **Expected Output**: Today's habit and long-task lines are empty; yesterday's page shows "Walk" and "Tax"

#### Test: "should turn pages with the arrow keys when not typing"

- **Description**: Verifies ← / → turn the page when focus isn't in a line
- **Steps**: Click the page number, press ArrowRight, wait for the turn, press ArrowLeft
- **Expected Output**: The page moves to tomorrow, then back to today

#### Test: "should keep writing when turning away and back"

- **Description**: Verifies an edit survives a page turn and is saved
- **Steps**: Type "Dhun - 100ct" in today's first habit line; turn to tomorrow and back
- **Expected Output**: The line still reads "Dhun - 100ct" and it is stored on the server

#### Test: "should mark written days in the calendar and jump to one"

- **Description**: Verifies the calendar's written-day marks and jumping
- **Steps**: Seed yesterday's notes; open the calendar (moving to last month when today is the 1st); click the one marked day
- **Expected Output**: Exactly one day is marked as written; clicking it closes the calendar and opens yesterday's page with its notes

#### Test: "should persist across a reload"

- **Description**: Verifies saved writing is loaded again after a reload
- **Steps**: Type "Pay bill" in the first short-task line; wait for the save; reload and reopen the Journal
- **Expected Output**: The line still reads "Pay bill"

### 6. Journal - Done tasks (4 tests)

These tests verify that tasks ticked done in the Tasks view land in the journal.

#### Test: "should add a repeating task ticked done to Habits"

- **Description**: A repeating task goes straight to Habits
- **Steps**: Seed a daily `day_of_week` task "Dhun - 100ct"; tick it done in the Tasks view; open the Journal
- **Expected Output**: The stored page's habits are `["Dhun - 100ct"]`; Habits line 1 shows it; no tray is shown

#### Test: "should ask short or long for other tasks ticked done"

- **Description**: Non-repeating tasks wait in the tray and are filed from it
- **Steps**: Seed a task dated today ("Call the bank") and an undated one ("Finish tax documents"); tick both done; open the Journal; file the first as short and the second as long
- **Expected Output**:
  - The tray reads "Done today — short or long?" and lists both tasks in tick order
  - After filing, Short tasks line 1 is "Call the bank", Long tasks line 1 is "Finish tax documents", the tray disappears, and the stored page matches

#### Test: "should leave a done task out when skipped"

- **Description**: The tray's leave-out button drops the task
- **Steps**: Seed and tick "Water plants"; open the Journal; click "Leave "Water plants" out of the journal"
- **Expected Output**: The tray disappears and, with nothing else on it, the page is deleted on the server (`_id: null`)

#### Test: "should keep lines written while a done task is filed"

- **Description**: Filing a task doesn't lose unsaved writing
- **Steps**: Seed and tick "Call the bank"; open the Journal; type "Groceries" in Short tasks line 1; immediately file "Call the bank" as short
- **Expected Output**: Short tasks read "Groceries" then "Call the bank"

---

## Summary

Total: **27 tests** — Page (3), Writing (6), Nesting (5), Formatting (3), Pages (6), Done tasks (4).
