# Frontend Test Reference

This file tracks frontend unit test scenarios for the API wrappers and shared
utilities (`headers`, `tasks`, `events`, `goals`, `affirmations`, `calls`,
`insights`, ECD helpers, project→todo header order sync, drag-to-reorder
arithmetic), plus the two UI
building blocks with logic of their own: the colour-theme hook and the shared
`Modal` dialog.
End-to-end tests are documented in the `*_TEST_DOCUMENTATION.md` files.

---

## Unit Tests (Vitest)

### `src/api/client.test.ts`

Validates the shared HTTP client behavior (`apiFetch`):

| Test | What it checks |
| --- | --- |
| sends request with JSON defaults and returns parsed data | Calls fetch with base URL + path and default JSON headers |
| merges caller-provided headers | Caller headers (e.g. Authorization) are merged with defaults |
| throws server error message when payload contains error field | `{ error: "..." }` from API is surfaced as thrown Error message |
| throws fallback status error when payload has no error field | Non-2xx without error payload throws `API error <status>: <statusText>` |

### `src/api/headers.test.ts`

Validates frontend wrapper methods for the Headers collection:

| Test | What it checks |
| --- | --- |
| getAll calls GET `/headers` | Wrapper maps to the correct endpoint |
| create calls POST `/headers` with body | Body is serialized and sent correctly |
| update calls PUT `/headers/:id` with partial body | Header update payload is passed as expected |
| remove calls DELETE `/headers/:id` | Delete request maps to correct endpoint and method |

### `src/api/tasks.test.ts`

Validates frontend wrapper methods for the Tasks collection:

| Test | What it checks |
| --- | --- |
| getAll calls GET `/tasks?headerId=:id` | Query-string mapping is correct |
| create calls POST `/tasks` with body | Task create payload is serialized and sent correctly |
| suggest calls POST `/tasks/suggest` with the description | The AI wording request is mapped correctly |
| update calls PUT `/tasks/:id` with partial body | Task update payload is passed as expected |
| update adds the local journalDate when marking a task done | `done: true` gains `journalDate` (local day, pinned clock at 23:30) so the backend captures it on the right journal page |
| update leaves done: false and an explicit journalDate alone | No date added to un-ticks; a caller's own `journalDate` is kept |
| remove calls DELETE `/tasks/:id` without a body | Delete request maps to correct endpoint/method with no body |
| makeUp calls POST `/tasks/:id/makeup` with no body | The habit make-up wrapper hits the right endpoint and returns the stored event (`restores`) |

### `src/api/events.test.ts`

Validates frontend wrapper methods for the Events collection (4 tests):

| Test | What it checks |
| --- | --- |
| getAll calls GET `/events` | Wrapper maps to the correct endpoint and returns the event list |
| create calls POST `/events` with body | `{ name, tasks }` payload is serialized and sent correctly |
| update calls PUT `/events/:id` with partial body | Event update payload is passed as expected |
| remove calls DELETE `/events/:id` | Delete request maps to correct endpoint and method |

### `src/api/lifeevents.test.ts`

Validates frontend wrapper methods for the LifeEvents collection (5 tests):

| Test | What it checks |
| --- | --- |
| getAll calls GET `/lifeevents` and returns the life event list | Wrapper maps to the correct endpoint and returns the life event list |
| create calls POST `/lifeevents` with body | `{ name, date }` payload is serialized and sent correctly |
| update calls PUT `/lifeevents/:id` with body | `{ done, todoTaskId }` sync payload is passed as expected |
| update can move a life event by priority | `{ priority }` reorder payload is passed as expected |
| remove calls DELETE `/lifeevents/:id` | Delete request maps to correct endpoint and method |

### `src/api/goals.test.ts`

Validates frontend wrapper methods for the Goals collection (5 tests):

| Test | What it checks |
| --- | --- |
| getAll calls GET `/goals` | Wrapper maps to the correct endpoint and returns the goal list |
| create calls POST `/goals` with body | `{ name, steps }` payload is serialized and sent correctly |
| update calls PUT `/goals/:id` with partial body | Steps-only update payload is passed as expected |
| update sends priority on its own when reordering a goal | A `{ priority }`-only body is serialized and sent, as the goal move arrows do |
| remove calls DELETE `/goals/:id` | Delete request maps to correct endpoint and method |

### `src/api/projects.test.ts`

Validates frontend wrapper methods for the Projects collection (6 tests):

