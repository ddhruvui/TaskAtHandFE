import { describe, expect, it } from "vitest";
import {
  activeShift,
  formatTime,
  parseTimeInput,
  copyRange,
  daysBetween,
  endDateFor,
  extraDays,
  rangeEndOf,
  shiftEndDate,
  untilLabel,
  formatDuration,
  formatMoment,
  formatSpan,
  isActive,
  isEnded,
  isOvernight,
  minutesLeft,
  onCallAgenda,
  parseQuickAdd,
  shiftEnd,
  shiftMinutes,
  upcomingShifts,
} from "./oncall";

// Mon Nov 9 2026, 17:48 local — the date the design mockups use.
const NOW = new Date(2026, 10, 9, 17, 48);

const shift = (
  date: string,
  start: string,
  end: string,
  type: "primary" | "secondary" = "primary",
) => ({ _id: `${date}-${start}`, date, start, end, type });

describe("shift arithmetic", () => {
  it("measures same-day, overnight, end-of-day and empty shifts", () => {
    expect(shiftMinutes({ start: "09:00", end: "22:00" })).toBe(780);
    expect(shiftMinutes({ start: "22:00", end: "06:00" })).toBe(480);
    expect(shiftMinutes({ start: "09:00", end: "24:00" })).toBe(900);
    expect(shiftMinutes({ start: "09:00", end: "09:00" })).toBe(0);
  });

  it("flags overnight shifts but not ones ending at 24:00", () => {
    expect(isOvernight({ start: "22:00", end: "06:00" })).toBe(true);
    expect(isOvernight({ start: "09:00", end: "24:00" })).toBe(false);
  });

  it("puts an overnight shift's end on the next local day", () => {
    const end = shiftEnd(shift("2026-11-12", "22:00", "06:00"));
    expect([end.getDate(), end.getHours()]).toEqual([13, 6]);
  });

  it("knows when a shift is running and when it has ended", () => {
    const today = shift("2026-11-09", "09:00", "22:00");
    expect(isActive(today, NOW)).toBe(true);
    expect(isEnded(today, NOW)).toBe(false);
    expect(minutesLeft(today, NOW)).toBe(252);
    expect(isEnded(shift("2026-11-09", "06:00", "09:00"), NOW)).toBe(true);
  });

  it("keeps yesterday's overnight shift until it ends", () => {
    const overnight = shift("2026-11-08", "22:00", "06:00");
    expect(isEnded(overnight, new Date(2026, 10, 9, 5, 59))).toBe(false);
    expect(isEnded(overnight, new Date(2026, 10, 9, 6, 0))).toBe(true);
  });

  it("measures a multi-day shift across the days to its endDate", () => {
    const weekend = { date: "2026-12-18", endDate: "2026-12-21", start: "18:00", end: "09:00" };
    expect(shiftMinutes(weekend)).toBe(3 * 1440 - 540);
    expect(extraDays(weekend)).toBe(3);
    expect(shiftEndDate(weekend)).toBe("2026-12-21");
    const end = shiftEnd(weekend);
    expect([end.getDate(), end.getHours()]).toEqual([21, 9]);
    // With an endDate on the same day there is no wrap past midnight
    expect(
      shiftMinutes({ date: "2026-12-18", endDate: "2026-12-18", start: "22:00", end: "06:00" }),
    ).toBe(0);
  });

  it("reads the end day of a shift stored without an endDate", () => {
    expect(shiftEndDate(shift("2026-11-12", "09:00", "22:00"))).toBe("2026-11-12");
    expect(shiftEndDate(shift("2026-12-31", "22:00", "06:00"))).toBe("2027-01-01");
    expect(shiftEndDate(shift("2026-11-12", "09:00", "24:00"))).toBe("2026-11-12");
    expect(extraDays({ start: "09:00", end: "24:00" })).toBe(0);
  });

  it("maps a shift to the form's date range and back", () => {
    // An overnight shift reads as one day; its times say it runs past midnight
    expect(rangeEndOf(shift("2026-11-12", "22:00", "06:00"))).toBe("2026-11-12");
    expect(
      rangeEndOf({ date: "2026-11-12", endDate: "2026-11-13", start: "22:00", end: "06:00" }),
    ).toBe("2026-11-12");
    // A 24h shift (same time the next day) is a two-day range
    expect(
      rangeEndOf({ date: "2026-11-12", endDate: "2026-11-13", start: "09:00", end: "09:00" }),
    ).toBe("2026-11-13");
    expect(
      rangeEndOf({ date: "2026-12-18", endDate: "2026-12-21", start: "18:00", end: "09:00" }),
    ).toBe("2026-12-21");

    expect(endDateFor("2026-11-12", "2026-11-12", "22:00", "06:00")).toBe("2026-11-13");
    expect(endDateFor("2026-11-12", "2026-11-12", "09:00", "22:00")).toBe("2026-11-12");
    expect(endDateFor("2026-11-12", "2026-11-12", "09:00", "09:00")).toBe("2026-11-12");
    expect(endDateFor("2026-12-18", "2026-12-21", "18:00", "09:00")).toBe("2026-12-21");
  });

  it("starts a copy the day after the copied range, keeping its length", () => {
    expect(copyRange(shift("2026-11-12", "22:00", "06:00"))).toEqual({
      date: "2026-11-13",
      rangeEnd: "2026-11-13",
    });
    expect(
      copyRange({ date: "2026-12-18", endDate: "2026-12-20", start: "09:00", end: "22:00" }),
    ).toEqual({ date: "2026-12-21", rangeEnd: "2026-12-23" });
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
  });

  it("words when a running shift ends: time today, with the day otherwise", () => {
    expect(untilLabel(shift("2026-11-09", "09:00", "22:00"), NOW)).toBe("10 PM");
    expect(untilLabel(shift("2026-11-09", "09:00", "24:00"), NOW)).toBe("midnight");
    expect(untilLabel(shift("2026-11-09", "17:00", "06:00"), NOW)).toBe(
      "Tomorrow 6 AM",
    );
    expect(
      untilLabel(
        { date: "2026-11-07", endDate: "2026-11-12", start: "18:00", end: "09:00" },
        NOW,
      ),
    ).toBe("Thu 11/12 9 AM");
  });

  it("keeps a multi-day shift that started days ago running until its end", () => {
    const week = { date: "2026-11-05", endDate: "2026-11-10", start: "18:00", end: "09:00" };
    expect(isActive(week, NOW)).toBe(true);
    expect(minutesLeft(week, NOW)).toBe(15 * 60 + 12);
  });

  it("upcomingShifts drops ended shifts and sorts by start", () => {
    const list = [
      shift("2026-11-16", "09:00", "22:00"),
      shift("2026-11-09", "06:00", "09:00"),
      shift("2026-11-12", "22:00", "06:00"),
    ];
    expect(upcomingShifts(list, NOW).map((s) => s.date)).toEqual([
      "2026-11-12",
      "2026-11-16",
    ]);
  });

  it("activeShift prefers primary when two run at once", () => {
    const list = [
      shift("2026-11-09", "17:00", "19:00", "secondary"),
      shift("2026-11-09", "09:00", "22:00", "primary"),
    ];
    expect(activeShift(list, NOW)?.type).toBe("primary");
    expect(activeShift([], NOW)).toBeNull();
  });

  it("formats durations", () => {
    expect(formatDuration(780)).toBe("13h");
    expect(formatDuration(510)).toBe("8h 30m");
    expect(formatDuration(45)).toBe("45m");
  });
});

