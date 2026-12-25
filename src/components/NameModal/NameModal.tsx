import { useEffect, useRef, useState } from "react";
import { Modal } from "../Modal";

interface NameModalProps {
  title: string;
  label: string;
  value?: string;
  confirmLabel: string;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}

/** One line of text, for anything that only needs naming. */
export default function NameModal({
  title,
  label,
  value = "",
  confirmLabel,
  onConfirm,
  onCancel,
}: NameModalProps) {
  const [name, setName] = useState(value);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  return (
    <Modal onClose={onCancel} labelledBy="name-modal-title">
      <h3 id="name-modal-title" className="ui-modal__title">
        {title}
      </h3>
      <form
        className="field"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onConfirm(name.trim());
        }}
      >
        <label className="field__label" htmlFor="name-modal-input">
          {label}
        </label>
        <input
          ref={ref}
          id="name-modal-input"
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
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
            disabled={!name.trim()}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}
