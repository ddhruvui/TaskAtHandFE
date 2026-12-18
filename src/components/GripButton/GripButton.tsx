import type { ReorderHandle } from "../ReorderableList";
import { Icon } from "../Icon";
import "./GripButton.css";

interface GripButtonProps {
  /** The row's handle from its `ReorderableList`. */
  handle: ReorderHandle;
  /** Accessible name, e.g. `Reorder Buy milk`. */
  label: string;
  /** Extra class — rows keep their own BEM hook (`task-card__grip`). */
  className?: string;
}

/**
 * The grip-vertical drag handle at the start of a reorderable row: task
 * cards, Today rows, goal steps, project tasks, event tasks, life events and
 * calls. Always visible (quiet until its row is hovered), accent while its
 * row is lifted; drags with a pointer or moves with Space / ↑↓ / Space.
 */
export default function GripButton({ handle, label, className }: GripButtonProps) {
  return (
    <button
      type="button"
      className={`grip-btn${className ? ` ${className}` : ""}`}
      aria-label={label}
      title="Drag to reorder"
      {...handle.handleProps}
    >
      <Icon name="grip-vertical" size={16} />
    </button>
  );
}
