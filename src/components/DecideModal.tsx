import { Modal } from "./Modal";

interface DecideModalProps {
  taskName: string;
  times: number;
  onToday: () => void;
  onDate: () => void;
  onLetGo: () => void;
  onCancel: () => void;
}

/** A task that keeps being moved gets one real decision. */
export function DecideModal({
  taskName,
  times,
  onToday,
  onDate,
  onLetGo,
  onCancel,
}: DecideModalProps) {
  return (
    <Modal onClose={onCancel} labelledBy="decide-title">
      <div>
        <h3 id="decide-title" className="ui-modal__title">
          {taskName}
        </h3>
        <p className="ui-modal__description">
          Moved {times} times. Time to choose.
        </p>
      </div>
      <div className="choices">
        <button type="button" className="btn btn--primary" onClick={onToday}>
          Do it today
        </button>
        <button type="button" className="btn btn--secondary" onClick={onDate}>
          Give it a real date
        </button>
        <button type="button" className="btn btn--ghost" onClick={onLetGo}>
          Let it go
        </button>
      </div>
    </Modal>
  );
}
