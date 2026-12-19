# Headers E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the Headers functionality in the Task At Hand application. Headers are organizational containers that group related tasks together (like "Work", "Personal", "Shopping", etc.).

## Test File Location

`e2e/headers.spec.ts`

## Purpose

These tests verify that users can successfully create, view, edit, reorder, and delete headers through the user interface. The tests ensure the header management system works correctly from a user's perspective.

---

## Test Categories

### 1. Headers - Create (10 tests)

These tests verify that users can successfully create new headers and that the creation interface works properly.

#### Test: "should show empty state when no headers exist"

- **Description**: Checks that when the app has no headers, a helpful message appears
- **Steps**: Load the application with an empty database
- **Expected Output**: The text "No headers yet — add one!" is displayed to guide the user

#### Test: "should create a new header via UI"

- **Description**: Verifies a user can create a header using the interface
- **Steps**: Click "Add header" button, enter "Work", submit
- **Expected Output**:
  - A new header titled "Work" appears on the page
  - The empty state message disappears

#### Test: "should create multiple headers in sequence"

- **Description**: Confirms users can add several headers one after another
- **Steps**: Create three headers: "Work", "Personal", and "Shopping"
- **Expected Output**: All three headers appear in the order they were created

#### Test: "should focus input and clear on open modal"

- **Description**: Ensures the input field is ready for typing when the modal opens
- **Steps**: Click "Add header" button
- **Expected Output**:
  - The cursor automatically appears in the input field (focused)
  - The input field is empty and ready for new text

#### Test: "should close modal on cancel"

- **Description**: Checks that clicking Cancel dismisses the header creation form
- **Steps**: Open the add header modal, click Cancel
- **Expected Output**: The modal closes and the input field disappears

#### Test: "should close modal on Escape key"

- **Description**: Verifies keyboard shortcut for closing the modal
- **Steps**: Open the add header modal, press Escape key
- **Expected Output**: The modal closes without creating a header

#### Test: "should close modal on overlay click"

- **Description**: Tests that clicking outside the modal closes it
- **Steps**: Open the modal, click on the dark background area outside the form
- **Expected Output**: The modal closes

#### Test: "should submit on Enter key"

- **Description**: Checks keyboard shortcut for creating a header
- **Steps**: Open modal, type "Work", press Enter
- **Expected Output**: The header "Work" is created without needing to click a button

#### Test: "should disable submit button when name is empty"

- **Description**: Prevents creating headers with blank names
- **Steps**:
  1. Open modal (input is empty)
  2. Type "Work" in the input field
- **Expected Output**:
  - Add button is disabled when input is empty
  - Add button becomes enabled once text is entered

#### Test: "should trim whitespace from header name"

- **Description**: Ensures extra spaces don't affect the saved header name
- **Steps**: Create a header with " Work " (spaces before and after)
- **Expected Output**: The header appears as "Work" without the extra spaces

---

### 2. Headers - Read (2 tests)

These tests verify that headers display correctly and show appropriate information.

#### Test: "should display headers in priority order"

- **Description**: Confirms headers appear in the order they were created
- **Steps**: Create three headers, reload the page
- **Expected Output**: Headers appear in the same order: "Work", "Personal", "Shopping"

#### Test: "should show empty task state for header without tasks"

- **Description**: Checks that new headers show a helpful message when they have no tasks
- **Steps**: Create a header named "Work"
- **Expected Output**: Under the "Work" header, text appears saying "No tasks yet — add one!"

---

### 3. Headers - Collapse (3 tests)

These tests verify that a header's section folds away like an Events card, and that every header starts open.

#### Test: "should start every header open"

- **Description**: Nothing is collapsed on a fresh load
- **Steps**: Create "Work" and "Home" with one task each; reload
- **Expected Output**: Both chevron buttons have `aria-expanded="true"` and are named "Collapse <name>", and both tasks are visible

#### Test: "should collapse a header to a preview of its open tasks and expand it again"

- **Description**: The chevron at the far right of the heading folds the task list away and back
- **Steps**:
  1. Create "Work" with two open tasks and one done task, and "Home" with one task; reload
  2. Check the chevron (`.section-toggle`) is the heading's last control, then click it
  3. Click it again
- **Expected Output**:
  - After the first click: `aria-expanded="false"` and named "Expand Work", the section has `readme-section--collapsed`, Work's tasks (open and done) are hidden, the preview line reads "Write report · Plan sprint", the count still reads 2, "Add task to Work" is still visible, and Home's task stays visible
  - After the second click: expanded again, the tasks are visible and the preview is gone

#### Test: "should fold a header from a click on its name only"

- **Description**: The header's name folds it like the chevron; the count beside it doesn't
- **Steps**: Click the "Work" name, then its count badge, then the name again
- **Expected Output**: After the first click the chevron reads `aria-expanded="false"`, the task is hidden and the heading text is still exactly "Work"; clicking the count changes nothing; the second name click opens it again

---

### 4. Headers - Update (7 tests)

These tests verify that users can edit header names and change their order (priority).

#### Test: "should edit header name"

- **Description**: Allows users to rename an existing header
- **Steps**:
  1. Create a header "Work"
  2. Click the edit button
  3. Change the name to "Office"
  4. Click Save
- **Expected Output**:
  - The header now shows "Office" instead of "Work"
  - The old name "Work" is no longer visible

