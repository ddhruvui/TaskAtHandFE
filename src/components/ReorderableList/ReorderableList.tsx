import { useId, type ReactNode } from "react";
import { useDragReorder, type ReorderHandle } from "../../hooks/useDragReorder";
import "./ReorderableList.css";

interface ReorderableListProps<T> {
  items: readonly T[];
  getId: (item: T) => string;
  isDone: (item: T) => boolean;
  /** Spoken in the keyboard announcements ("Buy milk, position 2 of 5"). */
  getLabel: (item: T) => string;
  /** One save per drop: `to` is the index the item now sits at. */
  onMove: (item: T, to: number) => void | Promise<void>;
  className?: string;
  id?: string;
  /** Hide the list (a collapsed section) without losing its state. */
  hidden?: boolean;
  /** One row per item; spread `handle.rowProps` on its root and
      `handle.handleProps` on its grip. */
  children: (item: T, index: number, handle: ReorderHandle) => ReactNode;
  /** Rendered after the rows, inside the list (e.g. an empty-state row). */
  after?: ReactNode;
}

/**
 * A list whose rows reorder by dragging their grip (or with the keyboard),
 * done and undone rows never crossing — see `hooks/useDragReorder`.
 */
export default function ReorderableList<T>({
  items,
  getId,
  isDone,
  getLabel,
  onMove,
  className,
  id,
  hidden,
  children,
  after,
}: ReorderableListProps<T>) {
  const instructionsId = useId();
  const { listRef, handleFor, sorting, message } = useDragReorder({
    ids: items.map(getId),
    done: items.map(isDone),
    labels: items.map(getLabel),
    onMove: (from, to) => onMove(items[from], to),
  });

  return (
    <div
      ref={listRef}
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
      <span id={instructionsId} className="sr-only">
        Press Space to pick up, the arrow keys to move, Space to drop, Escape
        to cancel. Drag with a mouse or finger.
      </span>
      <span className="sr-only" aria-live="polite">
        {message}
      </span>
    </div>
  );
}
