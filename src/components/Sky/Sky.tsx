import { beadPoint, skyWarmth, sunPoint } from "../../utils/sunrise";
import "./Sky.css";

interface SkyProps {
  title: string;
  description: string;
  done: number;
  total: number;
  /** Shorter on every page but Today */
  slim: boolean;
  /** The next thing due, ticked from any page; null hides the bar */
  next: { name: string; onDone: () => void } | null;
}

/**
 * The sunrise at the top of every page: a bead per thing due today along the
 * path of the sun, which climbs one bead with every tick. The same sky follows
 * the user from page to page, so work done anywhere is seen everywhere.
 */
export default function Sky({
  title,
  description,
  done,
  total,
  slim,
  next,
}: SkyProps) {
  const sun = sunPoint(done, total);
  return (
    <header className={`sky page-header${slim ? " sky--slim" : ""}`}>
      <div
        className="sky__warm"
        style={{ opacity: skyWarmth(done, total) }}
        aria-hidden="true"
      />
      <div className="sky__shade" aria-hidden="true" />
      <div
        className="sky__arc"
        role="img"
        aria-label={
          total === 0 ? "Nothing due today" : `${done} of ${total} done today`
        }
      >
        <div
          className="sky__sun"
          style={{ left: `${sun.x}%`, bottom: `${sun.y}%` }}
        />
        {Array.from({ length: total }, (_, i) => {
          const at = beadPoint(i, total);
          const lit = i < done;
          return (
            // The key flips when a bead lights, so it remounts and pops
            <span
              key={`${i}-${lit}`}
              className={`sky__bead${lit ? " sky__bead--lit" : ""}`}
              style={{ left: `${at.x}%`, bottom: `${at.y}%` }}
            />
          );
        })}
      </div>
      <svg
        className="sky__hills"
        viewBox="0 0 1000 130"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 78 120 40 230 72 380 20 520 74 660 46 800 82 910 50 1000 70V130H0z" />
        <path d="M0 100 160 66 300 98 460 60 640 104 790 78 1000 102V130H0z" />
        <path d="M0 118 200 96 420 118 640 100 840 120 1000 106V130H0z" />
      </svg>
      <div className="sky__say page-header__text">
        <h2 className="page-header__title sky__title">{title}</h2>
        <p className="page-header__description sky__line">{description}</p>
      </div>
      {next && (
        <div className="sky__next">
          <span className="sky__next-name">Next: {next.name}</span>
          <button
            type="button"
            className="sky__next-btn"
            onClick={next.onDone}
            aria-label={`Done: ${next.name}`}
          >
            Done
          </button>
        </div>
      )}
    </header>
  );
}
