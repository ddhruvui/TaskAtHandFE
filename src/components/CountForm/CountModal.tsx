import type { Count } from "../../types";
import type { CountEntry } from "../../utils/counts";
import { Modal } from "../Modal";
import CountForm from "./CountForm";

interface CountModalProps {
  habitName: string;
  counts: Count[];
  today: string;
  onSave: (entry: CountEntry) => Promise<boolean>;
  onCancel: () => void;
}

/** Today's counts for one habit, from its row on Today. */
export default function CountModal({
  habitName,
  counts,
  today,
  onSave,
  onCancel,
}: CountModalProps) {
  return (
    <Modal onClose={onCancel} labelledBy="count-modal-title">
      <div>
        <h3 id="count-modal-title" className="ui-modal__title">
          {habitName}
        </h3>
        <p className="ui-modal__description">
          Fill in either number, or both. A day without a count still counts as
          done.
        </p>
      </div>
      <CountForm
        habits={[habitName]}
        counts={counts}
        today={today}
        onSave={onSave}
        onCancel={onCancel}
      />
    </Modal>
  );
}
