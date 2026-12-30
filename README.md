# TaskAtHand Frontend

React + TypeScript + Vite web app for TaskAtHand. Talks to the TaskAtHandBE
REST API (base URL from `VITE_API_BASE_URL` in `.env`).

## Features

- **Look & feel** — a calm design system (see
  [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)) under one **sunrise**: every page is
  headed by a sky with a bead per task due today and a sun that climbs with
  each tick. Away from Today a **Next** bar lets you tick the next task from
  where you are. On a phone the menu is a bottom bar with the five main pages
  and **More**. **Light / dark / system theme** (remembered per browser).
- **Where everything lives** (`src/pages.ts`):

  | Page | Views |
  | --- | --- |
  | **Today** | What is due, what is done, what is coming up |
  | **Tasks** | To do · Projects · Lists (events) |
  | **Goals** | Goals · Dream Board (photos, affirmations, dreams) · Counter |
  | **Insights** | Patterns · All time · Coach |
  | **Journal** | The day's page and End of the day |
  | **People** | Life events and calls, soonest first |
  | **Time away** | On-call and vacations on one calendar |
  | **Reminders** | When the phone reminds you |

- **Nothing earned is lost** — each kept habit day is a bead, 108 to a round. A
  missed day, or **Start fresh**, never takes one away
