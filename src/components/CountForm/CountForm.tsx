import { useId, useState } from "react";
import type { Count } from "../../types";
import {
  COUNT_MINUTES,
  parseCount,
  totalOn,
  type CountEntry,
} from "../../utils/counts";

interface CountFormProps {
  /** Habits that can be counted; a choice shows when there are several */
  habits: string[];
  counts: Count[];
  today: string;
  /** Shows the day, so a count can be added later */
  pickDay?: boolean;
  /** Resolves to whether it was saved */
  onSave: (entry: CountEntry) => Promise<boolean>;
  onCancel?: () => void;
}

/**
 * The day's two numbers, both optional and kept apart: a number to add to the
 * day's count, and the ten-minute average. Only the second one feeds the overall
 * average.
 */
export default function CountForm({
  habits,
  counts,
  today,
  pickDay = false,
  onSave,
  onCancel,
}: CountFormProps) {
  const id = useId();
  const [habitName, setHabitName] = useState(habits[0] ?? "");
  const [date, setDate] = useState(today);
  const [total, setTotal] = useState("");
  const [inTen, setInTen] = useState("");
  const [saving, setSaving] = useState(false);

  const entry: CountEntry = {
    habitName,
    date,
    total: parseCount(total),
    inTen: parseCount(inTen),
  };
  const invalid =
    (total.trim() !== "" && entry.total === null) ||
    (inTen.trim() !== "" && entry.inTen === null);
  // `max` on the field doesn't stop a day that is typed in
  const future = date > today;
  const ready =
    !invalid && !future && !saving && date !== "" && (entry.total ?? entry.inTen) !== null;
  const already = totalOn(counts, habitName, date);

  const submit = async () => {
    setSaving(true);
    const saved = await onSave(entry);
    setSaving(false);
    if (saved) {
      // Clears what was saved, not what has been typed since
      setTotal((now) => (now === total ? "" : now));
      setInTen((now) => (now === inTen ? "" : now));
    }
  };

  return (
    <form
      className="count-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) void submit();
      }}
    >
      {habits.length > 1 && (
        <label className="field">
          <span className="field__label">Habit</span>
          <select
            className="input"
            value={habitName}
            onChange={(e) => setHabitName(e.target.value)}
          >
            {habits.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      )}
      {pickDay && (
        <label className="field">
          <span className="field__label">Day</span>
          <input
            className="input"
            type="date"
            max={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {future && (
            <p className="ui-modal__error" role="alert">
              Pick today or an earlier day.
            </p>
          )}
        </label>
      )}
      <div className="field">
        <label className="field__label" htmlFor={`${id}-total`}>
          Add to count
        </label>
        <input
          id={`${id}-total`}
          className="input"
          inputMode="numeric"
          autoComplete="off"
          autoFocus={!pickDay}
          value={total}
          onChange={(e) => setTotal(e.target.value)}
        />
        <p className="field__hint">
          {already > 0
            ? `${already.toLocaleString("en-US")} so far that day. This is added to it.`
            : "Save as often as you like. Every number is added to that day."}
        </p>
      </div>
      <div className="field">
        <label className="field__label" htmlFor={`${id}-ten`}>
          {COUNT_MINUTES}-minute average
        </label>
        <input
          id={`${id}-ten`}
          className="input"
          inputMode="numeric"
          autoComplete="off"
          value={inTen}
          onChange={(e) => setInTen(e.target.value)}
        />
        <p className="field__hint">Only this one goes into your overall average.</p>
      </div>
      {invalid && (
        <p className="ui-modal__error" role="alert">
          Use whole numbers above zero.
        </p>
      )}
      <div className="ui-modal__actions">
        {onCancel && (
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onCancel}
          >
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn--primary" disabled={!ready}>
          Save count
        </button>
      </div>
    </form>
  );
}
