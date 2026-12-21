import { useState, useEffect, useCallback } from "react";
import type { EventTemplate } from "../../types";
import * as eventsApi from "../../api/events";
import * as headersApi from "../../api/headers";
import * as tasksApi from "../../api/tasks";
import { EventModal } from "../EventModal";
import { ScheduleEventModal } from "../ScheduleEventModal";
import { AddEventTaskModal } from "../AddEventTaskModal";
import { AddButton } from "../AddButton";
import { ConfirmModal } from "../ConfirmModal";
import { Icon } from "../Icon";
import { SectionToggle } from "../SectionToggle";
import { GripButton } from "../GripButton";
import { ReorderableList } from "../ReorderableList";
import { targetPriority } from "../../utils/reorder";
import { toggleAll } from "../../utils/dragSelect";
import { useDragSelect } from "../../hooks/useDragSelect";

/**
 * Event tasks are plain strings and may repeat, so each row gets a stable
 * key from its name and how many times that name came before it.
 */
function keyedTasks(tasks: readonly string[]) {
  const seen = new Map<string, number>();
  return tasks.map((name, index) => {
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    return { name, index, key: `${name}#${n}` };
  });
}
import { formatDateKey } from "../../utils/ecd";
import "./EventsPanel.css";

interface EventsPanelProps {
  /** Called after event tasks have been added to the todo, so the todo list can reload. */
  onTasksAdded: () => void;
  /** Leaves the Events view for the todo list (the notice's "View in todo"). */
  onViewTodo?: () => void;
}

const taskCountLabel = (n: number) => `${n} task${n === 1 ? "" : "s"}`;

