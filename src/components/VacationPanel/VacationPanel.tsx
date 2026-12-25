import { useState, useEffect, useCallback } from "react";
import type {
  EventTemplate,
  Vacation,
  VacationStatus,
  VacationTask,
} from "../../types";
import * as vacationsApi from "../../api/vacations";
import * as eventsApi from "../../api/events";
import * as tasksApi from "../../api/tasks";
import { addListToTodo } from "../../utils/lists";
import { plural } from "../../utils/sunrise";
import { VacationModal } from "../VacationModal";
import { AddButton } from "../AddButton";
import { ConfirmModal } from "../ConfirmModal";
import { EcdCalendar } from "../DatePicker";
import { Icon } from "../Icon";
import { Modal } from "../Modal";
import "./VacationPanel.css";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * "2026-09-03" → "3 Sep 2026". Parsed by component, never via `new Date(...)`,
 * which would shift a day across timezones — the same rule the rest of the app
 * follows for date strings.
 */
function formatDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return `${date} ${SHORT_MONTHS[month - 1]} ${year}`;
}

/** Whole days a range covers, both ends inclusive — a one-day trip is 1. */
function lengthOf(vacation: Pick<Vacation, "startDate" | "endDate">): number {
  return (
    Math.round(
      (Date.parse(`${vacation.endDate}T00:00:00Z`) -
        Date.parse(`${vacation.startDate}T00:00:00Z`)) /
        86400000,
    ) + 1
  );
}

function dayBefore(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - 86400000)
    .toISOString()
    .slice(0, 10);
}

/** The day after a vacation ends — the sensible default when re-dating out of it. */
function dayAfter(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86400000)
    .toISOString()
    .slice(0, 10);
}

interface VacationPanelProps {
  /** Called after a re-date, so the todo list picks up the moved task. */
  onTasksChanged: () => void | Promise<void>;
  /**
   * Called with the fresh status after every book, edit or delete, so the
   * app-level banner and the sidebar's live dot follow a trip booked to start
   * today (or one deleted mid-trip) without a reload. Shleeji's VacationSection
   * reports the same way.
   */
  onStatusChanged?: (status: VacationStatus) => void;
}

/**
 * Vacation view: book time off, correct a trip after the fact, and re-date the
 * tasks that fall inside one.
 *
 * The re-date list only ever offers **one-time dated tasks**, because they are
 * the only kind that can be moved — a recurring task cannot be pushed without
 * permanently rewriting its schedule, so the backend exempts those days
 * instead. Every move here is sent with `vacationMove: true`, which is what
 * stops a trip booked in advance being read as procrastination: the reschedule
 * happens before the vacation starts, so its timestamp alone proves nothing.
 */
