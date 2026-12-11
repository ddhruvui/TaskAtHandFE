/**
 * API service for restarts — the "start fresh" wipe.
 *
 * A restart empties the history (TaskArchive, ArchiveSummary, Insights,
 * InsightStats) so streaks, rates and reports start over from zero. Tasks,
 * headers, goals, projects and everything else are untouched. The Today view
 * reads the latest restart to show "Restarted from …".
 *
 * Endpoints:
 *   GET  /restart  – the latest restart, or null if there has never been one
 *   POST /restart  – wipe the history ({ confirm: true } required; irreversible)
 *
 * See: API_REFERENCE.md
 */

import { apiFetch } from "./client";
import type { Restart } from "../types";

export type { Restart };

/** GET /restart — the latest restart, or null when the history was never wiped */
export const getLatest = (): Promise<Restart | null> =>
  apiFetch<Restart | null>("/restart");

/**
 * POST /restart — wipes the history and records today as the restart date.
 * Irreversible; the server refuses the call without `confirm: true`.
 */
export const restart = (): Promise<Restart> =>
  apiFetch<Restart>("/restart", {
    method: "POST",
    body: JSON.stringify({ confirm: true }),
  });
