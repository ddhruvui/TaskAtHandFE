import { useEffect, useRef, useState } from "react";
import { Modal } from "../Modal";
import { Icon, type IconName } from "../Icon";
import "./ConfirmModal.css";

interface ConfirmModalProps {
  message: string;
  onConfirm: (reason?: string, noLongerRequired?: boolean) => void;
  onCancel: () => void;
  /**
   * When true, show a required reason field; Delete stays disabled until it is
   * filled — or until "No longer required" is ticked, a valid delete that needs
   * no reason and is not archived.
   */
  requireReason?: boolean;
  reasonLabel?: string;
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
  requireReason = false,
  reasonLabel = "Why are you deleting this?",
  confirmLabel = "Delete",
  note = "This can't be undone.",
  icon = "trash",
}: ConfirmModalProps) {
  const [reason, setReason] = useState("");
  const [noLongerRequired, setNoLongerRequired] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // With a reason to type, start in the field; otherwise on Cancel — the
  // safe choice for a destructive dialog.
  useEffect(() => {
    if (requireReason) textareaRef.current?.focus();
    else cancelRef.current?.focus();
  }, [requireReason]);

  const trimmed = reason.trim();
  const canConfirm = !requireReason || noLongerRequired || trimmed.length > 0;

  const handleConfirm = () => {
    if (!canConfirm) return;
    if (!requireReason) onConfirm(undefined);
    else if (noLongerRequired) onConfirm(undefined, true);
    else onConfirm(trimmed);
  };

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
      {requireReason && (
        <label className="confirm-modal__no-longer-required">
          <input
            type="checkbox"
            className="confirm-modal__no-longer-required-input"
            checked={noLongerRequired}
            onChange={(e) => setNoLongerRequired(e.target.checked)}
          />
          <span>
            <span className="confirm-modal__no-longer-required-label">
              No longer required
            </span>
            <span className="confirm-modal__no-longer-required-hint">
              A valid delete — not archived, no reason needed
            </span>
          </span>
        </label>
      )}
      {requireReason && !noLongerRequired && (
        <label className="field confirm-modal__reason">
          <span className="field__label confirm-modal__reason-label">
            {reasonLabel}
          </span>
          <textarea
            ref={textareaRef}
            className="textarea confirm-modal__reason-input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                handleConfirm();
            }}
            rows={3}
            placeholder="e.g. too big, ran out of time, lost interest…"
          />
        </label>
      )}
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
          onClick={handleConfirm}
          disabled={!canConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
