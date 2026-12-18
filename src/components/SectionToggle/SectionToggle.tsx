import { Icon } from "../Icon";
import "./SectionToggle.css";

interface SectionToggleProps {
  /** The section's name — the heading text, exactly (e2e reads it). */
  name: string;
  open: boolean;
  onToggle: () => void;
  /** Id of the body this button shows and hides. */
  controls: string;
}

/**
 * A collapsible section's heading: the `<h2 class="readme-heading__text">`
 * the section always had, now holding a button with a chevron that turns
 * down when open — the accordion pattern the Events view uses. Used by the
 * Tasks headers, By Date groups, Goals and Projects; every section starts
 * open. Its body takes `id={controls}` and `hidden={!open}`.
 */
export default function SectionToggle({
  name,
  open,
  onToggle,
  controls,
}: SectionToggleProps) {
  return (
    <h2 className="readme-heading__text">
      <button
        type="button"
        className="section-toggle"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={controls}
        title={open ? "Collapse" : "Expand"}
      >
        <span className="section-toggle__chevron" aria-hidden="true">
          <Icon name="chevron-right" size={16} />
        </span>
        <span className="section-toggle__name">{name}</span>
      </button>
    </h2>
  );
}
