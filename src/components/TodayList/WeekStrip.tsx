import type { WeekDay } from "../../utils/progress";
import { Icon } from "../Icon";

/** "Habits this week": Monday to Sunday, each full, part-kept or still to come. */
export default function WeekStrip({ week }: { week: WeekDay[] }) {
  return (
    <section className="today-week" aria-label="Habits this week">
      <h3 className="block__title">Habits this week</h3>
      <ol className="today-week__days card">
        {week.map((day) => (
          <li key={day.key} className="today-week__day">
            <span
              key={day.state}
              className={`today-week__mark today-week__mark--${day.state}`}
              role="img"
              aria-label={day.label}
              title={day.label}
            >
              {day.state === "full" && (
                <Icon name="check" size={14} strokeWidth={3.4} />
              )}
              {day.state === "part" && day.done}
            </span>
            <span aria-hidden="true">{day.letter}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
