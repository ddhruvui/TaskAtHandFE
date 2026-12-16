# On-call E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the On-call view in the Task At Hand application. An on-call shift is a date plus a local start–end time and a type — **primary** (the default, drawn solid red) or **secondary** (a dashed red outline). On-call is **recorded separately and never affects tasks**: the backend cron, archive, stats and insights never read it, apart from cron step 12 deleting shifts that have ended.

The view is one **agenda** of upcoming shifts with the off-call gaps between them — "Not on call from Mon 11/16 10 PM to Tue 11/24 9 AM · 7d 11h" — instead of paging through weeks. Times show on the 12-hour clock (stored as `HH:mm`); a new shift defaults to 10 AM–10 PM. Back-to-back or overlapping shifts are one stretch of cover (no gap inside it); when no shift is running the agenda opens with "Not on call now · until …", and it closes with "Nothing scheduled after …". Gap wording comes from `formatMoment`/`formatSpan` in `src/utils/oncall.ts`, which the spec imports so assertions follow the app. Shifts are added through a dialog whose quick-add field takes the shorthand `M/D start-end`, with a trailing `s` for secondary. A shift that is running right now shows a banner in every view.

## Test File Location

`e2e/oncall.spec.ts`

## Purpose

These tests verify that users can open the On-call view, add shifts with the quick-add shorthand (primary by default, secondary with `s`), see overnight shifts marked "+1", add multi-day shifts, read the off-call gaps between shifts, get the backend's overlap rejection surfaced, edit, copy and delete shifts, see a running shift from every view, and that none of this ever touches the todo.

---

## Test Categories

### 1. Navigation and empty state (2 tests)

#### Test: "shows the empty message with no shifts"

- **Description**: With no shifts stored, the view explains what on-call is for
- **Steps**: Open the On-call view with an empty `OnCalls` collection
- **Expected Output**: "No upcoming on-call shifts — add one!" is visible

#### Test: "the toggle is exclusive with the other panels"

- **Description**: On-call behaves like every other panel toggle
- **Steps**: Open On-call, then click the Vacation toggle
- **Expected Output**: The on-call panel is hidden and the vacation panel is shown

### 2. Adding shifts (4 tests)

#### Test: "quick add creates a primary shift by default"

- **Description**: The user's own shorthand creates a primary shift
- **Steps**: Click "Add on-call shift", type `M/D 9-22` for three days ahead, click Add
- **Expected Output**: The preview reads "9 AM → 10 PM · 13h · primary"; one row appears with the primary class and "9 AM – 10 PM"; the API returns that shift (`09:00`–`22:00`) with `type: "primary"`

#### Test: "a new shift defaults to 10 AM–10 PM and takes AM/PM times"

- **Description**: The dialog opens at 10 AM–10 PM and reads times typed on the 12-hour clock
- **Steps**: Click "Add on-call shift"; check Start/End; type "9:30 pm" and "6am"; click Add
- **Expected Output**: Start reads "10 AM" and End "10 PM"; after typing, the summary reads "8h 30m · ends next day"; the row shows "9:30 PM – 6 AM +1" and the API stores today `21:30`–`06:00`

#### Test: "a trailing s makes the shift secondary"

- **Description**: The `s` suffix selects the secondary type
- **Steps**: Type `M/D 10-18 s` in quick add, click Add
- **Expected Output**: The Secondary radio is checked; the row has the secondary class and a "secondary" pill

#### Test: "an overnight shift shows +1 and frees up the next morning"

- **Description**: A shift past midnight is one record that ends on the next day
- **Steps**: Create a `22:00`–`06:00` primary shift two days out via the API, open the view
- **Expected Output**: The row shows "+1"; the closing line reads "Nothing scheduled after" the next day's 06:00 (e.g. "Thu 11/12 06:00")

### 3. Agenda and gaps (6 tests)

#### Test: "shows the gap between shifts as 'Not on call from … to …'"

- **Description**: The time between two shifts is spelled out instead of paged through by week
- **Steps**: Create `09:00`–`22:00` in two days and `09:00`–`17:00` in ten days via the API, open the view
- **Expected Output**: Two `.oncall-panel__gap` rows (the "now" gap and the one between); the second reads "Not on call", "from <day+2> 10 PM to <day+10> 9 AM" and "7d 11h"; the agenda order is now-gap, shift, gap, shift

#### Test: "shows no 'Not on call' row for the night between consecutive dates"

- **Description**: Being on call on two consecutive dates reads as on call both days; a gap inside one day still shows
- **Steps**: Create `09:00`–`22:00` shifts 2 and 3 days out, plus `23:00`–`24:00` on day 3, via API; open the view
- **Expected Output**: 3 rows and only 2 gaps — the "now" gap and the hour on day 3 from 10 PM (no gap for the night between days 2 and 3)

#### Test: "opens with 'Not on call now' when no shift is running"

- **Description**: The user's current free time leads the agenda
- **Steps**: Create a shift three days out, open the view
- **Expected Output**: The first agenda item has `oncall-panel__gap--now` and reads "Not on call now" "until <day+3> 9 AM"

#### Test: "back-to-back shifts leave no gap between them"

- **Description**: Cover that runs unbroken across two shifts has no gap inside it
- **Steps**: Create `09:00`–`17:00` primary and `17:00`–`22:00` secondary on the same day, open the view
- **Expected Output**: Two shift rows and a single gap — the "now" one

#### Test: "a running shift opens the agenda without a 'now' gap"

- **Description**: While on call the agenda starts with the running shift
- **Steps**: Create a `00:00`–`24:00` shift for today, open the view
- **Expected Output**: The first item is the shift row with `oncall-panel__row--active` and the "now" pill; no `oncall-panel__gap--now`

