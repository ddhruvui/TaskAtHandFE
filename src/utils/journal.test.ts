import { describe, expect, test } from "vitest";
import {
  journalDateKey,
  dateFromKey,
  shiftDay,
  dayOfYear,
  isoWeek,
  monthBounds,
  pageStamp,
  pageBody,
  isPageEmpty,
  MAX_INDENT,
  splitIndent,
  joinIndent,
  lineMarkers,
  shiftIndent,
  JOURNAL_SECTIONS,
} from "./journal";

const blank = { habits: [], achieved: [], notes: "" };

describe("journal dates", () => {
  test("journalDateKey uses the local calendar day", () => {
    expect(journalDateKey(new Date(2026, 11, 4, 23, 59))).toBe("2026-12-04");
    expect(journalDateKey(new Date(2026, 0, 5, 0, 1))).toBe("2026-01-05");
  });

  test("dateFromKey builds local midnight (no timezone shift)", () => {
    const d = dateFromKey("2026-12-04");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 4, 0]);
  });

  test("shiftDay crosses month and year boundaries", () => {
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDay("2028-03-01", -1)).toBe("2028-02-29");
  });

  test("dayOfYear", () => {
    expect(dayOfYear("2026-01-01")).toBe(1);
    expect(dayOfYear("2026-12-04")).toBe(338);
    expect(dayOfYear("2028-12-31")).toBe(366);
  });

  test("isoWeek", () => {
    expect(isoWeek("2026-12-04")).toBe(49);
    expect(isoWeek("2027-01-01")).toBe(53); // Friday belongs to 2026's last week
    expect(isoWeek("2026-01-01")).toBe(1);
  });

  test("monthBounds", () => {
    expect(monthBounds("2026-02-14")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
  });

  test("pageStamp", () => {
    expect(pageStamp("2026-12-04", "2026-12-04")).toBe("Today");
    expect(pageStamp("2026-12-03", "2026-12-04")).toBe("Yesterday");
    expect(pageStamp("2026-12-05", "2026-12-04")).toBe("");
    expect(pageStamp("2026-12-01", "2026-12-04")).toBe("");
  });
});

describe("sections", () => {
  test("Habits then Achieved Today (no short/long task sections)", () => {
    expect(JOURNAL_SECTIONS.map((s) => [s.key, s.title])).toEqual([
      ["habits", "Habits"],
      ["achieved", "Achieved Today"],
    ]);
    const achieved = JOURNAL_SECTIONS[1];
    expect(achieved.placeholder).toBe("Something you got done");
    expect(achieved.addLabel).toBe("Add an achievement");
  });
});

describe("page body", () => {
  test("drops blank lines and blank notes", () => {
    expect(
      pageBody({ habits: ["Walk", "", "  ** **"], achieved: ["", "Tax"], notes: "  " }),
    ).toEqual({ habits: ["Walk"], achieved: ["Tax"], notes: "" });
  });

  test("isPageEmpty", () => {
    expect(isPageEmpty({ ...blank, habits: [""] })).toBe(true);
    expect(isPageEmpty({ ...blank, notes: "x" })).toBe(false);
    expect(isPageEmpty({ ...blank, achieved: ["Tax"] })).toBe(false);
  });
});

describe("nesting", () => {
  test("splitIndent reads leading tabs as the level, capped at MAX_INDENT", () => {
    expect(MAX_INDENT).toBe(2);
    expect(splitIndent("Walk")).toEqual({ level: 0, text: "Walk" });
    expect(splitIndent("\tWeb")).toEqual({ level: 1, text: "Web" });
    expect(splitIndent("\t\t**Dates**")).toEqual({ level: 2, text: "**Dates**" });
    expect(splitIndent("\t\t\t\tDeep")).toEqual({ level: 2, text: "Deep" });
  });

  test("joinIndent writes the level back as tabs", () => {
    expect(joinIndent(0, "Walk")).toBe("Walk");
    expect(joinIndent(2, "Dates")).toBe("\t\tDates");
    expect(joinIndent(5, "Deep")).toBe("\t\tDeep");
    expect(joinIndent(-1, "x")).toBe("x");
  });

  test("lineMarkers: – at the top, 1. 2. under it, a. b. one deeper, restarting per parent", () => {
    expect(lineMarkers([0, 1, 2, 2, 1, 0, 1, 2])).toEqual(["–", "1.", "a.", "b.", "2.", "–", "1.", "a."]);
  });

  test("lineMarkers letters past z run on as aa, ab", () => {
    const levels = [0, 1, ...Array(28).fill(2)];
    const m = lineMarkers(levels);
    expect(m[2 + 25]).toBe("z.");
    expect(m[2 + 26]).toBe("aa.");
    expect(m[2 + 27]).toBe("ab.");
  });

  test("shiftIndent stays within 0..MAX_INDENT and one below the line above", () => {
    expect(shiftIndent([0], 0, 1)).toBe(0);
    expect(shiftIndent([0, 0], 1, 1)).toBe(1);
    expect(shiftIndent([0, 1], 1, 1)).toBe(1);
    expect(shiftIndent([0, 1, 1], 2, 1)).toBe(2);
    expect(shiftIndent([0, 1, 2, 2], 3, 1)).toBe(2);
    expect(shiftIndent([0, 1], 1, -1)).toBe(0);
    expect(shiftIndent([0, 0], 1, -1)).toBe(0);
  });

  test("pageBody drops a nested line with no text", () => {
    expect(pageBody({ ...blank, achieved: ["Project", "\t", "\t\tDates"] }).achieved).toEqual([
      "Project",
      "\t\tDates",
    ]);
  });
});
