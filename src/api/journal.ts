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
 *   PUT    /journal/:date     – save { habits?, achieved?, notes?, base? }
 *   DELETE /journal/:date     – clear the day's page
 *
 * See: API_REFERENCE.md
 */

import { apiFetch } from "./client";
import type { JournalPage } from "../types";

export type { JournalPage };

export interface SaveJournalPageBody {
  habits?: string[];
  achieved?: string[];
  notes?: string;
  worked?: string;
  tomorrow?: { name: string; when: string } | null;
  /** The lists as last seen, so lines added since are kept */
  base?: { habits?: string[]; achieved?: string[] };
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

/** DELETE /journal/:date — clear the day's page */
export const remove = (date: string): Promise<DeleteJournalPageResponse> =>
  apiFetch<DeleteJournalPageResponse>(`/journal/${date}`, { method: "DELETE" });
