/**
 * Shared TypeScript types for the TaskAtHand frontend.
 * These match the data models from API_REFERENCE.md and todo_app_structure.md.
 */

// ── ECD (Expected Completion Date) types ────────────────────────────────────

export type ECDType = "date" | "day_of_week" | "day_of_month" | "day_of_year";

export interface ECDDate {
  type: "date";
  value: string; // YYYY-MM-DD
}

export type DayOfWeek = "Sun" | "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat";

export interface ECDDayOfWeek {
  type: "day_of_week";
  value: DayOfWeek[]; // Non-empty array
}

export interface ECDDayOfMonth {
  type: "day_of_month";
  value: number[]; // 1-31, non-empty array
}

export interface ECDDayOfYear {
  type: "day_of_year";
  value: string; // D/M/YYYY format
}

export type ECD = ECDDate | ECDDayOfWeek | ECDDayOfMonth | ECDDayOfYear;

// ── Data Models ──────────────────────────────────────────────────────────────

export interface Header {
  _id: string; // MongoDB ObjectId
  name: string; // Header name (required)
  priority: number; // 0-based global priority (0 = highest); auto-managed
  projectId: string | null; // Project this header mirrors; server keeps these ordered
}

export interface Task {
  _id: string; // MongoDB ObjectId
  name: string; // Task name (required)
  notes: string; // Additional notes (default: "")
  headerId: string; // Parent Header ObjectId (required, immutable)
  priority: number; // 0-based priority within the header; auto-managed
  done: boolean; // Completion status (default: false)
  doneAt?: string | null; // ISO 8601 timestamp of completion (null if not done)
  ecd: ECD | null; // Expected Completion Date (optional)
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

export interface EventTemplate {
  _id: string; // MongoDB ObjectId
  name: string; // Event name (required), e.g. "Burger Night"
  tasks: string[]; // Task names to add to the todo when the event is scheduled
  priority: number; // Display order, contiguous 0..n-1 over all events (new events append at end)
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

// ── Life Events (annually recurring dates, added to the todo by the cron) ───

export interface LifeEvent {
  _id: string; // MongoDB ObjectId
  name: string; // Life event name (required), e.g. "Wife's birthday"
  date: string; // "D/M" (no zero-padding, no year), e.g. "7/3" — recurs annually
  lastAddedYear: number; // Server-managed: year of the last occurrence the cron consumed
  done: boolean; // This year's occurrence completed
  todoTaskId: string | null; // _id of the linked todo Task while one exists
  priority: number; // Display order, contiguous 0..n-1 (new events append at end)
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

// ── Goals (habit backlogs built one step at a time) ─────────────────────────

// Legacy values ("active", "achieved") may still come back from old data;
// clients treat anything non-pending as under progress and the backend
// normalizes them to "under_progress" on the next write.
export type GoalStepStatus = "pending" | "under_progress";

export interface GoalStep {
  name: string; // Step/habit name (required), e.g. "Wake up at 6"
  status: GoalStepStatus; // pending = backlog/paused, under_progress = habit in play (lifelong)
  // Weekdays the habit is expected on; becomes the started step's day_of_week
  // ECD, so the streak only counts these days. Optional because steps stored
  // before the field existed read back without it — treat that as every day
  // (`stepDays` in utils/goalSync).
  days?: DayOfWeek[];
  /** What the habit follows, e.g. "after breakfast" */
  cue?: string;
  /** A lighter version for single weekdays, shown on Today that day */
  smaller?: { day: DayOfWeek; text: string }[];
}

/** The monthly answer to "is the goal itself closer?" */
export type CheckinAnswer = "not_yet" | "a_little" | "yes";

export interface Goal {
  _id: string; // MongoDB ObjectId
  name: string; // Goal name (required), e.g. "Improve Health"
  steps: GoalStep[]; // Ordered habit backlog (may be empty)
  /** One answer per month, oldest first. Optional: older documents omit it. */
  checkins?: { month: string; answer: CheckinAnswer }[];
  priority: number; // Display order, contiguous 0..n-1 (new goals append at end)
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

// ── Projects (long-term projects, built step by step) ───────────────────────

export interface ProjectTask {
  name: string; // Task/step name (required), e.g. "get data from EODHD"
  notes: string; // Free-text notes (default ""); mirrored onto the linked todo task
  date: string | null; // "YYYY-MM-DD" target date or null; a date mirrors the task into the todo
  done: boolean; // Completion status; done tasks always sort to the bottom
  todoTaskId: string | null; // _id of the linked todo Task while one exists
}

export interface Project {
  _id: string; // MongoDB ObjectId
  name: string; // Project name (required), e.g. "Automated Stock Market"
  priority: number; // 0-based global priority (0 = highest); auto-managed
  tasks: ProjectTask[]; // Ordered task list (may be empty); undone before done
  /** Set while the finished project is on the shelf in Goals */
  finishedAt?: string | null;
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

// ── Affirmations (short daily lines) ────────────────────────────────────────

export interface Affirmation {
  _id: string; // MongoDB ObjectId
  name: string; // Affirmation text (required), e.g. "Thank you blessing"
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

// ── Journal (one page per day) ──────────────────────────────────────────────

/**
 * A day's journal page. Lines and notes carry inline markers
 * (`**bold**`, `__underline__`, `~~strike~~`) — see src/utils/journalMarkup.ts.
 * A day nothing was written on comes back with `_id: null`.
 */
export interface JournalPage {
  _id: string | null; // MongoDB ObjectId, null for a blank day
  date: string; // "YYYY-MM-DD", the user's local day
  habits: string[];
  /** "Achieved Today" lines — tasks ticked done (other than habits) land here */
  achieved: string[];
  notes: string; // may contain "\n"
  /** One line on what made the day work */
  worked?: string;
  /** The next day's first task, and when it will be done */
  tomorrow?: { name: string; when: string } | null;
  /** Tasks already captured on this day (a re-tick adds nothing) */
  capturedTaskIds: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

// ── Calls (people to call biweekly or monthly) ──────────────────────────────

export type CallFrequency = "biweekly" | "monthly";

export interface Call {
  _id: string; // MongoDB ObjectId
  name: string; // Person to call (required), e.g. "Grandma"
  frequency: CallFrequency; // biweekly = call twice a month, monthly = once
  done: boolean; // Called this cycle (reset by the backend cron)
  doneAt: string | null; // ISO 8601 timestamp of the call (null if not called)
  priority: number; // Display order, contiguous 0..n-1 over all calls (new calls append at end)
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

// ── On-call shifts ──────────────────────────────────────────────────────────

/** Primary is the default and by far the common case. */
export type OnCallType = "primary" | "secondary";

/**
 * An on-call shift. **Recorded separately — it never affects tasks.**
 *
 * `date` is the day the shift starts; `start`/`end` are local "HH:mm". An end
 * at or before the start runs past midnight ("22:00"–"06:00"), and "24:00" is
 * a legal end meaning midnight at the close of `date`. The backend keeps
 * shifts dated yesterday onward (cron step 12 deletes older ones); the clients
 * hide a shift the moment its end passes on the local clock.
 */
export interface OnCallShift {
  _id: string;
  date: string; // "YYYY-MM-DD" — the day it starts
  start: string; // "HH:mm", 00:00–23:59
  end: string; // "HH:mm", 00:00–24:00, on endDate
  /**
   * "YYYY-MM-DD" day it ends — one continuous shift may span days. null (or
   * absent) on shifts stored before multi-day shifts: they end on `date`, or
   * the next day when end ≤ start. Read it through `shiftEndDate`.
   */
  endDate?: string | null;
  type: OnCallType;
  note: string;
  createdAt: string;
  updatedAt: string;
}

// ── Vacation (booked time off) ──────────────────────────────────────────────

/**
 * A period the user booked off. Both dates are **inclusive** — the day it
 * starts and the day it ends are vacation days — and both are mandatory.
 *
 * Vacation is a lens on the history, not a pause button: the backend cron runs
 * unchanged and anything ticked off while away still counts. What changes is
 * how the archive is read (paused days, adjusted slippage, exempt call
 * periods). See API_REFERENCE.md.
 */
export interface Vacation {
  _id: string;
  startDate: string; // "YYYY-MM-DD", inclusive
  endDate: string; // "YYYY-MM-DD", inclusive
  note: string;
  /** Events (reusable lists) to pack from */
  packLists?: string[];
  /** When those lists were added to the todo; null until then */
  packedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * One fresh start, from GET /restart (null when there has never been one).
 * It deletes nothing: current streaks begin again on `date`, a local day (backend
 * JOURNAL_TIMEZONE), and beads, best streaks, counts and reports all stay.
 */
export interface Restart {
  _id: string;
  date: string; // "YYYY-MM-DD"
  restartedAt: string; // ISO 8601
}

/** The banner payload from GET /vacations/status — never re-derive it client-side. */
export interface VacationStatus {
  today: string; // "YYYY-MM-DD" UTC
  onVacation: boolean;
  active:
    | (Vacation & {
        totalDays: number;
        dayOfVacation: number;
        daysRemaining: number;
      })
    | null;
  upcoming: Vacation[];
  /** A vacation that ended in the last 3 days — drives the "welcome back" copy. */
  justReturnedFrom: {
    startDate: string;
    endDate: string;
    days: number;
    daysAgo: number;
  } | null;
}

/** A task inside a vacation window, as returned by GET /vacations/:id/tasks. */
export interface VacationTask extends Task {
  headerName: string | null;
}

// ── Insights (archive stats + AI reports) ───────────────────────────────────

export interface HabitStat {
  taskName: string;
  headerName: string | null;
  scheduledDays: string[];
  scheduled: number; // Excludes paused (vacation) days
  completed: number; // Kept days: done on the day or made up the next
  /** Scheduled days a booked vacation excused. Optional: older backends omit it. */
  pausedDays?: number;
  /** All-time completions — monthly summaries plus the raw window. Ignores `periodDays`. */
  lifetimeCompleted?: number;
  completionRate: number; // 0-100
  /** Restarts after a break rather than spanning it — an unfilled vacation day ends the run. */
  currentStreak: number; // A made-up miss counts toward it
  longestStreak: number;
  /** Best streak ever, never reset. Optional: older backends omit it. */
  bestStreak?: number;
  /** Every day ever kept, made-up days included. Never reset. */
  beads?: number;
  /** Misses in the window the user made up. Optional: older backends omit it. */
  madeUpDays?: number;
  /**
   * The missed day that can still be made up (`POST /tasks/:id/makeup`) and the
   * streak that would bring back; null when nothing is open. Optional: older
   * backends omit it.
   */
  makeUp?: HabitMakeUp | null;
  missedByDow: Record<string, number>; // Vacation and made-up days excluded
  recentResults: {
    dueDate: string;
    completed: boolean;
    /** The day fell inside a vacation. `!completed && vacation` renders as paused. */
    vacation?: boolean;
    /** A missed day the user covered with a make-up — it kept the streak. */
    madeUp?: boolean;
  }[];
}

/** A habit's missed day that is still open for a make-up. */
export interface HabitMakeUp {
  dueDate: string; // YYYY-MM-DD — the missed day
  restores: number; // The current streak a make-up brings back
}

export interface InsightStats {
  periodDays: number;
  eventCount: number;
  /** The day of the latest fresh start: current streaks count from here */
  restartedOn?: string | null;
  habits: HabitStat[];
  /** Beads and best streak of every goal step, even with no recent day */
  habitTotals?: { taskName: string; beads: number; bestStreak: number }[];
  recurringTasks: {
    taskName: string;
    headerName: string | null;
    ecdType: string;
    scheduled: number;
    completed: number;
    completionRate: number;
  }[];
  oneTimeTasks: {
    completedCount: number;
    // Finished on or before the planned date vs. after it. Optional: reports
    // stored before the on-time split don't carry them.
    onTimeCount?: number;
    lateCount?: number;
    // Average days *late* — early and on-the-day completions count as 0
    avgSlippageDays: number | null;
    recent: {
      taskName: string;
      headerName: string | null;
      plannedFor: string | null;
      doneAt: string | null;
      slippageDays: number | null; // negative = finished early (raw)
      /** Slippage minus the vacation days in the gap — what onTime actually uses. */
      adjustedSlippageDays?: number | null;
      onTime?: boolean | null;
    }[];
  };
  reschedules: {
    taskName: string;
    headerName: string | null;
    total: number;
    pushedLater: number;
    pushedLaterWithReason: number;
    pushedLaterNoReason: number;
    /** Moves made because of a booked vacation — never procrastination. */
    vacationMoves?: number;
    reasons: string[];
  }[];
  byHeader: Record<
    string,
    {
      completed: number;
      missed: number;
      paused?: number;
      reschedules: number;
    }
  >;
  calls: CallStat[];
  /**
   * Vacation context for the whole payload. Optional: older backends omit it.
   *
   * `frozenAt` non-null means these numbers are **as of that day**, not today —
   * while a vacation is active the window ends the day before it started so a
   * streak or a rate does not visibly decay over a holiday.
   */
  vacation?: {
    onVacation: boolean;
    active: (Vacation & { totalDays: number }) | null;
    frozenAt: string | null;
    vacationDaysInWindow: number;
    justReturnedFrom: {
      startDate: string;
      endDate: string;
      days: number;
      daysAgo: number;
    } | null;
  };
}

export interface CallStat {
  callName: string;
  frequency: CallFrequency;
  scheduled: number;
  completed: number;
  completionRate: number; // 0-100
  /** Periods a vacation swallowed (>=80% of the period). Excluded from `scheduled`. */
  exemptPeriods?: number;
  currentMissStreak: number;
  recentResults: {
    dueDate: string;
    completed: boolean;
    exempt?: boolean;
  }[];
}

export interface InsightReport {
  summary: string;
  habitsOnTrack: string[];
  habitsSlipping: string[];
  taskInsights: string[];
  procrastinationFlags: string[];
  // Absent from reports generated before the Calls feature
  callReminders?: string[];
  suggestions: string[];
}

export interface Insight {
  _id: string;
  generatedAt: string;
  periodDays: number;
  model?: string;
  report: InsightReport;
}

/**
 * The Insights Journal view of one day (`GET/POST /insights/journal`): the
 * one-time tasks done that day grouped by header/project, and the stored AI
 * write-up of them, if one has been made.
 */
export interface DaySummaryView {
  date: string;
  timeZone: string;
  taskCount: number;
  groups: { name: string; tasks: { taskId: string; name: string }[] }[];
  summary: {
    generatedAt: string;
    model: string | null;
    groups: { name: string; lines: string[] }[];
  } | null;
  /** Tasks were ticked or unticked since the summary was written */
  stale: boolean;
}

/** Everything ever done, from GET /insights/alltime. No fresh start touches it. */
export interface AllTime {
  months: {
    month: string; // "YYYY-MM", newest first
    habitDays: number;
    tasksFinished: number;
    onTime: number;
    late: number;
    callsMade: number;
  }[];
  reasons: { reason: string; count: number }[];
  /** Open tasks put off more than once, most first */
  mostMoved: {
    taskId: string;
    taskName: string;
    headerId: string;
    times: number;
    reason: string | null;
  }[];
  repeating: { taskName: string; scheduled: number; completed: number }[];
  calls: { callName: string; scheduled: number; completed: number }[];
}

// ── Counts (Dhun in ten minutes) ────────────────────────────────────────────

/** One saved count. Days without one simply don't have a document. */
export interface Count {
  _id: string;
  date: string; // "YYYY-MM-DD"
  habitName: string;
  count: number;
  /** How long it took; null when it wasn't timed (kept, never averaged) */
  minutes: number | null;
  source: "app" | "journal";
  createdAt: string;
  updatedAt: string;
}

// ── Dream Board ─────────────────────────────────────────────────────────────

/** A picture on the board; the file itself is served by ImageKit. */
export interface Photo {
  _id: string;
  url: string;
  fileId: string;
  caption: string;
  goalId: string | null;
  width: number | null;
  height: number | null;
  priority: number;
  createdAt: string;
  updatedAt: string;
}

/** Something to try one day; it can become a project. */
export interface Dream {
  _id: string;
  name: string;
  priority: number;
  createdAt: string;
  updatedAt: string;
}

// ── Reminders (sent by the phone app) ───────────────────────────────────────

export type ReminderKey = "morning" | "afternoon" | "evening";
export type ReminderSettings = Record<
  ReminderKey,
  { on: boolean; time: string /* "HH:MM" */ }
>;