describe("parseQuickAdd", () => {
  it("parses the user's shorthand as a primary shift", () => {
    expect(parseQuickAdd("11/16 9-22", NOW)).toEqual({
      date: "2026-11-16",
      rangeEnd: "2026-11-16",
      start: "09:00",
      end: "22:00",
      type: "primary",
    });
  });

  it("accepts minutes, overnight and 24 as an end", () => {
    expect(parseQuickAdd("11/12 22:30-6", NOW)).toMatchObject({
      start: "22:30",
      end: "06:00",
    });
    expect(parseQuickAdd("11/16 9-24", NOW)?.end).toBe("24:00");
  });

  it("a trailing s / sec / secondary makes it secondary", () => {
    for (const suffix of ["s", "sec", "secondary", "S"]) {
      expect(parseQuickAdd(`11/16 9-22 ${suffix}`, NOW)?.type).toBe(
        "secondary",
      );
    }
    expect(parseQuickAdd("11/16 9-22 p", NOW)?.type).toBe("primary");
  });

  it("rolls a date before yesterday into next year, but keeps yesterday", () => {
    expect(parseQuickAdd("1/5 9-17", NOW)?.date).toBe("2027-01-05");
    expect(parseQuickAdd("11/8 22-6", NOW)?.date).toBe("2026-11-08");
    expect(parseQuickAdd("11/7 9-17", NOW)?.date).toBe("2027-11-07");
  });

  it("parses a range of days as one multi-day shift", () => {
    expect(parseQuickAdd("12/18-12/21 18-9", NOW)).toEqual({
      date: "2026-12-18",
      rangeEnd: "2026-12-21",
      start: "18:00",
      end: "09:00",
      type: "primary",
    });
    // Same times on both days is fine once it spans days
    expect(parseQuickAdd("11/20 - 11/22 9-9 s", NOW)).toMatchObject({
      rangeEnd: "2026-11-22",
      type: "secondary",
    });
    // The second day rolls into the next year when it comes first
    expect(parseQuickAdd("12/30-1/2 9-17", NOW)?.rangeEnd).toBe("2027-01-02");
  });

  it("rejects malformed input, impossible dates and equal times", () => {
    for (const bad of [
      "",
      "11/16",
      "9-22",
      "13/1 9-22",
      "2/30 9-22",
      "11/16 24-6",
      "11/16 9-25",
      "11/16 9-9",
      "11/16 9-22 x",
    ]) {
      expect(parseQuickAdd(bad, NOW)).toBeNull();
    }
  });
});

