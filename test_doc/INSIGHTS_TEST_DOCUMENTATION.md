# Insights E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the Insights functionality in the Task At Hand application. The Insights view shows exact habit/task stats computed from the backend's TaskArchive, plus the latest AI coaching report (summary, habits on track/slipping, task insights, procrastination flags, calls to make, suggestions) with an on-demand "Write a new report" button, and the Journal: today's done tasks grouped by project/header, written up in plain language on request. "Start fresh" on Patterns begins current streaks again from today (`POST /restart`) and deletes nothing. The view has three tabs: Patterns, All time and Coach.

Unlike the other e2e suites, these tests do not exercise the real insights endpoints: the archive is written by the nightly cron and cannot be seeded through the public API. Every `/insights*` request is mocked at the network layer with `page.route`, so each state (empty, rich, error, report/no report) is deterministic. The Fresh start tests mock `POST /restart` the same way.

## Test File Location

`e2e/insights.spec.ts`

## Purpose

These tests verify that users can open the Insights view, see habit and task stats rendered from the archive, read the latest AI report (including the calls-to-make section for reports that have it), generate a fresh report on demand, start fresh only after confirming it, and get sensible empty and error states.

---

## Test Categories

### 1. Insights - Panel (2 tests)

These tests verify the Insights view toggle, its section headings, view precedence, and error handling.

#### Test: "should show the insights sections when toggled"

- **Description**: Checks that toggling the Insights view renders its three sections and marks the toolbar button active
- **Steps**: Mock empty stats and no report; click the Insights toggle button
- **Expected Output**: The "Habits", "Tasks", and "Coach" headings are visible; the toggle button has `aria-pressed="true"` and the active style

#### Test: "should show an error when the stats endpoint fails"

- **Description**: Verifies a failed stats fetch surfaces an inline error message
- **Steps**: Mock `/insights/stats` to return a 500 with error "boom"; open the Insights view
- **Expected Output**: The text "Insights error: boom" is displayed

### 2. Insights - Empty states (2 tests)

These tests verify behavior when the archive has no data yet.

#### Test: "should show empty states when there is no archive data"

- **Description**: Checks each section's empty message with an empty archive and no stored report
- **Steps**: Mock empty stats (eventCount 0) and a 404 for the latest report; open the Insights view
- **Expected Output**: "No habit history yet.", "No task history yet — completed tasks are archived", and "No AI report yet" messages are all visible

#### Test: "should disable Write a new report when there is no archive data"

- **Description**: Nothing to write about yet
- **Steps**: Mock empty stats and no report; open Coach
- **Expected Output**: "Write a new report" is disabled

### 3. Insights - Stats display (5 tests)

These tests verify the exact-stats sections render the mocked archive data.

#### Test: "should render habit cards from stats"

- **Description**: Checks a habit card shows the name, header, completion rate, streaks, and the recent hit/miss dot row
- **Steps**: Mock rich stats containing one habit ("Morning run", 6/8, 75%, streak 2, best 4, one hit + one miss in recentResults); open the Insights view
- **Expected Output**: The card shows "Morning run", "Health", "75%", "6/8 · streak 2 (best 4)", and exactly two dots — one hit, one miss

#### Test: "should render task stats"

- **Description**: One-time work over the window
- **Steps**: Mock rich stats; open All time
- **Expected Output**: 5 tasks completed, 3 on or before the planned date, average slip of 1.5 days

#### Test: "should show every month and let a task that keeps moving be decided"

- **Description**: Month totals never disappear, and a task moved often gets a decision instead of another date
- **Steps**: Mock `GET /insights/alltime`; open All time; click "Decide about File taxes"
- **Expected Output**: December reads "6 of 8" on time; the task reads "Moved 3 times, mostly “No time”"; the dialog's choice is applied to the task

#### Test: "should offer a smaller version of the hardest weekday and show it on Today"

- **Description**: One small change, from the user's own misses
- **Steps**: Mock a habit missed three times on this weekday; type "10 minutes" and accept
- **Expected Output**: The offer goes away, "Smaller days" lists it, and Today shows it on the habit's row

#### Test: "should credit on-time work and drop the slip line when nothing ran late"

- **Description**: Verifies that finishing on or before the planned date reads as a win — with no late tasks, the panel reports the on-time count and shows no slip figure at all
- **Steps**: Mock stats where all 4 completed one-time tasks are on time (`onTimeCount: 4`, `lateCount: 0`, `avgSlippageDays: 0`); open the Insights view
- **Expected Output**: The task stats show "4 on or before the planned date" and do **not** contain "average slip"

### 4. Insights - Coach report (4 tests)

These tests verify the AI report rendering, including the calls-to-make section and on-demand generation.

#### Test: "should render the latest AI report"

- **Description**: Checks the stored report renders its summary and each non-empty section as a titled list
- **Steps**: Mock rich stats and a stored report with all sections populated; open the Insights view
- **Expected Output**: The summary text and the "On track", "Slipping", "Procrastination flags", and "Suggestions" headings are visible, with their items (e.g. "Block a weekend morning for taxes")

#### Test: "should render call reminders when the report includes them"

- **Description**: Verifies reports generated after the Calls feature show the "Calls to make" section with its reminder lines
- **Steps**: Mock a stored report whose `callReminders` contains two reminders (Grandma not yet called this period; Uncle Raj missed two months running); open the Insights view
- **Expected Output**: The "Calls to make" heading and both reminder lines are visible

#### Test: "should hide the calls section for reports without callReminders"

