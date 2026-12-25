import { useState } from "react";
import type { Header, OnCallShift, Task, Vacation } from "../../types";
import { getEcdDateKey } from "../../utils/ecd";
import { formatTime } from "../../utils/oncall";
import { longDate, shiftOn, tripOn } from "../../utils/planner";
import { plural } from "../../utils/sunrise";
import { MonthCalendar } from "../MonthCalendar";
import "./AwayCalendar.css";

interface AwayCalendarProps {
  vacations: Vacation[];
  shifts: OnCallShift[];
  headers: (Header & { tasks: Task[] })[];
  today: string;
}

/** Trips, on-call and what is due, on one month; a day says what is on it. */
export default function AwayCalendar({
  vacations,
  shifts,
  headers,
  today,
}: AwayCalendarProps) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [picked, setPicked] = useState(today);

  const dueOn = (key: string) =>
    headers
      .flatMap((h) => h.tasks)
      .filter(
        (t) => !t.done && t.ecd?.type === "date" && getEcdDateKey(t.ecd) === key,
      );
  const trip = tripOn(vacations, picked);
  const shift = shiftOn(shifts, picked);
  const due = dueOn(picked);

  return (
    <div className="away-calendar">
      <MonthCalendar
        month={month}
        today={today}
        label="Trips, on-call and due tasks"
        onMonth={setMonth}
        onPick={setPicked}
        day={(key) => {
          const onTrip = tripOn(vacations, key);
          const onDuty = shiftOn(shifts, key);
          const tasks = dueOn(key).length;
          return {
            className: [
              onTrip && "month__day--trip",
              onDuty && "month__day--duty",
              key === picked && "away-calendar__picked",
            ]
              .filter(Boolean)
              .join(" "),
            note: [
              onTrip && "on a trip",
              onDuty && "on call",
              tasks > 0 && `${plural(tasks, "thing")} due`,
            ]
              .filter(Boolean)
              .join(", "),
            mark: tasks > 0 && <span className="month__dot" aria-hidden="true" />,
          };
        }}
      />
      <ul className="away-calendar__key" aria-label="What the colours mean">
        <li className="away-calendar__key--trip">Trip</li>
        <li className="away-calendar__key--duty">On call</li>
        <li className="away-calendar__key--due">Things due</li>
      </ul>
      <div className="away-calendar__day" aria-live="polite">
        <strong>{longDate(picked)}</strong>
        {trip && <p>Trip{trip.note ? `: ${trip.note}` : ""}</p>}
        {shift && (
          <p>
            On call, {formatTime(shift.start)} to {formatTime(shift.end)}
          </p>
        )}
        {due.map((t) => (
          <p key={t._id}>Due: {t.name}</p>
        ))}
        {!trip && !shift && due.length === 0 && <p>Nothing on this day.</p>}
      </div>
    </div>
  );
}
