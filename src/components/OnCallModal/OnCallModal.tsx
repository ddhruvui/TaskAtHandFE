import { useState, useRef, useEffect } from "react";
import type { OnCallShift, OnCallType } from "../../types";
import { EcdCalendar } from "../DatePicker";
import { Modal } from "../Modal";
import { Icon } from "../Icon";
import {
  copyRange,
  daysBetween,
  endDateFor,
  extraDays,
  formatDuration,
  formatSpan,
  formatTime,
  isOvernight,
  parseQuickAdd,
  parseTimeInput,
  rangeEndOf,
  shiftMinutes,
  startMinutes,
  endMinutes,
} from "../../utils/oncall";
import type { QuickShift } from "../../utils/oncall";
import {
  addDaysToDateKey,
  formatDateKey,
  todayDateKey,
} from "../../utils/ecd";
import "./OnCallModal.css";

export interface OnCallDraft {
  date: string;
  /** The day it ends — always sent, so a shift may span days. */
  endDate: string;
  start: string;
  end: string;
  type: OnCallType;
  note: string;
}

interface OnCallModalProps {
  shift?: OnCallShift; // If provided, we're editing; otherwise adding
  /**
   * Adding a copy of this shift: the form starts with its times, type and
   * note on the following day, ready for a new date.
   */
  copyOf?: OnCallShift;
  /** A failed save, shown here because the dialog stays open over the page. */
  error?: string;
  onConfirm: (draft: OnCallDraft) => void;
  onCancel: () => void;
}

/** "Fri, Dec 18" — the year only when it isn't this one. */
function shortDay(key: string): string {
  const full = formatDateKey(key);
  return key.slice(0, 4) === todayDateKey().slice(0, 4)
    ? full.replace(/, \d{4}$/, "")
    : full;
}

/** What the quick-add field parsed, in words. */
function describeQuick(p: QuickShift): string {
  const endDate = endDateFor(p.date, p.rangeEnd, p.start, p.end);
  const minutes = shiftMinutes({ date: p.date, endDate, start: p.start, end: p.end });
  if (p.rangeEnd > p.date) {
    return `${formatDateKey(p.date)} ${formatTime(p.start)} → ${formatDateKey(p.rangeEnd)} ${formatTime(p.end)} · ${formatSpan(minutes)} · ${p.type}`;
  }
  return `${formatDateKey(p.date)} · ${formatTime(p.start)} → ${formatTime(p.end)}${isOvernight({ start: p.start, end: p.end }) ? " (+1 day)" : ""} · ${formatDuration(minutes)} · ${p.type}`;
}

/**
 * Add or edit an on-call shift.
 *
 * The quick-add field takes the shorthand the user already writes —
 * "11/16 10am-10pm" (or "11/16 10-22"), with a trailing "s" for secondary, or
 * "12/18-12/21 6pm-9am" for
 * a shift over several days — and fills the fields below; the fields stay
 * editable for anything the shorthand can't say. Primary is the default type
 * because it is the one actually used.
 *
 * A shift may span days: the **Starts** / **Ends** buttons choose which day
 * the calendar sets. A new start moves the whole shift (keeping its length in
 * days); a later end makes it one continuous multi-day shift. A one-day shift
 * whose end time is before its start runs overnight, as it always has.
 */
