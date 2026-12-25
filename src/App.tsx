import { Fragment, useState, useEffect, useCallback, useRef } from "react";
import { AddButton } from "./components/AddButton";
import { TaskCard } from "./components/TaskCard";
import { ReorderableList } from "./components/ReorderableList";
import { SectionToggle } from "./components/SectionToggle";
import {
  previewNames,
  useCollapsedSections,
} from "./hooks/useCollapsedSections";
import { targetPriority } from "./utils/reorder";
import { ConfirmModal } from "./components/ConfirmModal";
import { AddTaskModal } from "./components/AddTaskModal";
import type { AddTaskInitial } from "./components/AddTaskModal";
import { HeaderModal } from "./components/HeaderModal";
import { InsightsPanel } from "./components/InsightsPanel";
import { EventsPanel } from "./components/EventsPanel";
import { LifeEventsPanel } from "./components/LifeEventsPanel";
import { GoalsPanel } from "./components/GoalsPanel";
import { ProjectsPanel } from "./components/ProjectsPanel";
import { JournalPanel } from "./components/JournalPanel";
import { CallsPanel } from "./components/CallsPanel";
import { VacationPanel } from "./components/VacationPanel";
import { OnCallPanel } from "./components/OnCallPanel";
import { TodayAside, TodayList } from "./components/TodayList";
import { Sky } from "./components/Sky";
import { Moment } from "./components/Moment";
import { DecideModal } from "./components/DecideModal";
import { EditNotesModal } from "./components/EditNotesModal";
import { HabitDetailModal } from "./components/HabitDetailModal";
import { CountModal } from "./components/CountForm";
import { MakeUpModal } from "./components/MakeUpModal";
import { DreamBoard } from "./components/DreamBoard";
import { CounterPanel } from "./components/CounterPanel";
import { AwayCalendar } from "./components/AwayCalendar";
import { RemindersPanel } from "./components/RemindersPanel";
import { Icon } from "./components/Icon";
import type {
  Affirmation,
  AllTime,
  Count,
  Goal,
  Header,
  JournalPage,
  LifeEvent,
  OnCallShift,
  Project,
  Restart,
  Task,
  Vacation,
  VacationStatus,
} from "./types";
import type {
  EditPayload,
  TaskOrigin,
} from "./components/TaskCard/TaskCard.types";
import * as headersApi from "./api/headers";
import * as tasksApi from "./api/tasks";
import * as vacationsApi from "./api/vacations";
import * as onCallApi from "./api/oncall";
import * as restartApi from "./api/restart";
import * as affirmationsApi from "./api/affirmations";
import * as countsApi from "./api/counts";
import * as goalsApi from "./api/goals";
import * as journalApi from "./api/journal";
import * as lifeEventsApi from "./api/lifeevents";
import * as projectsApi from "./api/projects";
import {
  MAIN_PAGES,
  MORE_PAGES,
  pageOf,
  type PageInfo,
  type ViewKey,
} from "./pages";
import {
  activeShift,
  formatSpan,
  minutesLeft,
  untilLabel,
} from "./utils/oncall";
import {
  addDaysToDateKey,
  getEcdDateKey,
  formatDateKey,
  todayDateKey,
} from "./utils/ecd";
import {
  doneDateKey,
  doneTodayTasks,
  firstTaskChoices,
  todayTasks,
} from "./utils/today";
import { habitWeek, liveBeads, liveStreak, withMakeUp } from "./utils/progress";
import {
  dayTally,
  projectMoment,
  skyLine,
  streakMoment,
  type Moment as MomentData,
} from "./utils/sunrise";
import { comingUp, planAlerts, type PlanAlert } from "./utils/planner";
import { goalOfHabit, habitPurpose, smallerOn } from "./utils/patterns";
import {
  COUNT_MINUTES,
  countText,
  countsFor,
  isCountable,
  totalOn,
  withCountText,
  type CountEntry,
} from "./utils/counts";
import { detailFor, withHabitDetail } from "./utils/journal";
import { restartBanner } from "./utils/restart";
import {
  fetchOneStepStreaks,
  isOneStepHeaderName,
  makeUpDayPhrase,
  pauseStepsMatchingTask,
  pauseAllStartedSteps,
  streakFor,
} from "./utils/goalSync";
import type { HabitStreak, StreakMap } from "./utils/goalSync";
import {
  LEGACY_ORIGIN_NOTE,
  syncProjectTasksForTodoDone,
  syncProjectTasksForTodoEdit,
  syncProjectTaskOrderForTodo,
  unlinkProjectTasksForTodoTasks,
} from "./utils/projectSync";
import {
  syncLifeEventsForTodoDone,
  syncLifeEventsForTodoEdit,
  unlinkLifeEventsForTodoTasks,
} from "./utils/lifeEventSync";
import { useTheme } from "./hooks/useTheme";
import "./App.css";

interface HeaderWithTasks extends Header {
  tasks: Task[];
}