| Test | What it checks |
| --- | --- |
| getAll calls GET `/projects` and returns the project list | Wrapper maps to the correct endpoint and returns the project list |
| create calls POST `/projects` with body | `{ name, tasks }` payload is serialized and sent correctly |
| create serializes task notes in the body | A task's `notes` field is included in the serialized create payload |
| update calls PUT `/projects/:id` with partial body | Tasks-only wholesale update payload is passed as expected |
| update calls PUT `/projects/:id` with a priority move | `{ priority }` reorder payload is passed as expected |
| remove calls DELETE `/projects/:id` | Delete request maps to correct endpoint and method |

### `src/api/affirmations.test.ts`

Validates frontend wrapper methods for the Affirmations collection (4 tests):

| Test | What it checks |
| --- | --- |
| getAll calls GET `/affirmations` | Wrapper maps to the correct endpoint and returns the affirmation list |
| create calls POST `/affirmations` with body | `{ name }` payload is serialized and sent correctly |
| update calls PUT `/affirmations/:id` with body | `{ name }` update payload is passed as expected |
| remove calls DELETE `/affirmations/:id` | Delete request maps to correct endpoint and method |

### `src/api/journal.test.ts`

Validates frontend wrapper methods for the Journal (7 tests):

| Test | What it checks |
| --- | --- |
| getRange calls GET `/journal` with from/to | Bounds become `?from=…&to=…` and the page list is returned |
| getRange without bounds calls GET `/journal` | No query string when no bounds are given |
| get calls GET `/journal/:date` | Maps to the date route and returns the page |
| save calls PUT `/journal/:date` with the body | Body is serialized with `method: "PUT"` |
| save passes keepalive when asked | `{ keepalive: true }` is forwarded so a save sent on page close completes |
| has no sort endpoint (the done-task tray is gone) | `journalApi` no longer exports `sort` — done tasks need no sorting |
| remove calls DELETE `/journal/:date` | Delete request maps to the date route |

### `src/api/calls.test.ts`

Validates frontend wrapper methods for the Calls collection (6 tests):

| Test | What it checks |
| --- | --- |
| getAll calls GET `/calls` and returns the call list | Wrapper maps to the correct endpoint and returns the call list |
| create calls POST `/calls` with body | `{ name, frequency }` payload is serialized and sent correctly |
| update calls PUT `/calls/:id` with partial body | Name + frequency update payload is passed as expected |
| update calls PUT `/calls/:id` with a done-only body | `{ done }` toggle payload is passed as expected |
| update sends priority on its own when reordering a call | A `{ priority }`-only body is sent, as a grip drag in the Calls view does |
| remove calls DELETE `/calls/:id` | Delete request maps to correct endpoint and method |

### `src/api/vacations.test.ts`

Validates frontend wrapper methods for the Vacations collection (7 tests):

| Test | What it checks |
| --- | --- |
| getAll calls GET `/vacations` and returns the list | Wrapper maps to the correct endpoint |
| getStatus calls GET `/vacations/status` | The banner payload — `onVacation` and the active trip's day counts |
| getTasks calls GET `/vacations/:id/tasks` | The re-date list endpoint |
| create POSTs both dates and the note | `{ startDate, endDate, note }` is serialized; both dates are mandatory |
| update PUTs only the fields it was given | A partial edit (the came-home-early case) sends only what changed |
| remove DELETEs and returns the deleted id | Delete request maps to correct endpoint and method |
| propagates the backend's overlap rejection | An overlapping range rejects rather than resolving — overlaps would double-count a day |

### `src/api/oncall.test.ts`

Validates frontend wrapper methods for on-call shifts (5 tests):

| Test | What it checks |
| --- | --- |
| getAll calls GET `/oncall` and returns the list | Wrapper maps to the correct endpoint |
| create POSTs the shift body | `{ date, start, end }` is serialized; type left to the server default |
| update PUTs a partial body to `/oncall/:id` | Only the fields given are sent |
| remove DELETEs `/oncall/:id` | Delete request maps to correct endpoint and method |
| propagates API errors | An overlap rejection rejects rather than resolving |

### `src/api/restart.test.ts`

Validates frontend wrapper methods for the restart endpoints (3 tests):

| Test | What it checks |
| --- | --- |
| getLatest calls GET `/restart` and returns the restart | Wrapper maps to the correct endpoint |
| getLatest passes through null when there has never been a restart | `null` is a normal answer, not an error |
| restart POSTs `/restart` with confirm: true | The server's irreversibility guard is always satisfied by the wrapper |

### `src/api/board.test.ts`

Counts, Dream Board and reminders (4 tests):

