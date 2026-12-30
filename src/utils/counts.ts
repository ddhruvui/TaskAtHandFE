/**
 * Counts, typed in from the program that does the counting. Two numbers that
 * never mix:
 *  - the day's total, however long it took (`minutes: null`): every number
 *    saved is added to it, as an entry of its own
 *  - how many fitted in ten minutes (`minutes: 10`), the only one averaged
 * Both are optional. A day without a count is unknown, never zero, so it can't
 * pull the average down. Mirrored by Shleeji's `utils/counts.js`.
 */
import type { Count } from "../types";

/** The length a saved count is measured over. */
export const COUNT_MINUTES = 10;
export interface CountSummary {
  counted: number;
  average: number;
  lowest: number;
  highest: number;
}

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The counts of one habit measured over `minutes`; null for day totals. */
export function countsFor(
  counts: Count[],
  habitName: string,
  minutes: number | null = COUNT_MINUTES,
): Count[] {
  return counts.filter(
    (c) => c.minutes === minutes && same(c.habitName, habitName),
  );
}

/** Average, lowest and highest; null when nothing was counted. */
export function summarizeCounts(counts: Count[]): CountSummary | null {
  if (counts.length === 0) return null;
  const values = counts.map((c) => c.count);
  return {
    counted: values.length,
    average: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
    lowest: Math.min(...values),
    highest: Math.max(...values),
  };
}

/** Whether a habit is one to count: it says Dhun, or it was counted before. */
export function isCountable(habitName: string, counts: Count[]): boolean {
  return (
    /\bdhun\b/i.test(habitName) ||
    counts.some((c) => same(c.habitName, habitName))
  );
}

/** "About 785 in 10 minutes, from 11 counts." */
export function averageLine(summary: CountSummary): string {
  return `About ${summary.average.toLocaleString("en-US")} in ${COUNT_MINUTES} minutes, from ${summary.counted} ${summary.counted === 1 ? "count" : "counts"}.`;
}

/** Round numbers around the counts, for the dot plot's two ends. */
export function plotRange(summary: CountSummary): { from: number; to: number } {
  const from = Math.floor((summary.lowest - 5) / 10) * 10;
  const to = Math.ceil((summary.highest + 5) / 10) * 10;
  return { from: Math.max(0, from), to: to > from ? to : from + 10 };
}

/** A typed count: a whole number above zero, or null. */
export function parseCount(text: string): number | null {
  const n = Number(text.replace(/[\s,]/g, ""));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** What the count form saves; null for a number that was left empty. */
export interface CountEntry {
  habitName: string;
  date: string;
  total: number | null;
  inTen: number | null;
}

/** Everything added to the habit's count on one day; 0 when nothing was. */
export const totalOn = (
  counts: Count[],
  habitName: string,
  date: string,
): number =>
  countsFor(counts, habitName, null)
    .filter((c) => c.date === date)
    .reduce((sum, c) => sum + c.count, 0);

const number = (n: number) => n.toLocaleString("en-US");

/** The beads of one mala. */
export const BEADS_PER_MALA = 108;

/**
 * A total as malas and the count left over: ["68 malas", "56 counts"]. A part
 * that is zero is left out, so 5,400 is just ["50 malas"].
 */
export function malaParts(total: number): string[] {
  const malas = Math.floor(total / BEADS_PER_MALA);
  const rest = total % BEADS_PER_MALA;
  const parts: string[] = [];
  if (malas > 0) parts.push(`${number(malas)} ${malas === 1 ? "mala" : "malas"}`);
  if (rest > 0 || malas === 0) parts.push(`${rest} ${rest === 1 ? "count" : "counts"}`);
  return parts;
}

/** The same in one line: "68 malas, 56 counts". */
export const malaText = (total: number): string => malaParts(total).join(", ");

/** A day's counts in words: "2,400 total · 785 in 10 min"; "" with none. */
export function countText(
  counts: Count[],
  habitName: string,
  date: string,
): string {
  const total = totalOn(counts, habitName, date);
  const tens = countsFor(counts, habitName).filter((c) => c.date === date);
  return [
    total > 0 && `${number(total)} total`,
    tens.length > 0 &&
      `${tens.map((c) => number(c.count)).join(" and ")} in ${COUNT_MINUTES} min`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * What stands beside the habit in the Journal once its counts are saved: the
 * counts in words, after anything else the user wrote there. Numbers typed by
 * hand go only when they are saved as counts too.
 */
export function withCountText(
  detail: string,
  text: string,
  saved: number[],
): string {
  const kept = detail.split(" · ").filter((part) => {
    if (/^[\d, and]+ (total|in \d+ min)$/.test(part)) return false;
    if (!/^\d[\d, ]*$/.test(part)) return part.trim() !== "";
    return !part.split(",").every((n) => saved.includes(Number(n.trim())));
  });
  return [...kept, text].filter(Boolean).join(" · ");
}

/**
 * The same line after one of the day's counts was deleted. A line this page
 * never wrote counts on stays as the user left it.
 */
export function afterCountDeleted(detail: string, text: string): string {
  return withCountText(detail, "", []) === detail
    ? detail
    : withCountText(detail, text, []);
}
