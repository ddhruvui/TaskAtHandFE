import { useState } from "react";
import type { Affirmation } from "../../types";
import type { UpcomingItem } from "../../utils/planner";
import type { WeekDay } from "../../utils/progress";
import type { RestartBanner } from "../../utils/restart";
import { Icon } from "../Icon";
import WeekStrip from "./WeekStrip";

interface TodayAsideProps {
  affirmations: Affirmation[];
  upcoming: UpcomingItem[];
  onOpen: (page: UpcomingItem["page"]) => void;
  week: WeekDay[] | null;
  restart: RestartBanner | null;
}

/** Beside the list: a line to read, what is coming, and the week so far. */
export default function TodayAside({
  affirmations,
  upcoming,
  onOpen,
  week,
  restart,
}: TodayAsideProps) {
  // A different line each day, then the next one with every tap
  const [turn, setTurn] = useState(() => new Date().getDate());
  const line = affirmations[turn % Math.max(1, affirmations.length)];
  return (
    <aside className="today-aside" aria-label="Around today">
      {line && (
        <button
          type="button"
          className="today-aside__affirmation"
          onClick={() => setTurn((n) => n + 1)}
        >
          <span className="hand">{line.name}</span>
          {affirmations.length > 1 && <small>Tap for another</small>}
        </button>
      )}
      {upcoming.length > 0 && (
        <section aria-label="Coming up">
          <h3 className="block__title">Coming up</h3>
          <div className="card">
            {upcoming.map((item) => (
              <button
                key={item.key}
                type="button"
                className="list-row"
                onClick={() => onOpen(item.page)}
              >
                <span className="list-row__text">
                  <span className="list-row__name">{item.name}</span>
                  <span className="list-row__detail">{item.detail}</span>
                </span>
                <Icon name="chevron-right" size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      {week && <WeekStrip week={week} />}
      {restart && (
        <div className="today-list__restart" role="note" aria-label="Fresh start">
          <p className="today-list__restart-date">
            Restarted from <strong>{restart.dateLabel}</strong>
            <span className="today-list__restart-day"> · Day {restart.day}</span>
          </p>
          <p className="today-list__restart-message">{restart.message}</p>
          <p className="today-list__restart-date">
            Your beads, counts and journal are all still here.
          </p>
        </div>
      )}
    </aside>
  );
}