| Test | What it checks |
| --- | --- |
| call their endpoints | Counts, dreams, reminders and all-time totals map to the right routes |
| sends the file straight to ImageKit, then puts it on the board | Signature, upload to ImageKit, then `POST /photos` |
| puts nothing on the board when ImageKit refuses | No half-added picture |
| asks for the size it shows | The ImageKit resize address |

### `src/api/insights.test.ts`

Validates frontend wrapper methods for the Insights endpoints (7 tests):

| Test | What it checks |
| --- | --- |
| getStats calls GET `/insights/stats?days=28` by default | Default period is applied |
| getStats passes an explicit days parameter | Query-string mapping is correct |
| getLatest calls GET `/insights/latest` | Wrapper maps to the correct endpoint |
| generate posts `{ days }` when given | POST body includes the period |
| generate posts `{}` when days is omitted | POST body defaults to empty object |
| getJournal calls GET `/insights/journal` with the day and time zone | `date` and URL-encoded `tz` in the query |
| generateJournal calls POST `/insights/journal` with the day and time zone | POST body is `{ date, tz }` |

### `src/utils/ecd.test.ts`

Validates the ECD utility functions with a fixed fake system time (40 tests):

| Function | Coverage |
| --- | --- |
| `todayDateKey` | local YYYY-MM-DD key; stays on the local calendar day late at night (no UTC rollover) |
| `isTaskDueToday` | null ECD, date match/mismatch, day_of_week in/out, day_of_month in/out, day_of_year match/mismatch |
| `getEcdDateKey` | date pass-through, D/M/YYYY → YYYY-MM-DD zero-padding, weekly/monthly due-today vs null, null ECD |
| `addDaysToDateKey` | shifts a YYYY-MM-DD key by N days: same month, zero offset, month/year rollover, negative offset into a leap day |
| `formatDateKey` | YYYY-MM-DD → "Fri, Jun 26, 2026" heading format |
| `isValidYearDate` | valid D/M/YYYY, rejected formats, format-only (no range check) |
| `buildEcdFromInputs` | all five modes incl. validation errors (bad date format, empty weekdays, out-of-range month days, bad yearly format) and trimming |

### `src/utils/oncall.test.ts`

Validates on-call shift maths (one-day, overnight and multi-day shifts), the quick-add parser and the on-call agenda (shifts with the "Not on call" gaps between them) against a fixed "now" (Mon Nov 9 2026, 17:48 local) (32 tests):

| Function | Coverage |
| --- | --- |
| `shiftMinutes` / `isOvernight` / `shiftEnd` | same-day, overnight, `24:00` and empty shifts; an overnight end lands on the next local day |
| `isActive` / `isEnded` / `minutesLeft` | a running shift and its time left; an ended shift; yesterday's overnight shift survives until 06:00 |
| `shiftMinutes` / `extraDays` / `shiftEndDate` with an `endDate` | Fri 18:00 → Mon 09:00 runs 2d 15h and ends 3 days later; a same-day `endDate` never wraps; a shift stored without one keeps the overnight rule (end day across New Year; `24:00` stays on its day) |
| `rangeEndOf` / `endDateFor` | the form's date range for a shift (an overnight shift reads as one day; a 24h shift as two) and the `endDate` a picked range stores |
| `copyRange` / `daysBetween` | a copy starts the day after the copied range and keeps its length in days |
| `untilLabel` | the banner's end: `10 PM`, `midnight`, `Tomorrow 6 AM`, `Thu 11/12 9 AM` for a multi-day shift |
| multi-day `isActive` / `minutesLeft` | a shift that started days ago is on now, with its time left |
| `upcomingShifts` / `activeShift` | ended shifts dropped, start order; primary wins when two run at once |
| `formatDuration` | `13h`, `8h 30m`, `45m` |
| `parseQuickAdd` | `11/16 9-22` → primary; minutes, overnight, `24` end; `s`/`sec`/`secondary` suffix; year roll-over (yesterday kept); a range `12/18-12/21 18-9` (also across New Year); malformed/impossible/equal-time input → null |
| `formatTime` / `parseTimeInput` | the 12-hour clock: `10 PM`, `9:30 AM`, `12 PM`, midnight `12 AM`; typed `10 PM` / `9:30am` / `10p` / `10 p.m.` / `22:00` read back to `HH:mm` (`24:00` only as an end); `13 pm`, `0 am`, `noon` refused; quick add takes `10am-10pm` |
| `formatSpan` / `formatMoment` | spans of a day or more as `7d 11h` / `1d`; moments as `Today 10 PM`, `Tomorrow 9 AM`, `Tue 11/24 9 AM`, `/YY` outside the current year |
| `onCallAgenda` | empty with nothing upcoming; a "now" gap when not on call, then the gap between shifts (Mon 11/16 22:00 → Tue 11/24 09:00 = 7d 11h) and `freeAfter`; no "now" gap while a shift runs (a whole day off still shows its gap); no gap for the night between shifts on consecutive dates (a `24:00` end counts as its own day); gaps inside one day still show; back-to-back and overlapping shifts are one stretch of cover; a gap is measured from the end of the longest cover, not the last shift |

