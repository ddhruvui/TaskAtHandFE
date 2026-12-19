import { Icon } from "../Icon";
import "./SectionToggle.css";

interface SectionToggleProps {
  /** The section's name, for the button's accessible name. */
  name: string;
  open: boolean;
  onToggle: () => void;
  /** Id of the body this button shows and hides. */
  controls: string;
  className?: string;
}

/**
 * The expand/collapse button of a collapsible section — Tasks headers,
 * By Date groups, Goals, Projects (Events draws its own with the same look).
 * It sits at the very right of the heading row, after the section's other
 * buttons: a chevron pointing right when collapsed and down when open,
 * named "Collapse <name>" / "Expand <name>". A click on the section's name
 * (`.readme-heading__name-toggle` on its `<h2>`) calls the same toggle — a
 * mouse shortcut; this button stays the keyboard / screen-reader control.
 * Its body takes `id={controls}` and `hidden={!open}`; every section starts
 * open.
 */
export default function SectionToggle({
  name,
  open,
  onToggle,
  controls,
  className,
}: SectionToggleProps) {
  return (
    <button
      type="button"
      className={`readme-heading__add-btn section-toggle${className ? ` ${className}` : ""}`}
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      aria-label={`${open ? "Collapse" : "Expand"} ${name}`}
      title={open ? "Collapse" : "Expand"}
    >
      <span className="section-toggle__chevron" aria-hidden="true">
        <Icon name="chevron-right" size={16} />
      </span>
    </button>
  );
}
