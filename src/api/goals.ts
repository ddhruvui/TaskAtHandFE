/**
 * API service for Goals collection.
 *
 * A goal is a long-term aim (e.g. "Improve Health") with an ordered backlog
 * of small steps/habits built one at a time. Goals themselves are ordered by
 * a contiguous `priority` (0..n-1), the same scheme headers and projects use. Starting a step creates a daily
 * task under the "One Step At A Time" header — the goal itself only tracks
 * each step's status (pending → active → under_progress). Under-progress
 * habits are lifelong: their daily task stays until the step is paused.
 *
 * Endpoints:
 *   GET    /goals           – get all goals sorted by priority ASC
 *   POST   /goals           – create new goal
 *   PUT    /goals/:id       – update goal name, steps and/or priority (steps replaced wholesale)
 *   DELETE /goals/:id       – delete goal
 *
 * See: API_REFERENCE.md
 */

import { apiFetch } from "./client";
import type { CheckinAnswer, Goal, GoalStep } from "../types";

export type { Goal, GoalStep };

// ── Request body shapes ──────────────────────────────────────────────────────

export interface CreateGoalBody {
  name: string; // Required, non-empty string
  steps?: GoalStep[]; // Optional; step status defaults to "pending" server-side
}

export interface UpdateGoalBody {
  name?: string; // Optional, non-empty string
  steps?: GoalStep[]; // Optional; replaces the whole list (empty array clears)
  priority?: number; // Optional new position 0..n-1; other goals shift to stay contiguous
  checkin?: { month: string; answer: CheckinAnswer }; // Replaces that month's answer
}

export interface DeleteGoalResponse {
  deleted: string; // Goal ID
}

// ── API functions ────────────────────────────────────────────────────────────

/** GET /goals — returns all goals sorted by priority ASC */
export const getAll = (): Promise<Goal[]> => apiFetch<Goal[]>("/goals");

/** POST /goals — creates a new goal */
export const create = (body: CreateGoalBody): Promise<Goal> =>
  apiFetch<Goal>("/goals", {
    method: "POST",
    body: JSON.stringify(body),
  });

/** PUT /goals/:id — updates goal name, steps and/or priority */
export const update = (id: string, body: UpdateGoalBody): Promise<Goal> =>
  apiFetch<Goal>(`/goals/${id}`, {
    method: "PUT",
    body: JSON.stringify(body),
  });

/** DELETE /goals/:id — deletes a goal */
export const remove = (id: string): Promise<DeleteGoalResponse> =>
  apiFetch<DeleteGoalResponse>(`/goals/${id}`, {
    method: "DELETE",
  });
