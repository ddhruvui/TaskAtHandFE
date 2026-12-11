/**
 * The Today view's "Restarted from …" line.
 *
 * Dates are "YYYY-MM-DD" keys parsed by hand into components — never
 * `new Date("YYYY-MM-DD")`, which is UTC midnight and shows the previous day
 * west of Greenwich. Mirrored by Shleeji's `utils/restart.js`.
 */

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** The standing quote at the top of Today, shown every day. */
export const TODAY_QUOTE =
  "If you want to be a lawn mower, be the best lawn mower";

/**
 * One line of encouragement per day of the fresh start, in order: day 1 gets
 * the first, day 2 the second, and the list wraps. Picked by day rather than
 * at random so the message stays put across re-renders and changes overnight.
 */
export const RESTART_MESSAGES = [
  "Starting over isn't failure — it's courage. Make today count.",
  "Small steps, taken daily, add up to big changes.",
  "You don't have to be perfect, just consistent.",
  "One task at a time. One day at a time.",
  "The comeback is always stronger than the setback.",
  "Show up today. That's the whole trick.",
  "Every day is a fresh page — write a good one.",
  "Progress, not perfection.",
] as const;

/** Days since 1970-01-01 for a "YYYY-MM-DD" key — timezone-free. */
function dayIndex(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

/** "2026-12-11" → "Dec 11, 2026" */
export function formatRestartDate(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/**
 * Which day of the fresh start `today` is: 1 on the restart day itself.
 * Never below 1, so a restart dated "tomorrow" by a server in a timezone ahead
 * of the browser still reads as day 1.
 */
export function restartDay(restartDate: string, today: string): number {
  return Math.max(1, dayIndex(today) - dayIndex(restartDate) + 1);
}

/** The encouragement for a given day of the fresh start (1-based). */
export function restartMessage(day: number): string {
  return RESTART_MESSAGES[(Math.max(1, day) - 1) % RESTART_MESSAGES.length];
}

export interface RestartBanner {
  dateLabel: string; // "Dec 11, 2026"
  day: number; // 1 on the restart day
  message: string;
}

/**
 * Everything the Today banner shows, or null when there has never been a
 * restart (the banner is then not rendered at all).
 * @param restartDate  The restart's "YYYY-MM-DD" date, or null
 * @param today        Today's local "YYYY-MM-DD" key (`todayDateKey()`)
 */
export function restartBanner(
  restartDate: string | null | undefined,
  today: string,
): RestartBanner | null {
  if (!restartDate) return null;
  const day = restartDay(restartDate, today);
  return {
    dateLabel: formatRestartDate(restartDate),
    day,
    message: restartMessage(day),
  };
}