export default function EventsPanel({
  onTasksAdded,
  onViewTodo,
}: EventsPanelProps) {
  const [events, setEvents] = useState<EventTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Ids of the events whose task list is open. The first event starts open. */
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Modal states
  const [eventModalState, setEventModalState] = useState<{
    mode: "add" | "edit";
    event?: EventTemplate;
  } | null>(null);
  /** The event whose ticked tasks are being added, and those tasks (in the
      event's order) — the dialog only asks for the date. */
  const [scheduleState, setScheduleState] = useState<{
    event: EventTemplate;
    tasks: string[];
  } | null>(null);
  /** Each event's ticked task rows (indices into `event.tasks`). */
  const [selection, setSelection] = useState<Map<string, Set<number>>>(
    new Map(),
  );
  const [deleteTarget, setDeleteTarget] = useState<EventTemplate | null>(null);
  /** The event the heading's "+" is adding a task to. */
  const [addTaskTarget, setAddTaskTarget] = useState<EventTemplate | null>(
    null,
  );
  const [addingTask, setAddingTask] = useState(false);
  /** The event whose tasks are in reorder mode (the heading's arrows): its
      checkboxes become grips until Done. One event at a time. */
  const [reordering, setReordering] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    try {
      const all = await eventsApi.getAll();
      setEvents(all);
      setLoading(false);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial load: setState happens in the promise callback, not the
    // effect body (keeps react-hooks/set-state-in-effect happy). The first
    // event starts expanded.
    let cancelled = false;
    eventsApi.getAll().then(
      (all) => {
        if (cancelled) return;
        setEvents(all);
        // Only seed when nothing is open yet, so a late response never
        // collapses what the user already expanded
        if (all.length > 0)
          setExpanded((prev) => (prev.size > 0 ? prev : new Set([all[0]._id])));
        setLoading(false);
      },
      (err) => {
        if (cancelled) return;
        setError((err as Error).message);
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const expand = (id: string) => setExpanded((prev) => new Set(prev).add(id));

  const selectedIn = (id: string): ReadonlySet<number> =>
    selection.get(id) ?? EMPTY;

  const setSelected = (id: string, next: Set<number>) =>
    setSelection((prev) => new Map(prev).set(id, next));

  /** The event's ticked tasks, in its own order. */
  const tickedTasks = (event: EventTemplate) => {
    const picked = selectedIn(event._id);
    return event.tasks.filter((_, i) => picked.has(i));
  };

  /** Ticks point at task positions, so they go whenever the list changes. */
  const clearSelected = (id: string) =>
    setSelection((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Map(prev);
      next.delete(id);
      return next;
    });

  const toggleExpanded = (id: string) => {
    // Folding the event in reorder mode ends it
    if (expanded.has(id) && reordering === id) setReordering(null);
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /* ── Event CRUD ── */

  const handleSaveEvent = async (draft: { name: string; tasks?: string[] }) => {
    if (!eventModalState) return;
    try {
      // The event just added or renamed opens so its tasks are in view
      if (eventModalState.mode === "add") {
        const created = await eventsApi.create({
          name: draft.name,
          tasks: draft.tasks ?? [],
        });
        expand(created._id);
      } else {
        // Edit renames only — the tasks (and their ticks) are untouched
        await eventsApi.update(eventModalState.event!._id, {
          name: draft.name,
        });
        expand(eventModalState.event!._id);
      }
      await loadEvents();
      setEventModalState(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /** An event card dropped (grip drag or keyboard) at `priority`: one save —
      the server shifts the others — then reload. */
  const handleMoveEvent = async (event: EventTemplate, priority: number) => {
    try {
      await eventsApi.update(event._id, { priority });
      await loadEvents();
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      await loadEvents();
    }
  };

  /** A task of the event dropped (grip drag or keyboard) at index `to`:
      the event's task list is replaced once. Event tasks have no barrier. */
  const handleDropTask = async (
    event: EventTemplate,
    from: number,
    to: number,
  ) => {
    const tasks = [...event.tasks];
    const [moved] = tasks.splice(from, 1);
    tasks.splice(to, 0, moved);
    clearSelected(event._id);
    try {
      await eventsApi.update(event._id, { tasks });
      await loadEvents();
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      await loadEvents();
    }
  };

  /** The heading's "+": one task appended to the event's list. Ticks keep
      their positions (nothing before them moved); the event opens. */
  const handleAddTask = async (name: string) => {
    if (!addTaskTarget) return;
    setAddingTask(true);
    try {
      await eventsApi.update(addTaskTarget._id, {
        tasks: [...addTaskTarget.tasks, name],
      });
      expand(addTaskTarget._id);
      await loadEvents();
      setAddTaskTarget(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAddingTask(false);
    }
  };

  /** A task row's delete: the event's list without it, saved once. Ticks
      after it shift up one so the same tasks stay ticked. An event keeps at
      least one task (the server requires it), so the last one can't go. */
  const handleDeleteTask = async (event: EventTemplate, index: number) => {
    if (event.tasks.length <= 1) return;
    const tasks = event.tasks.filter((_, i) => i !== index);
    const picked = selectedIn(event._id);
    const shifted = new Set<number>();
    for (const i of picked) {
      if (i < index) shifted.add(i);
      else if (i > index) shifted.add(i - 1);
    }
    try {
      await eventsApi.update(event._id, { tasks });
      setSelected(event._id, shifted);
      await loadEvents();
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      await loadEvents();
    }
  };

  const handleDeleteEvent = async () => {
    if (!deleteTarget) return;
    try {
      await eventsApi.remove(deleteTarget._id);
      setEvents((prev) => prev.filter((e) => e._id !== deleteTarget._id));
      setDeleteTarget(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /* ── Add event tasks to the todo ──
   * Tasks land under a header named after the event — reused when one
   * already exists so later additions join it — with the chosen date as
   * their ECD. */
  const handleSchedule = async (draft: { date: string; tasks: string[] }) => {
    if (!scheduleState) return;
    const { event } = scheduleState;
    try {
      const eventKey = event.name.trim().toLowerCase();
      const existing = (await headersApi.getAll()).find(
        (h) => h.name.trim().toLowerCase() === eventKey,
      );
      const header =
        existing ?? (await headersApi.create({ name: event.name }));
      // Create sequentially so tasks keep the event's order
      for (const taskName of draft.tasks) {
        await tasksApi.create({
          name: taskName,
          headerId: header._id,
          notes: "",
          ecd: { type: "date", value: draft.date },
        });
      }
      setScheduleState(null);
      clearSelected(event._id);
      setError(null);
      setNotice(
        `Added ${taskCountLabel(draft.tasks.length)} under "${event.name}" for ${formatDateKey(draft.date)}.`,
      );
      onTasksAdded();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /* ── Render ── */

  if (loading) {
    return (
      <div className="events-panel">
        <p className="empty-message">Loading events…</p>
      </div>
    );
  }

  return (
    <div className="events-panel">
      {/* The page header (App.tsx) carries the view title; .page-actions
          lifts this "+" into that header row. */}
      <div className="events-panel__toolbar page-actions">
        <AddButton
          ariaLabel="Add event"
          onClick={() => setEventModalState({ mode: "add" })}
        />
      </div>

      {error && (
        <p
          className="alert alert--danger events-panel__banner events-panel__banner--error"
          role="alert"
        >
          <Icon name="alert" />
          <span className="events-panel__banner-text">
            Action failed: {error}
          </span>
        </p>
      )}
      {notice && (
        <p
          className="alert events-panel__banner events-panel__notice"
          role="status"
        >
          <Icon name="check" className="events-panel__banner-icon" />
          <span className="events-panel__banner-text">{notice}</span>
          {onViewTodo && (
            <button
              type="button"
              className="btn btn--sm btn--ghost events-panel__notice-link"
              onClick={onViewTodo}
            >
              View in todo
            </button>
          )}
          <button
            type="button"
            className="icon-btn events-panel__notice-dismiss"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            title="Dismiss"
          >
            <Icon name="x" size={14} />
          </button>
        </p>
      )}

      {events.length > 0 && (
        <ReorderableList
          className="events-panel__list"
          items={events}
          getId={(event) => event._id}
          getLabel={(event) => event.name}
          onMove={(event, to) =>
            handleMoveEvent(
              event,
              targetPriority(
                events.map((e) => e.priority),
                to,
              ),
            )
          }
        >
          {(event, _index, eventReorder) => {
            const isOpen = expanded.has(event._id);
            const listId = `event-tasks-${event._id}`;
            const ticked = selectedIn(event._id).size;
            const allTicked =
              event.tasks.length > 0 && ticked === event.tasks.length;
            const isReordering = isOpen && reordering === event._id;
            return (
              <section
                key={event._id}
                className={`readme-section events-panel__event${isOpen ? " events-panel__event--open" : ""}${eventReorder.lifted ? " readme-section--lifted" : ""}`}
                {...eventReorder.rowProps}
              >
                <div className="events-panel__event-head">
                  {/* Event cards reorder by this grip */}
                  <GripButton
                    handle={eventReorder}
                    label={`Reorder event ${event.name}`}
                    className="readme-heading__grip events-panel__grip"
                  />
                  {/* Select-all for this event's tasks, right after the
                      grip: ticks every task, or clears them once all are
                      ticked; a dash while only some are */}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={
                      allTicked ? true : ticked > 0 ? "mixed" : false
                    }
                    aria-label={`Select all tasks in ${event.name}`}
                    title={allTicked ? "Unselect all" : "Select all"}
                    disabled={event.tasks.length === 0 || isReordering}
                    className={`events-panel__checkbox events-panel__select-all${ticked > 0 ? " events-panel__checkbox--checked" : ""}`}
                    onClick={() =>
                      setSelected(
                        event._id,
                        toggleAll(selectedIn(event._id), event.tasks.length),
                      )
                    }
                  >
                    {ticked > 0 && (
                      <Icon
                        name={allTicked ? "check" : "minus"}
                        size={12}
                        strokeWidth={3.5}
                        className="events-panel__check-icon"
                      />
                    )}
                  </button>
                  <div className="events-panel__event-text">
                    <span className="events-panel__event-title">
                      {/* A click on the name folds the event too (the
                          chevron stays the keyboard / screen-reader
                          control) */}
                      <h3
                        className="events-panel__event-name readme-heading__name-toggle"
                        onClick={() => toggleExpanded(event._id)}
                        title={isOpen ? "Collapse" : "Expand"}
                      >
                        {event.name}
                      </h3>
                      {/* The same count badge as a Tasks header */}
                      <span
                        className="readme-heading__count events-panel__event-count"
                        title={taskCountLabel(event.tasks.length)}
                      >
                        {event.tasks.length}
                      </span>
                    </span>
                    {/* Collapsed: the task names as small chips on one
                        line — whatever doesn't fit wraps out of sight (the
                        count badge has the total) */}
                    {!isOpen && event.tasks.length > 0 && (
                      <span
                        className="events-panel__event-preview"
                        title={event.tasks.join(" · ")}
                      >
                        {keyedTasks(event.tasks).map(({ name, key }) => (
                          <span key={key} className="events-panel__preview-chip">
                            {name}
                          </span>
                        ))}
                      </span>
                    )}
                  </div>

                  <div className="events-panel__event-actions">
                    <div className="events-panel__event-tools">
                      <button
                        type="button"
                        className="icon-btn events-panel__icon-btn"
                        onClick={() =>
                          setEventModalState({ mode: "edit", event })
                        }
                        aria-label={`Edit event ${event.name}`}
                        title="Edit event"
                      >
                        <Icon name="pencil" size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger events-panel__icon-btn events-panel__icon-btn--danger"
                        onClick={() => setDeleteTarget(event)}
                        aria-label={`Delete event ${event.name}`}
                        title="Delete event"
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                    {/* Arrows: reorder mode for an open event's tasks — each
                        checkbox becomes a grip until pressed again (or
                        Done); a one-task event has nothing to reorder */}
                    {isOpen && event.tasks.length > 1 && (
                      <button
                        type="button"
                        className={`readme-heading__add-btn events-panel__reorder-btn${isReordering ? " events-panel__reorder-btn--on" : ""}`}
                        onClick={() =>
                          setReordering(isReordering ? null : event._id)
                        }
                        aria-pressed={isReordering}
                        aria-label={`Reorder tasks in ${event.name}`}
                        title={isReordering ? "Done reordering" : "Reorder tasks"}
                      >
                        <Icon name="arrows-up-down" size={16} />
                      </button>
                    )}
                    {/* Calendar: the ticked tasks go to the todo on a date
                        picked next, so it waits for a tick */}
                    <button
                      type="button"
                      className="readme-heading__add-btn events-panel__schedule-btn"
                      onClick={() =>
                        setScheduleState({ event, tasks: tickedTasks(event) })
                      }
                      disabled={ticked === 0}
                      aria-label={`Add ${event.name} to todo`}
                      title={
                        ticked === 0
                          ? "Tick tasks to add them to the todo on a date"
                          : `Add ${taskCountLabel(ticked)} to the todo on a date`
                      }
                    >
                      <Icon name="calendar" size={16} />
                    </button>
                    {/* "+" adds a task to the event, like a Tasks header's
                        Add task; always on */}
                    <button
                      type="button"
                      className="readme-heading__add-btn events-panel__add-task-btn"
                      onClick={() => setAddTaskTarget(event)}
                      aria-label={`Add task to ${event.name}`}
                      title="Add task"
                    >
                      <Icon name="plus" size={16} />
                    </button>
                  </div>
                  {/* Expand/collapse at the very right, like every
                      collapsible section */}
                  <SectionToggle
                    name={event.name}
                    open={isOpen}
                    onToggle={() => toggleExpanded(event._id)}
                    controls={listId}
                    className="events-panel__toggle"
                  />
                </div>

                {isOpen && (
                  <EventTaskList
                    event={event}
                    listId={listId}
                    selected={selectedIn(event._id)}
                    onSelect={(next) => setSelected(event._id, next)}
                    onDropTask={(from, to) => handleDropTask(event, from, to)}
                    onDeleteTask={(index) => handleDeleteTask(event, index)}
                    reordering={isReordering}
                    onDoneReordering={() => setReordering(null)}
                  />
                )}
              </section>
            );
          }}
        </ReorderableList>
      )}

      {events.length === 0 && (
        <p className="empty-message">
          No events yet — add one! An event is a reusable bundle of tasks (e.g.
          "Burger Night") you can drop into your todo for any date.
        </p>
      )}

      {/* Modals */}
      {eventModalState && (
        <EventModal
          event={
            eventModalState.mode === "edit" ? eventModalState.event : undefined
          }
          onConfirm={handleSaveEvent}
          onCancel={() => setEventModalState(null)}
        />
      )}

      {scheduleState && (
        <ScheduleEventModal
          event={scheduleState.event}
          tasks={scheduleState.tasks}
          onConfirm={handleSchedule}
          onCancel={() => setScheduleState(null)}
        />
      )}

      {addTaskTarget && (
        <AddEventTaskModal
          eventName={addTaskTarget.name}
          busy={addingTask}
          onConfirm={handleAddTask}
          onCancel={() => setAddTaskTarget(null)}
        />
      )}

      {deleteTarget && (
        <ConfirmModal
          message={`Delete event "${deleteTarget.name}"? Tasks already added to the todo stay.`}
          onConfirm={handleDeleteEvent}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

const EMPTY: ReadonlySet<number> = new Set();

interface EventTaskListProps {
  event: EventTemplate;
  listId: string;
  selected: ReadonlySet<number>;
  onSelect: (next: Set<number>) => void;
  onDropTask: (from: number, to: number) => void;
  onDeleteTask: (index: number) => void;
  /** Reorder mode: grips in the checkboxes' place, no ticking or deleting. */
  reordering: boolean;
  onDoneReordering: () => void;
}

/**
 * An open event's tasks as checkbox rows, like the todo's: tick rows (or
 * press one and drag across the others, or use the select-all checkbox) to
 * pick what goes to the todo; the heading's calendar then adds just those
 * on a date. Each row has its own delete.
 *
 * Reorder mode (the heading's arrows) swaps each checkbox for a grip: drag a
 * task to a new place in any column, or focus a grip and use Space / ↑↓ /
 * Space; ticking and deleting wait until Done.
 *
 * Event tasks are mostly a word or three, so the rows flow down then across
 * in as many columns as fit (one on a phone) — the order still reads top to
 * bottom, column by column, and the grip drags across columns
 * (`layout="grid"`).
 */
function EventTaskList({
  event,
  listId,
  selected,
  onSelect,
  onDropTask,
  onDeleteTask,
  reordering,
  onDoneReordering,
}: EventTaskListProps) {
  const onlyTask = event.tasks.length <= 1;
  const { itemProps } = useDragSelect({ selected, onChange: onSelect });

  return (
    <div id={listId} className="events-panel__body">
      {reordering && (
        <div className="events-panel__reorder-hint">
          <span>
            Drag a task by its grip, or focus a grip and use Space and ↑/↓.
          </span>
          <button
            type="button"
            className="btn btn--sm btn--primary"
            onClick={onDoneReordering}
          >
            Done
          </button>
        </div>
      )}
      <ReorderableList
        as="ul"
        layout="grid"
        className="events-panel__task-list"
        items={keyedTasks(event.tasks)}
        getId={(row) => row.key}
        getLabel={(row) => row.name}
        onMove={(row, to) => onDropTask(row.index, to)}
      >
        {({ name: task, key, index }, _i, reorder) => {
          const checked = selected.has(index);
          return (
            <li
              key={key}
              className={`events-panel__task-row${checked ? " events-panel__task-row--selected" : ""}${reordering ? " events-panel__task-row--reorder" : ""}`}
              {...reorder.rowProps}
              {...(reordering ? {} : itemProps(index))}
            >
              {reordering ? (
                <GripButton
                  handle={reorder}
                  label={`Reorder ${task}`}
                  className="events-panel__task-grip"
                />
              ) : (
                /* The row handles the toggle; this button gives keyboard
                   and screen-reader users the same checkbox */
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={`Select ${task}`}
                  className={`events-panel__checkbox${checked ? " events-panel__checkbox--checked" : ""}`}
                >
                  {checked && (
                    <Icon
                      name="check"
                      size={12}
                      strokeWidth={3.5}
                      className="events-panel__check-icon"
                    />
                  )}
                </button>
              )}
              <span className="events-panel__task-name">{task}</span>
              {/* Removes the task from the event; an event keeps at least
                  one task, so the last one can't go (delete the event) */}
              {!reordering && (
                <button
                  type="button"
                  data-no-select=""
                  className="icon-btn icon-btn--danger events-panel__icon-btn events-panel__task-delete"
                  onClick={() => onDeleteTask(index)}
                  disabled={onlyTask}
                  aria-label={`Delete task ${task}`}
                  title={
                    onlyTask
                      ? "An event needs at least one task — delete the event instead"
                      : "Delete task"
                  }
                >
                  <Icon name="trash" size={15} />
                </button>
              )}
            </li>
          );
        }}
      </ReorderableList>
    </div>
  );
}
