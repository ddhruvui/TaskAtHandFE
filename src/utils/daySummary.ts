/**
 * The Insights Journal as text.
 *
 * Shleeji mirrors this file in `utils/daySummary.js` — change both together.
 */

import type { DaySummaryView } from "../types";

export interface JournalGroup {
  name: string;
  lines: string[];
}

/**
 * What the Journal section shows: the stored write-up, or — until there is
 * one — the plain task names under their headings.
 */
export function journalGroups(day: DaySummaryView | null): JournalGroup[] {
  if (day?.summary) return day.summary.groups;
  return (day?.groups ?? []).map((g) => ({
    name: g.name,
    lines: g.tasks.map((t) => t.name),
  }));
}

/** The groups as plain text, laid out as on screen, for the Copy button. */
export function journalText(groups: JournalGroup[]): string {
  return groups
    .map((g) => [`${g.name}:`, ...g.lines.map((l) => `- ${l}`)].join("\n"))
    .join("\n\n");
}
