import type { Task, ECD } from "../../types";
import type { HabitStreak } from "../../utils/goalSync";
import type { ReorderHandle } from "../ReorderableList";

export interface EditPayload {
  name: string;
  notes: string;
  ecd: ECD | null;
  /** Optional postpone reason, set only when the ecd change pushes a date later. */
  reason?: string;
}

/** Which other view owns a todo task, and (for a project) its name. */
export interface TaskOrigin {
  kind: "goal" | "project";
  name?: string;
}

export interface TaskCardProps {
  task: Task;
  /**
   * Drag-to-reorder wiring from the header's `ReorderableList`: shows the
   * grip handle left of the checkbox. Absent in By Date, where tasks from
   * every header are mixed and there is no order to change.
   */
  reorder?: ReorderHandle;
  /**
   * True for daily habit tasks under "One Step At A Time". Goal steps link to
   * their todo task by name, so the edit modal locks name and schedule (notes
   * and done stay editable) to keep the goal↔todo link from drifting.
   */
  goalManaged?: boolean;
  /**
   * Habit streak for this task, when it has one under "One Step At A Time" —
   * the same `🔥 N` badge the Goals view puts on the matching step, so a habit
   * reads the same from either side. Absent for ordinary tasks, and for a
   * habit the nightly archive has no results for yet. `makeUp` is set while
   * the habit's latest missed day can still be covered.
   */
  streak?: HabitStreak;
  /**
   * Name of the header the task lives under, shown as a small tag. Only the
   * By Date view passes it — there tasks from every header are mixed, so the
   * tag is the only hint of where each one belongs.
   */
  headerName?: string;
  /**
   * Where the task comes from when another view owns it: a goal for habits
   * under "One Step At A Time", a project for tasks under a project's header.
   * The card itself stays plain; the edit dialog names the origin (this
   * replaced the old "Step towards …" note).
   */
  origin?: TaskOrigin;
  onToggleDone: (id: string) => void | Promise<unknown>;
  onEdit: (id: string, payload: EditPayload) => void;
  onDelete: (id: string) => void;
  /**
   * Replicate the task: App opens the add-task dialog for the same header
   * prefilled with its name, notes and due date. The "Copy task" button shows
   * only when this is passed and the task is not goal-managed (a second
   * same-named habit would break the goal's name link).
   */
  onCopy?: (task: Task) => void;
  /**
   * Cover the habit's open missed day (after the card's own confirm dialog).
   * The "Make up" button shows only when this is passed and `streak.makeUp`
   * is set — and then ticking the habit done asks "Make up <day> too?"
   * first ("Just today" ticks only; Escape does nothing).
   */
  onMakeUp?: (id: string) => void | Promise<void>;
}
