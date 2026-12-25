import { useState, useEffect, useCallback, useRef } from "react";
import type {
  AllTime,
  DaySummaryView,
  Goal,
  Insight,
  InsightStats,
} from "../../types";
import * as insightsApi from "../../api/insights";
import * as goalsApi from "../../api/goals";
import * as restartApi from "../../api/restart";
import { todayDateKey } from "../../utils/ecd";
import {
  fullDay,
  keptTotals,
  missesByWeekday,
  smallChange,
  smallerDays,
  withSmaller,
} from "../../utils/patterns";
import type { DayOfWeek } from "../../types";
import { monthTitle } from "../../utils/planner";
import { plural } from "../../utils/sunrise";
import { journalGroups, journalText } from "../../utils/daySummary";
import { Icon, type IconName } from "../Icon";
import { ConfirmModal } from "../ConfirmModal";
import "./InsightsPanel.css";

interface InsightsPanelProps {
  view: "patterns" | "alltime" | "coach";
  goals: Goal[];
  /** A smaller day was set on (or taken off) a goal's habit */
  onGoalsChanged: () => void | Promise<void>;
  /** Settle a task that keeps being moved */
  onDecide: (task: AllTime["mostMoved"][number]) => void;
  /** Whether a task is still open, so a settled one leaves the list */
  isOpenTask: (taskId: string) => boolean;
  onRestarted?: () => void;
}

/**
 * Insights, in three views: Patterns (how each habit went, where the week
 * slips, one small change to try, a fresh start), All time (totals that never
 * go back to zero, why things move, what keeps moving) and Coach (today in
 * words and every AI report).
 *
 * "Start fresh" (`POST /restart`) begins the current streaks again and deletes
 * nothing. `onRestarted` lets App refresh Today's line and the streak badges.
 */
