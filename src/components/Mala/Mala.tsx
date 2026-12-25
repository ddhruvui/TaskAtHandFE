import { malaOf } from "../../utils/sunrise";
import "./Mala.css";

interface MalaProps {
  /** Every day ever kept, today included */
  beads: number;
  /** Today is already one of them: its bead is gold */
  today: boolean;
  /** Today can still add one: the next bead glows */
  waiting: boolean;
}

/**
 * A habit's 108 beads, one per day kept. A miss or a fresh start never takes
 * one away; after 108 the next round begins and the full ones are counted.
 */
export default function Mala({ beads, today, waiting }: MalaProps) {
  const { lit, full } = malaOf(beads);
  return (
    <div
      className="mala"
      role="img"
      aria-label={`${lit} of 108 beads lit${full > 0 ? `, ${full} full before it` : ""}`}
    >
      {Array.from({ length: 108 }, (_, i) => {
        const state =
          i < lit
            ? today && i === lit - 1
              ? "today"
              : "lit"
            : waiting && i === lit
              ? "next"
              : "empty";
        return (
          <span key={`${i}-${state}`} className={`mala__bead mala__bead--${state}`} />
        );
      })}
    </div>
  );
}
