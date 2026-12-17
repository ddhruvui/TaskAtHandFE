import { useState } from "react";
import type { HabitMakeUp, Task } from "../../types";
import { makeUpDayPhrase, type HabitStreak } from "../../utils/goalSync";
import { TODAY_QUOTE, type RestartBanner } from "../../utils/restart";
import { Icon } from "../Icon";
import { MakeUpModal } from "../MakeUpModal";
import "../TaskCard/TaskCard.css";
import "./TodayList.css";

interface TodayListProps {
  tasks: Task[];
  /**
   * Marks the task done. `alsoMakeUp` is true when the user also chose to
   * cover the habit's open missed day (`POST /tasks/:id/makeup`).
   */
  onToggleDone: (task: Task, alsoMakeUp?: boolean) => void;
  /**
   * The habit's streak (`streakFor` in goalSync), or undefined for a task
   * that is not a goal habit. A habit row shows its 🔥 count, and while its
   * latest missed day is still open (`streak.makeUp`) a "Missed yesterday"
   * tag — ticking it then asks "Did you do yesterday's too?" before marking
   * it done. Today is where a habit gets ticked, so it is where the make-up
   * has to be visible, or the window closes unnoticed tonight.
   */
  streakFor?: (task: Task) => HabitStreak | undefined;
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
 * done, and the refetch drops it from the list. A goal habit also shows its
 * 🔥 streak, plus "Missed <day>" while that day can still be made up —
 * ticking it then first asks whether that day was done too. Rows reuse the todo's
 * `.task-card*` markup (TaskCard.css) so the two lists look alike.
 */
export default function TodayList({
  tasks,
  onToggleDone,
  streakFor,
  restart = null,
}: TodayListProps) {
  const [asking, setAsking] = useState<{
    task: Task;
    makeUp: HabitMakeUp;
  } | null>(null);

  const tick = (task: Task) => {
    const makeUp = streakFor?.(task)?.makeUp ?? null;
    if (makeUp) setAsking({ task, makeUp });
    else onToggleDone(task);
  };

  const answer = (alsoMakeUp: boolean) => {
    if (!asking) return;
    const { task } = asking;
    setAsking(null);
    onToggleDone(task, alsoMakeUp);
  };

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
        {tasks.map((task) => {
          const streak = streakFor?.(task);
          const missed = streak?.makeUp
            ? makeUpDayPhrase(streak.makeUp.dueDate)
            : null;
          return (
          <li key={task._id} className="task-card today-list__row">
            <div className="task-card__header today-list__row-inner">
              <button
                className="task-card__checkbox"
                onClick={() => tick(task)}
                aria-label={`Mark "${task.name}" as done`}
                title="Mark as done"
              />
              <span className="task-card__name today-list__name">
                {task.name}
              </span>
              {streak && (
                <span
                  className="task-card__streak today-list__streak"
                  title={`Current streak: ${streak.current} in a row (best ${streak.longest})`}
                >
                  🔥 {streak.current}
                </span>
              )}
              {missed && (
                <span
                  className="today-list__missed"
                  title={`Tick it to cover ${missed} as well and keep a ${streak?.makeUp?.restores}-day streak`}
                >
                  Missed {missed}
                </span>
              )}
            </div>
          </li>
          );
        })}
      </ul>
      </section>
      {asking && (
        <MakeUpModal
          taskName={asking.task.name}
          dayLabel={makeUpDayPhrase(asking.makeUp.dueDate)}
          restores={asking.makeUp.restores}
          onConfirm={() => answer(true)}
          onDecline={() => answer(false)}
          onCancel={() => setAsking(null)}
        />
      )}
    </>
  );
}
