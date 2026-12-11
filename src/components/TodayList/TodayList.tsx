import type { Task } from "../../types";
import { TODAY_QUOTE, type RestartBanner } from "../../utils/restart";
import { Icon } from "../Icon";
import "../TaskCard/TaskCard.css";
import "./TodayList.css";

interface TodayListProps {
  tasks: Task[];
  onToggleDone: (task: Task) => void;
  /** The latest restart, from `restartBanner()`; null hides the line. */
  restart?: RestartBanner | null;
}

/**
 * "Restarted from **Dec 11, 2026** · Day 3" plus that day's encouragement,
 * above the list (and above the empty state). Only shown once the history has
 * been wiped at least once.
 */
function RestartLine({ restart }: { restart: RestartBanner }) {
  return (
    <div className="today-list__restart" role="note" aria-label="Fresh start">
      <p className="today-list__restart-date">
        Restarted from <strong>{restart.dateLabel}</strong>
        <span className="today-list__restart-day"> · Day {restart.day}</span>
      </p>
      <p className="today-list__restart-message">{restart.message}</p>
    </div>
  );
}

/**
 * Today: one flat list — no headers, dates, edit, delete, move or repeat
 * info. Each row is a checkbox and the task name; ticking it marks the task
 * done, and the refetch drops it from the list. Rows reuse the todo's
 * `.task-card*` markup (TaskCard.css) so the two lists look alike.
 */
export default function TodayList({
  tasks,
  onToggleDone,
  restart = null,
}: TodayListProps) {
  const intro = (
    <>
      <blockquote className="today-list__quote">“{TODAY_QUOTE}”</blockquote>
      {restart && <RestartLine restart={restart} />}
    </>
  );

  if (tasks.length === 0) {
    return (
      <>
        {intro}
        <div className="app-empty-state today-list__empty">
        <span className="app-empty-state__icon" aria-hidden="true">
          <Icon name="check" size={22} />
        </span>
        <p className="empty-message">Nothing left for today.</p>
        <p className="app-empty-state__hint">
          Tasks due today or overdue show up here.
        </p>
        </div>
      </>
    );
  }

  return (
    <>
      {intro}
      <section className="readme-section today-list" aria-label="Today's tasks">
      <ul className="readme-tasks today-list__items">
        {tasks.map((task) => (
          <li key={task._id} className="task-card today-list__row">
            <div className="task-card__header today-list__row-inner">
              <button
                className="task-card__checkbox"
                onClick={() => onToggleDone(task)}
                aria-label={`Mark "${task.name}" as done`}
                title="Mark as done"
              />
              <span className="task-card__name today-list__name">
                {task.name}
              </span>
            </div>
          </li>
        ))}
      </ul>
      </section>
    </>
  );
}
