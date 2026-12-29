import { useState, useRef, useEffect } from "react";
import type { ECD } from "../../types";
import { buildEcdFromInputs, todayDateKey } from "../../utils/ecd";
import { EcdCalendar } from "../DatePicker";
import { Modal } from "../Modal";
import { RichNotesField } from "../RichNotesField";
import { TaskSuggestBox } from "../TaskSuggestBox";
import "./AddTaskModal.css";

type EcdMode = "date" | "week" | "month" | "year" | "none";

const DOW_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function getOrdinal(n: number): string {
  const v = n % 100;
  const suffix = ["th", "st", "nd", "rd"];
  return n + (suffix[(v - 20) % 10] ?? suffix[v] ?? suffix[0]);
}

function todayDMY(): string {
  const d = new Date();
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

function toggleInArray<T>(arr: T[], val: T): T[] {
  if (arr.includes(val)) {
    return arr.length > 1 ? arr.filter((v) => v !== val) : arr;
  }
  return [...arr, val].sort();
}

/** A task's fields to start the dialog from — set when copying a task. */
export interface AddTaskInitial {
  name: string;
  notes: string;
  ecd: ECD | null;
}

interface AddTaskModalProps {
  headerName: string;
  /** Opened away from a header (Today): the headers to choose from */
  choice?: {
    headers: { _id: string; name: string }[];
    value: string;
    onChange: (headerId: string) => void;
  };
  /** Prefill (Copy task); the dialog still creates a brand-new task. */
  initial?: AddTaskInitial;
  onConfirm: (task: { name: string; notes: string; ecd: ECD | null }) => void;
  onCancel: () => void;
}

/** The due picker's starting state: the copied task's ECD, else the defaults. */
function initialEcdState(ecd: ECD | null | undefined) {
  const state = {
    mode: "none" as EcdMode,
    dateVal: todayDateKey(),
    dowVal: ["Mon"] as (typeof DOW_LABELS)[number][],
    domVal: [1],
    yearVal: todayDMY(),
  };
  switch (ecd?.type) {
    case "date":
      return { ...state, mode: "date" as EcdMode, dateVal: ecd.value };
    case "day_of_week":
      return { ...state, mode: "week" as EcdMode, dowVal: [...ecd.value] };
    case "day_of_month":
      return { ...state, mode: "month" as EcdMode, domVal: [...ecd.value] };
    case "day_of_year":
      return { ...state, mode: "year" as EcdMode, yearVal: ecd.value };
    default:
      return state;
  }
}

export default function AddTaskModal({
  headerName,
  choice,
  initial,
  onConfirm,
  onCancel,
}: AddTaskModalProps) {
  const [start] = useState(() => initialEcdState(initial?.ecd));
  const [name, setName] = useState(initial?.name ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  // The notes editor reads its value only on mount, so filling it remounts it
  const [notesKey, setNotesKey] = useState(0);
  const [mode, setMode] = useState<EcdMode>(start.mode);
  const [dateVal, setDateVal] = useState(start.dateVal);
  const [dowVal, setDowVal] = useState<(typeof DOW_LABELS)[number][]>(
    start.dowVal,
  );
  const [domVal, setDomVal] = useState<number[]>(start.domVal);
  const [yearVal, setYearVal] = useState(start.yearVal);
  const [formError, setFormError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = nameRef.current;
    el?.focus();
    // A copied name is selected so it can be retyped or kept as is.
    if (initial) el?.select();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleAdd() {
    const trimmed = name.trim();
    if (!trimmed) return;

    const { ecd, error } = buildEcdFromInputs({
      mode,
      dateVal,
      dowVal: [...dowVal],
      domVal: [...domVal],
      yearVal,
    });
    if (error) {
      setFormError(error);
      return;
    }
    setFormError(null);

    onConfirm({ name: trimmed, notes, ecd });
  }

  return (
    <Modal
      onClose={onCancel}
      className="add-modal"
      overlayClassName="add-modal__overlay"
      labelledBy="add-modal-title"
    >
      <h3 id="add-modal-title" className="ui-modal__title add-modal__title">
        Add task{" "}
        {!choice && (
          <span className="ui-modal__subtitle add-modal__title-folder">
            — {headerName}
          </span>
        )}
      </h3>
      {formError && (
        <p className="add-modal__ecd-hint add-modal__error" role="alert">
          {formError}
        </p>
      )}

      <TaskSuggestBox
        headerName={headerName}
        current={{ name, notes }}
        onFill={(values) => {
          setName(values.name);
          setNotes(values.notes);
          setNotesKey((k) => k + 1);
        }}
      />

      {/* Task name */}
      <input
        ref={nameRef}
        className="input add-modal__name-input"
        type="text"
        placeholder="Task name…"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") handleAdd();
        }}
      />

      {choice && (
        <label className="field">
          <span className="field__label">Under</span>
          <select
            className="input"
            value={choice.value}
            onChange={(e) => choice.onChange(e.target.value)}
          >
            {choice.headers.map((h) => (
              <option key={h._id} value={h._id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {/* ECD section */}
      <div className="add-modal__ecd">
        <span className="field__label add-modal__ecd-label">Due</span>
        <div
          className="segmented add-modal__ecd-modes"
          role="group"
          aria-label="Due"
        >
          {(["none", "date", "week", "month", "year"] as EcdMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`segmented__btn add-modal__mode-btn${mode === m ? " segmented__btn--active add-modal__mode-btn--active" : ""}`}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m === "none"
                ? "None"
                : m === "date"
                  ? "Date"
                  : m === "week"
                    ? "Weekly"
                    : m === "month"
                      ? "Monthly"
                      : "Yearly"}
            </button>
          ))}
        </div>

        {mode === "date" && (
          <EcdCalendar mode="date" value={dateVal} onChange={setDateVal} />
        )}

        {mode === "week" && (
          <div className="add-modal__dow">
            {DOW_LABELS.map((label) => (
              <button
                key={label}
                type="button"
                className={`add-modal__dow-btn${dowVal.includes(label) ? " add-modal__dow-btn--active" : ""}`}
                onClick={() => setDowVal((prev) => toggleInArray(prev, label))}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {mode === "month" && (
          <div className="add-modal__dom">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
              <button
                key={d}
                type="button"
                className={`add-modal__dom-btn${domVal.includes(d) ? " add-modal__dom-btn--active" : ""}`}
                onClick={() => setDomVal((prev) => toggleInArray(prev, d))}
              >
                {d}
              </button>
            ))}
          </div>
        )}

        {mode === "year" && (
          <EcdCalendar mode="year" value={yearVal} onChange={setYearVal} />
        )}

        {mode === "week" && dowVal.length > 0 && (
          <p className="add-modal__ecd-hint">
            Repeats every {dowVal.join(", ")}
          </p>
        )}
        {mode === "month" && domVal.length > 0 && (
          <p className="add-modal__ecd-hint">
            Repeats on the{" "}
            {[...domVal]
              .sort((a, b) => a - b)
              .map((d) => getOrdinal(d))
              .join(", ")}{" "}
            of each month
          </p>
        )}
        {mode === "year" && yearVal && (
          <p className="add-modal__ecd-hint">Repeats annually on {yearVal}</p>
        )}
      </div>

      {/* Notes */}
      <RichNotesField
        key={notesKey}
        value={notes}
        onChange={setNotes}
        placeholder="Notes (optional)…"
        className="add-modal__notes"
        editorClassName="add-modal__textarea"
      />

      <div className="ui-modal__actions add-modal__actions">
        <button
          className="btn btn--secondary add-modal__btn add-modal__btn--cancel"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="btn btn--primary add-modal__btn add-modal__btn--confirm"
          onClick={handleAdd}
          disabled={!name.trim()}
        >
          Add task
        </button>
      </div>
    </Modal>
  );
}
