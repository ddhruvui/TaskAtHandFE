import { useState, useRef, useEffect } from "react";
import type { EditPayload, TaskOrigin } from "../TaskCard/TaskCard.types";
import type { ECD } from "../../types";
import {
  buildEcdFromInputs,
  isPushedLater,
  todayDateKey,
} from "../../utils/ecd";
import { EcdCalendar } from "../DatePicker";
import { Modal } from "../Modal";
import { Icon } from "../Icon";
import { LEGACY_ORIGIN_NOTE } from "../../utils/projectSync";
import "./EditNotesModal.css";

type EcdMode = "date" | "week" | "month" | "year" | "none";

const DOW_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

interface EditNotesModalProps {
  taskName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  ecd: ECD | null;
  /**
   * Habit task owned by a goal (under "One Step At A Time"). The goal links
   * to this task by name and owns its weekday schedule, so name and ECD are
   * locked here — only notes stay editable.
   */
  goalManaged?: boolean;
  /** The goal or project that owns this task, named at the top of the dialog. */
  origin?: TaskOrigin;
  onConfirm: (payload: EditPayload) => void;
  onCancel: () => void;
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getOrdinal(n: number): string {
  const v = n % 100;
  const suffix = ["th", "st", "nd", "rd"];
  return n + (suffix[(v - 20) % 10] ?? suffix[v] ?? suffix[0]);
}

function toggleInArray<T>(arr: T[], val: T): T[] {
  if (arr.includes(val)) {
    return arr.length > 1 ? arr.filter((v) => v !== val) : arr;
  }
  return [...arr, val].sort();
}

function detectInitialState(ecd: ECD | null): {
  mode: EcdMode;
  dateVal: string;
  dowVal: (typeof DOW_LABELS)[number][];
  domVal: number[];
  yearVal: string;
} {
  if (!ecd) {
    return {
      mode: "none",
      dateVal: todayDateKey(),
      dowVal: ["Mon"],
      domVal: [1],
      yearVal: `${new Date().getDate()}/${new Date().getMonth() + 1}/${new Date().getFullYear()}`,
    };
  }

  switch (ecd.type) {
    case "date":
      return {
        mode: "date",
        dateVal: ecd.value,
        dowVal: ["Mon"],
        domVal: [1],
        yearVal: "",
      };

    case "day_of_week":
      return {
        mode: "week",
        dateVal: "",
        dowVal: ecd.value,
        domVal: [1],
        yearVal: "",
      };

    case "day_of_month":
      return {
        mode: "month",
        dateVal: "",
        dowVal: ["Mon"],
        domVal: ecd.value,
        yearVal: "",
      };

    case "day_of_year":
      return {
        mode: "year",
        dateVal: "",
        dowVal: ["Mon"],
        domVal: [1],
        yearVal: ecd.value,
      };

    default:
      return {
        mode: "none",
        dateVal: "",
        dowVal: ["Mon"],
        domVal: [1],
        yearVal: "",
      };
  }
}

export default function EditNotesModal({
  taskName,
  notes,
  createdAt,
  updatedAt,
  ecd,
  goalManaged,
  origin,
  onConfirm,
  onCancel,
}: EditNotesModalProps) {
  const [nameDraft, setNameDraft] = useState(taskName);
  // A goal/project task created before the origin line replaced it may still
  // carry the old `Step towards "…"` note — start it empty instead.
  const [draft, setDraft] = useState(
    origin && LEGACY_ORIGIN_NOTE.test(notes.trim()) ? "" : notes,
  );
  const initial = detectInitialState(ecd);
  const [mode, setMode] = useState<EcdMode>(initial.mode);
  const [dateVal, setDateVal] = useState(initial.dateVal);
  const [dowVal, setDowVal] = useState<(typeof DOW_LABELS)[number][]>(
    initial.dowVal,
  );
  const [domVal, setDomVal] = useState<number[]>(initial.domVal);
  const [yearVal, setYearVal] = useState(initial.yearVal);
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  // A postpone: the currently-selected date pushes the original one-time date
  // later. Detected live so the optional reason field can appear inline.
  const { ecd: previewEcd } = buildEcdFromInputs({
    mode,
    dateVal,
    dowVal: [...dowVal],
    domVal: [...domVal],
    yearVal,
  });
  const isPostpone = isPushedLater(ecd, previewEcd);

  // Read-only schedule line for a goal-managed habit. The full week reads as
  // "Every day"; anything narrower lists the days the goal started it on.
  const goalSchedule =
    ecd && ecd.type === "day_of_week" && ecd.value.length < 7
      ? ecd.value.join(", ")
      : "Every day";

  function handleSave() {
    // Goal-managed tasks save notes only — name and ecd pass through
    // unchanged so the goal's name-based link can never drift.
    if (goalManaged) {
      onConfirm({ name: taskName, notes: draft, ecd });
      return;
    }

    const trimmedName = nameDraft.trim();
    if (!trimmedName) {
      setFormError("Task name is required.");
      return;
    }

    const { ecd: newEcd, error } = buildEcdFromInputs({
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

    // Attach the reason only for an actual postpone with a non-blank reason;
    // the backend treats a reason-less postpone as procrastination.
    const trimmedReason = reason.trim();
    const includeReason = isPushedLater(ecd, newEcd) && trimmedReason !== "";
    onConfirm({
      name: trimmedName,
      notes: draft,
      ecd: newEcd,
      ...(includeReason ? { reason: trimmedReason } : {}),
    });
  }

  const modeLabel = (m: EcdMode) =>
    m === "none"
      ? "None"
      : m === "date"
        ? "Date"
        : m === "week"
          ? "Weekly"
          : m === "month"
            ? "Monthly"
            : "Yearly";

  return (
    <Modal
      onClose={onCancel}
      className="edit-modal"
      overlayClassName="edit-modal__overlay"
      labelledBy="edit-modal-title"
      wide
    >
      <h3 id="edit-modal-title" className="ui-modal__title edit-modal__title">
        Edit task
      </h3>

      {origin && (
        <p
          className={`edit-modal__origin edit-modal__origin--${origin.kind}`}
        >
          <span className="edit-modal__origin-icon" aria-hidden="true">
            <Icon
              name={origin.kind === "goal" ? "goals" : "projects"}
              size={12}
            />
          </span>
          {origin.kind === "goal" ? (
            "From a goal"
          ) : origin.name ? (
            <>
              From project <strong>{origin.name}</strong>
            </>
          ) : (
            "From a project"
          )}
        </p>
      )}

      <label className="field">
        <span className="field__label">Name</span>
        <input
          className={`input edit-modal__name-input${goalManaged ? " edit-modal__name-input--locked" : ""}`}
          type="text"
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSave();
          }}
          placeholder="Task name"
          readOnly={goalManaged}
          title={
            goalManaged ? "Managed by its goal — name is locked" : undefined
          }
        />
      </label>
      {goalManaged && (
        <p className="edit-modal__ecd-hint edit-modal__locked-hint">
          Habit managed by its goal — name and schedule are locked. Change its
          days in the Goals view.
        </p>
      )}
      {formError && (
        <p className="edit-modal__ecd-hint edit-modal__error" role="alert">
          {formError}
        </p>
      )}

      {/* ── ECD section ── */}
      <div className="edit-modal__ecd">
        <span className="field__label edit-modal__ecd-label">Due</span>
        {goalManaged && (
          // The goal owns the schedule — read it off the task rather than
          // assuming every day, since a step can be started on any subset of
          // the week. Changing it is done in the Goals view.
          <p className="edit-modal__ecd-hint edit-modal__schedule">
            ↻ {goalSchedule}, for life
          </p>
        )}
        {!goalManaged && (
          <>
            <div
              className="segmented edit-modal__ecd-modes"
              role="group"
              aria-label="Due"
            >
              {(["none", "date", "week", "month", "year"] as EcdMode[]).map(
                (m) => (
                  <button
                    key={m}
                    className={`segmented__btn edit-modal__mode-btn${
                      mode === m
                        ? " segmented__btn--active edit-modal__mode-btn--active"
                        : ""
                    }`}
                    aria-pressed={mode === m}
                    onClick={() => setMode(m)}
                    type="button"
                  >
                    {modeLabel(m)}
                  </button>
                ),
              )}
            </div>

            {mode === "date" && (
              <EcdCalendar mode="date" value={dateVal} onChange={setDateVal} />
            )}

            {mode === "week" && (
              <div className="edit-modal__dow">
                {DOW_LABELS.map((label) => (
                  <button
                    key={label}
                    type="button"
                    className={`edit-modal__dow-btn${
                      dowVal.includes(label)
                        ? " edit-modal__dow-btn--active"
                        : ""
                    }`}
                    onClick={() =>
                      setDowVal((prev) => toggleInArray(prev, label))
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {mode === "month" && (
              <div className="edit-modal__dom">
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`edit-modal__dom-btn${
                      domVal.includes(d) ? " edit-modal__dom-btn--active" : ""
                    }`}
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
              <p className="edit-modal__ecd-hint">
                Repeats every {dowVal.join(", ")}
              </p>
            )}
            {mode === "month" && domVal.length > 0 && (
              <p className="edit-modal__ecd-hint">
                Repeats on the{" "}
                {[...domVal]
                  .sort((a, b) => a - b)
                  .map((d) => getOrdinal(d))
                  .join(", ")}{" "}
                of each month
              </p>
            )}
            {mode === "year" && yearVal && (
              <p className="edit-modal__ecd-hint">
                Repeats annually on {yearVal}
              </p>
            )}
          </>
        )}
      </div>

      {/* ── Postpone reason (only when pushing a one-time date later) ── */}
      {isPostpone && (
        <div className="field edit-modal__postpone">
          <label
            className="field__label edit-modal__ecd-label"
            htmlFor="edit-modal-reason"
          >
            Why postpone? (optional)
          </label>
          <textarea
            id="edit-modal-reason"
            className="textarea edit-modal__reason-input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. blocked on a dependency, sick, real emergency…"
            rows={2}
          />
          <p className="edit-modal__ecd-hint">
            No reason is logged as procrastination; a valid one counts as a
            legitimate deferral.
          </p>
        </div>
      )}

      <label className="field">
        <span className="field__label">Notes</span>
        <textarea
          ref={textareaRef}
          className="textarea edit-modal__textarea"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSave();
          }}
          placeholder="Add notes…"
          rows={4}
        />
      </label>

      <div className="edit-modal__footer">
        <div className="edit-modal__meta">
          <span>
            <span className="edit-modal__meta-label">Created</span>{" "}
            {formatDate(createdAt)}
          </span>
          <span className="edit-modal__meta-sep">·</span>
          <span>
            <span className="edit-modal__meta-label">Updated</span>{" "}
            {formatDate(updatedAt)}
          </span>
        </div>
        <div className="ui-modal__actions edit-modal__actions">
          <button
            className="btn btn--secondary edit-modal__btn edit-modal__btn--cancel"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            className="btn btn--primary edit-modal__btn edit-modal__btn--confirm"
            onClick={handleSave}
          >
            Save
          </button>
        </div>
      </div>
    </Modal>
  );
}