#### Test: "should select all text when editing header"

- **Description**: Makes editing easier by auto-selecting the existing text
- **Steps**:
  1. Create header "Work"
  2. Click edit button
  3. Immediately start typing "Office"
- **Expected Output**:
  - The old text is automatically replaced (not appended)
  - Header shows "Office"

#### Test: "should show a grip on every header, and no move arrows"

- **Description**: Headers reorder by a grip-vertical handle, like tasks; the old arrows are gone
- **Steps**: Create "Work" and "Personal"; reload
- **Expected Output**: Each header has a visible `.readme-heading__grip` titled "Drag to reorder" and named "Reorder header <name>"; no "Move header up/down" buttons exist

#### Test: "should move a header up several places with one drag"

- **Description**: One drag moves a header past several others
- **Steps**: Create Work, Personal, Shopping; drag Shopping's grip onto Work (`dragHeaderOnto`)
- **Expected Output**: Order becomes Shopping, Work, Personal

#### Test: "should move a header down with one drag, in a single request"

- **Description**: A multi-place drag is saved once and is the server's order
- **Steps**: Create Work, Personal, Shopping; record `PUT /headers/<Work>`; drag Work onto Shopping; reload
- **Expected Output**: Order becomes Personal, Shopping, Work — exactly one PUT with body `{ "priority": 2 }` — and stays so after the reload

#### Test: "should move a header with the keyboard on its grip"

- **Description**: The header grip works from the keyboard and keeps focus
- **Steps**: Focus Personal's grip; press Space, ↑, Space (`moveHeaderWithKeyboard`)
- **Expected Output**: Order becomes Personal, Work, Shopping and Personal's grip is focused

#### Test: "should stop a keyboard move at the top and bottom"

- **Description**: An arrow press past the end is refused and explained
- **Steps**: Focus Work's (first) grip; press Space, ↑; then Escape
- **Expected Output**: "Work can't move further up." is announced; order stays Work, Personal

---

### 5. Headers - Delete (5 tests)

These tests verify that headers can be safely deleted with proper confirmation.

#### Test: "should delete header via UI"

- **Description**: Users can remove headers they no longer need
- **Steps**:
  1. Create a header "Work"
  2. Click the delete button
  3. Confirm the deletion
- **Expected Output**:
  - The "Work" header disappears
  - The empty state message "No headers yet — add one!" reappears

#### Test: "should show confirmation modal before deleting"

- **Description**: Prevents accidental deletions by asking for confirmation
- **Steps**:
  1. Create header "Work"
  2. Click the delete button
- **Expected Output**: A popup appears asking 'Delete header "Work" and all its tasks?' before actually deleting

#### Test: "should cancel delete on cancel button"

- **Description**: Users can change their mind about deleting
- **Steps**:
  1. Create header "Work"
  2. Click delete button
  3. Click Cancel in the confirmation dialog
- **Expected Output**: The header "Work" remains visible (not deleted)

#### Test: "should delete multiple headers"

- **Description**: Confirms the delete function works repeatedly
- **Steps**:
  1. Create three headers: "Work", "Personal", "Shopping"
  2. Delete "Personal"
- **Expected Output**: Only "Work" and "Shopping" remain

#### Test: "should maintain priority order after deletion"

- **Description**: Ensures deleting a header doesn't scramble the order of remaining headers
- **Steps**:
  1. Create four headers: "First", "Second", "Third", "Fourth"
  2. Delete "Second"
- **Expected Output**: Remaining headers appear in order: "First", "Third", "Fourth"

---

### 6. Headers - Error Handling (1 test)

This test verifies the app handles connection problems gracefully.

#### Test: "should show error when backend is unavailable"

- **Description**: When the server is down, show a helpful error message
- **Steps**: Block all API requests to simulate a server outage, then load the page
- **Expected Output**:
  - Error message appears: "Failed to load"
  - Helpful hint appears: "Is the backend running?"

---

## Test Setup

### Before Each Test

- **Database Cleanup**: The database is wiped clean to ensure each test starts fresh
- **Page Load**: The app is loaded and ready before each test begins
- **URL**: Tests run against the root URL "/"

### Helper Functions Used

- `cleanDatabase()`: Removes all data to start fresh
- `createHeader()`: Creates a header via API (fast setup)
- `addHeaderViaUI()`: Creates a header through the user interface
- `deleteHeaderViaUI()`: Deletes a header through the user interface
- `getHeaderNames()`: Gets a list of all header names in order
- `waitForPageLoad()`: Ensures the page is fully loaded before testing

---

## Technology Stack

- **Testing Framework**: Playwright
- **Test Type**: End-to-End (E2E)
- **Browser**: Tests run in actual browser environments

---

## Summary

These 28 tests comprehensively verify that:

1. ✅ Headers can be created with proper validation
2. ✅ Headers display correctly with appropriate empty states, all open by default, and each collapses to a one-line preview of its open tasks from its heading chevron or a click on its name
3. ✅ Headers can be renamed, and reordered by dragging their grip (or with the keyboard on it) — one save per drop
4. ✅ Headers can be safely deleted with confirmation
5. ✅ The UI handles errors gracefully when the backend is unavailable
6. ✅ All keyboard shortcuts and UI interactions work as expected
7. ✅ The application prevents invalid operations (like moving the first header up)

The tests ensure a reliable and user-friendly header management experience.
