import { useState, useRef, useEffect } from "react";
import { todayDateKey } from "../../utils/ecd";
import { EcdCalendar } from "../DatePicker";
import { Modal } from "../Modal";
import { RichNotesField } from "../RichNotesField";
import { TaskSuggestBox } from "../TaskSuggestBox";
import "./ProjectTaskModal.css";

type DateMode = "none" | "date";

interface ProjectTaskModalProps {
  projectName: string;
  /** When provided, we're editing; otherwise adding. */
  task?: { name: string; notes: string; date: string | null };
  /**
   * Adding only: start the form from these values — "Copy task" prefills the
   * copied task's name, notes and date, ready to tweak and add as a new task.
   */
  initial?: { name: string; notes: string; date: string | null };
  /** True while the parent's save is in flight — blocks a duplicate submit. */
  busy?: boolean;
  onConfirm: (draft: {
    name: string;
    notes: string;
    date: string | null;
  }) => void;
  onCancel: () => void;
}

/**
 * Add/edit a project task: a name plus an optional one-time target date.
 * Mirrors the todo's AddTaskModal interaction, but project tasks only
 * support plain dates (no recurring ECD types) — a dated task is mirrored
 * into the todo under a header named after the project.
 */
export default function ProjectTaskModal({
  projectName,
  task,
  initial,
  busy = false,
  onConfirm,
  onCancel,
}: ProjectTaskModalProps) {
  const start = task ?? initial;
  const [name, setName] = useState(start?.name ?? "");
  const [notes, setNotes] = useState(start?.notes ?? "");
  // The notes editor reads its value only on mount, so filling it remounts it
  const [notesKey, setNotesKey] = useState(0);
  const [mode, setMode] = useState<DateMode>(start?.date ? "date" : "none");
  const [dateVal, setDateVal] = useState(start?.date ?? todayDateKey());
  const nameRef = useRef<HTMLInputElement>(null);

  // Focus once on open. The parent passes `task` as a fresh object on every
  // render, so depending on it would steal focus (and any notes selection)
  // back to the name whenever the panel refreshes behind the dialog.
  const editing = !!task;
  useEffect(() => {
    nameRef.current?.focus();
    // Select all text when editing or copying, so typing replaces the name
    if (editing || initial) nameRef.current?.select();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit() {
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) return;
    onConfirm({
      name: trimmed,
      notes,
      date: mode === "date" ? dateVal : null,
    });
  }

  return (
    <Modal
      onClose={onCancel}
      className="project-task-modal"
      overlayClassName="project-task-modal__overlay"
      labelledBy="project-task-modal-title"
    >
      <h3
        id="project-task-modal-title"
        className="ui-modal__title project-task-modal__title"
      >
        {task ? "Edit task" : "Add task"}{" "}
        <span className="ui-modal__subtitle project-task-modal__title-folder">
          — {projectName}
        </span>
      </h3>

      {!task && (
        <TaskSuggestBox
          headerName={projectName}
          current={{ name, notes }}
          onFill={(values) => {
            setName(values.name);
            setNotes(values.notes);
            setNotesKey((k) => k + 1);
          }}
        />
      )}

      {/* Task name */}
      <input
        ref={nameRef}
        className="input project-task-modal__name-input"
        type="text"
        placeholder="Task name…"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") handleSubmit();
        }}
      />

      {/* Date section */}
      <div className="project-task-modal__ecd">
        <span className="field__label project-task-modal__ecd-label">Due</span>
        <div
          className="segmented project-task-modal__ecd-modes"
          role="group"
          aria-label="Due"
        >
          {(["none", "date"] as DateMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={`segmented__btn project-task-modal__mode-btn${mode === m ? " segmented__btn--active project-task-modal__mode-btn--active" : ""}`}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m === "none" ? "None" : "Date"}
            </button>
          ))}
        </div>

        {mode === "date" && (
          <EcdCalendar mode="date" value={dateVal} onChange={setDateVal} />
        )}

        {mode === "date" && (
          <p className="field__hint project-task-modal__ecd-hint">
            Will appear in the todo under "{projectName}"
          </p>
        )}
      </div>

      {/* Notes — mirrored onto the linked todo task */}
      <RichNotesField
        key={notesKey}
        label="Notes"
        value={notes}
        onChange={setNotes}
        placeholder="Add notes…"
        className="project-task-modal__notes"
        editorClassName="project-task-modal__notes-input"
      />

      <div className="ui-modal__actions project-task-modal__actions">
        <button
          className="btn btn--secondary project-task-modal__btn project-task-modal__btn--cancel"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="btn btn--primary project-task-modal__btn project-task-modal__btn--confirm"
          onClick={handleSubmit}
          disabled={!name.trim() || busy}
        >
          {task ? "Save" : "Add task"}
        </button>
      </div>
    </Modal>
  );
}