#### Test: "has no week paging"

- **Description**: The week timeline and its ‹ › arrows are gone
- **Steps**: Create a shift, open the view
- **Expected Output**: No "Next week" / "Previous week" buttons

### 4. Validation, editing, copying and deleting (5 tests)

#### Test: "shows an overlap error from the server"

- **Description**: The backend's overlap rule is surfaced, not swallowed
- **Steps**: Create `09:00`–`22:00` via the API, then add `20-23` on the same day through the dialog
- **Expected Output**: "Action failed: Shift overlaps…" is visible

#### Test: "edits a shift's type"

- **Description**: A primary shift can be switched to secondary
- **Steps**: Click the shift's edit button, choose Secondary, click Save
- **Expected Output**: The row now carries the secondary class

#### Test: "copies a shift's hours, type and note to the next day"

- **Description**: Copy opens the add dialog prefilled from the shift, dated the following day
- **Steps**: Create a secondary 09:00–22:00 shift with note "handover" 6 days out via API; open the view; click the shift's "Copy on-call shift …" button; click Add
- **Expected Output**:
  - The dialog is titled "Add On-call Shift" with a "Same hours as the … shift — pick the new date" hint
  - The calendar's selected day is the next day; Start is "9 AM", End "10 PM", Note "handover", and Secondary is checked
  - After Add, two rows show and the API has a shift on the next day with the same start, end, type and note

#### Test: "a copied shift can go on any date picked in the calendar"

- **Description**: The prefilled date is only a starting point
- **Steps**: Create an overnight 22:00–06:00 primary shift 6 days out; copy it; click another day in the dialog's calendar (in the month on show); Add
- **Expected Output**: Two rows show; the API has the copy on the picked date with 22:00–06:00 primary, and the original shift is unchanged

#### Test: "deletes a shift after confirming"

- **Description**: Deletion goes through the shared confirm dialog
- **Steps**: Click the shift's delete button and confirm
- **Expected Output**: No rows remain and the API returns an empty list

### 5. Banner and isolation (2 tests)

#### Test: "a running shift shows the banner in every view"

- **Description**: A shift running now is visible from the todo list and stays visible in the On-call view
- **Steps**: Create a `00:00`–`24:00` shift for today, reload, click "Manage on-call"
- **Expected Output**: The banner reads "Primary on call now"; the On-call view opens with the banner still shown

#### Test: "on-call never touches tasks"

- **Description**: Adding and deleting shifts leaves the todo alone
- **Steps**: Create a header and task, create a shift, delete the shift through the UI
- **Expected Output**: The header still holds exactly the "Ship it" task

### 6. Multi-day shifts (4 tests)

A shift may span days — one continuous shift with an `endDate` (Fri 6 PM → Mon 9 AM). The dialog's **Starts** / **Ends** buttons choose which day the calendar sets.

#### Test: "quick add takes a range of days as one multi-day shift"

- **Description**: `M/D-M/D start-end` makes one shift across the days
- **Steps**: Open Add; type `<3 days out>-<6 days out> 18-9`; Add
- **Expected Output**:
  - The preview reads "<start date> 6 PM → <end date> 9 AM · 2d 15h · primary", the Ends button no longer says "Same day" and the summary shows "2d 15h"
  - One row shows "6 PM – 9 AM +3" and "<start date> → <end date>"; only the opening "Not on call now" gap shows (none inside the shift)
  - The API stores `date`, `endDate`, `18:00`, `09:00`

#### Test: "picks the end day in the calendar after choosing Ends"

- **Description**: Choosing **Ends** lets the calendar set the last day
- **Steps**: Open Add (Ends reads "Same day"); click **Ends**; click the day 3 days out (going to the next month if needed); Add
- **Expected Output**: The days in between get `.ecd-calendar__day--in-range`, the summary reads "3d 12h" (the 10 AM–10 PM default), and the API stores today → 3 days out, `10:00`–`22:00`

#### Test: "moving the start keeps a multi-day shift's length"

- **Description**: A new start moves the whole shift
- **Steps**: Create a shift 3→5 days out (`18:00`–`09:00`) via API; Edit it; with **Starts** selected click the day after; Save
- **Expected Output**: The API has it 4→6 days out with the same times

#### Test: "a multi-day shift that started days ago is on now, until its end day"

- **Description**: A shift that started 3 days ago and ends in 2 days is running, listed and named in the banner with its end day
- **Steps**: Create it via API (`00:00`–`09:00`); reload; open the On-call view
- **Expected Output**: The banner reads "Primary on call now" and "until <end day> 9 AM" (the app's `formatMoment`); one row with "+5"

---

## Summary

These 23 tests verify that:

1. ✅ The On-call view toggles like every other panel and shows a helpful empty state
2. ✅ The quick-add shorthand creates a **primary** shift by default and a **secondary** one with `s`; times read on the 12-hour clock, a new shift defaults to 10 AM–10 PM, and Start/End take "9:30 pm"-style input
3. ✅ Overnight shifts are one record, marked "+1", ending the next morning
4. ✅ The agenda spells out the off-call gaps ("Not on call from … to …", with the span), opens with "Not on call now" when free, keeps back-to-back cover unbroken, hides the night between shifts on consecutive dates, and has no week paging
5. ✅ The backend's overlap rejection is shown to the user
6. ✅ Shifts can be retyped, copied to another date with the same hours, type and note, and deleted
7. ✅ A running shift is visible from every view
8. ✅ On-call never changes a task
9. ✅ A shift can span days: typed as a range in quick add or picked with Starts / Ends, shown as one row with "+N" and its end day, kept on and named in the banner while it runs

The tests run against the real backend (`USE_TEST_DB=true`).