### `src/utils/journal.test.ts`

Journal page dates, the sections, the save body and line nesting (19 tests):

| Test | What it checks |
| --- | --- |
| journalDateKey uses the local calendar day | Late-evening and just-after-midnight times give the local `YYYY-MM-DD` |
| dateFromKey builds local midnight (no timezone shift) | Parsed manually, never `new Date("YYYY-MM-DD")` |
| shiftDay crosses month and year boundaries | Dec 31 → Jan 1, Mar 1 → Feb 28/29 |
| dayOfYear | 1 on Jan 1, 338 on 2026-12-04, 366 on a leap year's last day |
| isoWeek | ISO weeks, including 2027-01-01 belonging to week 53 |
| monthBounds | First and last day of the month |
| pageStamp | "Today", "Yesterday", and no stamp for any other day (future included) |
| Habits then Achieved Today (no short/long task sections) | `JOURNAL_SECTIONS` is exactly `habits` "Habits", `achieved` "Achieved Today", with the "Something you got done" placeholder and "Add an achievement" label |
| drops blank lines and blank notes | `pageBody` filters whitespace-only and marker-only lines from `habits` and `achieved` |
| isPageEmpty | Blank lines count as empty; a real line or note does not |
| splitIndent reads leading tabs as the level, capped at MAX_INDENT | `"\tWeb"` is level 1; four tabs read as level 2; markers in the text untouched |
| joinIndent writes the level back as tabs | Level 2 → two tabs; out-of-range levels clamped to 0–2 |
| lineMarkers: – at the top, 1. 2. under it, a. b. one deeper, restarting per parent | `[0,1,2,2,1,0,1,2]` → `– 1. a. b. 2. – 1. a.` |
| lineMarkers letters past z run on as aa, ab | The 27th level-2 line is "aa." |
| shiftIndent stays within 0..MAX_INDENT and one below the line above | The first line never moves in; never deeper than the line above + 1 or 2; out stops at 0 |
| pageBody drops a nested line with no text | A tabs-only line is blank and not saved |
| sends only the parts that changed, with the list as last seen | `pageChanges`: a changed list goes with its `base`; unchanged parts are left out |
| space the server trims is not a change, a nesting level is | Trailing spaces → `null` and `samePage`; a moved line is a change |
| lines on screen keep their identity when the stored list is taken over | `adoptLines`: kept lines and blank ones stay the same objects, new ones slot in, never zero lines |

### `src/utils/journalMarkup.test.ts`

The `**bold**` / `__underline__` / `~~strike~~` text format shared with Shleeji (32 tests):

| Test | What it checks |
| --- | --- |
| plain text is one unstyled run | No markers → one plain run |
| reads bold, underline and strike markers | Each marker pair styles its text |
| markers toggle, so styles can overlap in any order | `**a__b**c__` → bold, bold+underline, underline |
| an unclosed marker runs to the end | Missing closer styles the rest |
| backslash escapes a marker character and itself | `\*` and `\\` are literal |
| single marker characters are literal | `snake_case`, `2*3`, `~5` are untouched |
| round-trips %s | parse → serialize returns the same text (7 cases) |
| escapes marker characters that would be misread | A `*` touching a bold run is escaped and parses back |
| closes open styles at the end | Innermost style closes first |
| whitespace and bare markers are blank | `isBlankMarkup` |
| escapes HTML so stored text cannot inject markup | `markupToHtml` escapes `<`, `>`, `&`, `"` |
| wraps styled runs in b/u/s | Nested `<b><u><s>` |
| multiline renders one block per line, <br> for empty ones | Notes HTML uses `<div>` lines |
| reads the tags browsers produce for B/U/S | `b`/`strong`, `u`, `strike`/`del` |
| reads styled spans, including un-bolding inside bold | `font-weight: normal` and `text-decoration-line` spans |
| keeps only the text of other elements | Links, italics etc. contribute text only |
| single-line mode turns breaks into spaces | Lines never store a newline |
| multiline reads %s | The `<div>`/`<br>` shapes browsers create for line breaks (7 cases) |
| round-trips through multiline HTML | markup → HTML → markup |
| turns non-breaking spaces into spaces | `&nbsp;` → space |

