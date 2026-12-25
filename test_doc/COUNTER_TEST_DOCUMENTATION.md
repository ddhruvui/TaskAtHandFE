# Counter E2E Test Documentation

## Overview

This document describes the end-to-end (E2E) tests for the **Counter** (Goals → Counter). The counting happens in the user's own program; the app takes up to two typed-in numbers for a day, both optional: the **total that day** and the **10-minute average**. They never mix: only the second goes into the overall average. A day without a count is unknown, not zero.

## Test File Location

`e2e/counter.spec.ts`

## Purpose

These tests verify that the two numbers stay apart, that saving a count ticks the habit and shows beside it in the Journal, and that only whole numbers are accepted. The arithmetic is unit-tested in `src/utils/counts.test.ts`.

---

## Test Categories

### 1. Counter (3 tests)

#### Test: "should keep the day's total out of the ten-minute average"

- **Description**: Two numbers, one of them averaged
- **Steps**: With one stored average of 780, save a total of 2,400 and an average of 790
- **Expected Output**: The average reads "About 785" and the all-time total "22 malas, 24 counts" (2,400); the habit is ticked; the Journal line reads "2,400 total · 790 in 10 min"

#### Test: "should save a total alone and leave the average as it was"

- **Description**: Either number may be left empty
- **Steps**: Save a total of 3000, then 3100 for the same day
- **Expected Output**: "No totals yet." shows first, never a 0; the average stays "About 780"; the second total replaces the first (27 malas, 84 counts, then 28 malas, 76 counts)

#### Test: "should refuse anything but whole numbers"

- **Description**: Typos never reach the average
- **Steps**: Type "about 700" as the average
- **Expected Output**: "Use whole numbers above zero." shows and Save count is disabled

---

### Helper Functions Used

- `createCount(...)` / `getCounts()` / `cleanCounts()` — counts through the API
- `openView(page, view)` — opens any page or tab

## Technology Stack

- **Playwright** for browser automation, against the real backend and database

## Summary

3 tests total.
