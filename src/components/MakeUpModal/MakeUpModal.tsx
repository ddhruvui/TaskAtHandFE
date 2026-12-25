import { useEffect, useRef } from "react";
import { Modal } from "../Modal";
import { Icon } from "../Icon";
import "./MakeUpModal.css";

interface MakeUpModalProps {
  taskName: string;
  /**
   * The missed day: its weekday ("Mon") for the card's Make up button; for a
   * tick, `makeUpDayPhrase` — "yesterday" when it was, else the weekday.
   */
  dayLabel: string;
  /** The streak the make-up brings back */
  restores: number;
  onConfirm: () => void;
  /** Closes the dialog without doing anything (Escape, overlay, Cancel). */
  onCancel: () => void;
  /**
   * Set when the dialog interrupts a tick on Today: the user is marking the
   * habit done anyway, so the question becomes "make up the missed day too?".
   * This is the "No, just today" answer — tick only, no make-up. `onConfirm` then
   * means "tick and make up". Escape/overlay still call `onCancel`, which
   * leaves the task untouched.
   */
  onDecline?: () => void;
}

/**
 * Confirms a habit make-up — "I skipped Monday, I'm doing it twice today."
 * A make-up is permanent (the backend's archive is append-only), so it gets a
 * dialog rather than a one-tap button. Focus starts on the safe choice:
 * Cancel, or "No, just today" when it interrupts a tick.
 *
 * The tick variant is a plain yes/no question ("Did you do yesterday's
 * too?") whose two answers each say what happens to the streak.
 */
export default function MakeUpModal({
  taskName,
  dayLabel,
  restores,
  onConfirm,
  onCancel,
  onDecline,
}: MakeUpModalProps) {
  const safeRef = useRef<HTMLButtonElement>(null);
  const ticking = Boolean(onDecline);

  useEffect(() => {
    safeRef.current?.focus();
  }, []);

  if (ticking) {
    // "yesterday" reads as itself; a weekday needs "on": "missed it on Mon"
    const when = dayLabel === "yesterday" ? "yesterday" : `on ${dayLabel}`;
    const possessive = dayLabel === "yesterday" ? "yesterday's" : `${dayLabel}'s`;
    return (
      <Modal
        onClose={onCancel}
        className="makeup-modal makeup-modal--tick"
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
              Did you do {possessive} too?
            </h3>
            <p className="ui-modal__description makeup-modal__description">
              You missed “{taskName}” {when}. Doing an extra session today
              covers it.
            </p>
          </div>
        </div>
        <div className="makeup-modal__choices">
          <button
            className="btn btn--primary makeup-modal__choice makeup-modal__btn--confirm"
            onClick={onConfirm}
          >
            <span className="makeup-modal__choice-label">Yes, I did both</span>
            <span className="makeup-modal__choice-hint">
              Keeps your streak and makes it 🔥 {restores + 1}
            </span>
          </button>
          <button
            ref={safeRef}
            className="btn btn--secondary makeup-modal__choice makeup-modal__btn--decline"
            onClick={onDecline}
          >
            <span className="makeup-modal__choice-label">No, just today</span>
            <span className="makeup-modal__choice-hint">
              The streak starts again at 1
            </span>
          </button>
        </div>
        <p className="makeup-modal__note makeup-modal__note--tick">
          You can only cover {dayLabel === "yesterday" ? "yesterday" : dayLabel}{" "}
          until midnight.
        </p>
      </Modal>
    );
  }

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
            it and your 🔥 {restores}-day streak keeps going — {dayLabel} then
            counts as kept.
          </p>
          <p className="makeup-modal__note">This can't be undone.</p>
        </div>
      </div>
      <div className="ui-modal__actions makeup-modal__actions">
        <button
          ref={safeRef}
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
