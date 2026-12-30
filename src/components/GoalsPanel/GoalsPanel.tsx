import { useState, useEffect, useCallback } from "react";
import type {
  CheckinAnswer,
  Count,
  DayOfWeek,
  Goal,
  GoalStep,
  GoalStepStatus,
  Photo,
  Project,
} from "../../types";
import * as goalsApi from "../../api/goals";
import * as headersApi from "../../api/headers";
import * as tasksApi from "../../api/tasks";
import * as photosApi from "../../api/photos";
import * as projectsApi from "../../api/projects";
import {
  averageLine,
  countsFor,
  isCountable,
  summarizeCounts,
} from "../../utils/counts";
import { todayDateKey } from "../../utils/ecd";
import { shortDate } from "../../utils/planner";
import { habitWeek } from "../../utils/progress";
import { plural } from "../../utils/sunrise";
import { PhotoTile } from "../DreamBoard";
import { Mala } from "../Mala";
import {
  ONE_STEP_HEADER,
  WEEK_DAYS,
  daysLabel,
  daysToEcd,
  fetchOneStepStreaks,
  isOneStepHeaderName,
  stepDays,
  streakFor,
} from "../../utils/goalSync";
import type { HabitStreak, StreakMap } from "../../utils/goalSync";
import { GoalModal } from "../GoalModal";
import { AddStepModal } from "../AddStepModal";
import { StepDaysModal } from "../StepDaysModal";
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
// Step rows reuse the todo's row styling (.task-card*) so the two lists stay
// visually identical from one source. Imported explicitly rather than relying
// on TaskCard being mounted elsewhere in the tree.
import "../TaskCard/TaskCard.css";
import "./GoalsPanel.css";

const CHECKIN: { answer: CheckinAnswer; label: string }[] = [
  { answer: "not_yet", label: "Not yet" },
  { answer: "a_little", label: "A little" },
  { answer: "yes", label: "Yes" },
];

/**
 * Under-progress steps sort above the pending backlog (stable within each
 * group) — the goals-side mirror of the todo's undone-above-done barrier.
 * Every step mutation persists this order, and the render applies it too so
 * legacy goals stored unsorted display correctly before their next write.
 */
function sortSteps(steps: GoalStep[]): GoalStep[] {
  return [
    ...steps.filter((s) => s.status !== "pending"),
    ...steps.filter((s) => s.status === "pending"),
  ];
}

interface GoalsPanelProps {
  /** Called after the todo was touched (task added/removed), so it can reload. */
  onTasksChanged: () => void;
  /**
   * The habit's streak with today's tick counted (App knows what is ticked),
   * so a step shows the same number as its task on Today and in the todo.
   */
  withToday: (name: string, streak: HabitStreak) => HabitStreak;
  /** Every day the habit was ever kept, today's tick included */
  beadsOf: (name: string) => number;
  isDoneToday: (name: string) => boolean;
  counts: Count[];
}

