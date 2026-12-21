import { useId, type ReactNode } from "react";
import { useDragReorder, type ReorderHandle } from "../../hooks/useDragReorder";
import "./ReorderableList.css";

interface ReorderableListProps<T> {
  items: readonly T[];
  getId: (item: T) => string;
  /**
   * The item's group: it moves only within its run of neighbours with the
   * same key — `task.done` for a header's tasks, the header for Today and
   * By Date, started/pending for goal steps. Omit for no barrier.
   */
  groupOf?: (item: T) => unknown;
  /** Spoken in the keyboard announcements ("Buy milk, position 2 of 5"). */
  getLabel: (item: T) => string;
  /** Announced when a keyboard move would leave the item's group. */
  barrierMessage?: (item: T) => string;
  /** One save per drop: `to` is the index the item now sits at. */
  onMove: (item: T, to: number) => void | Promise<void>;
  /** The list element — `div` by default; `ul`/`ol` keep list semantics. */
  as?: "div" | "ul" | "ol";
  className?: string;
  id?: string;
  /** Hide the list (a collapsed section) without losing its state. */
  hidden?: boolean;
  /** One row per item; spread `handle.rowProps` on its root and
      `handle.handleProps` on its grip. */
  children: (item: T, index: number, handle: ReorderHandle) => ReactNode;
  /** Rendered after the rows, inside the list (e.g. an empty-state row). */
  after?: ReactNode;
  /** "grid" when the rows sit in several columns (CSS columns or a grid):
      drags then move rows both ways. One column by default. */
  layout?: "list" | "grid";
}

const noGroup = () => 0;

/**
 * A list whose rows reorder by dragging their grip (or with the keyboard),
 * never leaving their group — see `hooks/useDragReorder`.
 */
export default function ReorderableList<T>({
  items,
  getId,
  groupOf = noGroup,
  getLabel,
  barrierMessage,
  onMove,
  as: Tag = "div",
  className,
  id,
  hidden,
  children,
  after,
  layout,
}: ReorderableListProps<T>) {
  const instructionsId = useId();
  const { listRef, handleFor, sorting, message } = useDragReorder({
    ids: items.map(getId),
    groups: items.map(groupOf),
    labels: items.map(getLabel),
    onMove: (from, to) => onMove(items[from], to),
    barrierMessage: barrierMessage
      ? (index) => barrierMessage(items[index])
      : undefined,
    layout,
  });

  // Instructions and the live region can't be <li>s' siblings inside a list
  // element, so a <ul>/<ol> keeps them just outside it.
  const extras = (
    <>
      <span id={instructionsId} className="sr-only">
        Press Space to pick up, the arrow keys to move, Space to drop, Escape
        to cancel. Drag with a mouse or finger.
      </span>
      <span className="sr-only" aria-live="polite">
        {message}
      </span>
    </>
  );

  const list = (
    <Tag
      // The tag varies (div/ul/ol); the hook only needs an HTMLElement
      ref={listRef as never}
      id={id}
      hidden={hidden}
      className={`reorder-list${sorting ? " reorder-list--sorting" : ""}${className ? ` ${className}` : ""}`}
    >
      {items.map((item, index) => {
        const handle = handleFor(index);
        return children(item, index, {
          ...handle,
          handleProps: {
            ...handle.handleProps,
            "aria-describedby": instructionsId,
          },
        });
      })}
      {after}
      {Tag === "div" && extras}
    </Tag>
  );

  return Tag === "div" ? (
    list
  ) : (
    <>
      {list}
      {extras}
    </>
  );
}