describe("12-hour clock", () => {
  it("shows times as AM/PM", () => {
    expect(formatTime("22:00")).toBe("10 PM");
    expect(formatTime("09:30")).toBe("9:30 AM");
    expect(formatTime("12:00")).toBe("12 PM");
    expect(formatTime("00:00")).toBe("12 AM");
    expect(formatTime("24:00")).toBe("12 AM");
  });

  it("reads typed times on either clock", () => {
    expect(parseTimeInput("10 PM")).toBe("22:00");
    expect(parseTimeInput("9:30am")).toBe("09:30");
    expect(parseTimeInput("10p")).toBe("22:00");
    expect(parseTimeInput("10 p.m.")).toBe("22:00");
    expect(parseTimeInput("12 AM")).toBe("00:00");
    expect(parseTimeInput("12 pm")).toBe("12:00");
    expect(parseTimeInput("22:00")).toBe("22:00");
    expect(parseTimeInput("24:00", true)).toBe("24:00");
    expect(parseTimeInput("24:00")).toBeNull();
    for (const bad of ["13 pm", "0 am", "9:75 am", "noon", ""]) {
      expect(parseTimeInput(bad)).toBeNull();
    }
  });

  it("takes am/pm in quick add", () => {
    expect(parseQuickAdd("11/16 10am-10pm s", NOW)).toMatchObject({
      start: "10:00",
      end: "22:00",
      type: "secondary",
    });
    expect(parseQuickAdd("12/18-12/21 6pm-9am", NOW)).toMatchObject({
      start: "18:00",
      end: "09:00",
      rangeEnd: "2026-12-21",
    });
    expect(parseQuickAdd("11/16 13pm-10pm", NOW)).toBeNull();
  });
});

describe("agenda wording", () => {
  it("formats spans of a day or more in days and hours", () => {
    expect(formatSpan(45)).toBe("45m");
    expect(formatSpan(780)).toBe("13h");
    expect(formatSpan(1440)).toBe("1d");
    expect(formatSpan(7 * 1440 + 11 * 60 + 25)).toBe("7d 11h");
  });

  it("words moments as Today / Tomorrow / weekday MM/DD", () => {
    expect(formatMoment(new Date(2026, 10, 9, 22, 0), NOW)).toBe("Today 10 PM");
    expect(formatMoment(new Date(2026, 10, 10, 9, 0), NOW)).toBe(
      "Tomorrow 9 AM",
    );
    expect(formatMoment(new Date(2026, 10, 24, 9, 0), NOW)).toBe(
      "Tue 11/24 9 AM",
    );
    expect(formatMoment(new Date(2027, 0, 5, 7, 30), NOW)).toBe(
      "Tue 01/05/27 7:30 AM",
    );
  });
});

