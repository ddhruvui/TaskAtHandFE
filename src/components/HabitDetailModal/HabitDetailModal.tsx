import { useEffect, useRef, useState } from "react";
import { Modal } from "../Modal";

interface HabitDetailModalProps {
  habitName: string;
  /** What is beside the habit already */
  value: string;
  onConfirm: (detail: string) => void;
  onCancel: () => void;
}

/**
 * An optional detail beside a habit done today: "apple", "chapter 4". It is
 * written on the habit's Journal line. (Numbers have their own `CountModal`.)
 */
export default function HabitDetailModal({
  habitName,
  value,
  onConfirm,
  onCancel,
}: HabitDetailModalProps) {
  const [text, setText] = useState(value);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <Modal onClose={onCancel} labelledBy="habit-detail-title">
      <div>
        <h3 id="habit-detail-title" className="ui-modal__title">
          {habitName}
        </h3>
        <p className="ui-modal__description">
          It goes beside the habit in your Journal.
        </p>
      </div>
      <form
        className="field"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() !== value) onConfirm(text.trim());
        }}
      >
        <label className="field__label" htmlFor="habit-detail-input">
          Any detail?
        </label>
        <input
          ref={ref}
          id="habit-detail-input"
          className="input"
          maxLength={200}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="ui-modal__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={text.trim() === value}
          >
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
