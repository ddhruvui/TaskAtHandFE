import { useEffect, useRef } from "react";
import { Modal } from "../Modal";
import { Icon } from "../Icon";
import "./MakeUpModal.css";

interface MakeUpModalProps {
  taskName: string;
  /** Weekday of the missed day, e.g. "Mon" */
  dayLabel: string;
  /** The streak the make-up brings back */
  restores: number;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Confirms a habit make-up — "I skipped Monday, I'm doing it twice today."
 * A make-up is permanent (the backend's archive is append-only), so it gets a
 * dialog rather than a one-tap button. Focus starts on Cancel, the safe choice.
 */
export default function MakeUpModal({
  taskName,
  dayLabel,
  restores,
  onConfirm,
  onCancel,
}: MakeUpModalProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  return (
    <Modal
      onClose={onCancel}
      className="makeup-modal"
      overlayClassName="makeup-modal__overlay"
      labelledBy="makeup-modal-title"
    >
      <div className="makeup-modal__head">
        <span className="makeup-modal__icon" aria-hidden="true">
          <Icon name="refresh" size={18} />
        </span>
        <div className="makeup-modal__copy">
          <h3
            id="makeup-modal-title"
            className="ui-modal__title makeup-modal__title"
          >
            Make up {dayLabel}?
          </h3>
          <p className="ui-modal__description makeup-modal__description">
            You missed “{taskName}” on {dayLabel}. Do an extra session to cover
            it and your 🔥 {restores}-day streak keeps going. {dayLabel} still
            counts as missed in your completion rate.
          </p>
          <p className="makeup-modal__note">This can't be undone.</p>
        </div>
      </div>
      <div className="ui-modal__actions makeup-modal__actions">
        <button
          ref={cancelRef}
          className="btn btn--secondary makeup-modal__btn makeup-modal__btn--cancel"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="btn btn--primary makeup-modal__btn makeup-modal__btn--confirm"
          onClick={onConfirm}
        >
          I made it up
        </button>
      </div>
    </Modal>
  );
}
