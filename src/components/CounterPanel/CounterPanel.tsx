import { useState } from "react";
import type { Count } from "../../types";
import * as countsApi from "../../api/counts";
import {
  COUNT_MINUTES,
  averageLine,
  countsFor,
  malaParts,
  malaText,
  plotRange,
  summarizeCounts,
  type CountEntry,
} from "../../utils/counts";
import { longDate, shortDate } from "../../utils/planner";
import { ConfirmModal } from "../ConfirmModal";
import { CountForm } from "../CountForm";
import { Icon } from "../Icon";
import "./CounterPanel.css";

interface CounterPanelProps {
  counts: Count[];
  /** The habits that can be counted, the main one first */
  habits: string[];
  today: string;
  onSave: (entry: CountEntry) => Promise<boolean>;
  onCountsChanged: (counts: Count[]) => void;
}

const n = (value: number) => value.toLocaleString("en-US");
/** A day's total in malas; a ten-minute average stays one whole number */
const countLabel = (c: Count) =>
  c.minutes === null ? malaText(c.count) : n(c.count);
/** Malas large, the count left over under them */
const malaLines = (total: number) =>
  malaParts(total).map((part) => <span key={part}>{part}</span>);
/** Rows shown before "Show all" */
const RECENT = 8;

/**
 * Counter: write down what another program counted. The day's total and the
 * ten-minute average are two separate numbers; only the second makes the overall
 * average, so a long day never changes it. A fresh start touches neither.
 */
export default function CounterPanel({
  counts,
  habits,
  today,
  onSave,
  onCountsChanged,
}: CounterPanelProps) {
  const [deleting, setDeleting] = useState<Count | null>(null);
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const names = [
    ...new Set([...habits, ...counts.map((c) => c.habitName).filter(Boolean)]),
  ];
  const [picked, setPicked] = useState<string | null>(null);
  const habit = picked ?? names[0];

  if (!habit) {
    return (
      <div className="app-empty-state">
        <p className="empty-message">Nothing to count yet.</p>
        <p className="app-empty-state__hint">
          Add a habit with “Dhun” in its name to a goal, and its counts live
          here.
        </p>
      </div>
    );
  }

  const tens = countsFor(counts, habit);
  const totals = countsFor(counts, habit, null);
  const summary = summarizeCounts(tens);
  const range = summary && plotRange(summary);
  const place = (value: number) =>
    range ? ((value - range.from) / (range.to - range.from)) * 100 : 0;
  const month = today.slice(0, 7);
  const sum = (list: Count[]) => list.reduce((a, c) => a + c.count, 0);
  const history = [...tens, ...totals].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
  );

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      await countsApi.remove(deleting._id);
      onCountsChanged(counts.filter((c) => c._id !== deleting._id));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
    setDeleting(null);
  };

  return (
    <div className="counter-panel">
      {error && (
        <p className="alert alert--danger" role="alert">
          <Icon name="alert" />
          <span>Action failed: {error}</span>
        </p>
      )}
      {names.length > 1 && (
        <div className="choices counter-panel__habits">
          {names.map((name) => (
            <button
              key={name}
              type="button"
              className="choice"
              aria-pressed={name === habit}
              onClick={() => setPicked(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="columns">
        <section className="block" aria-label="Add a count">
          <div className="block__head">
            <h3 className="block__title">Add a count</h3>
          </div>
          <div className="card counter-panel__form">
            <CountForm
              key={habit}
              habits={[habit]}
              counts={counts}
              today={today}
              pickDay
              onSave={onSave}
            />
          </div>
        </section>

        <section className="block" aria-label={`${COUNT_MINUTES}-minute average`}>
          <div className="block__head">
            <h3 className="block__title">Your {COUNT_MINUTES}-minute average</h3>
          </div>
          {summary && range ? (
            <>
              <p className="counter-panel__average hand">
                About {n(summary.average)}
              </p>
              <p className="block__note">
                {averageLine(summary)} Lowest {n(summary.lowest)}, highest{" "}
                {n(summary.highest)}. Days you don't count never pull it down.
              </p>
              <div
                className="counter-panel__plot"
                role="img"
                aria-label={`Each count, from ${n(summary.lowest)} to ${n(summary.highest)}, around an average of ${n(summary.average)}`}
              >
                <i style={{ left: `${place(summary.average)}%` }} />
                {tens.map((c, i) => (
                  <span
                    key={c._id}
                    title={`${shortDate(c.date)}: ${n(c.count)}`}
                    style={{
                      left: `${place(c.count)}%`,
                      // Close counts sit at different heights so each shows
                      bottom: `${8 + (i % 4) * 13}px`,
                    }}
                  />
                ))}
              </div>
              <div className="counter-panel__axis" aria-hidden="true">
                <span>{n(range.from)}</span>
                <span>{n(range.to)}</span>
              </div>
            </>
          ) : (
            <p className="empty-message">
              Add a {COUNT_MINUTES}-minute average and it starts here.
            </p>
          )}

          <h3 className="block__title counter-panel__totals-title">Total count</h3>
          {totals.length === 0 ? (
            <p className="empty-message">No totals yet. Add one when you have it.</p>
          ) : (
            <dl className="card counter-panel__totals">
              <div>
                <dt>This month</dt>
                <dd>{malaLines(sum(totals.filter((c) => c.date.startsWith(month))))}</dd>
              </div>
              <div>
                <dt>All time</dt>
                <dd>{malaLines(sum(totals))}</dd>
              </div>
            </dl>
          )}
        </section>
      </div>

      {history.length > 0 && (
        <section className="block counter-panel__history" aria-label="Saved counts">
          <div className="block__head">
            <h3 className="block__title">Every count, kept</h3>
          </div>
          <div className="card">
            {(all ? history : history.slice(0, RECENT)).map((c) => (
              <div key={c._id} className="list-row">
                <span className="list-row__text">
                  <span className="list-row__name">{countLabel(c)}</span>
                  <span className="list-row__detail">
                    {c.minutes === null
                      ? "Total"
                      : `${c.minutes}-minute average`}
                    ,{" "}
                    {longDate(c.date)}
                  </span>
                </span>
                <button
                  type="button"
                  className="icon-btn icon-btn--danger"
                  aria-label={`Delete ${countLabel(c)} from ${longDate(c.date)}`}
                  title="Delete"
                  onClick={() => setDeleting(c)}
                >
                  <Icon name="trash" size={15} />
                </button>
              </div>
            ))}
          </div>
          {history.length > RECENT && (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setAll((v) => !v)}
            >
              {all ? "Show fewer" : `Show all ${history.length}`}
            </button>
          )}
        </section>
      )}

      {deleting && (
        <ConfirmModal
          message={`Delete the count of ${countLabel(deleting)} from ${longDate(deleting.date)}?`}
          onConfirm={handleDelete}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}
