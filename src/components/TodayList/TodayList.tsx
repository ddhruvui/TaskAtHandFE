import type { Task } from "../../types";
import { Icon } from "../Icon";
import "../TaskCard/TaskCard.css";
import "./TodayList.css";

interface TodayListProps {
  tasks: Task[];
  onToggleDone: (task: Task) => void;
}

/**
 * Today: one flat list — no headers, dates, edit, delete, move or repeat
 * info. Each row is a checkbox and the task name; ticking it marks the task
 * done, and the refetch drops it from the list. Rows reuse the todo's
 * `.task-card*` markup (TaskCard.css) so the two lists look alike.
 */
export default function TodayList({ tasks, onToggleDone }: TodayListProps) {
  if (tasks.length === 0) {
    return (
      <div className="app-empty-state today-list__empty">
        <span className="app-empty-state__icon" aria-hidden="true">
          <Icon name="check" size={22} />
        </span>
        <p className="empty-message">Nothing left for today.</p>
        <p className="app-empty-state__hint">
          Tasks due today or overdue show up here.
        </p>
      </div>
    );
  }

  return (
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
  );
}