export default function VacationPanel({
  onTasksChanged,
  onStatusChanged,
}: VacationPanelProps) {
  const [vacations, setVacations] = useState<Vacation[]>([]);
  const [status, setStatus] = useState<VacationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalState, setModalState] = useState<{
    mode: "add" | "edit";
    vacation?: Vacation;
    error?: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Vacation | null>(null);

  /** Which vacation's task list is expanded, and what it holds. */
  const [openTasksFor, setOpenTasksFor] = useState<string | null>(null);
  const [tasks, setTasks] = useState<VacationTask[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  /** The task currently being re-dated, with the date the picker is showing. */
  const [redating, setRedating] = useState<{
    task: VacationTask;
    date: string;
  } | null>(null);

  /** The reusable lists, for packing, and the trip being packed for */
  const [lists, setLists] = useState<EventTemplate[]>([]);
  const [packing, setPacking] = useState<{
    vacation: Vacation;
    picked: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [all, current] = await Promise.all([
      vacationsApi.getAll(),
      vacationsApi.getStatus(),
    ]);
    setVacations(all);
    setStatus(current);
    onStatusChanged?.(current);
  }, [onStatusChanged]);

  useEffect(() => {
    // Initial load: setState happens in the promise callback, not the effect
    // body (keeps react-hooks/set-state-in-effect happy)
    Promise.all([vacationsApi.getAll(), vacationsApi.getStatus()]).then(
      ([all, current]) => {
        setVacations(all);
        setStatus(current);
        setLoading(false);
      },
      (err: Error) => {
        setError(err.message);
        setLoading(false);
      },
    );
  }, []);

  const today = status?.today ?? "";
  const activeId = status?.active?._id ?? null;

  /* ── Vacation CRUD (no optimistic updates: mutate via API, then refetch) ── */

  const handleSave = async (draft: {
    startDate: string;
    endDate: string;
    note: string;
  }) => {
    if (!modalState) return;
    try {
      if (modalState.mode === "add") {
        await vacationsApi.create(draft);
      } else {
        await vacationsApi.update(modalState.vacation!._id, draft);
      }
      await load();
      setModalState(null);
      setError(null);
    } catch (err) {
      const { message } = err as Error;
      setError(message);
      // The dialog stays open; show the failure inside it too
      setModalState((s) => s && { ...s, error: message });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await vacationsApi.remove(deleteTarget._id);
      if (openTasksFor === deleteTarget._id) setOpenTasksFor(null);
      await load();
      setDeleteTarget(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /** Run one change to a trip, then show everything as it now is. */
  const change = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      await load();
      if (openTasksFor) setTasks(await vacationsApi.getTasks(openTasksFor));
      setError(null);
      await onTasksChanged();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** Everything dated inside the trip goes to the first day back. */
  const handleMoveAllAfter = (vacation: Vacation) =>
    change(async () => {
      const inside = await vacationsApi.getTasks(vacation._id);
      for (const task of inside) {
        await tasksApi.update(task._id, {
          ecd: { type: "date", value: dayAfter(vacation.endDate) },
          vacationMove: true,
        });
      }
    });

  const openPacking = async (vacation: Vacation) => {
    try {
      const all = await eventsApi.getAll();
      setLists(all);
      setPacking({
        vacation,
        picked: (vacation.packLists ?? []).filter((id) =>
          all.some((l) => l._id === id),
        ),
      });
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /** The chosen lists become tasks for the day before the trip. */
  const handlePack = async () => {
    if (!packing) return;
    const { vacation, picked } = packing;
    const eve = dayBefore(vacation.startDate);
    const packed = await change(async () => {
      for (const list of lists.filter((l) => picked.includes(l._id))) {
        await addListToTodo(list.name, list.tasks, eve < today ? today : eve);
      }
      await vacationsApi.update(vacation._id, {
        packLists: picked,
        packed: true,
      });
    });
    if (packed) setPacking(null);
  };

  /* ── The re-date list ── */

  const handleToggleTasks = async (vacation: Vacation) => {
    if (openTasksFor === vacation._id) {
      setOpenTasksFor(null);
      return;
    }
    setOpenTasksFor(vacation._id);
    setTasksLoading(true);
    try {
      setTasks(await vacationsApi.getTasks(vacation._id));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      setTasks([]);
    }
    setTasksLoading(false);
  };

  const handleRedate = async () => {
    if (!redating || !openTasksFor) return;
    try {
      // vacationMove is the whole point of this flow: without it the backend
      // would read a planned move as an unexcused postpone.
      await tasksApi.update(redating.task._id, {
        ecd: { type: "date", value: redating.date },
        vacationMove: true,
      });
      setTasks(await vacationsApi.getTasks(openTasksFor));
      setRedating(null);
      setError(null);
      await onTasksChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /* ── Render ── */

  if (loading) {
    return (
      <div className="vacation-panel">
        <p className="empty-message">Loading vacations…</p>
      </div>
    );
  }


  return (
    <div className="vacation-panel">
      {error && (
        <div className="alert alert--danger vacation-panel__error" role="alert">
          <Icon name="alert" />
          <p>Action failed: {error}</p>
        </div>
      )}

      {/* ── Status banner: the thing that stops a forgotten trip going unnoticed ── */}
      {status?.onVacation && status.active && (
        <div
          className="app-banner vacation-panel__banner vacation-panel__banner--active"
          role="status"
        >
          <span
            className="app-banner__icon vacation-panel__banner-icon"
            aria-hidden="true"
          >
            <Icon name="vacation" size={14} />
          </span>
          <span className="app-banner__text vacation-panel__banner-text">
            <strong>You're on vacation.</strong> Day{" "}
            {status.active.dayOfVacation} of {status.active.totalDays}
            {status.active.note ? ` · ${status.active.note}` : ""} — back on{" "}
            {formatDay(dayAfter(status.active.endDate))}. Missed days aren't
            counted against you, and insight reports are paused until you're
            back.
          </span>
        </div>
      )}
      {!status?.onVacation && status?.justReturnedFrom && (
        <div
          className="app-banner vacation-panel__banner vacation-panel__banner--back"
          role="status"
        >
          <span
            className="app-banner__icon vacation-panel__banner-icon"
            aria-hidden="true"
          >
            <Icon name="sun" size={14} />
          </span>
          <span className="app-banner__text vacation-panel__banner-text">
            <strong>Welcome back.</strong> You were away{" "}
            {status.justReturnedFrom.days} day
            {status.justReturnedFrom.days === 1 ? "" : "s"} — habit streaks
            start fresh from here, and your next report will have a restart
            plan.
          </span>
        </div>
      )}

      {/* Lifted into the page header (App.css .page-actions) */}
      <div className="vacation-panel__toolbar page-actions">
        <AddButton
          ariaLabel="Add vacation"
          onClick={() => setModalState({ mode: "add" })}
        />
      </div>

      {vacations.length === 0 ? (
        <div className="app-empty-state vacation-panel__empty">
          <span className="app-empty-state__icon" aria-hidden="true">
            <Icon name="vacation" size={22} />
          </span>
          <p className="empty-message">No vacations yet — add one!</p>
          <p className="app-empty-state__hint">
            Book the days you're away and anything you don't get done then won't
            count as procrastination. Streaks pause rather than break, and you
            can book a trip months ahead.
          </p>
        </div>
      ) : (
        <ul className="vacation-panel__list">
          {vacations.map((vacation) => {
            const isActive = vacation._id === activeId;
            const isPast = vacation.endDate < today;
            const isOpen = openTasksFor === vacation._id;
            const days = lengthOf(vacation);
            // Status words are lowercase in the DOM (e2e reads "upcoming" /
            // "on now"); the chip capitalises the first letter in CSS.
            const state = isActive
              ? { label: "on now", chip: "chip--success" }
              : isPast
                ? { label: "past", chip: "" }
                : { label: "upcoming", chip: "chip--info" };
            return (
              <li
                key={vacation._id}
                className={`vacation-panel__row${isActive ? " vacation-panel__row--active" : ""}${isPast ? " vacation-panel__row--past" : ""}${isOpen ? " vacation-panel__row--open" : ""}`}
              >
                <div className="vacation-panel__summary">
                  <span
                    className="vacation-panel__icon-tile"
                    aria-hidden="true"
                  >
                    <Icon name="vacation" size={16} />
                  </span>

                  <div className="vacation-panel__main">
                    <span className="vacation-panel__title-line">
                      <span className="vacation-panel__dates">
                        {formatDay(vacation.startDate)} →{" "}
                        {formatDay(vacation.endDate)}
                      </span>
                      <span
                        className={`chip${state.chip ? ` ${state.chip}` : ""} vacation-panel__status`}
                      >
                        <span className="vacation-panel__status-label">
                          {state.label}
                        </span>
                      </span>
                    </span>
                    <span className="vacation-panel__meta">
                      {days} day{days === 1 ? "" : "s"}
                      {vacation.note && (
                        <>
                          <span
                            className="vacation-panel__meta-sep"
                            aria-hidden="true"
                          >
                            {" · "}
                          </span>
                          <span className="vacation-panel__note">
                            {vacation.note}
                          </span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="vacation-panel__controls">
                    <div className="vacation-panel__actions">
                      <button
                        className="icon-btn vacation-panel__icon-btn"
                        onClick={() =>
                          setModalState({ mode: "edit", vacation })
                        }
                        aria-label={`Edit vacation ${formatDay(vacation.startDate)}`}
                        title="Edit"
                      >
                        <Icon name="pencil" size={15} />
                      </button>
                      <button
                        className="icon-btn icon-btn--danger vacation-panel__icon-btn vacation-panel__icon-btn--danger"
                        onClick={() => setDeleteTarget(vacation)}
                        aria-label={`Delete vacation ${formatDay(vacation.startDate)}`}
                        title="Delete"
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                    <button
                      className={`btn btn--secondary btn--sm vacation-panel__link-btn${isOpen ? " vacation-panel__link-btn--open" : ""}`}
                      onClick={() => handleToggleTasks(vacation)}
                      aria-expanded={isOpen}
                      aria-label={`Tasks during ${formatDay(vacation.startDate)}`}
                    >
                      {isOpen ? "Hide tasks" : "Tasks"}
                      <Icon
                        name="chevron-down"
                        size={14}
                        className="vacation-panel__chevron"
                      />
                    </button>
                  </div>
                </div>

                {!isPast && (
                  <div className="vacation-panel__plan">
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      disabled={busy}
                      onClick={() => void openPacking(vacation)}
                    >
                      {vacation.packedAt ? "Pack another list" : "Add packing list"}
                    </button>
                    {/* Going early or coming home early: both correct the
                        booked dates, so nothing else has to know */}
                    {isActive
                      ? vacation.startDate < today && (
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            disabled={busy}
                            onClick={() =>
                              void change(() =>
                                vacationsApi.update(vacation._id, {
                                  endDate: dayBefore(today),
                                }),
                              )
                            }
                          >
                            I'm back
                          </button>
                        )
                      : !activeId && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            disabled={busy}
                            onClick={() =>
                              void change(() =>
                                vacationsApi.update(vacation._id, {
                                  startDate: today,
                                }),
                              )
                            }
                          >
                            Leave now
                          </button>
                        )}
                    {vacation.packedAt && (
                      <span className="vacation-panel__packed">
                        Packing is in Tasks
                      </span>
                    )}
                  </div>
                )}

                {isOpen && (
                  <div className="vacation-panel__tasks">
                    {!tasksLoading && tasks.length > 1 && (
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        disabled={busy}
                        onClick={() => void handleMoveAllAfter(vacation)}
                      >
                        Move all {tasks.length} to {formatDay(dayAfter(vacation.endDate))}
                      </button>
                    )}
                    {tasksLoading ? (
                      <p className="vacation-panel__tasks-empty">Loading…</p>
                    ) : tasks.length === 0 ? (
                      <p className="vacation-panel__tasks-empty">
                        Nothing dated inside this vacation. Repeating tasks
                        aren't listed — they can't be moved without changing
                        their schedule, so those days are simply excused.
                      </p>
                    ) : (
                      <ul className="vacation-panel__tasks-list">
                        {tasks.map((task) => (
                          <li
                            key={task._id}
                            className="vacation-panel__task-row"
                          >
                            <div className="vacation-panel__task-body">
                              <span className="vacation-panel__task-name">
                                {task.name}
                              </span>
                              <span className="vacation-panel__task-meta">
                                <span className="chip chip--outline vacation-panel__task-header">
                                  {task.headerName ?? "—"}
                                </span>
                                {task.ecd && task.ecd.type === "date" && (
                                  <span className="chip vacation-panel__task-date">
                                    <Icon name="calendar" size={12} />
                                    {formatDay(task.ecd.value)}
                                  </span>
                                )}
                              </span>
                            </div>
                            <button
                              className="btn btn--soft btn--sm vacation-panel__link-btn vacation-panel__redate-btn"
                              onClick={() =>
                                setRedating({
                                  task,
                                  // Default to the first day back — the answer
                                  // the user wants nine times out of ten.
                                  date: dayAfter(vacation.endDate),
                                })
                              }
                              aria-label={`Pick a new date for ${task.name}`}
                            >
                              Pick a new date
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {packing && (
        <Modal onClose={() => setPacking(null)} labelledBy="packing-title">
          <div>
            <h3 id="packing-title" className="ui-modal__title">
              What do you need to pack?
            </h3>
            <p className="ui-modal__description">
              {lists.length > 0
                ? "Pick from your lists. Everything on them becomes a task for the day before you leave."
                : "Make a list in Tasks, under Lists, and it can be packed from here."}
            </p>
          </div>
          <div className="choices">
            {lists.map((list) => (
              <button
                key={list._id}
                type="button"
                className="choice"
                aria-pressed={packing.picked.includes(list._id)}
                onClick={() =>
                  setPacking({
                    ...packing,
                    picked: packing.picked.includes(list._id)
                      ? packing.picked.filter((id) => id !== list._id)
                      : [...packing.picked, list._id],
                  })
                }
              >
                {list.name}, {plural(list.tasks.length, "item")}
              </button>
            ))}
          </div>
          <div className="ui-modal__actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setPacking(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy || packing.picked.length === 0}
              onClick={() => void handlePack()}
            >
              Add to Tasks
            </button>
          </div>
        </Modal>
      )}

      {/* ── Re-date dialog ── */}
      {redating && (
        <Modal
          onClose={() => setRedating(null)}
          className="vacation-modal vacation-modal--redate"
          overlayClassName="vacation-modal__overlay"
          labelledBy="vacation-redate-title"
        >
          <div>
            <h3
              id="vacation-redate-title"
              className="ui-modal__title vacation-modal__title"
            >
              Move "{redating.task.name}"
            </h3>
            <p className="ui-modal__description vacation-modal__hint">
              This move won't be counted as procrastination — you're away.
            </p>
          </div>
          <EcdCalendar
            mode="date"
            value={redating.date}
            onChange={(date) =>
              setRedating((prev) => (prev ? { ...prev, date } : prev))
            }
          />
          <div className="ui-modal__actions vacation-modal__actions">
            <button
              className="btn btn--secondary vacation-modal__btn"
              onClick={() => setRedating(null)}
            >
              Cancel
            </button>
            <button
              className="btn btn--primary vacation-modal__btn vacation-modal__btn--primary"
              onClick={handleRedate}
            >
              Move task
            </button>
          </div>
        </Modal>
      )}

      {modalState && (
        <VacationModal
          vacation={
            modalState.mode === "edit" ? modalState.vacation : undefined
          }
          error={modalState.error}
          onConfirm={handleSave}
          onCancel={() => setModalState(null)}
        />
      )}

      {deleteTarget && (
        <ConfirmModal
          message={`Delete the vacation from ${formatDay(deleteTarget.startDate)} to ${formatDay(deleteTarget.endDate)}? Those days will count as ordinary days again.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
