import type { ReactNode } from "react";
import { longDate, monthGrid, monthTitle, shiftMonth } from "../../utils/planner";
import { Icon } from "../Icon";
import "./MonthCalendar.css";

export interface MonthDayView {
  className?: string;
  /** Added to the date for screen readers: "3 habits kept" */
  note?: string;
  /** Drawn under the number */
  mark?: ReactNode;
  disabled?: boolean;
}

interface MonthCalendarProps {
  month: string; // "YYYY-MM"
  today: string;
  /** Names the calendar for screen readers */
  label: string;
  day: (key: string) => MonthDayView;
  onMonth: (month: string) => void;
  onPick: (key: string) => void;
}

/** One month, Monday first. What each day shows is up to the page. */
export default function MonthCalendar({
  month,
  today,
  label,
  day,
  onMonth,
  onPick,
}: MonthCalendarProps) {
  return (
    <section className="card month" aria-label={label}>
      <div className="month__head">
        <button
          type="button"
          className="icon-btn"
          aria-label="Previous month"
          onClick={() => onMonth(shiftMonth(month, -1))}
        >
          <Icon name="chevron-left" />
        </button>
        <span className="month__name" aria-live="polite">
          {monthTitle(month)}
        </span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Next month"
          onClick={() => onMonth(shiftMonth(month, 1))}
        >
          <Icon name="chevron-right" />
        </button>
      </div>
      <div className="month__grid">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className="month__weekday" aria-hidden="true">
            {d}
          </span>
        ))}
        {monthGrid(month).map((cell, i) => {
          if (!cell) return <span key={`pad-${i}`} />;
          const view = day(cell.key);
          return (
            <button
              key={cell.key}
              type="button"
              className={`month__day${cell.key === today ? " month__day--today" : ""}${view.className ? ` ${view.className}` : ""}`}
              aria-label={`${longDate(cell.key)}${view.note ? `, ${view.note}` : ""}`}
              disabled={view.disabled}
              onClick={() => onPick(cell.key)}
            >
              {cell.day}
              {view.mark}
            </button>
          );
        })}
      </div>
    </section>
  );
}