export default function OnCallModal({
  shift,
  copyOf,
  error,
  onConfirm,
  onCancel,
}: OnCallModalProps) {
  const from = shift ?? copyOf;
  const [initialRange] = useState(() => {
    if (shift) return { date: shift.date, rangeEnd: rangeEndOf(shift) };
    if (copyOf) return copyRange(copyOf);
    const today = todayDateKey();
    return { date: today, rangeEnd: today };
  });
  const [quick, setQuick] = useState("");
  const [date, setDate] = useState(initialRange.date);
  // The last day of the shift's date range (== date for a one-day shift).
  const [rangeEnd, setRangeEnd] = useState(initialRange.rangeEnd);
  // Which day the calendar sets.
  const [picking, setPicking] = useState<"start" | "end">("start");
  // The times as typed ("10 PM", "9:30 am", or "22:00"); a new shift starts
  // at 10 AM and ends at 10 PM.
  const [startText, setStartText] = useState(formatTime(from?.start ?? "10:00"));
  const [endText, setEndText] = useState(formatTime(from?.end ?? "22:00"));
  const start = parseTimeInput(startText) ?? "";
  const end = parseTimeInput(endText, true) ?? "";
  const [type, setType] = useState<OnCallType>(from?.type ?? "primary");
  const [note, setNote] = useState(from?.note ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const quickRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    quickRef.current?.focus();
  }, []);

  const parsed = quick.trim() ? parseQuickAdd(quick, new Date()) : null;

  function handleQuickChange(value: string) {
    setQuick(value);
    const result = value.trim() ? parseQuickAdd(value, new Date()) : null;
    if (result) {
      setDate(result.date);
      setRangeEnd(result.rangeEnd);
      setStartText(formatTime(result.start));
      setEndText(formatTime(result.end));
      setType(result.type);
      setFormError(null);
    }
  }

  function pickDay(day: string) {
    if (picking === "start") {
      // Move the whole shift, keeping how many days it spans.
      setRangeEnd(addDaysToDateKey(day, daysBetween(date, rangeEnd)));
      setDate(day);
    } else if (day < date) {
      // An end before the start: a one-day shift on that day.
      setDate(day);
      setRangeEnd(day);
    } else {
      setRangeEnd(day);
    }
  }

  const timesValid = startMinutes(start) !== null && endMinutes(end) !== null;
  const endDate = endDateFor(date, rangeEnd, start, end);
  const minutes = timesValid ? shiftMinutes({ date, endDate, start, end }) : 0;
  const daysLater = extraDays({ date, endDate, start, end });

  function handleSubmit() {
    if (quick.trim() && !parsed) {
      setFormError("Use M/D start-end, like 11/16 10am-10pm (add s for secondary).");
      return;
    }
    if (!timesValid) {
      setFormError("Times look like 10 AM or 9:30 PM.");
      return;
    }
    if (minutes === 0) {
      setFormError("Start and end can't be the same.");
      return;
    }
    setFormError(null);
    onConfirm({ date, endDate, start, end, type, note: note.trim() });
  }

  // Enter submits from any field; Escape is handled by <Modal>.
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSubmit();
  };

  return (
    <Modal
      onClose={onCancel}
      className="oncall-modal"
      overlayClassName="oncall-modal__overlay"
      labelledBy="oncall-modal-title"
    >
      <h3 id="oncall-modal-title" className="ui-modal__title oncall-modal__title">
        {shift ? "Edit On-call Shift" : "Add On-call Shift"}
      </h3>
      {copyOf && !shift && (
        <p className="field__hint oncall-modal__copied">
          Same hours as the {formatDateKey(copyOf.date)} shift — pick the new
          date.
        </p>
      )}

      <div className="field oncall-modal__quick">
        <label className="field__label oncall-modal__label" htmlFor="oncall-modal-quick">
          Quick add
        </label>
        <input
          id="oncall-modal-quick"
          ref={quickRef}
          className="input oncall-modal__input oncall-modal__input--mono"
          type="text"
          placeholder="11/16 10am-10pm"
          value={quick}
          onChange={(e) => handleQuickChange(e.target.value)}
          onKeyDown={onKey}
          aria-label="Quick add on-call shift"
          autoComplete="off"
          spellCheck={false}
        />
        {quick.trim() ? (
          <p
            className={`oncall-modal__preview${parsed ? "" : " oncall-modal__preview--error"}`}
          >
            <Icon name={parsed ? "check" : "alert"} size={14} />
            <span>
              {parsed
                ? describeQuick(parsed)
                : "Use M/D start-end, like 11/16 10am-10pm or 11/12 10pm-6am (add s for secondary), or 12/18-12/21 6pm-9am for several days"}
            </span>
          </p>
        ) : (
          <p className="field__hint oncall-modal__hint">
            Month/day and hours (10am-10pm, or 10-22) fill the fields below —
            end with “s” for a secondary shift, or give two days
            (12/18-12/21 6pm-9am) for a shift over several days.
          </p>
        )}
      </div>

      <div className="oncall-modal__fields">
        <div className="field oncall-modal__date">
          <span className="field__label oncall-modal__label">Date</span>
          <div
            className="segmented oncall-modal__range"
            role="radiogroup"
            aria-label="Calendar sets"
          >
            {(["start", "end"] as const).map((which) => (
              <button
                key={which}
                type="button"
                role="radio"
                aria-checked={picking === which}
                className={`segmented__btn oncall-modal__range-btn oncall-modal__range-btn--${which}${picking === which ? " segmented__btn--active oncall-modal__range-btn--active" : ""}`}
                onClick={() => setPicking(which)}
              >
                <span className="oncall-modal__range-label">
                  {which === "start" ? "Starts" : "Ends"}
                </span>
                <span className="oncall-modal__range-day">
                  {which === "start"
                    ? shortDay(date)
                    : rangeEnd === date
                      ? "Same day"
                      : shortDay(rangeEnd)}
                </span>
              </button>
            ))}
          </div>
          <EcdCalendar
            key={picking}
            mode="date"
            value={picking === "start" ? date : rangeEnd}
            onChange={pickDay}
            rangeFrom={date}
            rangeTo={rangeEnd}
          />
        </div>

        <div className="oncall-modal__times">
          <div className="field">
            <span className="field__label oncall-modal__label">Type</span>
            <div
              className="segmented oncall-modal__segmented"
              role="radiogroup"
              aria-label="Shift type"
            >
              {(["primary", "secondary"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={type === t}
                  className={`segmented__btn oncall-modal__seg oncall-modal__seg--${t}${type === t ? " segmented__btn--active oncall-modal__seg--active" : ""}`}
                  onClick={() => setType(t)}
                >
                  <span
                    className={`oncall-modal__swatch oncall-modal__swatch--${t}`}
                    aria-hidden="true"
                  />
                  {t === "primary" ? "Primary" : "Secondary"}
                </button>
              ))}
            </div>
          </div>

          <div className="oncall-modal__time-pair">
            <label className="field oncall-modal__label">
              <span className="field__label">Start</span>
              <input
                className="input oncall-modal__input oncall-modal__input--mono"
                value={startText}
                onChange={(e) => setStartText(e.target.value)}
                onKeyDown={onKey}
                placeholder="10 AM"
                aria-label="Start time"
              />
            </label>
            <label className="field oncall-modal__label">
              <span className="field__label">End</span>
              <input
                className="input oncall-modal__input oncall-modal__input--mono"
                value={endText}
                onChange={(e) => setEndText(e.target.value)}
                onKeyDown={onKey}
                placeholder="10 PM"
                aria-label="End time"
              />
            </label>
          </div>

          <label className="field oncall-modal__label">
            <span className="field__label">Note</span>
            <input
              className="input oncall-modal__input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={onKey}
              placeholder="Optional"
              aria-label="Note"
            />
          </label>

          <p
            className={`oncall-modal__summary${minutes > 0 ? "" : " oncall-modal__summary--invalid"}`}
          >
            <Icon name="clock" size={14} />
            <span>
              {minutes > 0
                ? `${formatSpan(minutes)}${daysLater === 1 ? " · ends next day" : daysLater > 1 ? ` · ends ${shortDay(endDate)}` : ""}`
                : "Start and end can't be the same."}
            </span>
          </p>
        </div>
      </div>

      {(formError ?? error) && (
        <p className="ui-modal__error oncall-modal__error" role="alert">
          {formError ?? error}
        </p>
      )}

      <div className="ui-modal__actions oncall-modal__actions">
        <button className="btn btn--secondary oncall-modal__btn" onClick={onCancel}>
          Cancel
        </button>
        <button
          className="btn btn--primary oncall-modal__btn oncall-modal__btn--primary"
          onClick={handleSubmit}
        >
          {shift ? "Save" : "Add"}
        </button>
      </div>
    </Modal>
  );
}
