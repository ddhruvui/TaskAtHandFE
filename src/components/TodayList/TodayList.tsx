import { useEffect, useRef, useState, type ReactNode } from "react";
import type { HabitMakeUp, Task } from "../../types";
import { makeUpDayPhrase, type HabitStreak } from "../../utils/goalSync";
import { TODAY_QUOTE } from "../../utils/restart";
import { Icon } from "../Icon";
import { MakeUpModal } from "../MakeUpModal";
import { ReorderableList } from "../ReorderableList";
import { GripButton } from "../GripButton";
import { targetPriority } from "../../utils/reorder";
import {
  isMilestone,
  liveStreak,
  nextTargetLabel,
  withSettling,
} from "../../utils/progress";
import "../TaskCard/TaskCard.css";
import "./TodayList.css";

/** How long a ticked row stays put, checked, before it moves to "Done today". */
const SETTLE_MS = 700;

interface TodayListProps {
  /** Open tasks due today or earlier (`todayTasks`) */
  tasks: Task[];
  /** The ones already ticked today (`doneTodayTasks`), oldest tick first */
  done: Task[];
  /** Today's "YYYY-MM-DD" key */
  today: string;
  /** Shown beside the list (`TodayAside`) */
  aside?: ReactNode;
  /** "3 habits and 2 other things", what today added up to so far */
  tally?: string;
  /** What was picked last night to start with, while it is still open */
  first?: { name: string; when: string } | null;
  /** The goal a habit belongs to */
  goalOf?: (task: Task) => string | undefined;
  /** A lighter version that is enough today ("10 minutes") */
  smallerFor?: (task: Task) => string | null;
  /** What is written beside a habit in today's Journal: "apple", "785" */
  detailFor?: (task: Task) => string;
  /** Opens the detail of a habit done today; without it, no detail buttons */
  onDetail?: (task: Task) => void;
  /** True when the habit's detail is a number to count */
  isCounted?: (task: Task) => boolean;
  /** Adds a task due today */
  onAdd?: () => void;
  /** Where a finished day leads: the goals it built, and the Journal */
  onSeeBuilt?: () => void;
  onCloseDay?: () => void;
  /**
   * Flips the task: an open one becomes done, a done one is undone.
   * `alsoMakeUp` is true when the user also chose to
   * cover the habit's open missed day (`POST /tasks/:id/makeup`).
   */
  onToggleDone: (task: Task, alsoMakeUp?: boolean) => void;
  /**
   * The habit's streak (`streakFor` in goalSync), or undefined for a task
   * that is not a goal habit. A habit row shows an unlit flame with the streak
   * so far and its next target; ticking it lights the flame and adds the day.
   * While its latest missed day is still open (`streak.makeUp`) the row says
   * "Do it twice today to save this streak", and ticking it asks "Did you do
   * yesterday's too?" first. Today is where a habit gets ticked, so it is
   * where the make-up has to be visible, or the window closes unnoticed.
   */
  streakFor?: (task: Task) => HabitStreak | undefined;
  /**
   * Save a drag of a row's grip: the task now sits at `priority` in its own
   * header (one `PUT /tasks/:id`). Today lists each header's tasks together,
   * so a task moves only among the tasks of its header. Without it, no grips.
   */
  onMove?: (task: Task, priority: number) => void | Promise<void>;
  /** The task's header name, for the "moves only among…" announcement. */
  headerNameOf?: (task: Task) => string | undefined;
}

/** The streak flame: grey until today's tick, lit after it. */
function Flame({ lit }: { lit: boolean }) {
  return (
    <svg
      className={`today-flame${lit ? " today-flame--lit" : ""}`}
      viewBox="0 0 24 24"
      width="17"
      height="17"
      aria-hidden="true"
    >
      <path d="M12.6 2c.6 3.6-1.2 5.3-2.9 7.3C8 11.2 6 13 6 16a6.2 6.2 0 0 0 12.4 0c0-3.2-1.7-5.4-2.8-6.9-.3 1.6-.9 2.5-1.9 3.1.5-3.6.4-7.2-1.1-10.2z" />
    </svg>
  );
}

/**
 * Today: one flat list — no headers, dates, edit, delete or repeat info. A row
 * is a grip, a checkbox and the task name, plus the streak and goal of a habit.
 * The day's progress is the sunrise above (`Sky`); `aside` sits beside the list.
 *
 * A ticked row keeps its place for a moment, checked and with its new streak,
 * then moves to "Done today" instead of vanishing. Only the row's Undo button
 * undoes it — a click elsewhere on the row does nothing.
 * A habit done today can take a detail or a count. When the last task is ticked
 * the list becomes the "Day complete" card with what every streak grew to, and
 * leads on to Goals and the Journal. Rows reuse the todo's `.task-card*` markup
 * (TaskCard.css) so the two lists look alike.
 */