- **Task rows** are one line — a round checkbox, the date chip **left of the
  name** (chips share a width so names line up), then the streak — with a
  second line only when the task has notes. The chip shows green **Today**
  and red **Overdue** flags (in words, not just colour) and a blue **↻**
  marker for recurring tasks (only that it repeats; the days are in its
  tooltip and the edit dialog). The edit dialog of a task owned by a goal or
  project says so at the top ("From a goal" / "From project <name>", with
  that view's sidebar icon); row and section actions appear
  on hover (always visible on touch). Dialogs share one shell: Escape closes
  from anywhere, focus returns to the button that opened them
- **Today** (the page the app opens on) — one flat list of the open tasks
  that need doing today or earlier: undone tasks dated today or in the past,
  plus recurring tasks due today. No headers, dates, edit, delete, repeat
  info or sorting — just each task's grip, checkbox and name, in the todo's
  own order (header order, then task order). Dragging a row's grip moves it
  among **its own header's** tasks (saved as that header's task order). Ticking a task marks it done
  at once (put back if the save fails; same project / life-event sync as the
  Tasks page): the row stays checked for a moment, then moves to **Done
  today**, where only its **Undo** button undoes it (work finished early or without a date
  counts too). **Add something** adds a task for today. With goal habits there
  is a **Habits this week** strip, Monday to Sunday (a made-up day counts as kept;
  vacation days are left out). A goal habit's row shows its
  streak, an unlit flame until it is ticked, with the next target ("3 days to
  7"; milestones at 3, 7, 14, 21, 30, 66 and 108). While a missed day can still
  be covered the row says **Do it twice today to save this streak**; ticking it
  asks **Did you do yesterday's too?** — **Yes, I did both** keeps the streak,
  **No, just today** only ticks it (the miss can only be covered until
  midnight). When everything is ticked the list becomes **Day complete** with
  what each streak grew to. Its sidebar item counts what is left, then shows an
  orange check. Undated and future
  tasks stay on the Tasks page only. The page carries a standing quote
  ("If you want to be a lawn mower, be the best lawn mower") and, after a fresh start, a **Restarted from <date>**
  line (date in bold) with a day count and a rotating line of encouragement
  — one per day of the fresh start
- **Headers & Tasks** — create, rename, reorder (drag the grip), and delete headers; add tasks
  with notes and an optional ECD (one-time date, or recurring by day of week /
  month / year); toggle done, edit, reorder, delete. **Reorder by dragging**
  the grip (⋮⋮, `grip-vertical`) on the left of a task: the other tasks slide
  out of the way and the drop is saved once, however many places it moved.
  The grip works from the keyboard too — Tab to it, Space to pick the task up,
  ↑/↓ to move it, Space to drop or Escape to cancel (each step announced to
  screen readers). Unfinished tasks always stay above done ones: a drag or an
  arrow key stops at that line. In By date a task's grip moves it only among
  its own header's tasks within the date group (saved as that header's order).
  **Headers move the same way**: drag a header by the grip left of its name
  (or Space / ↑↓ / Space on it) — one save per drop.
  **Sections fold like Events**: the chevron at the far right of a header
  (› / ⌄) — or a click on the header's name — collapses its tasks to a
  one-line preview of the open ones, and expands them again. The same works
  for By date groups, goals, projects and events (the name only; the count
  and the rest of the heading don't fold). Everything starts open on every
  visit.
  **Let AI word it**: the box at the top of Add task (also a project's) takes a rough description
  ("call plumber tmrw abt tap") and fills in the task's name and notes, with
  "tomorrow" written as a date. Both stay editable, **Undo** brings back what was
  there, and nothing is saved until Add task. It needs the backend's Gemini key.
  **Copy** (the button
  beside Delete) replicates a task: it opens the Add task dialog for the same
  header prefilled with its name, notes and due date/schedule, ready to tweak
  and add as a new task (not offered on a goal's habit under "One Step At A
  Time", which its goal links to by name). **Notes can be styled**:
  in the add/edit dialogs (and a project task's dialog) select text and press
  **B** / **U** (or ⌘B / ⌘U) to mark it bold or underlined, and again to
  unmark it; with nothing selected the next words typed take the style. Notes
  are stored as the Journal's `**bold**` / `__underline__` markers (never HTML),
  so Shleeji shows and edits the same formatting, and the task row shows them
  styled. Deleting a task or changing its date is ordinary planning: neither
  asks why, and neither ever counts in Insights or the AI coach's report
- **Adding things** — every view's add action is an icon-only accent **"+"**
  button at the right of that view's page header (hover or a screen reader
  gives the full name, e.g. "Add header", "Add project"); an empty header's
  "No tasks yet — add one!" row also adds a task
- **View by** — a dropdown at the top of Tasks. **Headers** (the default) shows
  your lists; **Date** shows undone tasks grouped by calendar date under Today,
  Overdue and Upcoming labels (today first, then past dates, then future dates,
  with dividers between the sections), each tagged with its header. The choice
  stays while you visit other pages
- **Dream Board** — photos of what the goals are for, each with an optional
  goal, uploaded straight to **ImageKit** and loaded straight from it. The
  **pencil** beside "+" starts and stops edit mode: each photo gets a grip at its
  top left to rearrange it (drag, or the keyboard) and a bin at its bottom right
  to delete it. At full size there is only the photo and its goal; the arrows,
  the arrow keys (← ↑ back, → ↓ on) or a swipe on a touch screen turn to the next one, and a click on the photo,
  Escape or a click outside closes it. A goal's photos show on its card in Goals
  in the same grid. Also affirmations, one of which opens Today; and dreams to try one day, which can
  become a project
- **Counter** — for habits counted with another program. Type a
  number to **add to the count**, the **10-minute average**, or both; neither is
  required. Add as often as you like: every number is added to that day. Only the
  10-minute numbers go into your overall average, and a day without one is left
  out, not counted as zero. Totals show as malas of 108 and the count left over
  ("68 malas, 56 counts"); the average stays one whole number. Saving a count ticks the habit and writes it beside
  that habit in the Journal
- **Reminders** — morning, afternoon and evening times for the phone app, each
  saying what you would gain
- **Events view** — reusable task bundles (e.g. "Burger Night" with its
  shopping list), shown as an accordion list in your own order (drag a card's
  grip to move it): each heading has the grip, a select-all checkbox for the
  event's tasks (a dash while only some are ticked), the event name, the
  same task-count badge as a Tasks header, a one-line task preview when
  collapsed, edit (rename only) / delete icons, a calendar and a "+";
  expanding a row shows its tasks as checkbox rows (no numbering), each with
  a grip to reorder the event's task list and a delete (revealed on hover;
  the last task can't be deleted — an event keeps one). The "+" adds a task
  to the end of the event's list, like a header's Add task (the first event
  starts open, and a newly added, renamed or added-to event opens). Pick
  what goes to the todo by ticking rows — click a row, use the heading's
  select-all, or press on a row and drag up or down to tick (or, starting
  on a ticked row, untick) every row you pass. The calendar adds just the
  ticked tasks and stays disabled until one is: it opens a dialog that only
  asks for the date (Today / Tomorrow / Saturday
  shortcuts and a calendar, with the ticked tasks on one line); confirming
  adds them, dated for the chosen day, under a header named after the event
  (reused if it already exists, so later additions join it), and clears the
  ticks. The success notice has a "View in todo" link back to the todo list. Templates
  are never consumed, so an event can be scheduled again and again
- **Life Events view** — dates that repeat every year (e.g. "Wife's birthday"
  on March 7), stored as a day + month with no year. Every year on the day,
  the backend cron adds a one-time task named after the event to the todo
  under an "Events" header (reused case-insensitively, created otherwise) and
  links it. Toggling done on either side flips the other; when the nightly
  cron deletes the completed todo task it marks the event done and keeps it —
  a life event is never deleted by the cron and fires again next year. They are
  listed by the next date, soonest first, with an "in todo" badge while this
  year's task is in the todo; the tick box appears on the day itself
- **Goals view** — long-term aims (e.g. "Improve Health") broken into small
  steps/habits ("Wake up at 6", "Have 1 fruit a day"), listed in the order
  you want to build them. Steps render as todo task rows and are added the
  same way: a `+` on the goal heading opens an add-step dialog that appends
  one step, just as `+` on a todo header adds a task. A step is either
  paused (unchecked, `[ Not started ]`) or **under progress** (checked,
  `[ ↻ Daily ]` / `[ ↻ Mon, Wed, Fri ]`); the checkbox toggles between them.
  **Start** opens a day picker (whole week by default, with Weekdays/Weekends
  presets, at least one day required) and puts the step under progress: a
  recurring task on those weekdays is created under a todo header named
  "One Step At A Time" (reused if it already exists) and kept for life. An
  under-progress row carries a **days control** to reschedule the habit later
  — the only way in, since the todo locks a goal-managed task's schedule —
  which rewrites the task's ECD to match. Each under-progress row also shows a
  **streak badge** (`🔥 N`) from `GET /insights/stats`: the nightly archive
  only records a result on the days the habit is due, so the streak counts
  scheduled days only and an untouched Tuesday can't break a Mon/Wed/Fri
  habit. **The habit's task in the todo shows the same badge** (in the todo
  list and in By Date), so the streak is visible where the habit is actually
  ticked off, not only in the Goals view. The nightly run
  scores a day after it ends; until then the clients add today's tick
  themselves, so the number grows the moment the habit is ticked. **Missed a day?** While
  the habit's latest day is a miss, its todo card shows **Make up <day>**: do
  an extra session, confirm the dialog, and the streak keeps going
  (`POST /tasks/:id/makeup`). Only the latest missed day can be covered —
  never a vacation day, never two misses in a row — and the covered day then
  counts as kept. Ticking the habit done — on Today, the todo list or By
  date — asks the same as a plain question first: **Did you do yesterday's
  too?** (**Yes, I did both** / **No, just today**). **Pause** takes the step out of progress: the task is removed (its
  days are kept for the next start) and the step returns to the backlog. The badge (e.g. "1/4 under progress") rises on
  Start and falls on Pause. Goals are ordered by dragging the grip in the
  goal heading (a server-side contiguous priority, like headers and
  projects), and each step has a grip to reorder it and a delete — deleting an
  under-progress step removes its task too, so the todo never keeps an
  orphan habit. Under-progress steps always sort above the pending backlog
  (starting a step lifts it into the top group) and a grip move never
  crosses that boundary, mirroring the todo's undone-above-done barrier. The two views stay in sync both ways: deleting the daily task
  from the todo — or the whole "One Step At A Time" header — pauses the
  matching step(s) automatically. Because the goal links to its task by name,
  editing a task under "One Step At A Time" locks the name and schedule
  fields (notes and done stay editable) so the link can't drift. A goal's
  name and its initial step list are set when it is created; there is no
  goal-level edit, so steps are managed individually afterwards
- **Projects view** — long term projects (e.g. "Automated Stock Market")
  broken into ordered tasks/steps ("get data from EODHD", "get data from
  Nasdaq", "deploy to cpu"). Projects are ordered by dragging the grip in
  their heading
  (header-style priority) and each project's tasks are added, edited,
  reordered (by their grip), completed, copied and deleted with the same interactions as the todo
  (**Copy** opens Add task prefilled with the task's name, notes and date, to
  tweak and add as a new task) —
  done tasks always drop to the bottom, **dated tasks always sit above the
  undated ones** (a step with a date is already committed to the todo, so it
  outranks the backlog), and moves never cross either barrier. Each task can carry free-text **notes** (shown under
  the task name), just like a todo task. Giving a task a **date** mirrors it
  into the todo as a one-time date task under the project's own header
  (created on demand and kept in the projects' order by the backend), and
  the task's notes are mirrored onto that todo task (no placeholder note: the
  todo task's edit dialog names the project instead); the badge (e.g. "1/3 done") tracks completion.
  The two views stay in sync both ways: toggling done on
  either side flips the other, editing the todo task's name, date or notes
  updates the project task (clearing the date sets it to none there, and the
  legacy "Step towards …" placeholder note older tasks carry mirrors back as
  empty), reordering on
  either side mirrors the relative order of linked tasks on the other,
  deleting the todo task (or its header) unlinks the project task (clearing
  its date), removing a task's date removes its todo entry, and renaming
  the project renames its todo header. The project-derived todo headers are
  kept in the projects' priority order — a project ranked above another has
  its todo header above the other's — placed as a contiguous block starting
  just below the topmost existing header (at priority 1), or at the very top
  (priority 0) when the todo has no other headers; moving a project up/down
  re-sorts its todo header to match.
  When the todo task is done and the backend's nightly cron deletes it, the
  project task is marked done and **retained in the project** as a
  completed step (its date is kept for the record)
- **Journal view** — one ruled paper page per local day, with the date top
  right ("Today" / "Yesterday" stamped beside it) and "Day N · Week N" top
  left. Three sections: **Habits** and **Achieved Today** — each line a "–"
  pointer in the red margin — then free-form **Notes**. Every page
  starts blank; nothing carries over from the day before. Click a line and
  type; Enter adds the next pointer, Backspace on an empty one removes it,
  and each section has a "+ Add …" row. **Lines nest like a book's outline**:
  Tab (or the toolbar's move-in button) puts a line under the one above,
  numbered "1.", "2."; one more level is lettered "a.", "b." (numbering
  restarts under each parent). Shift+Tab or move-out brings it back; Enter
  keeps the level and Backspace on an empty nested line moves it out first.
  The level is stored as leading tabs on the line, so Shleeji shows the same
  outline. **Bold / underline / strikethrough**
  from the toolbar, a bubble over any selection, or ⌘B / ⌘U / ⌘⇧X; formatting
  is stored as `**…**` / `__…__` / `~~…~~` markers (`src/utils/journalMarkup.ts`),
  so Shleeji reads the same pages. Edits save after a short pause ("Saving…" /
  "Saved" at the foot of the page). Turn the page with the arrows, the folded
  corners, ← / → or a swipe — the leaf turns like a book (skipped with reduced
  motion); "Today" jumps back and the calendar marks the days you've written on.
  **Habits you tick done land in that day's page**: repeating tasks and Goal
  habits are added to Habits as ordinary lines. Every tick sends the local day
  (`journalDate`, added in `src/api/tasks.ts`), and un-ticking leaves the line
  alone. **Everything else arrives as a summary**: overnight the backend adds
  the day's Insights write-up to Achieved Today, grouped by project, below
  your own lines — it never changes them or repeats what they say. A page left
  open is re-read when you come back to the window, so those lines show up.
  **End of the day**: one line on what made it work, and tomorrow's first task
  with a time
- **Affirmations view** — a flat list of short lines the user reads daily
  (e.g. "Thank you blessing"), sorted by creation time. Add, edit, and delete
  (with confirmation) — nothing to do with headers or tasks
- **Calls view** — people the user must call **biweekly** (twice a month) or
  **monthly**, split into a Biweekly and a Monthly section. Each person has a
  checkbox to mark them called (strikethrough when done), plus edit (name and
  frequency — changing frequency moves them to the other section), delete
  (with confirmation) and a grip to reorder them within their section (saved
  as the calls' `priority`). Nothing to do with headers or tasks — call people never
  appear in the task views. The backend cron resets the called state for
  biweekly calls on the 15th and for all calls on the last day of the month
- **Vacation view** — periods the user booked off. Each vacation is a start
  and an end date, **both inclusive** (the day you leave and the day you get
  back are both vacation days) and both required, which is what lets a trip be
  booked months ahead. Ranges can't overlap; a trip can be edited afterwards
  (forgot to book it, came home early) or deleted. Rows show the length, whether
  the trip is past/upcoming/on now, and expand to a **re-date list**: the undone
  one-time dated tasks that fall inside the window, each with "Pick a new date"
  defaulting to the first day back. Repeating tasks aren't listed: they can't
  be moved without changing their schedule, so the backend excuses those days
  instead. **An active vacation shows a banner in every view** (except the Vacation view itself, which has its own fuller one) (booking time off
  and forgetting is the failure mode this feature actually has); booking,
  editing or deleting a trip updates that banner and the sidebar's vacation
  dot straight away, without a reload
- **What vacation changes** — it's a lens on the history, not a pause button:
  the cron runs unchanged, and anything ticked off while away still counts. What
  changes is how the archive is read — a missed day on vacation is *paused*, not
  missed (out of completion rates and per-weekday miss counts), slippage has the
  days away subtracted from it, and a call period is only excused when a trip swallowed ≥80% of it.
  **Streaks restart on return rather than spanning the break.** While away, the
  Insights numbers freeze at the day before departure and coach reports are
  skipped entirely; the first report back opens with a restart plan
- **On-call view** — on-call shifts (date, start–end, primary or secondary),
  **recorded separately: they never change a task**. One agenda of the upcoming
  shifts (edit/copy/delete on hover, **primary with a solid red edge, secondary a
  dashed one**, shifts that end on a later day marked "+1", "+3" …) with the
  **off-call gaps spelled
  out between them** — "Not on call from Mon 11/16 10 PM to Tue 11/24 9 AM ·
  7d 11h" — instead of paging week by week. Back-to-back or overlapping shifts
  count as one stretch of cover, and **shifts on consecutive dates get no
  "Not on call" row for the night between them** (on call Mon 9 AM–10 PM and
  Tue 9 AM–10 PM reads as two days on call; a gap inside one day still shows); when
  you're free right now it opens with
  "Not on call now · until …", and it ends with "Nothing scheduled after …".
  **Times read on the 12-hour clock** ("9:30 PM – 6 AM +1", "until Tomorrow
  6 AM"); shifts are still stored as `HH:mm`. **A shift can span days** — one
  continuous shift such as Fri 6 PM → Mon 9 AM: the dialog's **Starts** / **Ends** buttons choose which day the
  calendar sets (a new start moves the whole shift and keeps its length; a
  later end makes it multi-day, with the days between tinted), and the row
  shows "Fri, Dec 18 → Mon, Dec 21 · 2d 15h". The add dialog takes the shorthand
  `11/16 10am-10pm` or `11/16 10-22` (add `s` for secondary; `10pm-6am` runs
  past midnight; `24` is a legal 24-hour end; `12/18-12/21 6pm-9am` for
  several days) and fills the date/time fields, which stay editable — Start
  and End take "10 PM", "9:30 am" or "22:00". A new shift starts at **10 AM–10
  PM**; Primary is the default. **Copy** on a shift opens the add dialog with its start/end,
  type and note already filled in and the date set to the day after it (a
  multi-day shift keeps its length) — pick the new date and Add to replicate
  the shift. Overlapping shifts are
  rejected by the backend. Ended shifts
  disappear on your clock the minute they end, and the backend cron deletes
  them overnight (a multi-day shift is kept while it runs) — there is no past
  list. **A running shift shows an "on call now · until … · Xh left" banner in
  every view** (with the day when it ends on another one).
- **Insights view** — powered by the backend's archive and insights endpoints:
  - Habit cards: completion %, current/best streak, the **all-time** number of
    times the habit has been done, and a dot row of recent scheduled days
    (habits = tasks scheduled by day of week). The dots have three states —
    hit, miss, and a hollow **paused** pip for a vacation day, which is neither.
    A card also names how many vacation days were excluded
  - Task stats: one-time tasks completed, how many landed on or before their
    planned date (finishing early or on the day counts as on time), the average
    slip past the planned date when some ran late
  - Coach: the latest AI report (summary, habits on track/slipping, task
    insights, procrastination flags, calls to make, suggestions) with a
    "Write a new report" button — the "Calls to make" section appears only for
    reports generated after the Calls feature. The backend generates a report
    on its own **once per day**; "Write a new report" is not limited by that, except
    while on vacation, when reports are paused and the button is disabled
  - **Patterns**: which weekday slips most, and **one small change** to try — a
    lighter version of a habit for its hardest day, shown on Today
  - **All time**: month by month totals that never go back to zero, plus
    repeating tasks and calls
  - **Start fresh** (Patterns): begins every current streak again from today
    after asking. Beads, best streaks, counts, totals and reports all stay
  - Journal: what you got done **today**, grouped by project/header — each
    group an underlined "Name:" heading with its lines below, like a page of
    the journal. It lists the one-time tasks ticked done today (habits left
    out), and AI writes them up **on its own** as a few short plain-language
    past-tense lines per project from each task's name and notes ("Reached out
    to Olena and BAL about premium processing"). The write-up is stored, so it
    shows at once next time; it is rewritten when you have ticked off more
    since, and **Refresh** rewrites it on demand. **Copy** puts what is
    shown on the clipboard as plain text ("Name:" with "- " lines). Once the day is over the nightly run
    adds it to that day's Journal page, under Achieved Today
  - A vacation notice when relevant: that the numbers are frozen and as of
    which day, a welcome-back line after a trip, or how many vacation days in
    the period were excluded from the rates

## Project Structure

```
src/
├── App.tsx                    # Main app: shell (sky, menu, banners), header/task views
├── pages.ts                   # The map: every page, its tabs and where each feature lives
├── index.css                  # Design tokens (light-dark() colour pairs, type, radius, shadow, motion)
├── styles/ui.css              # Shared primitives: buttons, fields, chips, segmented, section card, modal, page header
├── hooks/useTheme.ts          # Light / dark / system colour-theme preference
├── hooks/useDragReorder.ts    # Drag/keyboard reorder of a list by row grips (transforms, announcements)
├── hooks/useCollapsedSections.ts # Which sections are folded (all open by default) + the collapsed preview line
├── hooks/useDragSelect.ts     # Checkbox rows that tick by click or press-and-drag (Events task list)
├── types.ts                   # Shared types (Task, Header, ECD, Insight*, HabitStat, Vacation*, OnCallShift, JournalPage)
├── api/
│   ├── client.ts              # fetch wrapper (VITE_API_BASE_URL)
│   ├── headers.ts / tasks.ts  # CRUD calls
│   ├── events.ts              # /events CRUD (reusable task bundles)
│   ├── lifeevents.ts          # /lifeevents CRUD (annual dates, cron-linked)
│   ├── goals.ts               # /goals CRUD (habit backlogs)
│   ├── projects.ts            # /projects CRUD (long term projects)
│   ├── affirmations.ts        # /affirmations CRUD (short daily lines)
│   ├── journal.ts             # /journal/:date pages (get, save, clear, range)
│   ├── calls.ts               # /calls CRUD (people to call biweekly/monthly)
│   ├── vacations.ts           # /vacations CRUD + /status + the re-date task list
│   ├── oncall.ts              # /oncall CRUD (on-call shifts; never affects tasks)
│   ├── counts.ts              # /counts — day totals and ten-minute averages
│   ├── photos.ts              # /photos + the direct upload to ImageKit
│   ├── dreams.ts / reminders.ts # /dreams, /reminders
│   ├── restart.ts             # /restart — begin current streaks again (deletes nothing)
│   └── insights.ts            # /insights/stats, /insights/latest, /insights/generate
├── components/
│   ├── TodayList/             # Today view: task rows, Done today, Day complete, habit week, coming up
│   ├── Sky/  Moment/  Mala/   # The sunrise over every page, celebrations, 108 beads
│   ├── CounterPanel/  CountForm/  HabitDetailModal/     # Counter; a count or detail when a habit is ticked
│   ├── DreamBoard/  RemindersPanel/  NameModal/         # Dream Board, Reminders
│   ├── AwayCalendar/  MonthCalendar/                    # Trips and on-call on one calendar
│   ├── JournalEvening/                                  # End of the day, under the Journal page
│   ├── TaskCard/  HeaderModal/  AddTaskModal/  ConfirmModal/  EditNotesModal/
│   ├── TaskSuggestBox/        # The AI box of Add task, todo and project: a description in, a name and notes out
│   ├── RichNotesField/        # Task notes editor: contenteditable + Bold / Underline toolbar
│   ├── FormattedText/         # Renders **bold** / __underline__ markup as elements (notes on cards)
│   ├── MakeUpModal/           # Confirms a habit make-up (covering a missed day)
│   ├── ReorderableList/       # Any list that reorders by row grips, rows kept within their group (wraps useDragReorder)
│   ├── GripButton/            # The grip-vertical drag handle every reorderable row starts with
│   ├── SectionToggle/         # Expand/collapse chevron at the far right of a section heading (Tasks, By date, Goals, Projects, Events)
│   ├── AddButton/             # Shared icon-only "+" button (every view's primary action)
│   ├── Modal/                 # Shared dialog shell (role=dialog, Escape, focus restore, scroll lock)
│   ├── Icon/                  # Shared stroke icon set
│   ├── DatePicker/            # EcdCalendar — shared ECD date/recurrence picker
│   ├── InsightsPanel/         # Insights view (stats + AI report + today's Journal)
│   ├── EventsPanel/  EventModal/  ScheduleEventModal/   # Events view
│   ├── AddEventTaskModal/                               # Events: one task added to an event (the heading's "+")
│   ├── LifeEventsPanel/  LifeEventModal/                # Life Events view
│   ├── GoalsPanel/  GoalModal/  AddStepModal/  StepDaysModal/  # Goals view
│   ├── ProjectsPanel/  ProjectModal/  ProjectTaskModal/ # Projects view
│   ├── JournalPanel/                                    # Journal view (paper page, formatting, page turn)
│   ├── AffirmationsPanel/  AffirmationModal/            # Affirmations view
│   ├── CallsPanel/  CallModal/                          # Calls view
│   ├── VacationPanel/  VacationModal/                   # Vacation view
│   └── OnCallPanel/  OnCallModal/                       # On-call view (agenda with off-call gaps)
├── utils/ecd.ts               # ECD due-today/date-key helpers
├── utils/today.ts             # todayTasks / doneTodayTasks — which tasks the Today view lists
├── utils/progress.ts          # Live streaks and beads, milestones, habit week
├── utils/sunrise.ts           # The sky: beads, sun, words, moments, 108-bead rounds
├── utils/counts.ts            # The Counter's two numbers and their Journal line
├── utils/planner.ts           # Dates in words, calendars, coming up, piles of work
├── utils/patterns.ts          # Weekday misses, one small change, smaller days
├── utils/lists.ts             # Lists (events) and packing helpers
├── utils/reorder.ts           # Drag-to-reorder arithmetic: group bounds, drop index, row shifts
├── utils/dragSelect.ts        # Press-and-drag selection arithmetic (paintRange, toggleAll)
├── utils/restart.ts           # Today's "Restarted from …" line: date label, day count, encouragement
├── utils/daySummary.ts        # Insights Journal groups and their plain text for Copy
├── utils/goalSync.ts          # goal step ↔ todo sync + habit-day helpers
├── utils/projectSync.ts       # project task ↔ todo sync helpers
├── utils/lifeEventSync.ts     # life event ↔ todo sync helpers
├── utils/journal.ts           # journal page dates, sections and save body
├── utils/journalMarkup.ts     # **bold** / __underline__ / ~~strike~~ markers ↔ runs ↔ HTML (journal + task notes)
└── utils/oncall.ts            # on-call shift maths, quick-add parser, agenda + gap wording
```

## Setup & Run

```bash
npm install
cp .env.example .env   # set VITE_API_BASE_URL (e.g. http://localhost:3002)
npm run dev
```

Build: `npm run build` · Preview: `npm run preview`

## Testing

Playwright end-to-end tests live in `e2e/` (`e2e/ui.spec.ts` covers the app
shell and design-system behaviour: navigation, theme, due flags, dialogs,
phone layout); Vitest unit tests live alongside the code they test
(`src/api/*.test.ts`, `src/utils/*.test.ts`, `src/hooks/useTheme.test.ts`,
`src/components/Modal/Modal.test.tsx`,
`src/components/AddTaskModal/AddTaskModal.test.tsx`,
`src/components/ProjectTaskModal/ProjectTaskModal.test.tsx`). Both are documented in `test_doc/`
(`TEST_REFERENCE.md` and the `*_TEST_DOCUMENTATION.md` files).

```bash
# Unit tests (Vitest)
npm run test              # watch mode
npm run test:ui           # Vitest UI
npm run test:coverage     # with coverage

# End-to-end tests (Playwright)
npm run test:e2e          # same as: npx playwright test
npm run test:list         # list reporter, single worker
npm run test:e2e:ui       # Playwright UI mode
npm run test:e2e:report   # open last HTML report

# Lint
npm run lint
```

## API

Full endpoint documentation: [API_REFERENCE.md](API_REFERENCE.md). Data model
and cron behavior: [todo_app_structure.md](todo_app_structure.md).

Note: the Insights view requires the backend to be deployed with the
`/archive` and `/insights` endpoints and an `GEMINI_API_KEY` configured
(for report generation). Stats and habit cards work without the key; only
"Write a new report" needs it.