### `src/utils/today.test.ts`

Validates `todayTasks` and `doneTodayTasks`, which pick the Today view's open and done tasks, against a fixed "now" (Wed Jun 17 2026, noon local) (8 tests):

| Test | What it checks |
| --- | --- |
| keeps open tasks dated today or earlier | Dated today, earlier this month and last year are all listed |
| drops future, undated and done tasks | Tomorrow, no ECD, and done tasks (today or overdue) are left off |
| includes recurring tasks only when their pattern hits today | Weekly/monthly/yearly due today are in; the same patterns on another day are out |
| keeps header order then task order, without re-sorting by date | Output follows the input headers and tasks, not the dates |
| lists what was due and ticked today, oldest tick first | Dated today, overdue and recurring tasks, sorted by `doneAt` |
| counts work finished early or without a date, but no other day's | Finished today counts today, whenever it was due |
| reads a missing doneAt as not done today | `doneDateKey` → `null` |
| offers what is due tomorrow, each name once, up to the limit | `firstTaskChoices` for the Journal's evening part |

### `src/utils/progress.test.ts`

Validates what Today's week strip, streaks and beads are built from, against Thu Dec 24 2026 (15 tests):

| Test | What it checks |
| --- | --- |
| finds the next target, then every further 108 | `nextMilestone` over 3, 7, 14, 21, 30, 66, 108, then multiples of 108 |
| knows a milestone from an ordinary day | `isMilestone` |
| words the distance to the next target | "3 days to 7", "1 day to 7", "7-day milestone reached", a start line at 0 |
| adds today's tick, which the archive has not scored yet | `liveStreak` is one ahead once ticked |
| does not count today twice once the archive holds it | No extra day after a manual cron run |
| brings the streak back and marks the missed day as made up | `withMakeUp` |
| leaves a habit with nothing to cover alone | Same object back |
| scores past days from the archive, today live and the rest as future | `habitWeek` states and labels, Monday first |
| counts a made-up day as kept | The day shows full |
| leaves out a vacation day unless it was done anyway | A paused day is not a miss |
| puts Sunday at the end of its week | Weeks run Monday to Sunday |
| is hidden without streaks or habits | `null` |
| keeps ticked rows where they were, and drops them once settled | `withSettling` |
| shows a row once while the tick has not reached the task list | No duplicate row |
| adds today's tick to every day ever kept, once | `liveBeads` for the 108-bead mala |

### `src/utils/reorder.test.ts`

Validates the drag-to-reorder arithmetic behind every grip (`hooks/useDragReorder`), with rows of mixed height (27 tests):

| Test | What it checks |
| --- | --- |
| keeps an undone task among the undone ones | `moveBounds` for an undone row is `[0, undoneCount - 1]` |
| keeps a done task among the done ones | `moveBounds` for a done row is `[undoneCount, n - 1]` |
| spans the whole list when nothing is done | All-undone list: the whole range |
| spans the whole list when everything is done | All-done list: the whole range |
| keeps a row inside its run of equal keys (Today: tasks by header) | `moveBounds` with header keys stays inside the row's own header run |
| has no barrier when every row shares a key (headers, events) | One key everywhere → the whole list |
| handles three groups (project tasks: dated, undated, done) | A lone undated task can't move; dated and done tasks clamp to their own runs |
| stops an undone task above the first done one | `clampMove` caps a downward move at the last undone index |
| stops a done task below the last undone one | `clampMove` floors an upward move at the first done index |
| leaves a move inside the group alone | `clampMove` returns an in-group target unchanged |
| stays put until the leading edge reaches a neighbour's midpoint | Dragging down swaps once the bottom edge reaches the next row's midpoint, not before |
| uses the top edge going up | Dragging up swaps once the top edge reaches the previous row's midpoint |
| lands on the end row when the drag is clamped there | At the clamp (rows of different heights) the drop still reaches the end row, both ways |
| moves down past several rows | One drag can pass several rows |
| moves up past several rows | Same, upwards |
| never drops an undone task among the done ones | A long downward drag stops above the done tasks |
| never drops a done task among the undone ones | A long upward drag stops below the undone tasks |
| moves down by the heights of the rows passed | `travel` adds up the heights of the rows passed |
| moves up to the top of the row it replaces | `travel` upwards is the offset to that row's top |
| is zero when the row stays | `travel(i, i)` is 0 |
| slides the passed rows up when dragging down | `rowShift` moves the rows passed by one dragged-row height, upward |
| slides the passed rows down when dragging up | `rowShift` moves them downward when dragging up |
| is the dragged row's height when rows touch | `rowPitch` for task rows is the row's own height |
| adds the gap between spaced rows (header cards) | `rowPitch` adds the gap between header cards, so passed cards slide a full step |
| is the height alone for a single row | `rowPitch` with one row has no gap to add |
| is the priority of the task now at the drop index | `targetPriority` sends that task's priority |
| follows the list's own priorities, not its indexes | Works when priorities don't start at 0 |