export default function TodayList({
  tasks,
  done,
  today,
  aside,
  tally = "",
  first = null,
  goalOf,
  smallerFor,
  detailFor,
  onDetail,
  isCounted,
  onAdd,
  onSeeBuilt,
  onCloseDay,
  onToggleDone,
  streakFor,
  onMove,
  headerNameOf,
}: TodayListProps) {
  const [asking, setAsking] = useState<{
    task: Task;
    makeUp: HabitMakeUp;
  } | null>(null);
  // Rows ticked a moment ago, still shown where they were
  const [settling, setSettling] = useState<{ task: Task; index: number }[]>([]);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((id) => window.clearTimeout(id));
  }, []);

  const rows = withSettling(tasks, settling);
  const settlingIds = new Set(settling.map((s) => s.task._id));
  const doneRows = done.filter((t) => !settlingIds.has(t._id));

  const markDone = (task: Task, alsoMakeUp?: boolean) => {
    const index = rows.findIndex((t) => t._id === task._id);
    setSettling((prev) => [...prev, { task, index }]);
    timers.current.push(
      window.setTimeout(
        () =>
          setSettling((prev) => prev.filter((s) => s.task._id !== task._id)),
        SETTLE_MS,
      ),
    );
    onToggleDone(task, alsoMakeUp);
  };

  const tick = (task: Task) => {
    if (settlingIds.has(task._id)) return;
    const makeUp = streakFor?.(task)?.makeUp ?? null;
    if (makeUp) setAsking({ task, makeUp });
    else markDone(task);
  };

  const answer = (alsoMakeUp: boolean) => {
    if (!asking) return;
    const { task } = asking;
    setAsking(null);
    markDone(task, alsoMakeUp);
  };

  const total = tasks.length + done.length;
  const complete = rows.length === 0 && doneRows.length > 0;
  const quote = (
    <blockquote className="today-list__quote">“{TODAY_QUOTE}”</blockquote>
  );

  const renderDoneRow = (task: Task) => {
    const streak = streakFor?.(task);
    const now = streak ? liveStreak(streak, true, today) : 0;
    const detail = streak ? (detailFor?.(task) ?? "") : "";
    const counted = isCounted?.(task) ?? false;
    return (
      <li key={task._id} className="today-done__item">
        <div className="today-done__row">
          <Icon name="check" size={18} strokeWidth={2.6} />
          <span className="today-done__name">
            {task.name}
            {detail && <span className="today-done__detail"> · {detail}</span>}
          </span>
          {streak && isMilestone(now) && (
            <span className="today-done__milestone">Milestone</span>
          )}
          {streak && (
            <span
              className="today-list__streak today-list__streak--lit"
              title={`Current streak: ${now} in a row`}
            >
              <Flame lit />
              {!complete
                ? now
                : now === 1
                  ? "New start: 1"
                  : `${now - 1} → ${now}`}
            </span>
          )}
        </div>
        <div className="today-done__actions">
          {streak && onDetail && (
            <button
              type="button"
              className="btn btn--ghost btn--sm today-done__detail-btn"
              onClick={() => onDetail(task)}
              aria-label={`${detail && !counted ? "Change detail" : counted ? "Add count" : "Add detail"} for ${task.name}`}
            >
              {detail && !counted ? "Change" : counted ? "Add count" : "Add detail"}
            </button>
          )}
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => onToggleDone(task)}
            aria-label={`Undo "${task.name}"`}
          >
            Undo
          </button>
        </div>
      </li>
    );
  };

  const renderList = () => {
    if (total === 0) {
      return (
        <div className="app-empty-state today-list__empty">
          <span className="app-empty-state__icon" aria-hidden="true">
            <Icon name="sun" size={22} />
          </span>
          <p className="empty-message">Nothing due today.</p>
          <p className="app-empty-state__hint">
            A free day. Your streaks and beads stay exactly where they are.
          </p>
          {onAdd && (
            <button type="button" className="btn btn--secondary" onClick={onAdd}>
              <Icon name="plus" size={16} />
              Add something
            </button>
          )}
        </div>
      );
    }
    if (complete) {
      return (
        <section className="readme-section today-complete" aria-label="Day complete">
          <div className="today-complete__head">
            <h3 className="today-complete__title">
              The sun is up. Day complete.
            </h3>
            <p className="today-complete__detail">
              {tally || "Here is what you finished today."}
            </p>
          </div>
          <ul className="today-done__items">{doneRows.map(renderDoneRow)}</ul>
          {quote}
          <div className="choices today-complete__next">
            {onSeeBuilt && (
              <button type="button" className="btn btn--primary" onClick={onSeeBuilt}>
                See what it built
              </button>
            )}
            {onCloseDay && (
              <button type="button" className="btn btn--secondary" onClick={onCloseDay}>
                Close the day
              </button>
            )}
          </div>
        </section>
      );
    }
    return (
      <>
        {first && (
          <p className="today-first" role="note">
            <strong>Start with {first.name}.</strong>
            {first.when && ` You said ${first.when.toLowerCase()}.`}
          </p>
        )}
        <div className="block__head">
          <h3 className="block__title">Still open</h3>
          {onAdd && (
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={onAdd}
              aria-label="Add a task for today"
            >
              <Icon name="plus" size={16} />
              Add
            </button>
          )}
        </div>
        <section className="readme-section today-list" aria-label="Today's tasks">
          <ReorderableList
            as="ul"
            className="readme-tasks today-list__items"
            items={rows}
            getId={(task) => task._id}
            groupOf={(task) => task.headerId}
            getLabel={(task) => task.name}
            barrierMessage={(task) =>
              `${task.name} moves only among the other ${headerNameOf?.(task) ?? "header"} tasks.`
            }
            onMove={(task, to) =>
              onMove?.(
                task,
                targetPriority(
                  rows.map((t) => t.priority),
                  to,
                ),
              )
            }
          >
            {(task, _index, reorder) => {
              const ticked = settlingIds.has(task._id);
              const streak = streakFor?.(task);
              const makeUp = ticked ? null : (streak?.makeUp ?? null);
              // While a miss can still be covered, the streak at stake is the
              // one the make-up brings back, not the archive's 0
              const count = makeUp
                ? makeUp.restores
                : streak
                  ? liveStreak(streak, ticked, today)
                  : 0;
              return (
                <li
                  key={task._id}
                  className={`task-card today-list__row${onMove ? " task-card--sortable" : ""}${reorder.lifted ? " task-card--lifted" : ""}`}
                  {...reorder.rowProps}
                >
                  <div className="task-card__header today-list__row-inner">
                    {onMove && (
                      <GripButton
                        handle={reorder}
                        label={`Reorder ${task.name}`}
                        className="task-card__grip"
                      />
                    )}
                    <button
                      className={`task-card__checkbox${ticked ? " task-card__checkbox--checked today-list__ticked" : ""}`}
                      onClick={() => tick(task)}
                      aria-label={
                        ticked
                          ? `"${task.name}" done`
                          : `Mark "${task.name}" as done`
                      }
                      title={ticked ? undefined : "Mark as done"}
                    >
                      {ticked && (
                        <svg viewBox="0 0 24 24" className="task-card__check-icon">
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                      )}
                    </button>
                    <span className="today-list__text">
                      <span className="task-card__name today-list__name">
                        {task.name}
                      </span>
                      {makeUp ? (
                        <span
                          className="today-list__rescue"
                          title={`Tick it to cover ${makeUpDayPhrase(makeUp.dueDate)} as well and keep a ${makeUp.restores}-day streak`}
                        >
                          Do it twice today to save this streak
                        </span>
                      ) : (
                        streak && (
                          <span className="today-list__target">
                            {smallerFor?.(task)
                              ? `${smallerFor(task)} is enough today`
                              : nextTargetLabel(count)}
                            {goalOf?.(task) && ` · for ${goalOf(task)}`}
                          </span>
                        )
                      )}
                    </span>
                    {streak && count > 0 && (
                      <span
                        key={ticked ? "lit" : "unlit"}
                        className={`today-list__streak${ticked ? " today-list__streak--lit today-list__streak--rolled" : ""}`}
                        title={`Current streak: ${count} in a row (best ${Math.max(streak.longest, count)})`}
                      >
                        <Flame lit={ticked} />
                        {count}
                      </span>
                    )}
                  </div>
                </li>
              );
            }}
          </ReorderableList>
        </section>
        {doneRows.length > 0 && (
          <section className="today-done" aria-label="Done today">
            <h3 className="block__title today-done__title">
              Done today{tally && `: ${tally}`}
            </h3>
            <ul className="today-done__items">{doneRows.map(renderDoneRow)}</ul>
          </section>
        )}
      </>
    );
  };

  return (
    <>
      <div className="today-layout">
        <div className="today-layout__list">
          {renderList()}
          {!complete && quote}
        </div>
        {aside}
      </div>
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
