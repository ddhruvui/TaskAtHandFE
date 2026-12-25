import { useState, useEffect, useCallback, useRef } from "react";
import type { Project, ProjectTask } from "../../types";
import * as projectsApi from "../../api/projects";
import * as headersApi from "../../api/headers";
import * as tasksApi from "../../api/tasks";
import { ProjectModal } from "../ProjectModal";
import { ProjectTaskModal } from "../ProjectTaskModal";
import { AddButton } from "../AddButton";
import { ConfirmModal } from "../ConfirmModal";
import { Icon } from "../Icon";
import { GripButton } from "../GripButton";
import { ReorderableList } from "../ReorderableList";
import { targetPriority } from "../../utils/reorder";
import { SectionToggle } from "../SectionToggle";
import {
  previewNames,
  useCollapsedSections,
} from "../../hooks/useCollapsedSections";
import { FormattedText } from "../FormattedText";
// Task rows reuse the todo's row styling (.task-card*) so the two lists stay
// visually identical from one source. Imported explicitly rather than relying
// on TaskCard being mounted elsewhere in the tree.
import "../TaskCard/TaskCard.css";
import "./ProjectsPanel.css";

interface ProjectsPanelProps {
  /** Called after the todo was touched (task added/removed/edited), so it can reload. */
  onTasksChanged: () => void;
  /** Called with the saved project after one of its steps was ticked. */
  onProjectTicked: (project: Project) => void;
  /** Every step is done and the user puts it on the shelf in Goals. */
  onShelve: (project: Project) => void;
}

/** A longer project opens on its next step only; the rest is a click away. */
const SHORT_PROJECT = 4;

/**
 * The group a project task moves within. The server sorts a project's tasks
 * into dated-undone, undated-undone and done, so a drag across those lines
 * would be reverted on the next write — the grip keeps each task inside its
 * group.
 */
function moveGroup(task: ProjectTask): "dated" | "undated" | "done" {
  if (task.done) return "done";
  return task.date ? "dated" : "undated";
}

const MOVE_GROUP_MESSAGE = {
  dated: "Dated tasks stay above undated and done ones.",
  undated: "Undated tasks stay between the dated and the done ones.",
  done: "Done tasks stay at the bottom.",
} as const;

/** `MM/DD` like the todo's date display; adds `/YY` when not the current year. */
function formatTaskDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const label = `${m}/${d}`;
  return y === new Date().getFullYear()
    ? label
    : `${label}/${String(y % 100).padStart(2, "0")}`;
}

