import { useEffect, useId, useRef, useState } from "react";
import type { JournalPage } from "../../types";
import * as journalApi from "../../api/journal";
import "./JournalEvening.css";

const CUES = ["After waking", "After breakfast", "After lunch", "After work"];

/** A pause in typing this long saves the line, as on the rest of the page. */
const SAVE_DELAY_MS = 700;

interface JournalEveningProps {
  dateKey: string;
  isToday: boolean;
  /** Tomorrow's open tasks, the likely first ones first */
  choices: string[];
}

/**
 * The end of the day: what made it work, and what tomorrow starts with. Both
 * are fields of the day's Journal page, saved apart from its lines so neither
 * writes over the other. Tomorrow's first task tops Today in the morning.
 */
export default function JournalEvening({
  dateKey,
  isToday,
  choices,
}: JournalEveningProps) {
  const id = useId();
  const [saved, setSaved] = useState<JournalPage | null>(null);
  const [worked, setWorked] = useState("");
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The line as last sent, so each version goes out once; null after a failure
  const sentWorked = useRef<string | null>(null);
  // One save at a time, so a slow one can't land on top of a later one
  const writes = useRef(Promise.resolve());

  useEffect(() => {
    let cancelled = false;
    journalApi.get(dateKey).then(
      (page) => {
        if (cancelled) return;
        setSaved(page);
        setWorked(page.worked ?? "");
        sentWorked.current = page.worked ?? "";
        setFirst(page.tomorrow?.name ?? null);
      },
      (err: Error) => {
        if (!cancelled) setError(err.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [dateKey]);

  const save = (
    body: Parameters<typeof journalApi.save>[1],
    leaving = false,
  ) => {
    const run = async () => {
      try {
        setSaved(await journalApi.save(dateKey, body, { keepalive: true }));
        setError(null);
      } catch (err) {
        if (body.worked !== undefined) sentWorked.current = null;
        setError((err as Error).message);
      }
    };
    // A closing page can't wait its turn
    writes.current = leaving ? run() : writes.current.then(run);
  };

  const saveWorked = (leaving = false) => {
    const text = worked.trim();
    if (!saved || text === sentWorked.current) return;
    sentWorked.current = text;
    save({ worked: text }, leaving);
  };

  const latestSave = useRef(saveWorked);
  useEffect(() => {
    latestSave.current = saveWorked;
  });

  useEffect(() => {
    const timer = window.setTimeout(() => latestSave.current(), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [worked]);

  // Closing, reloading or turning the page mid-word never blurs the field
  useEffect(() => {
    const leave = () => latestSave.current(true);
    const onHide = () => {
      if (document.visibilityState === "hidden") leave();
    };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("visibilitychange", onHide);
      leave();
    };
  }, []);

  if (!saved) {
    return error ? (
      <p className="alert alert--danger" role="alert">
        Couldn't load the end of this day: {error}
      </p>
    ) : null;
  }

  const tomorrow = saved.tomorrow ?? null;
  // The saved one stays on offer even after it left the list
  const names =
    first && !choices.includes(first) ? [first, ...choices] : choices;

  return (
    <section className="card journal-evening" aria-label="End of the day">
      {error && (
        <p className="alert alert--danger" role="alert">
          Couldn't save: {error}
        </p>
      )}
      <div className="field">
        <label className="field__label" htmlFor={`${id}-worked`}>
          What made {isToday ? "today" : "this day"} work?
        </label>
        <textarea
          id={`${id}-worked`}
          className="input textarea"
          rows={2}
          maxLength={500}
          placeholder="One line is plenty"
          value={worked}
          onChange={(e) => setWorked(e.target.value)}
          onBlur={() => saveWorked()}
        />
      </div>

      {isToday && names.length > 0 && (
        <div role="group" aria-label="Tomorrow starts with">
          <h3 className="block__title">Tomorrow starts with</h3>
          <div className="choices">
            {names.map((name) => (
              <button
                key={name}
                type="button"
                className="choice"
                aria-pressed={first === name}
                onClick={() => {
                  if (first === name) {
                    setFirst(null);
                    if (tomorrow) save({ tomorrow: null });
                  } else {
                    setFirst(name);
                    if (tomorrow) {
                      save({ tomorrow: { name, when: tomorrow.when } });
                    }
                  }
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
      {isToday && first && (
        <div role="group" aria-label="When will you do it?">
          <h3 className="block__title">When will you do it?</h3>
          <div className="choices">
            {CUES.map((when) => (
              <button
                key={when}
                type="button"
                className="choice"
                aria-pressed={tomorrow?.when === when}
                onClick={() => save({ tomorrow: { name: first, when } })}
              >
                {when}
              </button>
            ))}
          </div>
        </div>
      )}
      {tomorrow && (
        <p className="journal-evening__plan" role="status">
          <strong>
            {tomorrow.when}, {tomorrow.name}.
          </strong>{" "}
          {isToday && "It will be at the top of Today in the morning."}
        </p>
      )}
    </section>
  );
}