- **Description**: Verifies backward compatibility — reports stored before the Calls feature have no `callReminders` field and must render without a calls section
- **Steps**: Mock a stored report without a `callReminders` field; open the Insights view
- **Expected Output**: The report renders normally (summary visible) and the "Calls to make" heading is not present

#### Test: "should generate a fresh report on demand"

- **Description**: Verifies the "Write a new report" flow replaces the empty state with the generated report
- **Steps**: Mock rich stats, no stored report, and a successful `/insights/generate` response; open the Insights view; click "Write a new report"
- **Expected Output**: "No AI report yet" is shown before the click and disappears after; the generated report's summary is visible

### 5. Insights - Fresh start (3 tests)

`POST /restart` is mocked: these tests share one backend, and a real fresh start would change what later streak tests see. That the server deletes nothing is checked by TaskAtHandBE's `restart.test.js` and `progress.test.js`.

#### Test: "should say what stays, and do nothing on cancel"

- **Description**: Nobody has to guess what a fresh start does
- **Steps**: Click "Start fresh", then Cancel
- **Expected Output**: The dialog asks "Start fresh from today?" and names beads, best streaks and counts as kept; nothing was sent

#### Test: "should show an error and keep the stats when it fails"

- **Description**: A failure changes nothing on screen
- **Steps**: Mock a failing `/restart`; confirm
- **Expected Output**: "Insights error: Failed to restart" shows and the habit card is still there; the body was `{ confirm: true }`

#### Test: "should show the day on Today and leave every count alone"

- **Description**: Today learns about it at once, and saved counts survive
- **Steps**: Save a ten-minute average and a total; confirm a fresh start; open Today
- **Expected Output**: "Restarted from" and "Day 1" show; both counts are still stored

### 6. Insights - Journal (10 tests)

These tests verify the Journal section: today's done tasks grouped by project/header, and the plain-language summary that writes itself when the day has done tasks and no summary (or an out-of-date one). `/insights/journal` is mocked: GET returns an empty day by default, and each test answers the POST itself.

#### Test: "should show the empty state when nothing was done today"

- **Description**: With no done tasks today, the Journal says so, offers no Summarize or Copy button and asks for no summary
- **Steps**: Mock an empty day; open the Insights view
- **Expected Output**: The "Journal" heading and "Nothing ticked off yet today" are visible; no "Summarize" or "Copy" button; no POST was sent

#### Test: "should ask the server for the browser's local day and time zone"

- **Description**: The GET carries the browser's local `date` and its IANA `tz`
- **Steps**: Wait for the `/insights/journal` request while opening the Insights view
- **Expected Output**: `date` is YYYY-MM-DD and `tz` is set

#### Test: "should list today's done tasks under project headings while the summary is written"

- **Description**: While the automatic summary is being written, the task names show under each group's underlined heading
- **Steps**: Mock a day with three tasks under "Task At Hand" and "I-140" and a POST that never answers; open the Insights view
- **Expected Output**: Count pill "3", headings "Task At Hand" and "I-140" in order, "Email BAL" visible, the "Writing today's summary" status shown and the button disabled as "Summarizing…"

#### Test: "should write the summary on its own and show it"

- **Description**: A day with done tasks and no summary asks for one at once and replaces the task names with its lines
- **Steps**: Mock the day and a 201 POST with a summary; open the Insights view
- **Expected Output**: The summary line is visible, the raw task name is gone, the button reads "Refresh", and exactly one POST carried `date` and `tz`

#### Test: "should show a stored summary without writing a new one"

- **Description**: An up-to-date stored summary is shown as is
- **Steps**: Mock a summarized, non-stale day; open the Insights view
- **Expected Output**: The summary line is visible and no POST was sent

#### Test: "should rewrite a summary that is out of date"

- **Description**: A stale summary (tasks ticked since) is rewritten on its own
- **Steps**: Mock a summarized day with `stale: true` and a 201 POST; open the Insights view
- **Expected Output**: One POST was sent and the "ticked off more" note is gone

#### Test: "should rewrite on Refresh"

- **Description**: Refresh asks for a fresh summary
- **Steps**: Mock a summarized, non-stale day; open the Insights view; click "Refresh"
- **Expected Output**: One POST was sent

#### Test: "should copy the shown journal as plain text"

- **Description**: Copy puts the groups on the clipboard as they read on screen
- **Steps**: Grant clipboard access; mock a summarized, non-stale day; open the Insights view; click "Copy"
- **Expected Output**: The button reads "Copied", then "Copy" again; the clipboard holds each "Name:" line followed by its "- " lines, with a blank line between groups

#### Test: "should say so when the journal can't be copied"

- **Description**: A refused clipboard is reported on the button
- **Steps**: Mock a summarized day; open the Insights view; make `clipboard.writeText` reject; click "Copy"
- **Expected Output**: The button reads "Couldn't copy"

#### Test: "should show why the summary failed and keep the task list"

- **Description**: A failed automatic summary shows the server's reason and leaves the list and a way to retry
- **Steps**: Mock the day and a 503 POST; open the Insights view
- **Expected Output**: "Journal error: The AI model is busy right now." is visible, "Email BAL" still shows, "not summarized yet" is shown and "Summarize" is enabled

---

## Summary

| Category                 | Tests  |
| ------------------------ | ------ |
| Insights - Panel         | 2      |
| Insights - Empty states  | 2      |
| Insights - Stats display | 5      |
| Insights - Coach report  | 4      |
| Insights - Fresh start   | 3      |
| Insights - Journal       | 10     |
| **Total**                | **26** |
