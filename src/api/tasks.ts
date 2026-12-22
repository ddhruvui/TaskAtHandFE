/**
 * API service for Tasks collection.
 *
 * Tasks belong to a Header and are scoped by headerId.
 * Each task has a priority scoped per header (0-based).
 *
 * Endpoints:
 *   GET    /tasks?headerId=:id  – get all tasks for a header
 *   POST   /tasks               – create new task
 *   PUT    /tasks/:id           – update task
 *   DELETE /tasks/:id           – delete task
 *   POST   /tasks/:id/makeup    – make up a habit's latest missed day
 *
 * See: API_REFERENCE.md
 */

import { apiFetch } from "./client";
import { journalDateKey } from "../utils/journal";

// ── Data Models ──────────────────────────────────────────────────────────────

/** ECD (Expected Completion Date) types */
export type ECDType = "date" | "day_of_week" | "day_of_month" | "day_of_year";

export interface ECDDate {
  type: "date";
  value: string; // YYYY-MM-DD
}

export interface ECDDayOfWeek {
  type: "day_of_week";
  value: ("Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun")[]; // Non-empty array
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

export interface Task {
  _id: string; // MongoDB ObjectId
  name: string; // Task name (required)
  notes: string; // Additional notes (default: "")
  headerId: string; // Parent Header ObjectId (required, immutable)
  priority: number; // 0-based priority within the header; auto-managed
  done: boolean; // Completion status (default: false)
  ecd: ECD | null; // Expected Completion Date (optional)
  createdAt: string; // ISO 8601 timestamp
  updatedAt: string; // ISO 8601 timestamp
}

// ── Request body shapes ──────────────────────────────────────────────────────

export interface CreateTaskBody {
  name: string; // Required, non-empty string
  headerId: string; // Required, must reference an existing Header
  notes?: string; // Optional, default ""
  ecd?: ECD | null; // Optional, default null
}

export interface UpdateTaskBody {
  name?: string; // Optional, non-empty string
  notes?: string; // Optional
  ecd?: ECD | null; // Optional; null clears it
  done?: boolean; // Optional, triggers automatic priority reorder
  priority?: number; // Optional, manual reorder within header; 0-based
  reason?: string; // Optional postpone reason; archived on the task_rescheduled
  // event when the ecd change pushes a one-time date later. Ignored otherwise
  // and never stored on the task. Absence/blank is treated as procrastination.
  vacationMove?: boolean; // Set by the Vacation panel when it moves a task out
  // of a booked trip. Archived on the task_rescheduled event and excluded from
  // every procrastination signal. Required rather than inferred: a trip booked
  // in advance is re-dated before it starts, so the event's own timestamp falls
  // outside every vacation range. Never stored on the task.
  journalDate?: string; // "YYYY-MM-DD", the local day. When the update marks
  // a habit (repeating task or "One Step At A Time" goal habit) done, the
  // backend adds it to that day's journal page. Other tasks reach the journal
  // as a summary, added by the nightly cron. `update` fills it in for
  // every done: true.
}

export interface DeleteTaskResponse {
  deleted: string; // Task ID
}

/** The `habit_makeup` archive event `POST /tasks/:id/makeup` stores. */
export interface MakeUpResponse {
  _id: string;
  type: "habit_makeup";
  taskId: string;
  taskName: string;
  headerId: string;
  headerName: string | null;
  dueDate: string; // YYYY-MM-DD — the missed day that was covered
  doneAt: string; // ISO 8601
  at: string; // ISO 8601
  restores: number; // The current streak the make-up brought back
}

// ── API functions ────────────────────────────────────────────────────────────

/** GET /tasks?headerId=:id — returns all tasks for a header sorted by priority ASC */
export const getAll = (headerId: string): Promise<Task[]> =>
  apiFetch<Task[]>(`/tasks?headerId=${headerId}`);

/** POST /tasks — creates a new task, priority auto-assigned */
export const create = (body: CreateTaskBody): Promise<Task> =>
  apiFetch<Task>("/tasks", {
    method: "POST",
    body: JSON.stringify(body),
  });

/** PUT /tasks/:id — updates a task */
export const update = (id: string, body: UpdateTaskBody): Promise<Task> =>
  apiFetch<Task>(`/tasks/${id}`, {
    method: "PUT",
    // Ticking a habit done records it in today's journal page — the backend
    // needs the user's local day for that, so every done: true carries it.
    body: JSON.stringify(
      body.done === true && !body.journalDate
        ? { ...body, journalDate: journalDateKey(new Date()) }
        : body,
    ),
  });

/**
 * POST /tasks/:id/makeup — covers a habit's latest missed day so its streak
 * survives. The server owns every rule (only the latest day, never a vacation
 * day, never two misses in a row) and answers 400 with the reason otherwise.
 */
export const makeUp = (id: string): Promise<MakeUpResponse> =>
  apiFetch<MakeUpResponse>(`/tasks/${id}/makeup`, { method: "POST" });

/**
 * DELETE /tasks/:id — deletes a task.
 * When deleting an *undone* task, pass `reason`: the backend archives it as a
 * `task_deleted` event so the AI insights can analyze why tasks are abandoned.
 * Pass `noLongerRequired` instead for a valid delete — nothing is archived.
 */
export const remove = (
  id: string,
  reason?: string,
  noLongerRequired?: boolean,
): Promise<DeleteTaskResponse> =>
  apiFetch<DeleteTaskResponse>(`/tasks/${id}`, {
    method: "DELETE",
    ...(noLongerRequired
      ? { body: JSON.stringify({ noLongerRequired: true }) }
      : reason !== undefined
        ? { body: JSON.stringify({ reason }) }
        : {}),
  });