function todayHeading(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function App() {
  const [headers, setHeaders] = useState<HeaderWithTasks[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Collapsed Tasks headers (by header id) and By Date groups (by group
  // key) — everything starts open, like a fresh visit to any view
  const headerSections = useCollapsedSections();
  const dateSections = useCollapsedSections();
  const [byDateMode, setByDateMode] = useState(false);
  // Which view is open; its page (menu item) follows from `pages.ts`
  const [view, setView] = useState<ViewKey>("today");
  const page = pageOf(view);
  // Phones only: the menu behind "More"
  const [moreOpen, setMoreOpen] = useState(false);
  const { theme, cycleTheme } = useTheme();

  // On-call shifts are app-level so the "on call now" banner shows from every
  // view. On-call is a record only — it never feeds into tasks or stats.
  const [onCallShifts, setOnCallShifts] = useState<OnCallShift[]>([]);
  const [clock, setClock] = useState(() => new Date());

  // Vacation status is app-level, not panel-level, on purpose: the most likely
  // real-world failure of this feature is booking time off and forgetting, then
  // wondering months later why the insights went quiet. The banner below makes
  // an active vacation visible from every view.
  const [vacationStatus, setVacationStatus] = useState<VacationStatus | null>(
    null,
  );

  // Habit streaks for the tasks under "One Step At A Time", keyed by name —
  // the same badge the Goals view puts on the step each of them belongs to.
  // Null while it is loading and after a failed fetch, which just hides them.
  const [streaks, setStreaks] = useState<StreakMap | null>(null);

  // What the pages share, so work done on one is felt on the others. All of it
  // is context: a failed fetch leaves it empty and never blocks the todo.
  const [vacations, setVacations] = useState<Vacation[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [lifeEvents, setLifeEvents] = useState<LifeEvent[]>([]);
  const [affirmations, setAffirmations] = useState<Affirmation[]>([]);
  const [counts, setCounts] = useState<Count[]>([]);
  const [todayPage, setTodayPage] = useState<JournalPage | null>(null);
  // Counts what ticks and counts write in the Journal, so an open page re-reads
  const [journalWrites, setJournalWrites] = useState(0);
  // Yesterday's page: it may say what today starts with
  const [lastPage, setLastPage] = useState<JournalPage | null>(null);

  // A milestone or finished project, shown once at the top of the page
  const [moment, setMoment] = useState<MomentData | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // The latest fresh start (POST /restart), for Today's "Restarted from …"
  // line. Null when there has never been one, or when the fetch failed.
  const [latestRestart, setLatestRestart] = useState<Restart | null>(null);

  const openView = useCallback((next: ViewKey) => {
    setView(next);
    setMoreOpen(false);
    setNotice(null);
  }, []);

  // Modal states
  const [deleteTarget, setDeleteTarget] = useState<{
    type: "header" | "task";
    headerId: string;
    id: string;
    name: string;
    done?: boolean; // task only — undone tasks require a deletion reason
  } | null>(null);
  // The add-task dialog's header, plus the fields to prefill when it was
  // opened by a task's "Copy task" button.
  const [addTask, setAddTask] = useState<{
    headerId: string;
    initial?: AddTaskInitial;
    /** Opened from Today: the header is chosen in the dialog */
    choose?: boolean;
  } | null>(null);
  // The Next bar's habit whose missed day can still be covered
  const [nextMakeUp, setNextMakeUp] = useState<Task | null>(null);
  // The habit whose detail (or count) is being written
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  // A task that keeps moving, and the same one once it gets a real date
  const [deciding, setDeciding] = useState<AllTime["mostMoved"][number] | null>(
    null,
  );
  const [dating, setDating] = useState<Task | null>(null);
  const addTaskHeaderId = addTask?.headerId ?? null;
  const [headerModalState, setHeaderModalState] = useState<{
    mode: "add" | "edit";
    headerId?: string;
    name?: string;
  } | null>(null);

  /**
   * Vacation status, refreshed on load and after the Vacation panel changes
   * anything. A failure is swallowed: the banner is context, never a reason to
   * show the user an error over their todo list.
   */
  const refreshVacationStatus = useCallback(async () => {
    const [status, all] = await Promise.allSettled([
      vacationsApi.getStatus(),
      vacationsApi.getAll(),
    ]);
    setVacationStatus(status.status === "fulfilled" ? status.value : null);
    if (all.status === "fulfilled") setVacations(all.value);
  }, []);

  /**
   * Habit streaks, refreshed alongside the todo. The archive scores a day at
   * the following midnight, so these are the numbers up to yesterday;
   * `withToday` adds today's tick wherever one is shown.
   */
  const refreshStreaks = useCallback(async () => {
    setStreaks(await fetchOneStepStreaks());
  }, []);

  /**
   * The latest restart. A failure is swallowed like the vacation banner's:
   * the line is encouragement, never a reason to show an error.
   */
  const refreshRestart = useCallback(async () => {
    try {
      setLatestRestart(await restartApi.getLatest());
    } catch {
      setLatestRestart(null);
    }
  }, []);

  /** Goals, people, affirmations, counts and the two journal pages around
      today. Each keeps its last value when its own request fails. */
  const refreshContext = useCallback(async () => {
    const day = todayDateKey();
    const keep = async <T,>(request: Promise<T>, set: (value: T) => void) => {
      try {
        set(await request);
      } catch {
        /* context only */
      }
    };
    await Promise.all([
      keep(goalsApi.getAll(), setGoals),
      keep(lifeEventsApi.getAll(), setLifeEvents),
      keep(affirmationsApi.getAll(), setAffirmations),
      keep(countsApi.getAll(), setCounts),
      keep(journalApi.get(day), setTodayPage),
      keep(journalApi.get(addDaysToDateKey(day, -1)), setLastPage),
    ]);
  }, []);

  /* ── Load all headers and their tasks ── */
  const loadAll = useCallback(async () => {
    try {
      const allHeaders = await headersApi.getAll();
      const headersWithTasks = await Promise.all(
        allHeaders.map(async (header) => {
          const tasks = await tasksApi.getAll(header._id);
          return { ...header, tasks };
        }),
      );
      setHeaders(headersWithTasks);
      setLoading(false);
    } catch (err) {
      setError((err as Error).message);
      setLoading(false);
    }
  }, []);

  /** On-call shifts for the banner. A failure just hides the banner. */
  const refreshOnCall = useCallback(async () => {
    try {
      setOnCallShifts(await onCallApi.getAll());
    } catch {
      setOnCallShifts([]);
    }
  }, []);

  useEffect(() => {
    // Initial load. Kicked off from a resolved promise so every setState
    // lands in an async callback, not the effect body
    // (react-hooks/set-state-in-effect).
    void Promise.resolve().then(() => {
      loadAll();
      refreshVacationStatus();
      refreshStreaks();
      refreshOnCall();
      refreshRestart();
    });
  }, [
    loadAll,
    refreshVacationStatus,
    refreshStreaks,
    refreshOnCall,
    refreshRestart,
  ]);

  // The banner's "time left" and its disappearance at shift end follow the
  // local clock, so tick once a minute.
  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  // Each view starts at the top, like a page.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view, byDateMode]);

  // The shared context is fresh on every page change: what was just edited on
  // one page (a goal, a date, a journal line) shows on the next.
  useEffect(() => {
    void Promise.resolve().then(refreshContext);
  }, [page.key, refreshContext]);

  const currentShift = activeShift(onCallShifts, clock);

  /* ── Reload tasks for a single header ── */
  const reloadHeaderTasks = useCallback(async (headerId: string) => {
    try {
      const tasks = await tasksApi.getAll(headerId);
      setHeaders((prev) =>
        prev.map((h) => (h._id === headerId ? { ...h, tasks } : h)),
      );
    } catch (err) {
      console.error("Failed to reload tasks:", err);
    }
  }, []);

  /* ── Header CRUD ── */

  const handleAddHeader = async (name: string) => {
    try {
      const newHeader = await headersApi.create({ name });
      setHeaders((prev) => [...prev, { ...newHeader, tasks: [] }]);
      setHeaderModalState(null);
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
    }
  };

  const handleEditHeader = async (name: string) => {
    if (!headerModalState || headerModalState.mode !== "edit") return;
    try {
      const updated = await headersApi.update(headerModalState.headerId!, {
        name,
      });
      setHeaders((prev) =>
        prev.map((h) =>
          h._id === headerModalState.headerId
            ? { ...h, name: updated.name }
            : h,
        ),
      );
      setHeaderModalState(null);
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
    }
  };

  const handleDeleteHeader = async () => {
    if (!deleteTarget || deleteTarget.type !== "header") return;
    try {
      const header = headers.find((h) => h._id === deleteTarget.id);
      const cascadedTaskIds = header?.tasks.map((t) => t._id) ?? [];
      await headersApi.remove(deleteTarget.id);
      setHeaders((prev) => prev.filter((h) => h._id !== deleteTarget.id));
      // Deleting "One Step At A Time" takes every daily habit task with it,
      // so the started goal steps move back to paused/pending too
      if (isOneStepHeaderName(deleteTarget.name)) {
        await pauseAllStartedSteps();
      }
      // Cascade-deleted tasks may back dated project tasks — unlink them
      await unlinkProjectTasksForTodoTasks(cascadedTaskIds);
      // …and may back life events — unlink those too (done state untouched)
      await unlinkLifeEventsForTodoTasks(cascadedTaskIds);
      setDeleteTarget(null);
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
    }
  };

  /** A header dragged (or keyboard-moved) to `priority`: one save — the
      server shifts the neighbours — then reload. */
  const handleMoveHeader = async (headerId: string, priority: number) => {
    try {
      await headersApi.update(headerId, { priority });
      await loadAll(); // Reload to get updated priorities
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
      await loadAll();
    }
  };

  const headerNameById = new Map(headers.map((h) => [h._id, h.name]));

  /* ── Task CRUD ── */

  const handleAddTask = async (draft: {
    name: string;
    notes: string;
    ecd: tasksApi.ECD | null;
  }) => {
    if (!addTaskHeaderId) return;
    try {
      await tasksApi.create({
        name: draft.name,
        headerId: addTaskHeaderId,
        notes: draft.notes,
        ecd: draft.ecd,
      });
      await reloadHeaderTasks(addTaskHeaderId);
      setAddTask(null);
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
    }
  };

  /**
   * Replicate a task: open the add-task dialog for its header prefilled with
   * its name, notes and due date. Saving creates a new, undone task; the
   * original is untouched. A goal/project task's legacy "Step towards …"
   * note is left behind, as the edit dialog leaves it out.
   */
  const handleCopyTask = (task: Task) => {
    const notes =
      originOf(task.headerId) && LEGACY_ORIGIN_NOTE.test(task.notes.trim())
        ? ""
        : task.notes;
    setAddTask({
      headerId: task.headerId,
      initial: { name: task.name, notes, ecd: task.ecd },
    });
  };

  /**
   * Cover a habit's missed day ("skipped Mon, doing it twice today"). The
   * server holds every rule and the archive is the only thing that changes, so
   * there is no task to reload — only the streaks, which now include the day.
   */
  const handleMakeUp = async (taskId: string) => {
    try {
      await tasksApi.makeUp(taskId);
      await refreshStreaks();
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
      // Today showed the covered day already: put the archive's streak back
      await refreshStreaks();
    }
  };

  /** Put `task` in its header as given, undone tasks still above done ones. */
  const showTask = (task: Task) =>
    setHeaders((prev) =>
      prev.map((h) => {
        if (h._id !== task.headerId) return h;
        const tasks = h.tasks.map((t) => (t._id === task._id ? task : t));
        return {
          ...h,
          tasks: [
            ...tasks.filter((t) => !t.done),
            ...tasks.filter((t) => t.done),
          ],
        };
      }),
    );

  // Done saves still on their way, per header. Only the last one refetches:
  // an earlier refetch would answer before the later tick was stored and
  // briefly untick it.
  const savingDone = useRef<Record<string, number>>({});

  /** The moment a tick earns: a habit's milestone. Project endings follow the
      save, once the project itself says every step is done. */
  const celebrate = (task: Task, streak: HabitStreak | undefined) => {
    if (task.done || !isOneStepHeaderName(headerNameById.get(task.headerId) ?? "")) {
      setMoment(null);
      return;
    }
    const days = streak ? liveStreak(streak, true, todayDateKey()) : 1;
    setMoment(streakMoment(task.name, days));
  };

  /** Say so when the project just had its last step ticked. */
  const checkProjectFinished = (project: Project | undefined, early: boolean) => {
    if (
      project &&
      !project.finishedAt &&
      project.tasks.length > 0 &&
      project.tasks.every((t) => t.done)
    ) {
      setMoment(projectMoment(project, project.tasks.length, early));
    }
  };

  /**
   * Tick or untick a task. It shows at once — the tick is the moment that has
   * to feel rewarding, so it does not wait for the network — and is put back
   * if the save fails. Resolves to whether it was saved.
   */
  const handleToggleDone = (headerId: string) => async (taskId: string) => {
    const header = headers.find((h) => h._id === headerId);
    const task = header?.tasks.find((t) => t._id === taskId);
    if (!task) return false;
    celebrate(task, streakFor(streaks, task.name));
    const saving = savingDone.current;
    showTask({
      ...task,
      done: !task.done,
      doneAt: task.done ? null : new Date().toISOString(),
    });
    saving[headerId] = (saving[headerId] ?? 0) + 1;
    try {
      await tasksApi.update(taskId, { done: !task.done });
    } catch (err) {
      saving[headerId] -= 1;
      showTask(task);
      setActionError((err as Error).message);
      return false;
    }
    saving[headerId] -= 1;
    setJournalWrites((n) => n + 1);
    try {
      if (saving[headerId] === 0) await reloadHeaderTasks(headerId);
      // A task linked from a long-term project mirrors its done state there
      await syncProjectTasksForTodoDone(taskId, !task.done);
      // A task added from a life event mirrors its done state there too
      await syncLifeEventsForTodoDone(taskId, !task.done);
      if (!task.done && header?.projectId) {
        const projects = await projectsApi.getAll();
        checkProjectFinished(
          projects.find((p) => p._id === header.projectId),
          (getEcdDateKey(task.ecd) ?? "") > todayDateKey(),
        );
      }
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
    }
    return true;
  };

  /**
   * A tick (or an undo) on Today. When the missed day was done too, its
   * covered streak shows together with the tick, before the server confirms.
   */
  const handleTodayToggle = async (task: Task, alsoMakeUp?: boolean) => {
    const key = task.name.trim().toLowerCase();
    if (alsoMakeUp) {
      setStreaks((prev) =>
        prev?.[key] ? { ...prev, [key]: withMakeUp(prev[key]) } : prev,
      );
    }
    const saving = handleToggleDone(task.headerId)(task._id);
    const before = streakFor(streaks, task.name);
    // The covered streak is the one that may have reached a milestone
    if (alsoMakeUp && before) celebrate(task, withMakeUp(before));
    const saved = await saving;
    if (!alsoMakeUp) return;
    if (saved) await handleMakeUp(task._id);
    else await refreshStreaks();
  };

  const handleEditTask =
    (headerId: string) => async (taskId: string, payload: EditPayload) => {
      try {
        await tasksApi.update(taskId, {
          name: payload.name,
          notes: payload.notes,
          ecd: payload.ecd,
          ...(payload.reason ? { reason: payload.reason } : {}),
        });
        await reloadHeaderTasks(headerId);
        // A task linked from a long-term project mirrors its name, date and
        // notes there (a cleared/recurring ECD clears the project date)
        await syncProjectTasksForTodoEdit(
          taskId,
          payload.name,
          payload.ecd,
          payload.notes,
        );
        // A task added from a life event mirrors its name there (the annual
        // date is not synced — rescheduling this year's task doesn't move it)
        await syncLifeEventsForTodoEdit(taskId, payload.name);
        setActionError(null);
      } catch (err) {
        setActionError((err as Error).message);
      }
    };

  /** Save a plan alert's moves, then show the list as it now is. */
  const applyPlan = async (alert: PlanAlert) => {
    try {
      for (const move of alert.moves) {
        const task = headers
          .find((h) => h._id === move.headerId)
          ?.tasks.find((t) => t._id === move.taskId);
        if (!task) continue;
        const ecd = { type: "date" as const, value: move.date };
        await tasksApi.update(move.taskId, {
          ecd,
          ...(alert.vacationMove ? { vacationMove: true } : {}),
        });
        await syncProjectTasksForTodoEdit(
          move.taskId,
          task.name,
          ecd,
          task.notes,
        );
      }
      setNotice(alert.done);
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
    }
    await loadAll();
  };

  /**
   * Write `detail` beside a habit on a day's Journal line. The page is read
   * again first, so a line written meanwhile is never lost.
   */
  const writeHabitDetail = async (
    date: string,
    habitName: string,
    detail: (current: string) => string,
  ) => {
    const current = await journalApi.get(date);
    const saved = await journalApi.save(date, {
      habits: withHabitDetail(
        current.habits,
        habitName,
        detail(detailFor(current.habits, habitName)),
      ),
      base: { habits: current.habits },
    });
    if (date === todayDateKey()) setTodayPage(saved);
    setJournalWrites((n) => n + 1);
  };

  const saveHabitDetail = async (habitName: string, detail: string) => {
    try {
      await writeHabitDetail(todayDateKey(), habitName, () => detail);
      setDetailTask(null);
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
    }
  };

  /**
   * Save a day's counts: one total and one ten-minute average per day (a
   * new one replaces it). They show beside the habit in the Journal,
   * and counting today's habit ticks it too.
   */
  const saveCounts = async (entry: CountEntry): Promise<boolean> => {
    const { habitName, date, total, inTen } = entry;
    try {
      if (total !== null) {
        const before = totalOn(counts, habitName, date);
        if (before) await countsApi.update(before._id, { count: total });
        else
          await countsApi.create({
            date,
            habitName,
            count: total,
            minutes: null,
          });
      }
      if (inTen !== null) {
        const before = countsFor(counts, habitName).find(
          (c) => c.date === date && c.source === "app",
        );
        if (before) await countsApi.update(before._id, { count: inTen });
        else
          await countsApi.create({
            date,
            habitName,
            count: inTen,
            minutes: COUNT_MINUTES,
          });
      }
      const all = await countsApi.getAll();
      setCounts(all);

      if (date === todayDateKey()) {
        const open = headers
          .filter((h) => isOneStepHeaderName(h.name))
          .flatMap((h) => h.tasks)
          .find(
            (t) =>
              !t.done &&
              t.name.trim().toLowerCase() === habitName.trim().toLowerCase(),
          );
        if (open) {
          if (streakFor(streaks, open.name)?.makeUp) setNextMakeUp(open);
          else await handleTodayToggle(open);
        }
      }
      const saved = countsFor(all, habitName)
        .filter((c) => c.date === date)
        .map((c) => c.count);
      await writeHabitDetail(date, habitName, (detail) =>
        withCountText(detail, countText(all, habitName, date), saved),
      );
      setDetailTask(null);
      setActionError(null);
      return true;
    } catch (err) {
      setActionError((err as Error).message);
      return false;
    }
  };

  /** Put a finished project on the shelf in Goals, and show it there. */
  const shelveProject = async (projectId: string) => {
    try {
      await projectsApi.update(projectId, { finished: true });
      setMoment(null);
      openView("goals");
    } catch (err) {
      setActionError((err as Error).message);
    }
  };

  /** Announced when a keyboard move on a task would cross the done line. */
  const taskBarrierMessage = (task: Task) =>
    task.done
      ? "Done tasks stay below tasks that aren't done."
      : "Tasks that aren't done stay above done ones.";

  /** A drag (or keyboard move) dropped a task at `priority`: one save —
      the server shifts the neighbours — then refetch the header. */
  const handleMoveTask =
    (headerId: string) => async (taskId: string, priority: number) => {
      try {
        await tasksApi.update(taskId, { priority });
        const fresh = await tasksApi.getAll(headerId);
        setHeaders((prev) =>
          prev.map((h) => (h._id === headerId ? { ...h, tasks: fresh } : h)),
        );
        // Tasks linked from a long-term project keep the project's order in step
        await syncProjectTaskOrderForTodo(fresh.map((t) => t._id));
        setActionError(null);
      } catch (err) {
        setActionError((err as Error).message);
        await reloadHeaderTasks(headerId);
      }
    };

  const handleDeleteTask = (headerId: string) => (taskId: string) => {
    const header = headers.find((h) => h._id === headerId);
    const task = header?.tasks.find((t) => t._id === taskId);
    if (!task) return;
    setDeleteTarget({
      type: "task",
      headerId,
      id: taskId,
      name: task.name,
      done: task.done,
    });
  };

  const confirmDeleteTask = async (
    reason?: string,
    noLongerRequired?: boolean,
  ) => {
    if (!deleteTarget || deleteTarget.type !== "task") return;
    try {
      const header = headers.find((h) => h._id === deleteTarget.headerId);
      await tasksApi.remove(deleteTarget.id, reason, noLongerRequired);
      await reloadHeaderTasks(deleteTarget.headerId);
      // A daily habit task deleted from "One Step At A Time" pauses its step
      if (header && isOneStepHeaderName(header.name)) {
        await pauseStepsMatchingTask(deleteTarget.name);
      }
      // A task backing a dated project task unlinks it there
      await unlinkProjectTasksForTodoTasks([deleteTarget.id]);
      // A task added from a life event unlinks it there (done untouched)
      await unlinkLifeEventsForTodoTasks([deleteTarget.id]);
      setDeleteTarget(null);
      setActionError(null);
    } catch (err) {
      setActionError((err as Error).message);
    }
  };

  /* ── Derived view data ── */

  const addTaskHeader = headers.find((h) => h._id === addTaskHeaderId);

  // Daily habit tasks under "One Step At A Time" are linked to their goal
  // step by name — TaskCard locks name/schedule edits for them.
  const oneStepHeaderIds = new Set(
    headers.filter((h) => isOneStepHeaderName(h.name)).map((h) => h._id),
  );
  // Project headers hold their project's dated tasks (the header carries the
  // project's name); with the goal header above they decide which origin the
  // edit dialog names for a task.
  const projectHeaderIds = new Set(
    headers.filter((h) => h.projectId != null).map((h) => h._id),
  );
  const originOf = (headerId: string): TaskOrigin | undefined =>
    oneStepHeaderIds.has(headerId)
      ? { kind: "goal" }
      : projectHeaderIds.has(headerId)
        ? { kind: "project", name: headerNameById.get(headerId) }
        : undefined;

  // Sidebar counts: open tasks, and how many of them are due today or late.
  const today = todayDateKey();
  let openCount = 0;
  let dueCount = 0;
  headers.forEach((h) =>
    h.tasks.forEach((t) => {
      if (t.done) return;
      openCount += 1;
      const key = getEcdDateKey(t.ecd);
      if (key && key <= today) dueCount += 1;
    }),
  );

  /* ── By Date view: group tasks by calendar date into present, past and
     future sections (today first, then old dates, then future ones) ── */
  const byDateSections = (() => {
    if (!byDateMode) return [];
    const groups = new Map<string, { task: Task; headerPriority: number }[]>();
    const noDate: { task: Task; headerPriority: number }[] = [];
    headers.forEach((header) => {
      header.tasks.forEach((task) => {
        if (task.done) return; // drop done tasks before grouping by date
        const key = getEcdDateKey(task.ecd);
        if (!key) {
          if (!task.ecd) noDate.push({ task, headerPriority: header.priority });
          return; // recurring patterns have no single date; skip
        }
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push({ task, headerPriority: header.priority });
      });
    });
    const sortTasks = (items: { task: Task; headerPriority: number }[]) =>
      items
        .sort(
          (x, y) =>
            x.headerPriority - y.headerPriority ||
            x.task.priority - y.task.priority,
        )
        .map((item) => item.task);
    const dated = [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b)) // ascending date
      .map(([key, items]) => ({
        key,
        label: formatDateKey(key),
        tasks: sortTasks(items),
      }));
    const present = dated.filter((g) => g.key === today);
    const past = dated.filter((g) => g.key < today);
    const future = dated.filter((g) => g.key > today);
    if (noDate.length > 0) {
      // undated tasks always come last
      future.push({
        key: "__no_date__",
        label: "No date",
        tasks: sortTasks(noDate),
      });
    }
    return [
      { key: "present", label: "Today", groups: present },
      { key: "past", label: "Overdue", groups: past },
      { key: "future", label: "Upcoming", groups: future },
    ].filter((section) => section.groups.length > 0);
  })();

  // Today view: open tasks due today or earlier, in the todo's own order, and
  // the ones already ticked today.
  const todayList = todayTasks(headers, today);
  const todayDone = doneTodayTasks(headers, today);
  const dayComplete = todayList.length === 0 && todayDone.length > 0;

  // Habits ticked today, by name — the archive has not scored them yet.
  const isHabit = (task: Task) => oneStepHeaderIds.has(task.headerId);
  const habitsDoneToday = new Set(
    headers
      .flatMap((h) => h.tasks)
      .filter((t) => isHabit(t) && doneDateKey(t) === today)
      .map((t) => t.name.trim().toLowerCase()),
  );
  /** The streak with today's tick counted, for the todo and Goals badges. */
  const withToday = (name: string, streak: HabitStreak): HabitStreak => {
    const current = liveStreak(
      streak,
      habitsDoneToday.has(name.trim().toLowerCase()),
      today,
    );
    return { ...streak, current, longest: Math.max(streak.longest, current) };
  };
  const isDoneToday = (name: string) =>
    habitsDoneToday.has(name.trim().toLowerCase());
  /** Every day ever kept, today's tick included. */
  const beadsOf = (name: string) =>
    liveBeads(streakFor(streaks, name), isDoneToday(name), today);
  const badgeFor = (task: Task): HabitStreak | undefined => {
    const streak = isHabit(task) ? streakFor(streaks, task.name) : undefined;
    return streak && withToday(task.name, streak);
  };
  const habitsOpen = todayList.filter(isHabit).length;
  const habitsDone = todayDone.filter(isHabit).length;

  const tally = dayTally(habitsDone, todayDone.length - habitsDone);

  // What last night's page said to start with, while it is still open
  const planned = lastPage?.tomorrow ?? null;
  const plannedTask = planned
    ? todayList.find(
        (t) => t.name.trim().toLowerCase() === planned.name.trim().toLowerCase(),
      )
    : undefined;
  const nextTask = plannedTask ?? todayList[0];
  const tickNext = () => {
    if (!nextTask) return;
    const makeUp = isHabit(nextTask)
      ? streakFor(streaks, nextTask.name)?.makeUp
      : null;
    if (makeUp) setNextMakeUp(nextTask);
    else void handleTodayToggle(nextTask);
  };
  const answerNext = (alsoMakeUp: boolean) => {
    if (nextMakeUp) void handleTodayToggle(nextMakeUp, alsoMakeUp);
    setNextMakeUp(null);
  };
  const nextMissed = nextMakeUp && streakFor(streaks, nextMakeUp.name)?.makeUp;

  const alerts = planAlerts(headers, vacations, onCallShifts, clock, today);
  const upcoming = comingUp(
    { shifts: onCallShifts, lifeEvents, vacations, alerts },
    clock,
    today,
  );

  // Headers a plain task can go under: habits and project steps have their own
  const plainHeaders = headers.filter(
    (h) => !oneStepHeaderIds.has(h._id) && !projectHeaderIds.has(h._id),
  );
  const addForToday = () => {
    const header = plainHeaders[0];
    if (!header) {
      setHeaderModalState({ mode: "add" });
      return;
    }
    setAddTask({
      headerId: header._id,
      choose: true,
      initial: { name: "", notes: "", ecd: { type: "date", value: today } },
    });
  };

  const decidedTask = deciding
    ? headers.flatMap((h) => h.tasks).find((t) => t._id === deciding.taskId)
    : undefined;

  const themeLabel =
    theme === "system" ? "System" : theme === "light" ? "Light" : "Dark";

  /* ── Render ── */

  const renderTaskList = () => (
    <>
      {/* Headers reorder like tasks: by the grip-vertical handle in each
          heading (no done barrier between headers) */}
      <ReorderableList
        className="readme-headers"
        items={headers}
        getId={(header) => header._id}
        getLabel={(header) => header.name}
        onMove={(header, to) =>
          handleMoveHeader(
            header._id,
            targetPriority(
              headers.map((h) => h.priority),
              to,
            ),
          )
        }
      >
        {(header, _idx, headerReorder) => {
          const visibleTasks = header.tasks;
          const openInHeader = visibleTasks.filter((t) => !t.done).length;
          const open = headerSections.isOpen(header._id);
          const bodyId = `header-tasks-${header._id}`;

          return (
            <section
              key={header._id}
              className={[
                "readme-section",
                "readme-section--sortable",
                !open && "readme-section--collapsed",
                headerReorder.lifted && "readme-section--lifted",
              ]
                .filter(Boolean)
                .join(" ")}
              {...headerReorder.rowProps}
            >
              {/* ── Header heading ── */}
              <div className="readme-heading">
                <button
                  type="button"
                  className="readme-heading__grip"
                  aria-label={`Reorder header ${header.name}`}
                  title="Drag to reorder"
                  {...headerReorder.handleProps}
                >
                  <Icon name="grip-vertical" size={16} />
                </button>
                <div className="readme-heading__title">
                  {/* A click on the name folds the section too (the chevron
                    stays the keyboard / screen-reader control) */}
                  <h2
                    className="readme-heading__text readme-heading__name-toggle"
                    onClick={() => headerSections.toggle(header._id)}
                    title={open ? "Collapse" : "Expand"}
                  >
                    {header.name}
                  </h2>
                  <span
                    className="readme-heading__count"
                    title={`${openInHeader} open`}
                  >
                    {openInHeader}
                  </span>
                </div>

                <div className="readme-heading__actions readme-heading__actions--reveal">
                  <button
                    className="readme-heading__add-btn"
                    onClick={() =>
                      setHeaderModalState({
                        mode: "edit",
                        headerId: header._id,
                        name: header.name,
                      })
                    }
                    aria-label="Edit header"
                    title="Edit header"
                  >
                    <Icon name="pencil" size={15} />
                  </button>
                  <button
                    className="readme-heading__add-btn icon-btn--danger"
                    onClick={() =>
                      setDeleteTarget({
                        type: "header",
                        headerId: header._id,
                        id: header._id,
                        name: header.name,
                      })
                    }
                    aria-label="Delete header"
                    title="Delete header"
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
                {/* Add task stays visible: it's the section's main action */}
                <button
                  className="readme-heading__add-btn app-add-task-btn"
                  onClick={() => setAddTask({ headerId: header._id })}
                  aria-label={`Add task to ${header.name}`}
                  title="Add task"
                >
                  <Icon name="plus" size={16} />
                </button>
                <SectionToggle
                  name={header.name}
                  open={open}
                  onToggle={() => headerSections.toggle(header._id)}
                  controls={bodyId}
                />
              </div>

              {!open && openInHeader > 0 && (
                <p className="readme-section__preview">
                  {previewNames(
                    visibleTasks.filter((t) => !t.done).map((t) => t.name),
                  )}
                </p>
              )}

              {/* ── Task list ── */}
              <ReorderableList
                className="readme-tasks"
                id={bodyId}
                hidden={!open}
                items={visibleTasks}
                getId={(task) => task._id}
                groupOf={(task) => task.done}
                barrierMessage={taskBarrierMessage}
                getLabel={(task) => task.name}
                onMove={(task, to) =>
                  handleMoveTask(header._id)(
                    task._id,
                    targetPriority(
                      visibleTasks.map((t) => t.priority),
                      to,
                    ),
                  )
                }
                after={
                  visibleTasks.length === 0 && (
                    <button
                      className="app-empty-row"
                      onClick={() => setAddTask({ headerId: header._id })}
                    >
                      <Icon name="plus" size={14} />
                      <span className="empty-message">
                        No tasks yet — add one!
                      </span>
                    </button>
                  )
                }
              >
                {(task, _index, reorder) => (
                  <TaskCard
                    key={task._id}
                    task={task}
                    reorder={reorder}
                    goalManaged={oneStepHeaderIds.has(header._id)}
                    origin={originOf(header._id)}
                    streak={badgeFor(task)}
                    onToggleDone={handleToggleDone(header._id)}
                    onEdit={handleEditTask(header._id)}
                    onMakeUp={handleMakeUp}
                    onDelete={handleDeleteTask(header._id)}
                    onCopy={handleCopyTask}
                  />
                )}
              </ReorderableList>
            </section>
          );
        }}
      </ReorderableList>

      {headers.length === 0 && (
        <div className="app-empty-state">
          <span className="app-empty-state__icon" aria-hidden="true">
            <Icon name="tasks" size={22} />
          </span>
          <p className="empty-message">No headers yet — add one!</p>
          <p className="app-empty-state__hint">
            Headers group your tasks — try “Work”, “Home” or “Health”.
          </p>
        </div>
      )}
    </>
  );

  const renderByDate = () => (
    <>
      {byDateSections.map((section, sectionIdx) => (
        <Fragment key={section.key}>
          {sectionIdx > 0 && <hr className="bydate-divider" />}
          <p
            className={`bydate-section-label bydate-section-label--${section.key}`}
          >
            {section.label}
          </p>
          {section.groups.map((group) => {
            const open = dateSections.isOpen(group.key);
            const bodyId = `date-group-${group.key}`;
            return (
              <section
                key={group.key}
                className={`readme-section${open ? "" : " readme-section--collapsed"}`}
              >
                <div className="readme-heading">
                  <div className="readme-heading__title">
                    <h2
                      className="readme-heading__text readme-heading__name-toggle"
                      onClick={() => dateSections.toggle(group.key)}
                      title={open ? "Collapse" : "Expand"}
                    >
                      {group.label}
                    </h2>
                    <span className="readme-heading__count">
                      {group.tasks.length}
                    </span>
                  </div>
                  <SectionToggle
                    name={group.label}
                    open={open}
                    onToggle={() => dateSections.toggle(group.key)}
                    controls={bodyId}
                  />
                </div>
                {!open && (
                  <p className="readme-section__preview">
                    {previewNames(group.tasks.map((t) => t.name))}
                  </p>
                )}
                {/* Tasks move only among their own header's tasks here (the
                    group lists each header's tasks together, header order
                    first), saved as that header's task order */}
                <ReorderableList
                  className="readme-tasks"
                  id={bodyId}
                  hidden={!open}
                  items={group.tasks}
                  getId={(task) => task._id}
                  groupOf={(task) => task.headerId}
                  getLabel={(task) => task.name}
                  barrierMessage={(task) =>
                    `${task.name} moves only among the other ${headerNameById.get(task.headerId) ?? "header"} tasks.`
                  }
                  onMove={(task, to) =>
                    handleMoveTask(task.headerId)(
                      task._id,
                      targetPriority(
                        group.tasks.map((t) => t.priority),
                        to,
                      ),
                    )
                  }
                >
                  {(task, _index, reorder) => (
                    <TaskCard
                      key={task._id}
                      task={task}
                      reorder={reorder}
                      headerName={headerNameById.get(task.headerId)}
                      goalManaged={oneStepHeaderIds.has(task.headerId)}
                      origin={originOf(task.headerId)}
                      streak={badgeFor(task)}
                      onToggleDone={handleToggleDone(task.headerId)}
                      onEdit={handleEditTask(task.headerId)}
                      onMakeUp={handleMakeUp}
                      onDelete={handleDeleteTask(task.headerId)}
                      onCopy={handleCopyTask}
                    />
                  )}
                </ReorderableList>
              </section>
            );
          })}
        </Fragment>
      ))}
      {byDateSections.length === 0 && (
        <div className="app-empty-state">
          <span className="app-empty-state__icon" aria-hidden="true">
            <Icon name="calendar" size={22} />
          </span>
          <p className="empty-message">No dated tasks to show.</p>
        </div>
      )}
    </>
  );

  /** Loading / load-error states, shared by Today and Tasks. */
  const renderLoadState = () => {
    if (loading) {
      return (
        <div className="app-skeleton" aria-busy="true">
          <p className="empty-message">Loading…</p>
          {[0, 1].map((i) => (
            <div key={i} className="app-skeleton__card">
              <div className="app-skeleton__line app-skeleton__line--title" />
              <div className="app-skeleton__line" />
              <div className="app-skeleton__line app-skeleton__line--short" />
            </div>
          ))}
        </div>
      );
    }
    if (error) {
      return (
        <div className="alert alert--danger" role="alert">
          <Icon name="alert" />
          <p className="empty-message app-load-error">
            Failed to load: {error}. Is the backend running at{" "}
            {import.meta.env.VITE_API_BASE_URL}?
          </p>
        </div>
      );
    }
    return null;
  };

  const renderTasksView = () =>
    renderLoadState() ?? (
      <>
        {alerts.slice(0, 3).map((alert) => (
          <div key={alert.key} className="plan-alert" role="note">
            <span className="plan-alert__text">{alert.text}</span>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => void applyPlan(alert)}
            >
              {alert.button}
            </button>
          </div>
        ))}
        {byDateMode ? renderByDate() : renderTaskList()}
      </>
    );

  const renderTodayView = () =>
    renderLoadState() ?? (
      <TodayList
        tasks={todayList}
        done={todayDone}
        today={today}
        aside={
          <TodayAside
            affirmations={affirmations}
            upcoming={upcoming}
            onOpen={(target) => openView(target === "tasks" ? "todo" : target)}
            week={habitWeek(
              streaks,
              { done: habitsDone, total: habitsDone + habitsOpen },
              today,
            )}
            restart={restartBanner(latestRestart?.date, today)}
          />
        }
        tally={tally}
        first={plannedTask ? planned : null}
        goalOf={(task) =>
          isHabit(task) ? habitPurpose(goals, task.name) : undefined
        }
        smallerFor={(task) =>
          smallerOn(goalOfHabit(goals, task.name)?.step, today)
        }
        detailFor={(task) => detailFor(todayPage?.habits ?? [], task.name)}
        onDetail={setDetailTask}
        isCounted={(task) => isCountable(task.name, counts)}
        onAdd={addForToday}
        onSeeBuilt={() => openView("goals")}
        onCloseDay={() => openView("journal")}
        // A habit the archive has never scored starts from 0
        streakFor={(task) =>
          isHabit(task) && streaks
            ? (streakFor(streaks, task.name) ?? { current: 0, longest: 0 })
            : undefined
        }
        onToggleDone={(task, alsoMakeUp) =>
          void handleTodayToggle(task, alsoMakeUp)
        }
        onMove={(task, priority) =>
          handleMoveTask(task.headerId)(task._id, priority)
        }
        headerNameOf={(task) => headerNameById.get(task.headerId)}
      />
    );

  /** One menu item: a page, with Today's count and the live dots. */
  const renderNavItem = (item: PageInfo) => {
    const current = page.key === item.key;
    const live =
      item.key === "away" &&
      (currentShift || (vacationStatus?.onVacation && vacationStatus.active));
    return (
      <button
        key={item.key}
        type="button"
        className={`app-nav__item ${item.key}-nav-btn${current ? " app-nav__item--current" : ""}`}
        onClick={() => openView(item.views[0].key)}
        aria-current={current ? "page" : undefined}
      >
        <span className="app-nav__icon">
          <Icon name={item.icon} size={19} />
        </span>
        <span className="app-nav__label">{item.label}</span>
        {item.key === "today" && !loading && todayList.length > 0 && (
          <span className="app-nav__count app-nav__count--due">
            {todayList.length}
          </span>
        )}
        {item.key === "today" && !loading && dayComplete && (
          <span
            className="app-nav__complete"
            role="img"
            aria-label="Day complete"
            title="Day complete"
          >
            <Icon name="check" size={12} strokeWidth={3.4} />
          </span>
        )}
        {item.key === "tasks" && !loading && openCount > 0 && (
          <span className="app-nav__count">{openCount}</span>
        )}
        {live && (
          <span
            className={`app-nav__live${currentShift ? "" : " app-nav__live--vacation"}`}
            title={currentShift ? "On call now" : "On vacation"}
            aria-hidden="true"
          />
        )}
      </button>
    );
  };

  return (
    <div className="app-shell">
      {/* ── Menu: a sidebar, or a bar at the bottom on phones ── */}
      <aside className="app-sidebar">
        <div className="app-brand">
          <h1 className="app-brand__title">Task At Hand</h1>
        </div>
        <nav className="app-nav" aria-label="Pages">
          <div className="app-nav__group app-nav__group--main">
            {MAIN_PAGES.map(renderNavItem)}
          </div>
          <div
            className={`app-nav__group app-nav__group--more${moreOpen ? " app-nav__group--open" : ""}`}
            id="more-pages"
          >
            {MORE_PAGES.map(renderNavItem)}
            <button
              type="button"
              className="app-nav__item app-theme-btn"
              onClick={cycleTheme}
              aria-label={`Colour theme: ${themeLabel}`}
              title={`Theme: ${themeLabel} (click to switch)`}
            >
              <span className="app-nav__icon">
                <Icon
                  name={
                    theme === "system"
                      ? "monitor"
                      : theme === "light"
                        ? "sun"
                        : "moon"
                  }
                  size={19}
                />
              </span>
              <span className="app-nav__label">Theme: {themeLabel}</span>
            </button>
          </div>
          <button
            type="button"
            className={`app-nav__item app-nav__more-btn${MORE_PAGES.includes(page) ? " app-nav__item--current" : ""}`}
            aria-expanded={moreOpen}
            aria-controls="more-pages"
            onClick={() => setMoreOpen((open) => !open)}
          >
            <span className="app-nav__icon">
              <Icon name="dots" size={19} strokeWidth={3} />
            </span>
            <span className="app-nav__label">More</span>
          </button>
        </nav>
      </aside>

      {/* ── Main column ── */}
      <main className="app-main">
        <Sky
          title={page.key === "today" ? todayHeading() : page.label}
          description={
            page.key === "today"
              ? loading || error
                ? ""
                : skyLine(todayDone.length, todayDone.length + todayList.length)
              : page.description
          }
          done={todayDone.length}
          total={todayDone.length + todayList.length}
          slim={page.key !== "today"}
          next={
            page.key !== "today" && nextTask
              ? { name: nextTask.name, onDone: tickNext }
              : null
          }
        />
        <div className="app-main__inner">
          {actionError && (
            <div className="alert alert--danger app-action-error" role="alert">
              <Icon name="alert" />
              <p className="app-action-error__text">
                Action failed: {actionError}
              </p>
              <button
                className="icon-btn app-action-error__dismiss"
                onClick={() => setActionError(null)}
                aria-label="Dismiss error"
                title="Dismiss"
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          )}

          {/* Shown on every page *except* Time away, which carries its
              own fuller banner: booking time off and forgetting is the failure
              mode this feature actually has, but two banners stacked on the same
              screen is just noise. */}
          {vacationStatus?.onVacation &&
            vacationStatus.active &&
            page.key !== "away" && (
              <div className="app-banner app-vacation-banner" role="status">
                <span className="app-banner__icon" aria-hidden="true">
                  <Icon name="vacation" size={14} />
                </span>
                <span className="app-banner__text app-vacation-banner__text">
                  <strong>On vacation</strong> — day{" "}
                  {vacationStatus.active.dayOfVacation} of{" "}
                  {vacationStatus.active.totalDays}
                  {vacationStatus.active.note
                    ? ` · ${vacationStatus.active.note}`
                    : ""}
                  . Missed days aren't counted against you.
                </span>
                <button
                  className="btn btn--ghost btn--sm app-banner__btn app-vacation-banner__btn"
                  onClick={() => openView("away")}
                  aria-label="Manage vacation"
                >
                  Manage
                </button>
              </div>
            )}
          {/* On call right now — shown on every page. */}
          {currentShift && (
            <div
              className={`app-banner app-oncall-banner app-oncall-banner--${currentShift.type}`}
              role="status"
            >
              <span className="app-banner__pulse" aria-hidden="true" />
              <span className="app-banner__text app-oncall-banner__text">
                <strong>
                  {currentShift.type === "primary" ? "Primary" : "Secondary"} on
                  call now
                </strong>{" "}
                · until {untilLabel(currentShift, clock)} ·{" "}
                {formatSpan(minutesLeft(currentShift, clock))} left
              </span>
              {page.key !== "away" && (
                <button
                  className="btn btn--ghost btn--sm app-banner__btn app-oncall-banner__btn"
                  onClick={() => openView("away")}
                  aria-label="Manage on-call"
                >
                  Manage
                </button>
              )}
            </div>
          )}

          {moment && (
            <Moment
              moment={moment}
              onAct={() => {
                if (moment.projectId) void shelveProject(moment.projectId);
                else {
                  setMoment(null);
                  openView("goals");
                }
              }}
              onClose={() => setMoment(null)}
            />
          )}

          <div
            className={`app-view app-view--${view}${page.views.length > 1 ? " app-view--tabs" : ""}`}
          >
            {page.views.length > 1 && (
              <div className="page-tabs">
                <div
                  className="segmented"
                  role="group"
                  aria-label={`${page.label} views`}
                >
                  {page.views.map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      className={`segmented__btn ${v.key}-tab-btn${view === v.key ? " segmented__btn--active" : ""}`}
                      aria-pressed={view === v.key}
                      onClick={() => openView(v.key)}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {view === "today" && renderTodayView()}

            {view === "todo" && (
              <>
                {/* How to group the list, and Add Header (which only makes
                    sense while headers show) */}
                <div className="app__toolbar">
                  <span className="app__summary" role="status">
                    {notice ??
                      (!loading &&
                        !error &&
                        `${openCount} open${dueCount > 0 ? ` · ${dueCount} due` : ""}`)}
                  </span>
                  <label className="view-by">
                    <span className="view-by__label">View by</span>
                    <span className="view-by__control">
                      <select
                        className="view-by__select"
                        value={byDateMode ? "date" : "headers"}
                        onChange={(e) =>
                          setByDateMode(e.target.value === "date")
                        }
                      >
                        <option value="headers">Headers</option>
                        <option value="date">Date</option>
                      </select>
                      <Icon name="chevron-down" size={14} />
                    </span>
                  </label>
                  {!byDateMode && (
                    <AddButton
                      ariaLabel="Add header"
                      onClick={() => setHeaderModalState({ mode: "add" })}
                    />
                  )}
                </div>
                {renderTasksView()}
              </>
            )}
            {view === "projects" && (
              <ProjectsPanel
                onTasksChanged={loadAll}
                onProjectTicked={(project) =>
                  checkProjectFinished(project, false)
                }
                onShelve={(project) => void shelveProject(project._id)}
              />
            )}
            {view === "lists" && (
              <EventsPanel
                onTasksAdded={loadAll}
                onViewTodo={() => openView("todo")}
              />
            )}

            {view === "goals" && (
              <GoalsPanel
                onTasksChanged={loadAll}
                withToday={withToday}
                beadsOf={beadsOf}
                isDoneToday={isDoneToday}
                counts={counts}
              />
            )}
            {view === "dreams" && (
              <DreamBoard
                goals={goals}
                onOpenProjects={() => openView("projects")}
              />
            )}
            {view === "counter" && (
              <CounterPanel
                counts={counts}
                habits={goals
                  .flatMap((g) => g.steps)
                  .map((step) => step.name)
                  .filter((name) => isCountable(name, counts))}
                today={today}
                onSave={saveCounts}
                onCountsChanged={setCounts}
              />
            )}

            {page.key === "insights" && (
              <InsightsPanel
                view={view as "patterns" | "alltime" | "coach"}
                goals={goals}
                onGoalsChanged={refreshContext}
                onDecide={setDeciding}
                isOpenTask={(id) =>
                  headers.some((h) =>
                    h.tasks.some((t) => t._id === id && !t.done),
                  )
                }
                onRestarted={() => {
                  void refreshRestart();
                  void refreshStreaks();
                }}
              />
            )}

            {view === "journal" && (
              <JournalPanel
                writes={journalWrites}
                firstChoices={firstTaskChoices(
                  headers,
                  addDaysToDateKey(today, 1),
                )}
              />
            )}

            {view === "people" && (
              <div className="columns">
                <section className="block" aria-label="Dates to remember">
                  <div className="block__head">
                    <h3 className="block__title">Birthdays and anniversaries</h3>
                  </div>
                  <LifeEventsPanel onTasksChanged={loadAll} />
                </section>
                <section className="block" aria-label="Calls">
                  <div className="block__head">
                    <h3 className="block__title">Calls</h3>
                  </div>
                  <CallsPanel />
                </section>
              </div>
            )}

            {view === "away" && (
              <div className="columns">
                <div>
                  <AwayCalendar
                    vacations={vacations}
                    shifts={onCallShifts}
                    headers={headers}
                    today={today}
                  />
                  <section className="block" aria-label="Trips">
                    <div className="block__head">
                      <h3 className="block__title">Trips</h3>
                    </div>
                    <VacationPanel
                      onTasksChanged={async () => {
                        await loadAll();
                        await refreshVacationStatus();
                      }}
                      onStatusChanged={() => void refreshVacationStatus()}
                    />
                  </section>
                </div>
                <section className="block" aria-label="On call">
                  <div className="block__head">
                    <h3 className="block__title">On call</h3>
                  </div>
                  <OnCallPanel onShiftsChanged={refreshOnCall} />
                </section>
              </div>
            )}

            {view === "reminders" && <RemindersPanel />}
          </div>
        </div>
      </main>

      {/* Modals */}
      {deleteTarget && (
        <ConfirmModal
          message={
            deleteTarget.type === "header"
              ? `Delete header "${deleteTarget.name}" and all its tasks?`
              : `Delete task "${deleteTarget.name}"?`
          }
          requireReason={
            deleteTarget.type === "task" && deleteTarget.done === false
          }
          onConfirm={
            deleteTarget.type === "header"
              ? handleDeleteHeader
              : confirmDeleteTask
          }
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {addTaskHeader && (
        <AddTaskModal
          // Choosing another header must not clear what is typed
          key={
            addTask?.choose
              ? "today"
              : addTask?.initial
                ? `copy-${addTaskHeader._id}`
                : addTaskHeader._id
          }
          headerName={addTaskHeader.name}
          choice={
            addTask?.choose
              ? {
                  headers: plainHeaders,
                  value: addTaskHeader._id,
                  onChange: (headerId) =>
                    setAddTask((prev) => prev && { ...prev, headerId }),
                }
              : undefined
          }
          initial={addTask?.initial}
          onConfirm={handleAddTask}
          onCancel={() => setAddTask(null)}
        />
      )}

      {headerModalState && (
        <HeaderModal
          headerName={
            headerModalState.mode === "edit" ? headerModalState.name : undefined
          }
          onConfirm={
            headerModalState.mode === "add" ? handleAddHeader : handleEditHeader
          }
          onCancel={() => setHeaderModalState(null)}
        />
      )}

      {nextMakeUp && nextMissed && (
        <MakeUpModal
          taskName={nextMakeUp.name}
          dayLabel={makeUpDayPhrase(nextMissed.dueDate)}
          restores={nextMissed.restores}
          onConfirm={() => answerNext(true)}
          onDecline={() => answerNext(false)}
          onCancel={() => setNextMakeUp(null)}
        />
      )}

      {detailTask &&
        (isCountable(detailTask.name, counts) ? (
          <CountModal
            habitName={detailTask.name}
            counts={counts}
            today={today}
            onSave={saveCounts}
            onCancel={() => setDetailTask(null)}
          />
        ) : (
          <HabitDetailModal
            habitName={detailTask.name}
            value={detailFor(todayPage?.habits ?? [], detailTask.name)}
            onConfirm={(detail) => void saveHabitDetail(detailTask.name, detail)}
            onCancel={() => setDetailTask(null)}
          />
        ))}

      {deciding && decidedTask && (
        <DecideModal
          taskName={decidedTask.name}
          times={deciding.times}
          onToday={() => {
            setDeciding(null);
            void handleEditTask(decidedTask.headerId)(decidedTask._id, {
              name: decidedTask.name,
              notes: decidedTask.notes,
              ecd: { type: "date", value: today },
            }).then(() => openView("today"));
          }}
          onDate={() => {
            setDeciding(null);
            setDating(decidedTask);
          }}
          onLetGo={() => {
            setDeciding(null);
            handleDeleteTask(decidedTask.headerId)(decidedTask._id);
          }}
          onCancel={() => setDeciding(null)}
        />
      )}

      {dating && (
        <EditNotesModal
          taskName={dating.name}
          notes={dating.notes}
          createdAt={dating.createdAt}
          updatedAt={dating.updatedAt}
          ecd={dating.ecd}
          origin={originOf(dating.headerId)}
          onConfirm={(payload) => {
            void handleEditTask(dating.headerId)(dating._id, payload);
            setDating(null);
          }}
          onCancel={() => setDating(null)}
        />
      )}
    </div>
  );
}

export default App;
