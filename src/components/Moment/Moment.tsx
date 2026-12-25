import type { Moment as MomentData } from "../../utils/sunrise";
import "./Moment.css";

const BUTTON: Record<MomentData["action"], string> = {
  beads: "See its beads",
  shelf: "Put it on the shelf",
};

interface MomentProps {
  moment: MomentData;
  onAct: () => void;
  onClose: () => void;
}

/** A milestone or a finished project, said once at the top of the page. */
export default function Moment({ moment, onAct, onClose }: MomentProps) {
  return (
    <section className="moment" role="status" aria-label="A moment to enjoy">
      <span className="moment__orb" aria-hidden="true" />
      <div className="moment__text">
        <h3 className="moment__title">{moment.title}</h3>
        <p>{moment.text}</p>
      </div>
      <div className="choices">
        <button type="button" className="btn btn--primary" onClick={onAct}>
          {BUTTON[moment.action]}
        </button>
        <button type="button" className="btn btn--ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </section>
  );
}
