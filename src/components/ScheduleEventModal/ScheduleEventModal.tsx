import { useState } from "react";
import type { EventTemplate } from "../../types";
import { addDaysToDateKey, formatDateKey, todayDateKey } from "../../utils/ecd";
import { EcdCalendar } from "../DatePicker";
import { Modal } from "../Modal";
import "./ScheduleEventModal.css";

/** Quick date picks above the calendar: today, tomorrow and the next
 * Saturday that is not already one of those two. */
function dateShortcuts(): { label: string; key: string }[] {
  const today = todayDateKey();
  const [y, m, d] = today.split("-").map((n) => parseInt(n, 10));
  const weekday = new Date(y, m - 1, d).getDay();
  let toSaturday = (6 - weekday + 7) % 7;
  if (toSaturday < 2) toSaturday += 7;
  return [
    { label: "Today", key: today },
    { label: "Tomorrow", key: addDaysToDateKey(today, 1) },
    { label: "Saturday", key: addDaysToDateKey(today, toSaturday) },
  ];
}

interface ScheduleEventModalProps {
  event: EventTemplate;
  /** The tasks ticked in the Events view, in the event's order. The dialog
      only asks for the date — what to add was picked on the list. */
  tasks: string[];
  onConfirm: (draft: { date: string; tasks: string[] }) => void;
  onCancel: () => void;
}

export default function ScheduleEventModal({
  event,
  tasks,
  onConfirm,
  onCancel,
}: ScheduleEventModalProps) {
  const [date, setDate] = useState(todayDateKey);
  const [shortcuts] = useState(dateShortcuts);
  // Remounts the calendar after a shortcut so it jumps to that date's month
  const [calendarKey, setCalendarKey] = useState(0);

  function pickShortcut(key: string) {
    setDate(key);
    setCalendarKey((k) => k + 1);
  }

  function handleConfirm() {
    if (tasks.length === 0) return;
    onConfirm({ date, tasks });
  }

  const countLabel = `${tasks.length} task${tasks.length === 1 ? "" : "s"}`;

  return (
    <Modal
      onClose={onCancel}
      className="schedule-modal"
      overlayClassName="schedule-modal__overlay"
      labelledBy="schedule-modal-title"
    >
      <h3
        id="schedule-modal-title"
        className="ui-modal__title schedule-modal__title"
      >
        Add to todo{" "}
        <span className="ui-modal__subtitle schedule-modal__title-event">
          — {event.name}
        </span>
      </h3>

      {/* Date */}
      <div className="schedule-modal__section">
        <span className="field__label schedule-modal__label">Date</span>
        <div className="segmented schedule-modal__shortcuts">
          {shortcuts.map((s) => {
            const active = s.key === date;
            return (
              <button
                key={s.label}
                type="button"
                className={`segmented__btn schedule-modal__shortcut${active ? " segmented__btn--active schedule-modal__shortcut--active" : ""}`}
                onClick={() => pickShortcut(s.key)}
                aria-pressed={active}
                title={formatDateKey(s.key)}
              >
                {s.label}
                <span className="schedule-modal__shortcut-date">
                  {formatDateKey(s.key)
                    .replace(/, \d{4}$/, "")
                    .replace(/^\w+, /, "")}
                </span>
              </button>
            );
          })}
        </div>
        <EcdCalendar
          key={calendarKey}
          mode="date"
          value={date}
          onChange={setDate}
        />
      </div>

      {/* What's being added, as one quiet line — the list itself was
          picked in the Events view */}
      <p className="schedule-modal__summary" title={tasks.join("\n")}>
        {tasks.join(" · ")}
      </p>

      <div className="ui-modal__actions schedule-modal__actions">
        <button
          type="button"
          className="btn btn--secondary schedule-modal__btn schedule-modal__btn--cancel"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn btn--primary schedule-modal__btn schedule-modal__btn--confirm"
          onClick={handleConfirm}
          disabled={tasks.length === 0}
        >
          Add {countLabel}
        </button>
      </div>
    </Modal>
  );
}
