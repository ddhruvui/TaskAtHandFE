import { useEffect, useRef } from "react";
import { Modal } from "../Modal";
import { Icon, type IconName } from "../Icon";
import "./ConfirmModal.css";

interface ConfirmModalProps {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** The confirm button's text — "Delete" unless the action is something else. */
  confirmLabel?: string;
  /** The line under the message; says what is lost. */
  note?: string;
  /** Glyph in the dialog's badge. */
  icon?: IconName;
}

export default function ConfirmModal({
  message,
  onConfirm,
  onCancel,
  confirmLabel = "Delete",
  note = "This can't be undone.",
  icon = "trash",
}: ConfirmModalProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  // Start on Cancel — the safe choice for a destructive dialog.
  useEffect(() => cancelRef.current?.focus(), []);

  return (
    <Modal
      onClose={onCancel}
      className="confirm-modal"
      overlayClassName="confirm-modal__overlay"
      labelledBy="confirm-modal-message"
    >
      <div className="confirm-modal__head">
        <span className="confirm-modal__icon" aria-hidden="true">
          <Icon name={icon} size={18} />
        </span>
        <div className="confirm-modal__copy">
          <p id="confirm-modal-message" className="confirm-modal__message">
            {message}
          </p>
          <p className="confirm-modal__note">{note}</p>
        </div>
      </div>
      <div className="ui-modal__actions confirm-modal__actions">
        <button
          ref={cancelRef}
          className="btn btn--secondary confirm-modal__btn confirm-modal__btn--cancel"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="btn btn--danger confirm-modal__btn confirm-modal__btn--confirm"
          onClick={() => onConfirm()}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
