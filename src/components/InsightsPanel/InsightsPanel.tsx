import { useState, useEffect, useCallback, useRef } from "react";
import type { DaySummaryView, Insight, InsightStats } from "../../types";
import * as insightsApi from "../../api/insights";
import * as restartApi from "../../api/restart";
import { todayDateKey } from "../../utils/ecd";
import { journalGroups, journalText } from "../../utils/daySummary";
import { Icon, type IconName } from "../Icon";
import { ConfirmModal } from "../ConfirmModal";
import "./InsightsPanel.css";

/**
 * Insights view: exact habit/task stats from the archive, plus the latest
 * AI coaching report with an on-demand "Generate now" button, and the
 * Journal: what got done today, grouped by header/project and written up in
 * plain language on request.
 *
 * The page header's "Restart" wipes the history behind all of it
 * (`POST /restart`, after a confirmation): streaks, rates and reports start
 * over from zero. `onRestarted` lets App refresh what it reads from that
 * history — Today's "Restarted from …" line and the streak badges.
 */
export function InsightsPanel({ onRestarted }: { onRestarted?: () => void }) {
  const [stats, setStats] = useState<InsightStats | null>(null);
  const [insight, setInsight] = useState<Insight | null>(null);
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
    } catch (err) {
      setError((err as Error).message);
    }
    setGenerating(false);
  };

  // ── Restart: wipe the history and start fresh ──
  const [confirmingRestart, setConfirmingRestart] = useState(false);
  const [restarting, setRestarting] = useState(false);

  const handleRestart = async () => {
    setConfirmingRestart(false);
    setRestarting(true);
    setError(null);
    try {
      await restartApi.restart();
      // The reports went with the history; the stats are refetched so the
      // page shows what the server now has rather than an assumed zero.
      setInsight(null);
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

  return (
    <div className="insights-panel">
      {/* Lifted into the page header (App.css .page-actions) */}
      <div className="insights-panel__toolbar page-actions">
        <button
          type="button"
          className="btn btn--secondary btn--sm insights-restart-btn"
          onClick={() => setConfirmingRestart(true)}
          disabled={restarting}
          title="Wipe the history and start fresh"
        >
          <Icon name="refresh" size={14} />
          {restarting ? "Restarting…" : "Restart"}
        </button>
      </div>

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
              Last {stats.periodDays} days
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
                  {h.headerName && (
                    <span className="insights-habit-card__header">
                      {h.headerName}
                    </span>
                  )}
                </div>
                <div className="insights-habit-card__rate">
                  <span className="insights-habit-card__pct">
                    {h.completionRate}%
                  </span>
                  <span className="insights-habit-card__detail">
                    {h.completed}/{h.scheduled} · streak {h.currentStreak} (best{" "}
                    {h.longestStreak})
                  </span>
                </div>
                <div className="insights-habit-card__meter" aria-hidden="true">
                  <span
                    style={{
                      width: `${Math.max(0, Math.min(100, h.completionRate))}%`,
                    }}
                  />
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
                {/* All-time count, deliberately separate from the windowed
                    figures above — it ignores the reporting period entirely. */}
                {(h.lifetimeCompleted !== undefined ||
                  (h.pausedDays !== undefined && h.pausedDays > 0)) && (
                  <div className="insights-habit-card__foot">
                    {h.lifetimeCompleted !== undefined && (
                      <span className="insights-habit-card__lifetime">
                        Done <strong>{h.lifetimeCompleted}</strong> time
                        {h.lifetimeCompleted === 1 ? "" : "s"} all-time
                      </span>
                    )}
                    {h.pausedDays !== undefined && h.pausedDays > 0 && (
                      <span className="insights-habit-card__paused">
                        {h.pausedDays} vacation day
                        {h.pausedDays === 1 ? "" : "s"} excluded
                      </span>
                    )}
                  </div>
                )}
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
            {stats.reschedules.length > 0 && (
              <div className="insights-resched">
                <p className="insights-subheading">Most rescheduled:</p>
                <ul className="insights-resched__list">
                  {stats.reschedules.slice(0, 5).map((r) => (
                    <li
                      key={`${r.taskName}-${r.headerName}`}
                      className="insights-resched__row"
                    >
                      <span className="insights-resched__name">
                        {r.taskName}
                      </span>
                      <span className="insights-resched__meta">
                        {" "}
                        — moved {r.total}×
                        {r.pushedLater > 0 &&
                          ` (${r.pushedLater}× pushed later)`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <p className="empty-message">
            No task history yet — completed tasks are archived by the nightly
            job.
          </p>
        )}
      </section>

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
                  ? "Generate a fresh AI report"
                  : "No archive data to analyze yet"
            }
          >
            <Icon name="sparkles" size={14} />
            {generating ? "Generating…" : "Generate now"}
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
              : 'No AI report yet — one is generated automatically each day, or click "Generate now".'}
          </p>
        )}
      </section>

      {/* ── Journal: what got done today ── */}
      <JournalSection
        day={day}
        error={dayError}
        summarizing={summarizing}
        onSummarize={handleSummarize}
      />

      {confirmingRestart && (
        <ConfirmModal
          message="Restart and wipe your history?"
          note="Streaks, completion rates, the task archive and coach reports all start over from zero. Your tasks, goals, projects and journal stay as they are. This can't be undone."
          icon="refresh"
          confirmLabel="Restart"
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
      aria-label="Journal"
    >
      <div className="readme-heading">
        <div className="readme-heading__title">
          <h2 className="readme-heading__text">Journal</h2>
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
          <span>Journal error: {error}</span>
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