export function InsightsPanel({
  view,
  goals,
  onGoalsChanged,
  onDecide,
  isOpenTask,
  onRestarted,
}: InsightsPanelProps) {
  const [stats, setStats] = useState<InsightStats | null>(null);
  const [insight, setInsight] = useState<Insight | null>(null);
  const [allTime, setAllTime] = useState<AllTime | null>(null);
  const [history, setHistory] = useState<Insight[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Initial load (loading/error already start true/null): stats first, then
    // the latest report. setState happens in the promise callbacks, not the
    // effect body (keeps react-hooks/set-state-in-effect happy).
    insightsApi
      .getStats()
      .then(setStats, (err: Error) => setError(err.message))
      .then(() => insightsApi.getLatest())
      // No report yet is a normal state, not an error
      .then(setInsight, () => setInsight(null))
      .finally(() => setLoading(false));
    insightsApi
      .getAllTime()
      .then(setAllTime, (err: Error) => setError(err.message));
    insightsApi.getHistory().then(setHistory, () => {});
  }, []);

  // ── Journal: today's done tasks + the stored write-up ──
  // Loaded on its own so a failure here never hides the stats above. The day
  // is the browser's local day, read in the browser's own time zone.
  const [day, setDay] = useState<DaySummaryView | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  // One write-up at a time: a second request (the effect running twice, or a
  // click while the automatic one is out) would only race the first.
  const summarizingRef = useRef(false);

  const handleSummarize = useCallback(async () => {
    if (summarizingRef.current) return;
    summarizingRef.current = true;
    setSummarizing(true);
    setDayError(null);
    try {
      setDay(
        await insightsApi.generateJournal(todayDateKey(), browserTimeZone()),
      );
    } catch (err) {
      setDayError((err as Error).message);
    }
    summarizingRef.current = false;
    setSummarizing(false);
  }, []);

  useEffect(() => {
    // The summary writes itself: when today has done tasks and no write-up
    // yet (or one written before more was ticked off), ask for it straight
    // away — once per visit; "Refresh" asks again.
    insightsApi.getJournal(todayDateKey(), browserTimeZone()).then(
      (view) => {
        setDay(view);
        if (view.taskCount > 0 && (!view.summary || view.stale)) {
          void handleSummarize();
        }
      },
      (err: Error) => setDayError(err.message),
    );
  }, [handleSummarize]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const fresh = await insightsApi.generate();
      setInsight(fresh);
      setHistory(await insightsApi.getHistory());
    } catch (err) {
      setError((err as Error).message);
    }
    setGenerating(false);
  };

  // ── One small change: a lighter version of a habit on its hardest day ──
  const [smallerText, setSmallerText] = useState("");
  const saveSmaller = async (
    goalId: string,
    stepName: string,
    day: DayOfWeek,
    text: string | null,
  ) => {
    const goal = goals.find((g) => g._id === goalId);
    if (!goal) return;
    try {
      await goalsApi.update(goalId, {
        steps: goal.steps.map((step) =>
          step.name === stepName ? withSmaller(step, day, text) : step,
        ),
      });
      setSmallerText("");
      setError(null);
      await onGoalsChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // ── A fresh start: streaks begin again, everything done stays ──
  const [confirmingRestart, setConfirmingRestart] = useState(false);
  const [restarting, setRestarting] = useState(false);

  const handleRestart = async () => {
    setConfirmingRestart(false);
    setRestarting(true);
    setError(null);
    try {
      await restartApi.restart();
      onRestarted?.();
      setStats(await insightsApi.getStats());
    } catch (err) {
      setError((err as Error).message);
    }
    setRestarting(false);
  };

  if (loading) {
    return <p className="empty-message">Loading insights…</p>;
  }

  const hasArchiveData = stats !== null && stats.eventCount > 0;
  const report = insight?.report;

  const vacation = stats?.vacation;
  const onVacation = vacation?.onVacation === true;
  const habits = stats?.habits ?? [];
  const kept = keptTotals(habits);
  const week = missesByWeekday(habits);
  const mostMisses = Math.max(1, ...week.map((d) => d.misses));
  const change = smallChange(habits, goals);
  const smaller = smallerDays(goals);
  const moved = (allTime?.mostMoved ?? []).filter((t) => isOpenTask(t.taskId));
  const mostReasons = Math.max(
    1,
    ...(allTime?.reasons ?? []).map((x) => x.count),
  );

  return (
    <div className="insights-panel">
      {error && (
        <div className="alert alert--danger insights-panel__error" role="alert">
          <Icon name="alert" />
          <span>Insights error: {error}</span>
        </div>
      )}

      {/* ── Vacation notice ──
          Without this the numbers below look broken: a frozen window explains
          why nothing moved, and excluded days explain a denominator that
          shrank. */}
      {vacation?.onVacation && (
        <div className="alert insights-vacation-note" role="status">
          <Icon name="vacation" />
          <span>
            <strong>You're on vacation.</strong> These numbers are as of{" "}
            {vacation.frozenAt ?? "before you left"} and stay put until you're
            back — days off aren't counted against you, and coach reports are
            paused. Anything you do tick off still counts and will show up when
            you return.
          </span>
        </div>
      )}
      {!vacation?.onVacation && vacation?.justReturnedFrom && (
        <div className="alert insights-vacation-note" role="status">
          <Icon name="vacation" />
          <span>
            <strong>Welcome back.</strong> You were away{" "}
            {vacation.justReturnedFrom.days} day
            {vacation.justReturnedFrom.days === 1 ? "" : "s"} — those days
            don't count as misses, and habit streaks start fresh from here.
          </span>
        </div>
      )}
      {!vacation?.onVacation &&
        vacation !== undefined &&
        vacation.vacationDaysInWindow > 0 && (
          <p className="insights-vacation-hint">
            {vacation.vacationDaysInWindow} vacation day
            {vacation.vacationDaysInWindow === 1 ? "" : "s"} in this period are
            excluded from the rates below.
          </p>
        )}

      {view === "patterns" && (
        <>
          {change && (
            <section className="insights-try" aria-label="One small change">
              <h2 className="insights-try__title hand">
                {fullDay(change.day)}s are where “{change.stepName}” slips
              </h2>
              <p>
                {plural(change.misses, "miss", "misses")} on a {fullDay(change.day)} in
                the last {stats!.periodDays} days. A smaller version keeps the
                streak without needing a good day.
              </p>
              <form
                className="insights-try__form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (smallerText.trim()) {
                    void saveSmaller(
                      change.goalId,
                      change.stepName,
                      change.day,
                      smallerText.trim(),
                    );
                  }
                }}
              >
                <label className="field">
                  <span className="field__label">
                    What would be enough on a {fullDay(change.day)}?
                  </span>
                  <input
                    className="input"
                    placeholder="10 minutes is enough"
                    maxLength={120}
                    value={smallerText}
                    onChange={(e) => setSmallerText(e.target.value)}
                  />
                </label>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={!smallerText.trim()}
                >
                  Make {fullDay(change.day)}s smaller
                </button>
              </form>
            </section>
          )}
          {smaller.length > 0 && (
            <section className="card" aria-label="Smaller days">
              {smaller.map((x) => (
                <div key={`${x.stepName}-${x.day}`} className="list-row">
                  <span className="list-row__text">
                    <span className="list-row__name">{x.stepName}</span>
                    <span className="list-row__detail">
                      {fullDay(x.day)}s: {x.text}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    aria-label={`Undo the smaller ${fullDay(x.day)} for ${x.stepName}`}
                    onClick={() =>
                      void saveSmaller(x.goalId, x.stepName, x.day, null)
                    }
                  >
                    Undo
                  </button>
                </div>
              ))}
            </section>
          )}
      {/* ── Habit stats ── */}
      <section className="readme-section insights-section">
        <div className="readme-heading">
          <div className="readme-heading__title">
            <h2 className="readme-heading__text">Habits</h2>
            {stats && stats.habits.length > 0 && (
              <span className="readme-heading__count">
                {stats.habits.length}
              </span>
            )}
          </div>
          {stats && (
            <span className="insights-section__period">
              Last {stats.periodDays} days: {kept.kept} of {kept.possible} kept
            </span>
          )}
        </div>
        {stats && stats.habits.length > 0 ? (
          <div className="insights-habit-grid">
            {stats.habits.map((h) => (
              <div
                key={`${h.taskName}-${h.headerName}`}
                className="insights-habit-card"
              >
                <div className="insights-habit-card__title">
                  <span className="insights-habit-card__name">
                    {h.taskName}
                  </span>
                </div>
                <div className="insights-habit-card__rate">
                  <span className="insights-habit-card__pct">
                    {h.completionRate}%
                  </span>
                  <span className="insights-habit-card__detail">
                    {h.completed}/{h.scheduled} · streak {h.currentStreak} (best{" "}
                    {Math.max(h.bestStreak ?? 0, h.longestStreak)})
                  </span>
                </div>
                <div
                  className="insights-habit-card__dots"
                  title="Recent scheduled days, oldest → newest"
                >
                  {h.recentResults.map((r) => {
                    // Three states, not two: a vacation day the user didn't act
                    // on is neither a hit nor a miss. Drawing it as a miss would
                    // make the excluded day look like a failure; dropping it
                    // would make the streak restart look like a bug.
                    // A made-up day was covered the next day — it is kept, so
                    // it draws as a hit, never as a miss.
                    const kept = r.completed || r.madeUp;
                    const paused = !kept && r.vacation;
                    return (
                      <span
                        key={r.dueDate}
                        className={`insights-dot ${kept ? "insights-dot--hit" : paused ? "insights-dot--paused" : "insights-dot--miss"}`}
                        title={`${r.dueDate}: ${r.completed ? "done" : r.madeUp ? "made up the next day" : paused ? "on vacation — not counted" : "missed"}`}
                      />
                    );
                  })}
                </div>
                {/* All-time days, deliberately separate from the windowed
                    figures — neither the period nor a fresh start touches it. */}
                <div className="insights-habit-card__foot">
                  <span className="insights-habit-card__lifetime">
                    <strong>
                      {Math.max(h.beads ?? 0, h.lifetimeCompleted ?? 0)}
                    </strong>{" "}
                    kept all-time
                  </span>
                  {h.pausedDays !== undefined && h.pausedDays > 0 && (
                    <span className="insights-habit-card__paused">
                      {h.pausedDays} vacation day
                      {h.pausedDays === 1 ? "" : "s"} excluded
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty-message">
            No habit history yet. Habits are tasks scheduled by day of week —
            results are recorded each night.
          </p>
        )}
      </section>

          {habits.length > 0 && (
            <section className="block" aria-label="Misses by weekday">
              <div className="block__head">
                <h2 className="block__title">Misses by weekday</h2>
              </div>
              <ol className="card insights-week">
                {week.map(({ day, misses }) => (
                  <li
                    key={day}
                    title={`${fullDay(day)}: ${plural(misses, "miss", "misses")}`}
                  >
                    <b>{misses}</b>
                    <i style={{ height: `${(misses / mostMisses) * 90}px` }} />
                    <span>{day}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="block" aria-label="Fresh start">
            <div className="block__head">
              <h2 className="block__title">Need a fresh start?</h2>
            </div>
            <div className="card insights-fresh">
              <p>
                Your current streaks begin again from today. Everything you
                have already done stays: beads, best streaks, counts and every
                report.
              </p>
              <button
                type="button"
                className="btn btn--secondary insights-restart-btn"
                onClick={() => setConfirmingRestart(true)}
                disabled={restarting}
              >
                {restarting ? "Starting fresh…" : "Start fresh"}
              </button>
            </div>
          </section>
        </>
      )}

      {view === "alltime" && (
        <>
          <p className="insights-lead">
            Nothing here ever goes back to zero, not even after a fresh start.
          </p>
          {allTime && allTime.months.length > 0 && (
            <div className="card insights-months">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Month</th>
                    <th scope="col">Habit days</th>
                    <th scope="col">Tasks finished</th>
                    <th scope="col">On time or early</th>
                    <th scope="col">Calls made</th>
                  </tr>
                </thead>
                <tbody>
                  {allTime.months.map((m) => (
                    <tr key={m.month}>
                      <th scope="row">{monthTitle(m.month)}</th>
                      <td>{m.habitDays}</td>
                      <td>{m.tasksFinished}</td>
                      <td>
                        {m.onTime + m.late > 0
                          ? `${m.onTime} of ${m.onTime + m.late}`
                          : "–"}
                      </td>
                      <td>{m.callsMade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

      {/* ── Task stats ── */}
      <section className="readme-section insights-section">
        <div className="readme-heading">
          <div className="readme-heading__title">
            <h2 className="readme-heading__text">Tasks</h2>
          </div>
        </div>
        {hasArchiveData && stats ? (
          <div className="insights-task-stats">
            {/* Each figure reads as one sentence in the DOM ("5 one-time tasks
                completed in the last 28 days") — the tile only changes how it
                is laid out. */}
            <div className="insights-stat-grid">
              <p className="insights-stat">
                <strong className="insights-stat__value">
                  {stats.oneTimeTasks.completedCount}
                </strong>{" "}
                <span className="insights-stat__label">
                  one-time tasks completed in the last {stats.periodDays} days
                </span>
              </p>
              {/* On or before the planned date is a win — shown first, and the
                  slip figure only appears when something was actually late.
                  Older backends don't send the counts, hence the guard. */}
              {stats.oneTimeTasks.onTimeCount !== undefined && (
                <p className="insights-stat insights-stat--good">
                  <strong className="insights-stat__value">
                    {stats.oneTimeTasks.onTimeCount}
                  </strong>{" "}
                  <span className="insights-stat__label">
                    on or before the planned date
                  </span>
                </p>
              )}
              {stats.oneTimeTasks.avgSlippageDays !== null &&
                stats.oneTimeTasks.avgSlippageDays > 0 && (
                  <p className="insights-stat insights-stat--warn">
                    {/* "of" is for the sentence (screen readers, copy);
                        the tile reads "1.5 days / average slip past…" */}
                    <span className="insights-stat__label insights-stat__label--lead">
                      average slip <span className="sr-only">of</span>
                    </span>{" "}
                    <strong className="insights-stat__value">
                      {stats.oneTimeTasks.avgSlippageDays} days
                    </strong>{" "}
                    <span className="insights-stat__label">
                      past the planned date
                    </span>
                  </p>
                )}
            </div>
          </div>
        ) : (
          <p className="empty-message">
            No task history yet — finished tasks are added each
            night.
          </p>
        )}
      </section>

          <div className="columns">
            <section className="block" aria-label="Moved most often">
              <div className="block__head">
                <h2 className="block__title">Moved most often</h2>
              </div>
              <div className="card">
                {moved.map((t) => (
                  <div key={t.taskId} className="list-row">
                    <span className="list-row__text">
                      <span className="list-row__name">{t.taskName}</span>
                      <span className="list-row__detail">
                        Moved {plural(t.times, "time")}
                        {t.reason ? `, mostly “${t.reason}”` : ""}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn btn--secondary btn--sm"
                      aria-label={`Decide about ${t.taskName}`}
                      onClick={() => onDecide(t)}
                    >
                      Decide
                    </button>
                  </div>
                ))}
                {moved.length === 0 && (
                  <p className="empty-message">Nothing keeps moving.</p>
                )}
              </div>
            </section>
            {allTime && allTime.reasons.length > 0 && (
              <section className="block" aria-label="Why things get postponed">
                <div className="block__head">
                  <h2 className="block__title">Why things get postponed</h2>
                </div>
                <ul className="card insights-reasons">
                  {allTime.reasons.map((x) => (
                    <li key={x.reason}>
                      <span>{x.reason}</span>
                      <i>
                        <u style={{ width: `${(x.count / mostReasons) * 100}%` }} />
                      </i>
                      <b>{x.count}</b>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {allTime && allTime.repeating.length > 0 && (
              <section className="block" aria-label="Repeating tasks">
                <div className="block__head">
                  <h2 className="block__title">Repeating tasks</h2>
                </div>
                <div className="card">
                  {allTime.repeating.map((t) => (
                    <div key={t.taskName} className="list-row">
                      <span className="list-row__text">
                        <span className="list-row__name">{t.taskName}</span>
                        <span className="list-row__detail">
                          Done {t.completed} of {plural(t.scheduled, "time")}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {allTime && allTime.calls.length > 0 && (
              <section className="block" aria-label="Calls made">
                <div className="block__head">
                  <h2 className="block__title">Calls</h2>
                </div>
                <div className="card">
                  {allTime.calls.map((c) => (
                    <div key={c.callName} className="list-row">
                      <span className="list-row__text">
                        <span className="list-row__name">{c.callName}</span>
                        <span className="list-row__detail">
                          Called in {c.completed} of{" "}
                          {plural(c.scheduled, "stretch", "stretches")}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </>
      )}

      {view === "coach" && (
        <>
      {/* ── Journal: what got done today ── */}
      <JournalSection
        day={day}
        error={dayError}
        summarizing={summarizing}
        onSummarize={handleSummarize}
      />

      {/* ── AI report ── */}
      <section className="readme-section insights-section">
        <div className="readme-heading">
          <div className="readme-heading__title">
            <h2 className="readme-heading__text">Coach</h2>
          </div>
          <button
            className="btn btn--secondary btn--sm insights-generate-btn"
            onClick={handleGenerate}
            disabled={generating || !hasArchiveData || onVacation}
            title={
              onVacation
                ? "Paused while you're on vacation"
                : hasArchiveData
                  ? "Write a new report now"
                  : "No archive data to analyze yet"
            }
          >
            <Icon name="sparkles" size={14} />
            {generating ? "Writing…" : "Write a new report"}
          </button>
        </div>

        {report ? (
          <div className="insights-report">
            <p className="insights-report__summary">{report.summary}</p>
            <p className="insights-report__meta">
              Generated {new Date(insight!.generatedAt).toLocaleString()}
            </p>

            <div className="insights-report__blocks">
              {report.habitsOnTrack.length > 0 && (
                <ReportList
                  title="On track"
                  items={report.habitsOnTrack}
                  tone="good"
                />
              )}
              {report.habitsSlipping.length > 0 && (
                <ReportList
                  title="Slipping"
                  items={report.habitsSlipping}
                  tone="bad"
                />
              )}
              {report.taskInsights.length > 0 && (
                <ReportList
                  title="Tasks"
                  items={report.taskInsights}
                  icon="tasks"
                />
              )}
              {report.procrastinationFlags.length > 0 && (
                <ReportList
                  title="Procrastination flags"
                  items={report.procrastinationFlags}
                  tone="bad"
                  icon="clock"
                />
              )}
              {report.callReminders && report.callReminders.length > 0 && (
                <ReportList
                  title="Calls to make"
                  items={report.callReminders}
                  icon="calls"
                />
              )}
              {report.suggestions.length > 0 && (
                <ReportList
                  title="Suggestions"
                  items={report.suggestions}
                  tone="good"
                  icon="sparkles"
                />
              )}
            </div>
          </div>
        ) : (
          <p className="empty-message">
            {onVacation
              ? "Coach reports are paused while you're on vacation — the next one lands after you're back, with a plan for restarting."
              : 'No AI report yet — one is generated automatically each day, or click "Write a new report".'}
          </p>
        )}
      </section>

          {history.length > 0 && (
            <section className="block" aria-label="Every report, kept">
              <div className="block__head">
                <h2 className="block__title">Every report, kept</h2>
              </div>
              <div className="card">
                {history.map((x) => (
                  <details key={x._id} className="insights-kept">
                    <summary>
                      {new Date(x.generatedAt).toLocaleDateString("en-US", {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                      })}
                    </summary>
                    <p>{x.report.summary}</p>
                    {x.report.suggestions.length > 0 && (
                      <ul>
                        {x.report.suggestions.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    )}
                  </details>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {confirmingRestart && (
        <ConfirmModal
          message="Start fresh from today?"
          note="Only your current streaks begin again. Your beads, best streaks, counts, finished work and reports all stay."
          icon="refresh"
          confirmLabel="Start fresh"
          onConfirm={handleRestart}
          onCancel={() => setConfirmingRestart(false)}
        />
      )}
    </div>
  );
}

/** The browser's IANA time zone, so the server reads "today" the same way. */
function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "America/New_York";
}

/**
 * Today's done tasks grouped by header/project — each group an underlined
 * "Name:" line, like a heading in the journal — with the AI's plain-language
 * lines once written, or the task names until then. "Copy" puts what is shown
 * on the clipboard as plain text.
 */
function JournalSection({
  day,
  error,
  summarizing,
  onSummarize,
}: {
  day: DaySummaryView | null;
  error: string | null;
  summarizing: boolean;
  onSummarize: () => void;
}) {
  const hasTasks = day !== null && day.taskCount > 0;
  const summary = day?.summary ?? null;
  // The stored write-up wins; until there is one, the plain task names
  const groups = journalGroups(day);

  // What the last click on Copy did, shown on the button for a moment
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(journalText(groups));
      setCopied("done");
    } catch {
      // Refused by the browser, or no clipboard at all (a page not on https)
      setCopied("failed");
    }
  };

  return (
    <section
      className="readme-section insights-section insights-journal"
      aria-label="Today in words"
    >
      <div className="readme-heading">
        <div className="readme-heading__title">
          <h2 className="readme-heading__text">Today in words</h2>
          {hasTasks && (
            <span className="readme-heading__count">{day.taskCount}</span>
          )}
        </div>
        {hasTasks && (
          <div className="insights-journal__actions">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={handleCopy}
              title="Copy today's journal as text"
            >
              <Icon name={copied === "done" ? "check" : "copy"} size={14} />
              <span aria-live="polite">
                {copied === "done"
                  ? "Copied"
                  : copied === "failed"
                    ? "Couldn't copy"
                    : "Copy"}
              </span>
            </button>
            <button
              className="btn btn--secondary btn--sm insights-generate-btn"
              onClick={onSummarize}
              disabled={summarizing}
              title="Write today's summary in plain language with AI"
            >
              <Icon name="sparkles" size={14} />
              {summarizing ? "Summarizing…" : summary ? "Refresh" : "Summarize"}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="alert alert--danger insights-journal__error" role="alert">
          <Icon name="alert" />
          <span>Today in words: {error}</span>
        </div>
      )}

      {day === null && !error ? (
        <p className="empty-message">Loading today's work…</p>
      ) : !hasTasks ? (
        day !== null && (
          <p className="empty-message">
            Nothing ticked off yet today. Tasks you mark done show up here,
            grouped by project.
          </p>
        )
      ) : (
        <div className="insights-journal__body">
          {summarizing && (
            <p className="insights-journal__note" role="status">
              Writing today's summary — this can take a minute.
            </p>
          )}
          {!summary && !summarizing && (
            <p className="insights-journal__note">
              Done today — not summarized yet. Click "Summarize" to try again.
            </p>
          )}
          {summary && day.stale && !summarizing && (
            <p className="insights-journal__note insights-journal__note--stale">
              You've ticked off more since this was written — click "Refresh"
              to include it.
            </p>
          )}
          {groups.map((g) => (
            <div key={g.name} className="insights-journal__group">
              <h3 className="insights-journal__heading">
                <span className="insights-journal__name">{g.name}</span>:
              </h3>
              <ul className="insights-journal__lines">
                {g.lines.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </div>
          ))}
          {summary && (
            <p className="insights-report__meta">
              Written {new Date(summary.generatedAt).toLocaleString()}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

const TONE_ICON: Record<"good" | "bad" | "neutral", IconName> = {
  good: "check",
  bad: "alert",
  neutral: "notes",
};

function ReportList({
  title,
  items,
  tone,
  icon,
}: {
  title: string;
  items: string[];
  tone?: "good" | "bad";
  /** Glyph beside the heading; defaults to one that matches the tone */
  icon?: IconName;
}) {
  const t = tone ?? "neutral";
  return (
    <div className={`insights-report__block insights-report__block--${t}`}>
      <h3 className="insights-report__block-title">
        <span className="insights-report__block-icon" aria-hidden="true">
          <Icon name={icon ?? TONE_ICON[t]} size={13} strokeWidth={2.4} />
        </span>
        {title}
      </h3>
      <ul className="insights-report__list">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
