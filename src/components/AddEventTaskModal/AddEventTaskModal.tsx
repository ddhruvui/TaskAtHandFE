import { useState, useRef, useEffect } from "react";
// Reuses the add-task modal's stylesheet and `add-modal__*` classes: adding a
// task to an event is the same gesture as adding one to a header (AddStepModal
// does the same for goal steps).
import "../AddTaskModal/AddTaskModal.css";
import { Modal } from "../Modal";

interface AddEventTaskModalProps {
  eventName: string;
  busy?: boolean;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}

/** Adds one task to an event's list (at the end) — the event heading's "+". */
export default function AddEventTaskModal({
  eventName,
  busy = false,
  onConfirm,
  onCancel,
}: AddEventTaskModalProps) {
  const [name, setName] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  function handleAdd() {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    onConfirm(trimmed);
  }

  return (
    <Modal
      onClose={onCancel}
      className="add-modal add-event-task-modal"
      overlayClassName="add-modal__overlay"
      labelledBy="add-event-task-modal-title"
    >
      <h3
        id="add-event-task-modal-title"
        className="ui-modal__title add-modal__title"
      >
        Add task{" "}
        <span className="ui-modal__subtitle add-modal__title-folder">
          — {eventName}
        </span>
      </h3>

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

      <p className="add-modal__ecd-hint">
        Added to the end of the event's list. Pick a date when you add the
        event's tasks to the todo.
      </p>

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
          disabled={busy || !name.trim()}
        >
          Add task
        </button>
      </div>
    </Modal>
  );
}
