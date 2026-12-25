/**
 * API service for a fresh start: every current streak begins again from today.
 * Nothing is deleted. Beads, best streaks, totals, counts and reports stay.
 * Today reads the latest one to show "Restarted from …".
 *
 * Endpoints:
 *   GET  /restart  – the latest restart, or null if there has never been one
 *   POST /restart  – begin again from today ({ confirm: true } required)
 *
 * See: API_REFERENCE.md
 */

import { apiFetch } from "./client";
import type { Restart } from "../types";

export type { Restart };

/** GET /restart — the latest restart, or null when there has never been one */
export const getLatest = (): Promise<Restart | null> =>
  apiFetch<Restart | null>("/restart");

/**
 * POST /restart — records today as the day current streaks count from.
 * It can't be undone; the server refuses the call without `confirm: true`.
 */
export const restart = (): Promise<Restart> =>
  apiFetch<Restart>("/restart", {
    method: "POST",
    body: JSON.stringify({ confirm: true }),
  });