describe("onCallAgenda", () => {
  const kinds = (items: { kind: string }[]) => items.map((i) => i.kind);

  it("is empty with nothing upcoming", () => {
    expect(onCallAgenda([shift("2026-11-08", "09:00", "17:00")], NOW)).toEqual({
      items: [],
      freeAfter: null,
    });
  });

  it("opens with 'not on call now' and shows the gap between shifts", () => {
    const { items, freeAfter } = onCallAgenda(
      [
        shift("2026-11-24", "09:00", "17:00"),
        shift("2026-11-16", "09:00", "22:00"),
      ],
      NOW,
    );
    expect(kinds(items)).toEqual(["gap", "shift", "gap", "shift"]);
    const [now, , between] = items as Extract<
      (typeof items)[number],
      { kind: "gap" }
    >[];
    expect(now).toMatchObject({ fromNow: true, from: NOW });
    expect(now.to).toEqual(new Date(2026, 10, 16, 9, 0));
    // Mon 11/16 22:00 → Tue 11/24 09:00
    expect(between).toMatchObject({ fromNow: false, minutes: 7 * 1440 + 660 });
    expect(between.from).toEqual(new Date(2026, 10, 16, 22, 0));
    expect(between.to).toEqual(new Date(2026, 10, 24, 9, 0));
    expect(freeAfter).toEqual(new Date(2026, 10, 24, 17, 0));
  });

  it("starts with the running shift, no gap, when on call now", () => {
    const { items } = onCallAgenda(
      [
        shift("2026-11-09", "09:00", "22:00"),
        shift("2026-11-11", "09:00", "22:00"),
      ],
      NOW,
    );
    expect(kinds(items)).toEqual(["shift", "gap", "shift"]);
    // Mon 22:00 → Wed 09:00: a whole day off, so the gap shows
    expect(items[1]).toMatchObject({ kind: "gap", minutes: 1440 + 660 });
  });

  it("shows no gap for the night between shifts on consecutive dates", () => {
    const { items, freeAfter } = onCallAgenda(
      [
        shift("2026-11-16", "09:00", "22:00"),
        shift("2026-11-17", "09:00", "22:00"),
        shift("2026-11-18", "09:00", "24:00"), // ends at midnight…
        shift("2026-11-19", "10:00", "12:00"), // …so the 19th is the next day
      ],
      NOW,
    );
    expect(kinds(items)).toEqual(["gap", "shift", "shift", "shift", "shift"]);
    expect(freeAfter).toEqual(new Date(2026, 10, 19, 12, 0));
  });

  it("still shows a gap inside one day", () => {
    const { items } = onCallAgenda(
      [
        shift("2026-11-16", "09:00", "12:00"),
        shift("2026-11-16", "14:00", "18:00"),
        // An overnight shift ending the next morning, then one that evening
        shift("2026-11-16", "22:00", "06:00"),
        shift("2026-11-17", "18:00", "22:00"),
      ],
      NOW,
    );
    expect(kinds(items)).toEqual([
      "gap",
      "shift",
      "gap",
      "shift",
      "gap",
      "shift",
      "gap",
      "shift",
    ]);
  });

  it("treats back-to-back and overlapping shifts as one stretch of cover", () => {
    const { items, freeAfter } = onCallAgenda(
      [
        shift("2026-11-16", "09:00", "17:00"),
        shift("2026-11-16", "17:00", "22:00", "secondary"), // back-to-back
        shift("2026-11-16", "20:00", "06:00"), // overlaps, runs overnight
        shift("2026-11-17", "06:00", "09:00", "secondary"), // back-to-back again
      ],
      NOW,
    );
    expect(kinds(items)).toEqual(["gap", "shift", "shift", "shift", "shift"]);
    expect(freeAfter).toEqual(new Date(2026, 10, 17, 9, 0));
  });

  it("measures a gap from the end of the longest cover, not the last shift", () => {
    const { items } = onCallAgenda(
      [
        shift("2026-11-16", "08:00", "15:00"),
        shift("2026-11-16", "09:00", "10:00", "secondary"), // inside the first
        shift("2026-11-16", "17:00", "20:00"),
      ],
      NOW,
    );
    expect(kinds(items)).toEqual(["gap", "shift", "shift", "gap", "shift"]);
    expect((items[3] as { from: Date }).from).toEqual(
      new Date(2026, 10, 16, 15, 0),
    );
  });
});