### `src/utils/sunrise.test.ts`

The sky on every page: beads, sun, words and moments (9 tests):

| Test | What it checks |
| --- | --- |
| waits at dawn, then sits on the last bead lit | `sunPoint` |
| climbs with every bead and stays inside the sky | `beadPoint` for any number of tasks |
| warms the sky up to a full day | `skyWarmth` |
| says what is left, never what was missed | `skyLine` |
| counts habits and other work together | The day's tally in words |
| takes an irregular plural | `plural` |
| come at milestones only, and name the next one | Habit moments |
| celebrates a finished project, early or not | Project moments |
| fills 108 beads, then starts the next round | `malaOf` |

### `src/utils/counts.test.ts`

The Counter's two numbers (10 tests):

| Test | What it checks |
| --- | --- |
| never sees a day's total, however long it took | `minutes: null` counts stay out |
| is unknown, not zero, without counts | `null` summary |
| reads as a sentence and fits on its plot | The spread's wording and positions |
| is a Dhun habit, or one counted before | Which habits offer a count |
| takes whole numbers above zero, with or without commas | "2,400" → 2400; "about 700" → refused |
| is full malas and the count left over, without a zero part | 7,400 → "68 malas, 56 counts" |
| names both numbers, so they can't be mixed up | "2,400 total · 790 in 10 min" |
| replaces its own earlier text and keeps what the user wrote | The Journal line is only added to |
| adds up everything saved that day, and only that day | 2,400 + 600 + 100 → 3,100 |
| corrects the Journal line when one is deleted, and only a line it wrote | "808, 786" typed by hand stays |

### `src/utils/planner.test.ts`

Dates in words, calendars, what is coming and what does not fit (11 tests):

| Test | What it checks |
| --- | --- |
| reads them without shifting a day | Keys are parsed by hand |
| finds the next one, today included, into next year | Next yearly date |
| sorts soonest first whatever the stored order | People's order |
| splits the month for twice-a-month calls | The 15th, then the month's end |
| starts weeks on Monday and crosses years | The month grid |
| knows which days are a trip or on call | Calendar marks |
| spreads a pile one step a day, never into the past | Spread them out |
| finishes before a trip the pile falls in, without blame | Work ends before the trip |
| leaves small groups and ordinary headers alone | No alert for a few tasks |
| offers the day before a shift for work due on it | On-call warning |
| gathers what is coming, each with its page | Today's "Coming up" |

### `src/utils/patterns.test.ts`

What Insights points out (5 tests):

| Test | What it checks |
| --- | --- |
| adds up misses, Monday first | Misses per weekday |
| picks the habit's hardest weekday, once it is a pattern | Two misses or more |
| skips paused habits and days that already have a smaller version | No repeated offer |
| are set, shown on their weekday, listed and undone | Smaller days |
| names its goal and what it follows | The line under a habit on Today |

### `src/utils/restart.test.ts`

Validates the Today view's "Restarted from …" line helpers (7 tests):

| Test | What it checks |
| --- | --- |
| formats a key as 'Mon D, YYYY' without zero-padding | `2026-12-11` → `Dec 11, 2026`; `2027-01-05` → `Jan 5, 2027` (parsed by hand, no timezone shift) |
| is day 1 on the restart day itself | Day count is 1-based |
| counts across month and year boundaries | Nov 30 → Dec 2 is day 3; Dec 31 → Jan 1 is day 2 |
| never drops below 1 for a restart dated after today | A server day ahead of the browser still reads as day 1 |
| walks the list in order and wraps | Day N gets message N, wrapping past the end |
| is null when there has never been a restart | No restart → no line |
| carries the date label, day number and that day's message | The full banner payload |

### `src/utils/daySummary.test.ts`

Validates the Insights Journal's groups and their copied text (4 tests):

