/**
 * API service for the Journal — one page per day.
 *
 * Pages are keyed by the user's local day ("YYYY-MM-DD"), not by id. Lines
 * and notes carry inline markers (see src/utils/journalMarkup.ts). A day
 * nothing was written on comes back blank (`_id: null`), and saving a page
 * empty deletes it on the server.
 *
 * Endpoints:
 *   GET    /journal?from&to   – pages with something written, oldest first
 *   GET    /journal/:date     – the day's page (blank if none)
 *   PUT    /journal/:date     – save { habits?, shortTasks?, longTasks?, notes? }
 *   POST   /journal/:date/sort – file an unsorted done task { taskId, to }
 *   DELETE /journal/:date     – clear the day's page
 *
 * See: API_REFERENCE.md
 */

import { apiFetch } from "./client";
import type { JournalPage } from "../types";

export type { JournalPage };

export interface SaveJournalPageBody {
  habits?: string[];
  shortTasks?: string[];
  longTasks?: string[];
  notes?: string;
}

export interface DeleteJournalPageResponse {
  deleted: string; // the date
}

/** GET /journal — stored pages in [from, to] (both optional, inclusive) */
export const getRange = (from?: string, to?: string): Promise<JournalPage[]> => {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const qs = params.toString();
  return apiFetch<JournalPage[]>(`/journal${qs ? `?${qs}` : ""}`);
};

/** GET /journal/:date — the page, or a blank one for an empty day */
export const get = (date: string): Promise<JournalPage> =>
  apiFetch<JournalPage>(`/journal/${date}`);

/**
 * PUT /journal/:date — upsert the fields sent; empty → deleted.
 * `keepalive` lets a save sent while the page is closing still complete.
 */
export const save = (
  date: string,
  body: SaveJournalPageBody,
  options: { keepalive?: boolean } = {},
): Promise<JournalPage> =>
  apiFetch<JournalPage>(`/journal/${date}`, {
    method: "PUT",
    body: JSON.stringify(body),
    ...(options.keepalive ? { keepalive: true } : {}),
  });

/** Where an unsorted done task can be filed; "skip" drops it. */
export type JournalSortTarget = "shortTasks" | "longTasks" | "skip";

/**
 * POST /journal/:date/sort — file a done task from the page's unsorted tray
 * as a short or long task (appended to that list), or drop it.
 */
export const sort = (date: string, taskId: string, to: JournalSortTarget): Promise<JournalPage> =>
  apiFetch<JournalPage>(`/journal/${date}/sort`, {
    method: "POST",
    body: JSON.stringify({ taskId, to }),
  });

/** DELETE /journal/:date — clear the day's page */
export const remove = (date: string): Promise<DeleteJournalPageResponse> =>
  apiFetch<DeleteJournalPageResponse>(`/journal/${date}`, { method: "DELETE" });