export default function ProjectsPanel({
  onTasksChanged,
  onProjectTicked,
  onShelve,
}: ProjectsPanelProps) {
  const [projects, setProjects] = useState<Project[]>([]);
  // Longer projects showing every step, by id
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  // Collapsed sections by id — all open until the user folds one
  const sections = useCollapsedSections();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Synchronous re-entrancy guard for the task save flow: `busy` (state) only
  // disables the modal button after a re-render, which leaves a window where a
  // fast second click re-enters handleSaveTask and creates a duplicate linked
  // todo task. A ref flips before the first await, so the re-entry is dropped.
  const savingTaskRef = useRef(false);

  // Modal states
  const [projectModalState, setProjectModalState] = useState<{
    mode: "add" | "edit";
    project?: Project;
  } | null>(null);
  const [taskModalState, setTaskModalState] = useState<{
    project: Project;
    taskIndex?: number; // present when editing
    /** Adding a copy: the copied task's name, notes and date */
    initial?: { name: string; notes: string; date: string | null };
  } | null>(null);
  const [deleteProjectTarget, setDeleteProjectTarget] =
    useState<Project | null>(null);
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<{
    project: Project;
    taskIndex: number;
  } | null>(null);

  const loadProjects = useCallback(async () => {
    try {
      const all = await projectsApi.getAll();
      // Finished projects live on the shelf in Goals
      setProjects(all.filter((p) => !p.finishedAt));
      setLoading(false);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  /* ── Todo link helpers ──
   * A project task with a date lives in the todo as a one-time date task
   * under the project's own header. The header is identified by `projectId`;
   * creating it is the backend's job (see createTodoTask), including where it
   * sits in the header list. */

  const findProjectHeader = async (project: Project) => {
    const all = await headersApi.getAll();
    return (
      all.find((h) => h.projectId === project._id) ??
      // Header created before projectId existed — matched by name until the
      // server adopts it on the next project header create/cron run.
      all.find(
        (h) =>
          h.projectId == null &&
          h.name.trim().toLowerCase() === project.name.trim().toLowerCase(),
      )
    );
  };

  /**
   * Create the linked todo task for a dated project task; returns its _id.
   *
   * The header comes straight from `POST /headers { name, projectId }`: that
   * call is idempotent per project (it returns the existing header, adopting
   * a legacy name-matched one if needed) and the server places it in the
   * projects' priority order, so there is nothing to find-or-create or
   * re-order here.
   */
  const createTodoTask = async (
    project: Project,
    taskName: string,
    date: string,
    notes: string,
  ): Promise<string> => {
    const header = await headersApi.create({
      name: project.name,
      projectId: project._id,
    });
    const created = await tasksApi.create({
      name: taskName,
      headerId: header._id,
      notes,
      ecd: { type: "date", value: date },
    });
    return created._id;
  };

  /* ── Project CRUD ── */

  const handleSaveProject = async (name: string) => {
    if (!projectModalState) return;
    try {
      if (projectModalState.mode === "add") {
        await projectsApi.create({ name });
      } else {
        const project = projectModalState.project!;
        await projectsApi.update(project._id, { name });
        // The server renames the linked todo header as part of the update;
        // just reload the todo so it shows the new name.
        if (name.trim().toLowerCase() !== project.name.trim().toLowerCase()) {
          onTasksChanged();
        }
      }
      await loadProjects();
      setProjectModalState(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDeleteProject = async () => {
    if (!deleteProjectTarget) return;
    try {
      await projectsApi.remove(deleteProjectTarget._id);
      await loadProjects();
      setDeleteProjectTarget(null);
      setError(null);
      // The server unlinked the project's header and closed the block, so the
      // todo's header order changed even though no task did.
      onTasksChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /** A project card dropped (grip drag or keyboard) at `priority`: one save —
      the server shifts the others — then reload. */
  const handleMoveProject = async (project: Project, priority: number) => {
    try {
      // The server mirrors the new project order onto the todo's project
      // headers as part of this update.
      await projectsApi.update(project._id, { priority });
      await loadProjects();
      onTasksChanged();
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      await loadProjects();
    }
  };

  /* ── Task CRUD ── */

  const replaceTasks = async (project: Project, tasks: ProjectTask[]) => {
    const saved = await projectsApi.update(project._id, { tasks });
    await loadProjects();
    return saved;
  };

  const handleSaveTask = async (draft: {
    name: string;
    notes: string;
    date: string | null;
  }) => {
    if (!taskModalState || savingTaskRef.current) return;
    savingTaskRef.current = true;
    const { project, taskIndex } = taskModalState;
    setBusy(true);
    try {
      let todoTouched = false;

      if (taskIndex === undefined) {
        // Add: a dated task is mirrored into the todo immediately
        let todoTaskId: string | null = null;
        if (draft.date) {
          todoTaskId = await createTodoTask(
            project,
            draft.name,
            draft.date,
            draft.notes,
          );
          todoTouched = true;
        }
        await replaceTasks(project, [
          ...project.tasks,
          {
            name: draft.name,
            notes: draft.notes,
            date: draft.date,
            done: false,
            todoTaskId,
          },
        ]);
      } else {
        // Edit: keep the linked todo task in step with name/date/notes changes
        const current = project.tasks[taskIndex];
        let todoTaskId = current.todoTaskId;
        if (draft.date) {
          if (todoTaskId) {
            if (
              current.name !== draft.name ||
              current.date !== draft.date ||
              current.notes !== draft.notes
            ) {
              await tasksApi.update(todoTaskId, {
                name: draft.name,
                notes: draft.notes,
                ecd: { type: "date", value: draft.date },
              });
              todoTouched = true;
            }
          } else if (!current.done) {
            todoTaskId = await createTodoTask(
              project,
              draft.name,
              draft.date,
              draft.notes,
            );
            todoTouched = true;
          }
        } else if (todoTaskId) {
          // Date removed — the todo task no longer belongs there
          await tasksApi.remove(todoTaskId, "Removed from long term project");
          todoTaskId = null;
          todoTouched = true;
        }
        await replaceTasks(
          project,
          project.tasks.map((t, i) =>
            i === taskIndex
              ? {
                  ...t,
                  name: draft.name,
                  notes: draft.notes,
                  date: draft.date,
                  todoTaskId,
                }
              : t,
          ),
        );
      }

      setTaskModalState(null);
      setError(null);
      if (todoTouched) onTasksChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      savingTaskRef.current = false;
    }
  };

  const handleToggleTaskDone = async (project: Project, taskIndex: number) => {
    const task = project.tasks[taskIndex];
    const done = !task.done;
    setBusy(true);
    try {
      let todoTaskId = task.todoTaskId;
      let todoTouched = false;
      if (todoTaskId) {
        try {
          await tasksApi.update(todoTaskId, { done });
          todoTouched = true;
        } catch {
          // Linked todo task is gone (deleted outside this panel) — drop the
          // stale link and carry on with the project-side toggle
          todoTaskId = null;
        }
      } else if (!done && task.date) {
        // Undoing after the cron consumed the link: the dated task returns
        // to the todo
        todoTaskId = await createTodoTask(
          project,
          task.name,
          task.date,
          task.notes,
        );
        todoTouched = true;
      }
      const saved = await replaceTasks(
        project,
        project.tasks.map((t, i) =>
          i === taskIndex ? { ...t, done, todoTaskId } : t,
        ),
      );
      if (done) onProjectTicked(saved);
      setError(null);
      if (todoTouched) onTasksChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /**
   * A task dropped (grip drag or keyboard) at index `to`: the task list is
   * replaced once. When the moved task is linked to a todo task, the todo
   * keeps the same relative order among linked tasks: the todo task takes
   * the priority of the linked neighbour it passed (the backend shifts the
   * rest), only when the todo had them the other way round.
   */
  const handleDropTask = async (project: Project, from: number, to: number) => {
    const tasks = [...project.tasks];
    const [moved] = tasks.splice(from, 1);
    tasks.splice(to, 0, moved);
    try {
      await replaceTasks(project, tasks);
      if (moved.todoTaskId) {
        const movedUp = to < from;
        // The nearest linked task on the side the moved task passed
        const neighbour = movedUp
          ? tasks.slice(to + 1).find((t) => t.todoTaskId)
          : [...tasks.slice(0, to)].reverse().find((t) => t.todoTaskId);
        const header = neighbour ? await findProjectHeader(project) : null;
        if (header && neighbour) {
          const todoTasks = await tasksApi.getAll(header._id);
          const movedTodo = todoTasks.find((t) => t._id === moved.todoTaskId);
          const otherTodo = todoTasks.find(
            (t) => t._id === neighbour.todoTaskId,
          );
          const orderMismatch =
            movedTodo &&
            otherTodo &&
            (movedUp
              ? movedTodo.priority > otherTodo.priority
              : movedTodo.priority < otherTodo.priority);
          if (orderMismatch) {
            await tasksApi.update(movedTodo._id, {
              priority: otherTodo.priority,
            });
            onTasksChanged();
          }
        }
      }
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const confirmDeleteTask = async () => {
    if (!deleteTaskTarget) return;
    const { project, taskIndex } = deleteTaskTarget;
    const task = project.tasks[taskIndex];
    setBusy(true);
    try {
      let todoTouched = false;
      if (task.todoTaskId) {
        try {
          await tasksApi.remove(
            task.todoTaskId,
            task.done ? undefined : "Removed from long term project",
          );
          todoTouched = true;
        } catch {
          // Already gone — nothing to clean up
        }
      }
      await replaceTasks(
        project,
        project.tasks.filter((_, i) => i !== taskIndex),
      );
      setDeleteTaskTarget(null);
      setError(null);
      if (todoTouched) onTasksChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /* ── Render ── */

  if (loading) {
    return (
      <div className="projects-panel">
        <p className="empty-message">Loading projects…</p>
      </div>
    );
  }

  return (
    <div className="projects-panel">
      {/* The view's "+" — lifted into the page header row by .page-actions */}
      <div className="projects-panel__toolbar page-actions">
        <AddButton
          ariaLabel="Add project"
          onClick={() => setProjectModalState({ mode: "add" })}
        />
      </div>

      {error && (
        <p className="alert alert--danger projects-panel__error" role="alert">
          <Icon name="alert" />
          <span>Action failed: {error}</span>
        </p>
      )}

      {/* Project cards reorder by the grip in their heading, like the
          todo's headers */}
      <ReorderableList
        className="projects-panel__list"
        items={projects}
        getId={(project) => project._id}
        getLabel={(project) => project.name}
        onMove={(project, to) =>
          handleMoveProject(
            project,
            targetPriority(
              projects.map((x) => x.priority),
              to,
            ),
          )
        }
      >
      {(project, _idx, sectionReorder) => {
        const doneCount = project.tasks.filter((t) => t.done).length;
        const finished =
          project.tasks.length > 0 && doneCount === project.tasks.length;
        const foldable = project.tasks.length > SHORT_PROJECT;
        const showAll = !foldable || expanded.has(project._id);
        // Undone steps sort first, so the first row is the next step. A long
        // finished project folds to its "Put it on the shelf" alone.
        const shownTasks = showAll
          ? project.tasks
          : project.tasks.slice(0, finished ? 0 : 1);
        return (
          <section
            key={project._id}
            className={`readme-section readme-section--sortable${sections.isOpen(project._id) ? "" : " readme-section--collapsed"}${sectionReorder.lifted ? " readme-section--lifted" : ""}`}
            {...sectionReorder.rowProps}
          >
            <div className="readme-heading">
              <GripButton
                handle={sectionReorder}
                label={`Reorder project ${project.name}`}
                className="readme-heading__grip"
              />
              {/* Progress stays outside the <h2> — e2e reads the heading
                  text as exactly the project name. */}
              <div className="readme-heading__title">
                {/* A click on the name folds the project too (the chevron
                    stays the keyboard / screen-reader control) */}
                <h2
                  className="readme-heading__text readme-heading__name-toggle"
                  onClick={() => sections.toggle(project._id)}
                  title={sections.isOpen(project._id) ? "Collapse" : "Expand"}
                >
                  {project.name}
                </h2>
                {project.tasks.length > 0 && (
                  <span
                    className="readme-heading__count projects-panel__progress"
                    title={`${doneCount} of ${project.tasks.length} tasks done`}
                  >
                    {doneCount}/{project.tasks.length} done
                  </span>
                )}
              </div>

              {/* Quiet until the section is hovered or focused */}
              <div className="readme-heading__actions readme-heading__actions--reveal">
                <button
                  className="readme-heading__add-btn"
                  onClick={() =>
                    setProjectModalState({ mode: "edit", project })
                  }
                  aria-label={`Edit project ${project.name}`}
                  title="Edit project name"
                >
                  <Icon name="pencil" size={15} />
                </button>
                <button
                  className="readme-heading__add-btn icon-btn--danger"
                  onClick={() => setDeleteProjectTarget(project)}
                  aria-label={`Delete project ${project.name}`}
                  title="Delete project"
                >
                  <Icon name="trash" size={15} />
                </button>
              </div>
              {/* Add task stays visible: it's the section's main action */}
              <button
                className="readme-heading__add-btn projects-panel__add-task"
                onClick={() => setTaskModalState({ project })}
                aria-label={`Add task to ${project.name}`}
                title="Add task"
              >
                <Icon name="plus" size={16} />
              </button>
              <SectionToggle
                name={project.name}
                open={sections.isOpen(project._id)}
                onToggle={() => sections.toggle(project._id)}
                controls={`project-body-${project._id}`}
              />
            </div>

            {!sections.isOpen(project._id) && (project.tasks.filter((t) => !t.done).map((t) => t.name)).length > 0 && (
              <p className="readme-section__preview">
                {previewNames(project.tasks.filter((t) => !t.done).map((t) => t.name))}
              </p>
            )}

            {project.tasks.length > 0 && (
              <div className="projects-panel__track" aria-hidden="true">
                <span
                  style={{
                    width: `${(doneCount / project.tasks.length) * 100}%`,
                  }}
                />
              </div>
            )}

            {/* Tasks reorder by their grip, never across the done/undone
                barrier (same as the todo) nor the dated/undated one the
                server enforces among undone tasks */}
            <ReorderableList
              className="readme-tasks"
              id={`project-body-${project._id}`}
              hidden={!sections.isOpen(project._id)}
              items={shownTasks}
              getId={(task) => task.name}
              groupOf={moveGroup}
              getLabel={(task) => task.name}
              barrierMessage={(task) => MOVE_GROUP_MESSAGE[moveGroup(task)]}
              onMove={(task, to) =>
                handleDropTask(project, project.tasks.indexOf(task), to)
              }
              after={
                project.tasks.length === 0 && (
                  <p className="empty-message projects-panel__no-tasks">
                    No tasks yet — add the steps that get this project done.
                  </p>
                )
              }
            >
              {(task, taskIdx, reorder) => {
                return (
                  <div
                    key={task.name}
                    className={`task-card task-card--sortable projects-panel__task-row${task.done ? " task-card--done projects-panel__task-row--done" : ""}${reorder.lifted ? " task-card--lifted" : ""}`}
                    {...reorder.rowProps}
                  >
                    <div className="task-card__header">
                      <GripButton
                        handle={reorder}
                        label={`Reorder task ${task.name}`}
                        className="task-card__grip"
                      />
                      <button
                        className={`task-card__checkbox${task.done ? " task-card__checkbox--checked" : ""}`}
                        onClick={() => handleToggleTaskDone(project, taskIdx)}
                        disabled={busy}
                        aria-label={`Toggle task ${task.name}`}
                        title={task.done ? "Mark not done" : "Mark done"}
                      >
                        {task.done && (
                          <svg
                            viewBox="0 0 24 24"
                            className="task-card__check-icon"
                          >
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        )}
                      </button>

                      <div className="task-card__body">
                        <span
                          className={`task-card__name projects-panel__task-name${task.done ? " task-card__name--done" : ""}`}
                        >
                          {task.name}
                          {task.date && (
                            <span
                              className="projects-panel__task-date"
                              title={
                                task.done
                                  ? `Was due ${task.date}`
                                  : `In the todo under "${project.name}" — due ${task.date}`
                              }
                            >
                              {` (${formatTaskDate(task.date)})`}
                            </span>
                          )}
                        </span>
                        <span className="task-card__meta">
                          {task.notes && (
                            <span className="task-card__notes-text projects-panel__task-notes">
                              <FormattedText markup={task.notes} />
                            </span>
                          )}
                        </span>
                      </div>

                      {/* Same action cluster, in the same order, as the
                          todo's task row: edit, copy, delete (moving is the
                          grip's job) */}
                      <div className="task-card__actions">
                        <button
                          className="task-card__action-btn"
                          onClick={() =>
                            setTaskModalState({ project, taskIndex: taskIdx })
                          }
                          disabled={busy}
                          aria-label={`Edit task ${task.name}`}
                          title="Edit task"
                        >
                          <Icon name="pencil" size={15} />
                        </button>
                        {/* Copy opens Add task prefilled with this task's
                            name, notes and date — a new, undone task once
                            added (dated ones get their own todo task) */}
                        <button
                          className="task-card__action-btn task-card__action-btn--copy"
                          onClick={() =>
                            setTaskModalState({
                              project,
                              initial: {
                                name: task.name,
                                notes: task.notes,
                                date: task.date,
                              },
                            })
                          }
                          disabled={busy}
                          aria-label={`Copy task ${task.name}`}
                          title="Copy"
                        >
                          <Icon name="copy" size={15} />
                        </button>
                        <button
                          className="task-card__action-btn task-card__action-btn--danger"
                          onClick={() =>
                            setDeleteTaskTarget({ project, taskIndex: taskIdx })
                          }
                          disabled={busy}
                          aria-label={`Delete task ${task.name}`}
                          title="Delete task"
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }}
            </ReorderableList>

            {sections.isOpen(project._id) && foldable && (
              <button
                type="button"
                className="btn btn--ghost projects-panel__fold"
                aria-expanded={showAll}
                onClick={() =>
                  setExpanded((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(project._id)) next.add(project._id);
                    return next;
                  })
                }
              >
                {showAll
                  ? finished
                    ? "Hide the steps"
                    : "Show only the next step"
                  : `Show all ${project.tasks.length} steps`}
              </button>
            )}
            {finished && (
              <div className="list-row projects-panel__finished">
                <span className="list-row__text">Every step is done.</span>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => onShelve(project)}
                >
                  Put it on the shelf
                </button>
              </div>
            )}
          </section>
        );
      }}
      </ReorderableList>

      {projects.length === 0 && (
        <div className="projects-panel__empty">
          <span className="projects-panel__empty-icon" aria-hidden="true">
            <Icon name="projects" size={22} />
          </span>
          <p className="empty-message">
            No projects yet — add one! A long term project (e.g. "Automated
            Stock Market") lists the steps that get it done (e.g. "get data
            from EODHD"). Give a step a date and it shows up in the todo under
            the project's name; once it's done and the nightly cleanup runs, it
            leaves the todo but stays here as a completed step.
          </p>
        </div>
      )}

      {/* Modals */}
      {projectModalState && (
        <ProjectModal
          projectName={
            projectModalState.mode === "edit"
              ? projectModalState.project!.name
              : undefined
          }
          onConfirm={handleSaveProject}
          onCancel={() => setProjectModalState(null)}
        />
      )}

      {taskModalState && (
        <ProjectTaskModal
          busy={busy}
          projectName={taskModalState.project.name}
          task={
            taskModalState.taskIndex !== undefined
              ? {
                  name: taskModalState.project.tasks[taskModalState.taskIndex]
                    .name,
                  notes:
                    taskModalState.project.tasks[taskModalState.taskIndex]
                      .notes,
                  date: taskModalState.project.tasks[taskModalState.taskIndex]
                    .date,
                }
              : undefined
          }
          initial={taskModalState.initial}
          onConfirm={handleSaveTask}
          onCancel={() => setTaskModalState(null)}
        />
      )}

      {deleteProjectTarget && (
        <ConfirmModal
          message={`Delete project "${deleteProjectTarget.name}"? Tasks already added to the todo stay.`}
          onConfirm={handleDeleteProject}
          onCancel={() => setDeleteProjectTarget(null)}
        />
      )}

      {deleteTaskTarget && (
        <ConfirmModal
          message={`Delete task "${deleteTaskTarget.project.tasks[deleteTaskTarget.taskIndex].name}" from "${deleteTaskTarget.project.name}"?${deleteTaskTarget.project.tasks[deleteTaskTarget.taskIndex].todoTaskId ? " Its todo entry is removed too." : ""}`}
          onConfirm={confirmDeleteTask}
          onCancel={() => setDeleteTaskTarget(null)}
        />
      )}
    </div>
  );
}