| Test | What it checks |
| --- | --- |
| uses the stored write-up when there is one | Summary groups win over task names |
| falls back to the task names | No summary yet → names under their headings |
| is empty before the day has loaded | `null` → `[]` |
| lays the groups out as headings with dashed lines | "Name:" then "- " lines, a blank line between groups |

### `src/utils/goalSync.test.ts`

Validates the habit-streak lookup the todo card and Goals view share (mocks `insightsApi.getStats`):

| Test | What it checks |
| --- | --- |
| carries the open make-up with the streak | `fetchOneStepStreaks` keeps `makeUp: { dueDate, restores }` and the recent `results`; `streakFor` matches the name case- and space-insensitively |
| reads a missing makeUp (older backend) as nothing open | No `makeUp` field → `null`, so no make-up button |
| skips habits outside the One Step At A Time header | Only that header's habits are in the map |
| returns null on failure so the badge simply hides | A failed stats fetch is swallowed |
| names the weekday of a YYYY-MM-DD date without a timezone shift | `makeUpDayLabel("2026-11-30") === "Mon"` (component-wise parse) |
| says yesterday for the day before now | `makeUpDayPhrase("2026-12-16", Dec 17)` → `"yesterday"` — the tick dialog's and Today tag's wording |
| names the weekday for any other day | `makeUpDayPhrase("2026-12-14", Dec 17)` → `"Mon"` |
| crosses a month boundary | `makeUpDayPhrase("2026-11-30", Dec 1)` → `"yesterday"` |

### `src/utils/projectSync.test.ts`

Validates the project↔todo task-level sync helpers (mocks `projectsApi.getAll` / `projectsApi.update` and asserts the task list each helper writes back). Header **ordering** is no longer tested here — the backend owns it (see `TaskAtHandBE/tests/projects.test.js`):

| Test | What it checks |
| --- | --- |
| mirrors the new done state onto every task linked to the todo task | `syncProjectTasksForTodoDone` flips `done` on tasks matching `todoTaskId`, leaving others alone |
| does not write when no linked task changes state | No `update` call when the project already agrees |
| mirrors a renamed date task onto the project | `syncProjectTasksForTodoEdit` copies name and `date`-type ECD value |
| mirrors edited notes onto the project | `syncProjectTasksForTodoEdit` copies the todo task's notes |
| treats the todo's default placeholder note as empty | `Step towards "<project>"` mirrors back as `""` — no write when the project task has no notes |
| clears the project date for a recurring ECD but keeps the link | Recurring ECD → `date: null`, `todoTaskId` retained |
| clears the project date when the ECD is removed entirely | `ecd: null` → `date: null`, link retained |
| re-arranges linked tasks into the todo's order, leaving unlinked slots alone | `syncProjectTaskOrderForTodo` reorders only linked tasks, in place |
| is a no-op for a single-task order | Early return — no API calls |
| does not write when a project has fewer than two linked tasks | Projects with <2 linked tasks are skipped |
| drops the link and the date for an undone task | `unlinkProjectTasksForTodoTasks` clears `todoTaskId` and `date` |
| keeps the date on a done task for the record | Done tasks keep `date` when unlinked |
| is a no-op for an empty id list | Early return — no API calls |

### `src/utils/lifeEventSync.test.ts`

Validates the life event↔todo sync helpers (mocks `lifeEventsApi.getAll` / `lifeEventsApi.update` and asserts the per-event updates each helper writes back). The event's annual date is deliberately never synced from the todo task's ECD:

| Test | What it checks |
| --- | --- |
| mirrors the new done state onto every event linked to the todo task | `syncLifeEventsForTodoDone` flips `done` on events matching `todoTaskId` |
| does not write when the linked event already has that state | No `update` call when the event already agrees |
| does not touch unlinked events | Events with `todoTaskId: null` are never written |
| mirrors a rename onto the linked event | `syncLifeEventsForTodoEdit` copies the todo task's new name |
| does not write when the name is unchanged | No `update` call for a same-name edit |
| clears the link on every event backed by a deleted todo task | `unlinkLifeEventsForTodoTasks` sets `todoTaskId: null` |
| keeps the done state as-is when unlinking | Deleting the task isn't completing it — `done` untouched |
| skips the fetch entirely for an empty id list | Early return — no API calls |

### `src/utils/dragSelect.test.ts`

Validates the press-and-drag selection arithmetic behind the Events task list:

