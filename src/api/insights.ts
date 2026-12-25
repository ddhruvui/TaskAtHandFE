/**
 * API functions for archive stats, AI insight reports and the day summary.
 * Endpoints: GET /insights/stats, GET /insights/latest, POST /insights/generate,
 * GET /insights/journal, POST /insights/journal
 */

import { apiFetch } from "./client";
import type {
  AllTime,
  DaySummaryView, Insight,
  InsightStats,
} from "../types";

export async function getStats(days = 28): Promise<InsightStats> {
  return apiFetch<InsightStats>(`/insights/stats?days=${days}`);
}

/** Everything ever done, month by month. */
export async function getAllTime(): Promise<AllTime> {
  return apiFetch<AllTime>("/insights/alltime");
}

export async function getLatest(): Promise<Insight> {
  return apiFetch<Insight>("/insights/latest");
}

export async function generate(days?: number): Promise<Insight> {
  return apiFetch<Insight>("/insights/generate", {
    method: "POST",
    body: JSON.stringify(days ? { days } : {}),
  });
}

/**
 * What got done on `date` (the browser's local day), grouped by
 * header/project, with the stored AI summary if any. Never calls the model.
 */
export async function getJournal(
  date: string,
  timeZone: string,
): Promise<DaySummaryView> {
  const params = new URLSearchParams({ date, tz: timeZone });
  return apiFetch<DaySummaryView>(`/insights/journal?${params}`);
}

/** Write (or rewrite) the day's plain-language summary with AI. Slow. */
export async function generateJournal(
  date: string,
  timeZone: string,
): Promise<DaySummaryView> {
  return apiFetch<DaySummaryView>("/insights/journal", {
    method: "POST",
    body: JSON.stringify({ date, tz: timeZone }),
  });
}

/** GET /insights/history — every kept coach report, newest first */
export async function getHistory(limit = 60): Promise<Insight[]> {
  return apiFetch<Insight[]>(`/insights/history?limit=${limit}`);
}
