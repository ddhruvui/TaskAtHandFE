import type { IconName } from "./components/Icon";

/**
 * The app's pages, and the views inside each. Every feature lives on exactly
 * one page: related ones are a tab apart instead of ten menu items away.
 */
export type PageKey =
  | "today"
  | "tasks"
  | "goals"
  | "insights"
  | "journal"
  | "people"
  | "away"
  | "reminders";

export type ViewKey =
  | "today"
  | "todo"
  | "projects"
  | "lists"
  | "goals"
  | "dreams"
  | "counter"
  | "patterns"
  | "alltime"
  | "coach"
  | "journal"
  | "people"
  | "away"
  | "reminders";

export interface PageInfo {
  key: PageKey;
  label: string;
  icon: IconName;
  description: string;
  /** The first view is the one the menu opens */
  views: { key: ViewKey; label: string }[];
}

const single = (key: PageKey & ViewKey, label: string) => [{ key, label }];

/** The five pages of every day, always in reach on a phone. */
export const MAIN_PAGES: PageInfo[] = [
  {
    key: "today",
    label: "Today",
    icon: "sun",
    description: "",
    views: single("today", "Today"),
  },
  {
    key: "tasks",
    label: "Tasks",
    icon: "tasks",
    description: "Choose what comes next.",
    views: [
      { key: "todo", label: "To do" },
      { key: "projects", label: "Projects" },
      { key: "lists", label: "Lists" },
    ],
  },
  {
    key: "goals",
    label: "Goals",
    icon: "goals",
    description: "Why you do it. Every kept day is a bead that stays.",
    views: [
      { key: "goals", label: "Goals" },
      { key: "dreams", label: "Dream Board" },
      { key: "counter", label: "Counter" },
    ],
  },
  {
    key: "insights",
    label: "Insights",
    icon: "insights",
    description: "What your days are telling you.",
    views: [
      { key: "patterns", label: "Patterns" },
      { key: "alltime", label: "All time" },
      { key: "coach", label: "Coach" },
    ],
  },
  {
    key: "journal",
    label: "Journal",
    icon: "journal",
    description: "Close the day, and set up tomorrow.",
    views: single("journal", "Journal"),
  },
];

/** The quieter ones, below the line (under "More" on a phone). */
export const MORE_PAGES: PageInfo[] = [
  {
    key: "people",
    label: "People",
    icon: "people",
    description: "Dates to remember and people to call, soonest first.",
    views: single("people", "People"),
  },
  {
    key: "away",
    label: "Time away",
    icon: "vacation",
    description: "Trips and on-call on one calendar.",
    views: single("away", "Time away"),
  },
  {
    key: "reminders",
    label: "Reminders",
    icon: "bell",
    description: "What you would gain, at the right moment.",
    views: single("reminders", "Reminders"),
  },
];

export const PAGES = [...MAIN_PAGES, ...MORE_PAGES];

export const pageOf = (view: ViewKey): PageInfo =>
  PAGES.find((p) => p.views.some((v) => v.key === view))!;