| Test | What it checks |
| --- | --- |
| ticks every row from the anchor down to the pointer | `paintRange` sets the inclusive range |
| works upward too | Range is the same when dragging up |
| unticks the range when the drag started on a ticked row | `checked: false` clears the range |
| restores rows outside the range from the base when dragging back | Rows left behind return to their pre-drag state |
| never mutates the base | Returns a new set |
| selects every row when some are missing | `toggleAll` → all indices |
| clears the selection when every row is already in | `toggleAll` → empty |

### `src/hooks/useDragSelect.test.tsx`

Validates the checkbox-row hook (`elementFromPoint` stubbed, since jsdom has no layout):

| Test | What it checks |
| --- | --- |
| toggles one row on click (keyboard / touch path) | A click with no press toggles once, twice untoggles |
| paints every row the mouse passes over while pressed | Press + move paints the range, moving back unpaints, the trailing click doesn't undo, moves after release do nothing |
| unticks when the press starts on a ticked row | Drag mode follows the pressed row |
| leaves the grip to reorder and touch to scroll | Presses on `[data-reorder-handle]` and touch presses don't select |

### `src/hooks/useTheme.test.ts`

Validates the colour-theme preference (follow the OS, or pin light/dark via `<html data-theme>`, persisted in `localStorage["tah-theme"]`):

| Test | What it checks |
| --- | --- |
| pins light and dark on `<html data-theme>` | `applyTheme` writes the attribute |
| clears the attribute for system so the OS decides | `applyTheme("system")` removes `data-theme` |
| defaults to system with nothing stored | No stored value → `"system"`, no attribute |
| starts from a stored light/dark choice | A saved `"dark"` is applied on mount |
| ignores an unknown stored value | Anything but light/dark falls back to system |
| cycles system → light → dark → system, persisting pinned choices | `cycleTheme` order; light/dark stored, system removes the key |
| still switches when storage is unavailable | Throwing `localStorage` doesn't break switching |

### `src/components/Modal/Modal.test.tsx`

Validates the shared dialog shell every modal renders through:

| Test | What it checks |
| --- | --- |
| renders a named modal dialog carrying the caller's classes | `role="dialog"`, `aria-modal`, `aria-labelledby` name; `ui-modal*` + the caller's BEM classes on dialog and overlay |
| closes on Escape from anywhere | A window-level Escape calls `onClose` |
| ignores other keys | Enter doesn't close |
| closes on a click that starts and ends on the overlay | Pointer-down + click on the overlay closes |
| stays open for a click inside the dialog | Clicks within the dialog don't close |
| stays open when a drag starts inside and is released on the overlay | Drag-to-select released outside doesn't close |
| only lets the top-most dialog answer Escape | Stacked dialogs: only the inner one closes |
| locks page scroll while open and restores it on close | `body.style.overflow` hidden while open |
| moves focus into the dialog and back to the opener on close | Dialog takes focus when no field claims it; opener refocused on unmount |

### `src/components/AddTaskModal/AddTaskModal.test.tsx`

The AI box of the Add task dialog (`TaskSuggestBox`), with `apiFetch` mocked:

| Test | What it checks |
| --- | --- |
| fills the name and notes, and adds them like typed ones | Trimmed text, list and local day are sent; nothing is added until Add task |
| Undo brings back what was typed, even while the model was thinking | The fields as they were when the answer came |
| stops offering Undo once a filled field is edited | Undo can't discard an edit |
| shows a failure in the box and leaves the form alone | `role="alert"`, the name kept, the button usable again |

### `src/components/ProjectTaskModal/ProjectTaskModal.test.tsx`

The same AI box in a project's Add task dialog, with `apiFetch` mocked:

| Test | What it checks |
| --- | --- |
| fills a new project task, naming the project as its list | `headerName` is the project; nothing is added until Add task |
| is offered on a copy | Shown when the dialog opens prefilled by Copy |
| is not offered when editing a task | No box in the Edit task dialog |

---

## Notes

- These tests are frontend unit tests and do not replace backend integration tests.
- Cron/backend-only scenarios were intentionally removed from this frontend reference.
- Test setup file: `src/test/setup.ts` (Testing Library + cleanup).
- `Modal.test.tsx`, `AddTaskModal.test.tsx` and `ProjectTaskModal.test.tsx` (the AI box) are the component-level unit tests: dialog behaviour (Escape stacking, drag-safe overlay, focus restore) is easier to pin down in jsdom than in the browser. Visual/flow coverage of components stays in e2e (`e2e/ui.spec.ts` for the shell and design system).

---

## Commands

Run all frontend unit tests:

```bash
npm run test
```

Run coverage:

```bash
npm run test:coverage
```