export default function GoalsPanel({
  onTasksChanged,
  withToday,
  beadsOf,
  isDoneToday,
  counts,
}: GoalsPanelProps) {
  const [goals, setGoals] = useState<Goal[]>([]);
  // Collapsed sections by id — all open until the user folds one
  const sections = useCollapsedSections();
  const [streaks, setStreaks] = useState<StreakMap | null>(null);
  // Context: a goal still works without its pictures or the shelf
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [shelf, setShelf] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyStep, setBusyStep] = useState<string | null>(null);

  // Modal states. There is no edit mode: the goal heading has no Edit button,
  // so a goal is created here and afterwards only its steps change.
  const [addGoalOpen, setAddGoalOpen] = useState(false);
  // Why the open add-goal or add-step dialog failed to save
  const [saveError, setSaveError] = useState<string>();
  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null);
  const [addStepGoal, setAddStepGoal] = useState<Goal | null>(null);
  const [addingStep, setAddingStep] = useState(false);
  const [deleteStepTarget, setDeleteStepTarget] = useState<{
    goal: Goal;
    index: number;
  } | null>(null);
  // Day picker, opened either to start a pending step or to reschedule a
  // started one. `mode` decides which of the two the confirm handler runs.
  const [daysTarget, setDaysTarget] = useState<{
    goal: Goal;
    index: number;
    mode: "start" | "edit";
  } | null>(null);

  const loadGoals = useCallback(async () => {
    try {
      const all = await goalsApi.getAll();
      setGoals(all);
      setLoading(false);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }, []);

  /**
   * Habit streaks for the started steps — the same map the todo builds for its
   * "One Step At A Time" cards, so both views show a habit the same number.
   * A failure leaves it null and simply hides the badges.
   */
  const loadStreaks = useCallback(async () => {
    setStreaks(await fetchOneStepStreaks());
  }, []);

  const loadShelf = useCallback(async () => {
    const all = await projectsApi.getAll();
    setShelf(
      all
        .filter((p) => p.finishedAt)
        .sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!)),
    );
  }, []);

  useEffect(() => {
    loadGoals();
    loadStreaks();
    loadShelf().catch(() => {});
    photosApi.getAll().then(setPhotos, () => {});
  }, [loadGoals, loadStreaks, loadShelf]);

  /** "Is the goal itself closer?": one answer a month, changeable. */
  const handleCheckin = async (goal: Goal, answer: CheckinAnswer) => {
    try {
      await goalsApi.update(goal._id, {
        checkin: { month: todayDateKey().slice(0, 7), answer },
      });
      await loadGoals();
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleReopen = async (project: Project) => {
    try {
      await projectsApi.update(project._id, { finished: false });
      await loadShelf();
      setNotice(`"${project.name}" is back in Projects.`);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /** "9 of 12 habit days kept this week", over the goal's own habits. */
  const weekLine = (goal: Goal): string | null => {
    const today = todayDateKey();
    const weekday = WEEK_DAYS[new Date().getDay()];
    const started = goal.steps.filter((s) => s.status !== "pending");
    const own: StreakMap = {};
    for (const step of started) {
      const streak = streakFor(streaks, step.name);
      if (streak) own[step.name.trim().toLowerCase()] = streak;
    }
    const due = started.filter((s) => stepDays(s).includes(weekday));
    const week = habitWeek(
      own,
      {
        done: due.filter((s) => isDoneToday(s.name)).length,
        total: due.length,
      },
      today,
    );
    if (!week) return null;
    const kept = week.reduce((sum, d) => sum + d.done, 0);
    const total = week.reduce((sum, d) => sum + d.total, 0);
    return total > 0 ? `${kept} of ${plural(total, "habit day")} kept this week` : null;
  };

  /* ── Goal CRUD ── */

  const openAddGoal = () => {
    setSaveError(undefined);
    setAddGoalOpen(true);
  };

  const openAddStep = (goal: Goal) => {
    setSaveError(undefined);
    setAddStepGoal(goal);
  };

  const handleSaveGoal = async (draft: {
    name: string;
    stepNames: string[];
  }) => {
    try {
      await goalsApi.create({
        name: draft.name,
        steps: draft.stepNames.map((name) => ({
          name,
          status: "pending" as const,
        })),
      });
      await loadGoals();
      setAddGoalOpen(false);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      setSaveError((err as Error).message);
    }
  };

  /**
   * Append one step to a goal's backlog — the goals-side equivalent of adding
   * a task to a header. New steps start pending, exactly as they do when
   * typed into the goal modal's step list.
   */
  const handleAddStep = async (name: string) => {
    if (!addStepGoal) return;
    setAddingStep(true);
    try {
      await goalsApi.update(addStepGoal._id, {
        steps: [...addStepGoal.steps, { name, status: "pending" as const }],
      });
      await loadGoals();
      setAddStepGoal(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      setSaveError((err as Error).message);
    } finally {
      setAddingStep(false);
    }
  };

  /** Reorder goals; the server shifts the others to keep 0..n-1 contiguous. */
  /** A goal card dropped (grip drag or keyboard) at `priority`: one save —
      the server shifts the others — then reload. */
  const handleMoveGoal = async (goal: Goal, priority: number) => {
    try {
      await goalsApi.update(goal._id, { priority });
      await loadGoals();
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      await loadGoals();
    }
  };

  /** A step dropped (grip drag or keyboard) at index `to` of the sorted
   * (started-first) list the panel renders: the step list is replaced
   * wholesale, once. The drag never crosses the started/pending barrier
   * (`groupOf` below). */
  const handleDropStep = async (goal: Goal, from: number, to: number) => {
    const steps = sortSteps(goal.steps);
    const [moved] = steps.splice(from, 1);
    steps.splice(to, 0, moved);
    setBusyStep(`${goal._id}:${to}`);
    try {
      await goalsApi.update(goal._id, { steps });
      await loadGoals();
      setError(null);
    } catch (err) {
      setError((err as Error).message);
      await loadGoals();
    } finally {
      setBusyStep(null);
    }
  };

  /**
   * Remove a step from the backlog. An under-progress step still owns a daily
   * task under "One Step At A Time", so drop that first — same cleanup Pause
   * does, otherwise the todo keeps an orphan habit no goal points at.
   */
  const handleDeleteStep = async () => {
    if (!deleteStepTarget) return;
    const { goal, index } = deleteStepTarget;
    const steps = sortSteps(goal.steps);
    const step = steps[index];
    setBusyStep(`${goal._id}:${index}`);
    try {
      if (step.status !== "pending") {
        const match = await findStepTask(step.name);
        if (match) await tasksApi.remove(match._id);
      }
      await goalsApi.update(goal._id, {
        steps: steps.filter((_, i) => i !== index),
      });
      await loadGoals();
      setDeleteStepTarget(null);
      setError(null);
      if (step.status !== "pending") onTasksChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyStep(null);
    }
  };

  const handleDeleteGoal = async () => {
    if (!deleteTarget) return;
    try {
      await goalsApi.remove(deleteTarget._id);
      setGoals((prev) => prev.filter((g) => g._id !== deleteTarget._id));
      setDeleteTarget(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  /* ── Step transitions ──
   * A step is under progress exactly while its daily task lives under the
   * "One Step At A Time" header. Start creates the task on the weekdays the
   * user picked (header reused when one exists, created otherwise — same
   * find-or-create pattern as event scheduling) and the habit is kept for
   * life; Pause removes the task and shelves the step. Deleting the task from
   * the todo pauses the step too (see utils/goalSync). */

  const findOneStepHeader = async () => {
    const all = await headersApi.getAll();
    return all.find((h) => isOneStepHeaderName(h.name));
  };

  /** The started step's task under "One Step At A Time", matched by name. */
  const findStepTask = async (stepName: string) => {
    const header = await findOneStepHeader();
    if (!header) return null;
    const tasks = await tasksApi.getAll(header._id);
    return (
      tasks.find(
        (t) => t.name.trim().toLowerCase() === stepName.trim().toLowerCase(),
      ) ?? null
    );
  };

  const patchStep = async (
    goal: Goal,
    stepIndex: number,
    patch: Partial<GoalStep>,
  ) => {
    const steps = sortSteps(goal.steps).map((s, i) =>
      i === stepIndex ? { ...s, ...patch } : s,
    );
    // Re-sort so the step joins its new group (a started step rises to the
    // under-progress block, a paused one drops back to the backlog)
    await goalsApi.update(goal._id, { steps: sortSteps(steps) });
  };

  const updateStepStatus = (
    goal: Goal,
    stepIndex: number,
    status: GoalStepStatus,
  ) => patchStep(goal, stepIndex, { status });

  /**
   * Begin a step on the chosen weekdays. The task's ECD is set from `days`
   * even when the task already exists, so a re-start can't leave the todo on
   * an older schedule than the goal claims.
   */
  const handleStartStep = async (
    goal: Goal,
    stepIndex: number,
    days: DayOfWeek[],
    cue: string,
  ) => {
    const step = sortSteps(goal.steps)[stepIndex];
    setBusyStep(`${goal._id}:${stepIndex}`);
    try {
      const header =
        (await findOneStepHeader()) ??
        (await headersApi.create({ name: ONE_STEP_HEADER }));
      const existing = await tasksApi.getAll(header._id);
      const alreadyThere = existing.find(
        (t) => t.name.trim().toLowerCase() === step.name.trim().toLowerCase(),
      );
      if (alreadyThere) {
        await tasksApi.update(alreadyThere._id, { ecd: daysToEcd(days) });
      } else {
        await tasksApi.create({
          name: step.name,
          headerId: header._id,
          // No "Step towards …" note: the todo marks the task with the
          // Goals icon instead (TaskCard's `origin`).
          notes: "",
          ecd: daysToEcd(days),
        });
      }
      await patchStep(goal, stepIndex, {
        status: "under_progress",
        days,
        cue,
      });
      await loadGoals();
      setDaysTarget(null);
      setError(null);
      setNotice(
        `Started "${step.name}" — under progress every ${days.join(", ")} in "${ONE_STEP_HEADER}".`,
      );
      onTasksChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyStep(null);
    }
  };

  /**
   * Reschedule a step already under progress: the goal keeps the new days and
   * its task's ECD is rewritten to match, so the streak starts counting the
   * new set from the next nightly archive run.
   */
  const handleChangeDays = async (
    goal: Goal,
    stepIndex: number,
    days: DayOfWeek[],
    cue: string,
  ) => {
    const step = sortSteps(goal.steps)[stepIndex];
    setBusyStep(`${goal._id}:${stepIndex}`);
    try {
      const task = await findStepTask(step.name);
      if (task) await tasksApi.update(task._id, { ecd: daysToEcd(days) });
      await patchStep(goal, stepIndex, { days, cue });
      await loadGoals();
      setDaysTarget(null);
      setError(null);
      setNotice(
        `"${step.name}" is now due every ${days.join(", ")} — its streak counts those days.`,
      );
      onTasksChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyStep(null);
    }
  };

  /** under_progress → pending: back to the backlog, daily task removed. */
  const handlePauseStep = async (goal: Goal, stepIndex: number) => {
    const step = sortSteps(goal.steps)[stepIndex];
    setBusyStep(`${goal._id}:${stepIndex}`);
    try {
      const match = await findStepTask(step.name);
      if (match) await tasksApi.remove(match._id);
      await updateStepStatus(goal, stepIndex, "pending");
      await loadGoals();
      setError(null);
      setNotice(
        `"${step.name}" paused — moved back to the backlog and removed from the daily list.`,
      );
      onTasksChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyStep(null);
    }
  };

  /* ── Render ── */

  if (loading) {
    return (
      <div className="goals-panel">
        <p className="empty-message">Loading goals…</p>
      </div>
    );
  }

  return (
    <div className="goals-panel">
      {/* The view's "+" — lifted into the page header row by .page-actions */}
      <div className="goals-panel__toolbar page-actions">
        <AddButton ariaLabel="Add goal" onClick={openAddGoal} />
      </div>

      {error && (
        <p className="alert alert--danger goals-panel__error" role="alert">
          <Icon name="alert" />
          <span>Action failed: {error}</span>
        </p>
      )}
      {notice && (
        <div className="alert goals-panel__notice" role="status">
          <Icon name="check" />
          <span className="goals-panel__notice-text">{notice}</span>
          <button
            className="icon-btn goals-panel__notice-dismiss"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            title="Dismiss"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      )}

      {/* Goal cards reorder by the grip in their heading, like the
          todo's headers */}
      <ReorderableList
        className="goals-panel__list"
        items={goals}
        getId={(goal) => goal._id}
        getLabel={(goal) => goal.name}
        onMove={(goal, to) =>
          handleMoveGoal(
            goal,
            targetPriority(
              goals.map((x) => x.priority),
              to,
            ),
          )
        }
      >
      {(goal, _idx, sectionReorder) => {
        // Anything non-pending counts (covers legacy statuses from old data)
        const underProgressCount = goal.steps.filter(
          (s) => s.status !== "pending",
        ).length;
        // Under-progress steps render above the pending backlog; all step
        // handlers index into this sorted list
        const steps = sortSteps(goal.steps);
        const pictures = photos.filter((p) => p.goalId === goal._id);
        const week = weekLine(goal);
        const answer = goal.checkins?.find(
          (c) => c.month === todayDateKey().slice(0, 7),
        )?.answer;
        return (
          <section
            key={goal._id}
            className={`readme-section readme-section--sortable${sections.isOpen(goal._id) ? "" : " readme-section--collapsed"}${sectionReorder.lifted ? " readme-section--lifted" : ""}`}
            {...sectionReorder.rowProps}
          >
            <div className="readme-heading">
              <GripButton
                handle={sectionReorder}
                label={`Reorder goal ${goal.name}`}
                className="readme-heading__grip"
              />
              {/* Progress stays outside the <h2> — e2e reads the heading
                  text as exactly the goal name. */}
              <div className="readme-heading__title">
                {/* A click on the name folds the goal too (the chevron
                    stays the keyboard / screen-reader control) */}
                <h2
                  className="readme-heading__text readme-heading__name-toggle"
                  onClick={() => sections.toggle(goal._id)}
                  title={sections.isOpen(goal._id) ? "Collapse" : "Expand"}
                >
                  {goal.name}
                </h2>
                {goal.steps.length > 0 && (
                  <span
                    className={`readme-heading__count goals-panel__progress${underProgressCount > 0 ? " goals-panel__progress--active" : ""}`}
                    title={`${underProgressCount} of ${goal.steps.length} habits in practice, each on the weekdays it was started with`}
                  >
                    {underProgressCount}/{goal.steps.length} under progress
                  </span>
                )}
              </div>

              {/* Delete stays quiet until the section is hovered or focused;
                  the goal's order is changed by the grip at the left */}
              <div className="readme-heading__actions readme-heading__actions--reveal">
                <button
                  className="readme-heading__add-btn icon-btn--danger"
                  onClick={() => setDeleteTarget(goal)}
                  aria-label={`Delete goal ${goal.name}`}
                  title="Delete goal"
                >
                  <Icon name="trash" size={15} />
                </button>
              </div>
              {/* Same trailing "+" the todo puts on a header, adding one step
                  at a time instead of retyping the whole list. Always
                  visible: it's the section's main action. */}
              <button
                className="readme-heading__add-btn goals-panel__add-step"
                onClick={() => openAddStep(goal)}
                aria-label={`Add step to ${goal.name}`}
                title="Add step"
              >
                <Icon name="plus" size={16} />
              </button>
              <SectionToggle
                name={goal.name}
                open={sections.isOpen(goal._id)}
                onToggle={() => sections.toggle(goal._id)}
                controls={`goal-body-${goal._id}`}
              />
            </div>

            {!sections.isOpen(goal._id) && (steps.map((s) => s.name)).length > 0 && (
              <p className="readme-section__preview">
                {previewNames(steps.map((s) => s.name))}
              </p>
            )}

            {sections.isOpen(goal._id) && pictures.length > 0 && (
              <ul className="dream-board__tiles goals-panel__photos">
                {pictures.map((photo) => (
                  <li key={photo._id} className="dream-board__tile">
                    <PhotoTile
                      photo={photo}
                      alt={photo.caption || `A picture for ${goal.name}`}
                    />
                  </li>
                ))}
              </ul>
            )}
            {sections.isOpen(goal._id) && week && (
              <p className="goals-panel__week">{week}</p>
            )}

            {/* Steps reorder by their grip; a step stays in its group —
                under-progress above the pending backlog, mirroring the
                todo's done/undone barrier */}
            <ReorderableList
              className="readme-tasks"
              id={`goal-body-${goal._id}`}
              hidden={!sections.isOpen(goal._id)}
              items={steps}
              getId={(step) => step.name}
              groupOf={(step) => step.status !== "pending"}
              getLabel={(step) => step.name}
              barrierMessage={(step) =>
                step.status !== "pending"
                  ? "Steps under progress stay above the backlog."
                  : "Backlog steps stay below the ones under progress."
              }
              onMove={(step, to) =>
                handleDropStep(goal, steps.indexOf(step), to)
              }
              after={
                goal.steps.length === 0 && (
                  <p className="empty-message goals-panel__no-steps">
                    No steps yet — add one!
                  </p>
                )
              }
            >
              {(step, i, reorder) => {
                const busy = busyStep === `${goal._id}:${i}`;
                const started = step.status !== "pending";
                const days = stepDays(step);
                const archived = streakFor(streaks, step.name);
                const streak = archived && withToday(step.name, archived);
                const beads = beadsOf(step.name);
                const average = isCountable(step.name, counts)
                  ? summarizeCounts(countsFor(counts, step.name))
                  : null;
                return (
                  <div
                    key={step.name}
                    className={`task-card task-card--sortable goals-panel__step-row${started ? " goals-panel__step-row--started" : ""}${reorder.lifted ? " task-card--lifted" : ""}`}
                    {...reorder.rowProps}
                  >
                    <div className="task-card__header">
                      <GripButton
                        handle={reorder}
                        label={`Reorder step ${step.name}`}
                        className="task-card__grip"
                      />
                      {/* Checkbox drives the step lifecycle: checked = under
                          progress. Deliberately no --done styling — a started
                          step is active, not finished. */}
                      <button
                        className={`task-card__checkbox${started ? " task-card__checkbox--checked" : ""}`}
                        onClick={() =>
                          started
                            ? handlePauseStep(goal, i)
                            : setDaysTarget({ goal, index: i, mode: "start" })
                        }
                        disabled={busy}
                        aria-label={
                          started
                            ? `Pause step ${step.name}`
                            : `Start step ${step.name}`
                        }
                        title={
                          started
                            ? "Not in progress anymore — removes the daily task and moves the step back to the backlog"
                            : `Under progress from now on — pick its days and it becomes a task under "${ONE_STEP_HEADER}"`
                        }
                      >
                        {started && (
                          <svg
                            viewBox="0 0 24 24"
                            className="task-card__check-icon"
                          >
                            <path d="M20 6 9 17l-5-5" />
                          </svg>
                        )}
                      </button>

                      <div className="task-card__body">
                        <span className="task-card__name goals-panel__step-name">
                          {step.name}
                        </span>
                        <span className="task-card__meta">
                          {/* Same chip the todo uses for the ECD. A started
                              step is a recurring task there, so it gets the
                              recurring styling and the same day list its
                              task card shows. */}
                          <span
                            className={`task-card__ecd goals-panel__step-status${started ? " task-card__ecd--recurring" : ""}`}
                          >
                            {started ? `↻ ${daysLabel(days)}` : "Not started"}
                          </span>
                          {started && step.cue && <span>{step.cue}</span>}
                          {/* Streak over the step's own days — a habit set to
                              Mon/Wed/Fri isn't broken by an untouched Tuesday,
                              because no result is archived for a day the task
                              wasn't due. */}
                          {started && streak && streak.current > 0 && (
                            <span
                              className="task-card__streak goals-panel__step-streak"
                              title={`Current streak: ${streak.current} scheduled ${streak.current === 1 ? "day" : "days"} in a row (best ${streak.longest}). Counts only ${daysLabel(days)}.`}
                            >
                              🔥 {streak.current}
                            </span>
                          )}
                        </span>
                        {/* Its beads: every day ever kept. A paused habit
                            keeps the ones it has. */}
                        {(started || beads > 0) && (
                          <Mala
                            beads={beads}
                            today={isDoneToday(step.name)}
                            waiting={
                              started &&
                              !isDoneToday(step.name) &&
                              days.includes(
                                WEEK_DAYS[new Date().getDay()],
                              )
                            }
                          />
                        )}
                        {beads > 0 && (
                          <span className="goals-panel__beads">
                            {plural(beads, "day")} kept, for good
                          </span>
                        )}
                        {average && (
                          <span className="goals-panel__beads">
                            {averageLine(average)}
                          </span>
                        )}
                      </div>

                      {/* Same action cluster the todo puts on a task:
                          days, delete (moving is the grip's job) */}
                      <div className="task-card__actions">
                        {/* Only a started step has a schedule to change; a
                            pending one is asked for its days when it starts.
                            The todo can't do it — EditNotesModal locks the ECD
                            of goal-managed tasks, so this is the only way in. */}
                        {started && (
                          <button
                            className="task-card__action-btn"
                            onClick={() =>
                              setDaysTarget({ goal, index: i, mode: "edit" })
                            }
                            disabled={busy}
                            aria-label={`Change days for step ${step.name}`}
                            title="Change which days this habit runs on"
                          >
                            <Icon name="calendar" size={15} />
                          </button>
                        )}
                        <button
                          className="task-card__action-btn task-card__action-btn--danger"
                          onClick={() =>
                            setDeleteStepTarget({ goal, index: i })
                          }
                          disabled={busy}
                          aria-label={`Delete step ${step.name}`}
                          title="Delete step"
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }}
            </ReorderableList>

            {/* Keeping habits doesn't prove the goal is closer, so ask */}
            {sections.isOpen(goal._id) && underProgressCount > 0 && (
              <div
                className="goals-panel__checkin"
                role="group"
                aria-label={`Is ${goal.name} closer this month?`}
              >
                <span>Is the goal itself closer this month?</span>
                <div className="choices">
                  {CHECKIN.map((c) => (
                    <button
                      key={c.answer}
                      type="button"
                      className="choice"
                      aria-pressed={answer === c.answer}
                      onClick={() => void handleCheckin(goal, c.answer)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      }}
      </ReorderableList>

      {goals.length === 0 && (
        <div className="goals-panel__empty">
          <span className="goals-panel__empty-icon" aria-hidden="true">
            <Icon name="goals" size={22} />
          </span>
          <p className="empty-message">
            No goals yet — add one! A goal (e.g. "Improve Health") lists the
            small habits that get you there, built one step at a time: start a
            step, pick the weekdays it runs on and it's under progress — for
            life — then start the next when it sticks. Its streak counts only
            those days. Pause anytime to shelve one.
          </p>
        </div>
      )}

      {shelf.length > 0 && (
        <section className="block goals-panel__shelf" aria-label="Finished, and kept">
          <div className="block__head">
            <h3 className="block__title">Finished, and kept</h3>
          </div>
          <div className="card">
            {shelf.map((project) => (
              <div key={project._id} className="list-row">
                <span className="goals-panel__orb" aria-hidden="true" />
                <span className="list-row__text">
                  <span className="list-row__name">{project.name}</span>
                  <span className="list-row__detail">
                    {plural(project.tasks.length, "step")}, finished{" "}
                    {shortDate(project.finishedAt!.slice(0, 10))}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  aria-label={`Open ${project.name} again`}
                  onClick={() => void handleReopen(project)}
                >
                  Open again
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modals */}
      {addGoalOpen && (
        <GoalModal
          error={saveError}
          onConfirm={handleSaveGoal}
          onCancel={() => setAddGoalOpen(false)}
        />
      )}

      {daysTarget && (
        <StepDaysModal
          goalName={daysTarget.goal.name}
          stepName={sortSteps(daysTarget.goal.steps)[daysTarget.index].name}
          initialDays={stepDays(
            sortSteps(daysTarget.goal.steps)[daysTarget.index],
          )}
          mode={daysTarget.mode}
          busy={
            busyStep === `${daysTarget.goal._id}:${daysTarget.index}`
          }
          initialCue={sortSteps(daysTarget.goal.steps)[daysTarget.index].cue}
          onConfirm={(days, cue) =>
            daysTarget.mode === "start"
              ? handleStartStep(daysTarget.goal, daysTarget.index, days, cue)
              : handleChangeDays(daysTarget.goal, daysTarget.index, days, cue)
          }
          onCancel={() => setDaysTarget(null)}
        />
      )}

      {addStepGoal && (
        <AddStepModal
          goalName={addStepGoal.name}
          busy={addingStep}
          error={saveError}
          onConfirm={handleAddStep}
          onCancel={() => setAddStepGoal(null)}
        />
      )}

      {deleteStepTarget && (
        <ConfirmModal
          message={`Delete step "${sortSteps(deleteStepTarget.goal.steps)[deleteStepTarget.index].name}" from "${deleteStepTarget.goal.name}"?${
            sortSteps(deleteStepTarget.goal.steps)[deleteStepTarget.index]
              .status !== "pending"
              ? ` Its daily task in "${ONE_STEP_HEADER}" is removed too.`
              : ""
          }`}
          onConfirm={handleDeleteStep}
          onCancel={() => setDeleteStepTarget(null)}
        />
      )}

      {deleteTarget && (
        <ConfirmModal
          message={`Delete goal "${deleteTarget.name}"? Tasks already added to the todo stay.`}
          onConfirm={handleDeleteGoal}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
