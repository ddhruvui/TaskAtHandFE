import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { JournalPage } from "../../types";
import * as journalApi from "../../api/journal";
import { Icon } from "../Icon";
import {
  JOURNAL_SECTIONS,
  type JournalSectionKey,
  type PageBody,
  adoptLines,
  journalDateKey,
  dateFromKey,
  shiftDay,
  dayOfYear,
  isoWeek,
  monthBounds,
  pageStamp,
  pageBody,
  pageChanges,
  samePage,
  splitIndent,
  joinIndent,
  lineMarkers,
  shiftIndent,
} from "../../utils/journal";
import { htmlToMarkup, isBlankMarkup, markupToHtml } from "../../utils/journalMarkup";
import { plural } from "../../utils/sunrise";
import { JournalEvening } from "../JournalEvening";
import { MonthCalendar } from "../MonthCalendar";
import "./JournalPanel.css";

/* ═══════════════════════════════════════════════════════════════════════
   Journal: one ruled paper page per local day — Habits and Achieved Today
   as "–" pointer lines (nested lines numbered "1." then "a.",
   moved in and out with Tab / Shift+Tab), then free-form Notes. Every day starts
   blank; nothing carries over. Lines are contenteditable and stored as
   marked-up text (**bold**, __underline__, ~~strike~~). Edits are kept
   locally and saved after a short pause; turning the page animates a leaf.
   ═══════════════════════════════════════════════════════════════════════ */

interface Line {
  id: string;
  text: string;
  /** Nesting under the line above: 0 "–", 1 "1.", 2 "a." (see utils/journal) */
  level: number;
}

interface PageModel {
  habits: Line[];
  achieved: Line[];
  notes: string;
  /**
   * The page as last seen on the server. Shared by every edit of this page
   * and moved on when one is saved, so a save only sends what changed.
   */
  seen: { body: PageBody };
}

type FormatCommand = "bold" | "underline" | "strikeThrough";

const SAVE_DELAY_MS = 700;
const FLIP_MS = 760;
const FORMATS: { cmd: FormatCommand; label: string; letter: string; shortcut: string }[] = [
  { cmd: "bold", label: "Bold", letter: "B", shortcut: "⌘B" },
  { cmd: "underline", label: "Underline", letter: "U", shortcut: "⌘U" },
  { cmd: "strikeThrough", label: "Strikethrough", letter: "S", shortcut: "⌘⇧X" },
];

let lineSeq = 0;
const newLine = (text = "", level = 0): Line => ({ id: `jl${++lineSeq}`, text, level });

function toModel(page: JournalPage): PageModel {
  const lines = (list: string[]) =>
    list.length
      ? list.map((stored) => {
          const { level, text } = splitIndent(stored);
          return newLine(text, level);
        })
      : [newLine()];
  return {
    habits: lines(page.habits),
    achieved: lines(page.achieved),
    notes: page.notes,
    seen: { body: pageBody(page) },
  };
}

/** The page with what the server now holds, its caret and blank lines kept. */
function adopt(model: PageModel, page: JournalPage): PageModel {
  return {
    ...model,
    habits: adoptLines(model.habits, page.habits, newLine),
    achieved: adoptLines(model.achieved, page.achieved, newLine),
    seen: { body: pageBody(page) },
  };
}

function toBody(model: PageModel): PageBody {
  return pageBody({
    habits: model.habits.map((l) => joinIndent(l.level, l.text)),
    achieved: model.achieved.map((l) => joinIndent(l.level, l.text)),
    notes: model.notes,
  });
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The journal editor the current selection sits in, if any. */
function selectionEditor(): HTMLElement | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const node = sel.anchorNode;
  const el = node && (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement);
  return (el?.closest(".journal-sheet--live [contenteditable='true']") as HTMLElement | null) ?? null;
}

function placeCaretAtEnd(el: HTMLElement) {
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

/* ── One editable line (or the notes block) ─────────────────────────── */

interface EditableProps {
  text: string;
  multiline?: boolean;
  placeholder: string;
  label: string;
  className: string;
  focusRequested?: boolean;
  onFocusHandled?: () => void;
  onChange: (text: string) => void;
  onEnter?: () => void;
  onRemoveEmpty?: () => void;
  /** Tab (1) / Shift+Tab (-1): move the line in or out one level */
  onIndent?: (delta: 1 | -1) => void;
  onFocus?: () => void;
}

function Editable({
  text,
  multiline = false,
  placeholder,
  label,
  className,
  focusRequested,
  onFocusHandled,
  onChange,
  onEnter,
  onRemoveEmpty,
  onIndent,
  onFocus,
}: EditableProps) {
  const ref = useRef<HTMLDivElement>(null);

  // Uncontrolled: the DOM is filled once from the stored text and then owned
  // by the browser; every edit is read back into markup.
  useLayoutEffect(() => {
    if (ref.current) ref.current.innerHTML = markupToHtml(text, multiline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    if (focusRequested && ref.current) {
      placeCaretAtEnd(ref.current);
      onFocusHandled?.();
    }
  }, [focusRequested, onFocusHandled]);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    if (el.innerHTML === "<br>" || el.innerHTML === "<div><br></div>") el.innerHTML = "";
    onChange(htmlToMarkup(el, multiline));
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod && e.shiftKey && key === "x") {
      e.preventDefault();
      document.execCommand("strikeThrough");
      return;
    }
    if (mod && !e.shiftKey && (key === "b" || key === "u")) {
      e.preventDefault();
      document.execCommand(key === "b" ? "bold" : "underline");
      return;
    }
    if (multiline || e.nativeEvent.isComposing) return;
    if (e.key === "Tab" && onIndent && !mod && !e.altKey) {
      e.preventDefault();
      onIndent(e.shiftKey ? -1 : 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      onEnter?.();
    } else if (e.key === "Backspace" && (ref.current?.textContent ?? "") === "" && onRemoveEmpty) {
      e.preventDefault();
      onRemoveEmpty();
    }
  };

  const onPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    let pasted = e.clipboardData.getData("text/plain");
    if (!multiline) pasted = pasted.replace(/\r?\n/g, " ");
    document.execCommand("insertText", false, pasted);
  };

  return (
    <div
      ref={ref}
      className={className}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={label}
      aria-multiline={multiline || undefined}
      data-placeholder={placeholder}
      spellCheck={multiline}
      onInput={emit}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
    />
  );
}

/* ── The page ───────────────────────────────────────────────────────── */

interface SheetProps {
  dateKey: string;
  todayKey: string;
  page: PageModel;
  live: boolean;
  saveState?: "idle" | "saving" | "saved";
  focusId?: string | null;
  onFocusHandled?: () => void;
  onLineChange?: (sec: JournalSectionKey, id: string, text: string) => void;
  onLineEnter?: (sec: JournalSectionKey, id: string) => void;
  onLineRemove?: (sec: JournalSectionKey, id: string) => void;
  onLineIndent?: (sec: JournalSectionKey, id: string, delta: 1 | -1) => void;
  onLineFocus?: (sec: JournalSectionKey, id: string) => void;
  onAddLine?: (sec: JournalSectionKey) => void;
  onNotesChange?: (text: string) => void;
  onTurn?: (days: number) => void;
}

function JournalSheet({
  dateKey,
  todayKey,
  page,
  live,
  saveState = "idle",
  focusId,
  onFocusHandled,
  onLineChange,
  onLineEnter,
  onLineRemove,
  onLineIndent,
  onLineFocus,
  onAddLine,
  onNotesChange,
  onTurn,
}: SheetProps) {
  const date = dateFromKey(dateKey);
  const weekday = date.toLocaleDateString("en-GB", { weekday: "long" });
  const fullDate = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const stamp = pageStamp(dateKey, todayKey);
  const doy = dayOfYear(dateKey);

  return (
    <article
      className={`journal-sheet${live ? " journal-sheet--live" : ""}`}
      aria-label={live ? `Journal page for ${weekday} ${fullDate}` : undefined}
    >
      <header className="journal-sheet__head">
        <div className="journal-sheet__meta">
          Day {doy} · Week {isoWeek(dateKey)}
        </div>
        <div className="journal-sheet__date">
          {stamp && <span className="journal-sheet__stamp">{stamp}</span>}
          <span className="journal-sheet__dow">{weekday}</span>
          <span className="journal-sheet__dmy">{fullDate}</span>
        </div>
      </header>

      <div className="journal-sheet__lines">
        {JOURNAL_SECTIONS.map((section) => {
          const markers = lineMarkers(page[section.key].map((l) => l.level));
          return (
          <section key={section.key} className="journal-section" data-section={section.key}>
            <h3 className="journal-section__title">{section.title}</h3>
            <ul className="journal-section__list">
              {page[section.key].map((line, i) => (
                <li
                  key={line.id}
                  className={`journal-line journal-line--level-${line.level}`}
                  data-level={line.level}
                  style={{ "--journal-level": line.level } as React.CSSProperties}
                >
                  <span className="journal-line__dash" aria-hidden="true">
                    {line.level === 0 ? "–" : ""}
                  </span>
                  <div className="journal-line__body">
                    {line.level > 0 && (
                      <span className="journal-line__marker" aria-hidden="true">
                        {markers[i]}
                      </span>
                    )}
                    {live ? (
                      <Editable
                        text={line.text}
                        className="journal-line__text"
                        placeholder={i === 0 ? section.placeholder : ""}
                        label={`${section.title} line ${i + 1}${line.level > 0 ? `, point ${markers[i]}` : ""}`}
                        focusRequested={focusId === line.id}
                        onFocusHandled={onFocusHandled}
                        onFocus={() => onLineFocus?.(section.key, line.id)}
                        onChange={(t) => onLineChange?.(section.key, line.id, t)}
                        onEnter={() => onLineEnter?.(section.key, line.id)}
                        onIndent={(delta) => onLineIndent?.(section.key, line.id, delta)}
                        onRemoveEmpty={
                          line.level > 0
                            ? () => onLineIndent?.(section.key, line.id, -1)
                            : page[section.key].length > 1
                              ? () => onLineRemove?.(section.key, line.id)
                              : undefined
                        }
                      />
                    ) : (
                      <div
                        className="journal-line__text"
                        dangerouslySetInnerHTML={{ __html: markupToHtml(line.text) }}
                      />
                    )}
                  </div>
                  {live && !isBlankMarkup(line.text) && (
                    <button
                      type="button"
                      className="icon-btn journal-line__delete"
                      aria-label={`Delete ${section.title.toLowerCase()} line ${i + 1}`}
                      title="Delete line"
                      onClick={() => onLineRemove?.(section.key, line.id)}
                    >
                      <Icon name="x" size={14} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="journal-section__add"
              tabIndex={live ? 0 : -1}
              onClick={() => onAddLine?.(section.key)}
            >
              + {section.addLabel}
            </button>
          </section>
          );
        })}

        <section className="journal-section journal-notes" data-section="notes">
          <h3 className="journal-section__title">Notes</h3>
          {live ? (
            <Editable
              text={page.notes}
              multiline
              className="journal-notes__text"
              placeholder="Anything about today: how it went, what you noticed, what's next"
              label="Notes"
              onChange={(t) => onNotesChange?.(t)}
            />
          ) : (
            <div
              className="journal-notes__text"
              dangerouslySetInnerHTML={{ __html: markupToHtml(page.notes, true) }}
            />
          )}
        </section>
      </div>

      <footer className="journal-sheet__foot">
        <button
          type="button"
          className="journal-sheet__corner journal-sheet__corner--prev"
          aria-label="Previous day"
          title="Previous day"
          tabIndex={live ? 0 : -1}
          onClick={() => onTurn?.(-1)}
        />
        <span className="journal-sheet__page-number">— {doy} —</span>
        {live && (
          <span className="journal-sheet__status" aria-live="polite">
            {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : ""}
          </span>
        )}
        <button
          type="button"
          className="journal-sheet__corner journal-sheet__corner--next"
          aria-label="Next day"
          title="Next day"
          tabIndex={live ? 0 : -1}
          onClick={() => onTurn?.(1)}
        />
      </footer>
    </article>
  );
}

/* ── The month beside the page ──────────────────────────────────────── */

/**
 * Every page of a month: a bar per day, longer the more habits were kept. A
 * day written without habits has a dot. `refresh` changes when a page is saved.
 */
function JournalMonth({
  dateKey,
  todayKey,
  refresh,
  onPick,
}: {
  dateKey: string;
  todayKey: string;
  refresh: number;
  onPick: (key: string) => void;
}) {
  const [shown, setShown] = useState({ of: dateKey, month: dateKey.slice(0, 7) });
  // Turning to another day brings its month back into view
  if (shown.of !== dateKey) setShown({ of: dateKey, month: dateKey.slice(0, 7) });
  const { month } = shown;
  const [pages, setPages] = useState<JournalPage[]>([]);

  useEffect(() => {
    const { from, to } = monthBounds(`${month}-01`);
    let cancelled = false;
    journalApi.getRange(from, to).then(
      (all) => {
        if (!cancelled) setPages(all);
      },
      () => {
        if (!cancelled) setPages([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [month, refresh]);

  const most = Math.max(1, ...pages.map((p) => p.habits.length));
  return (
    <div className="journal-month">
      <MonthCalendar
        month={month}
        today={todayKey}
        label="Journal pages"
        onMonth={(next) => setShown({ of: dateKey, month: next })}
        onPick={onPick}
        day={(key) => {
          const page = pages.find((p) => p.date === key);
          const kept = page?.habits.length ?? 0;
          return {
            className: [
              key === dateKey && "month__day--picked",
              page && "month__day--written",
            ]
              .filter(Boolean)
              .join(" "),
            note: page
              ? kept > 0
                ? `${plural(kept, "habit")} kept`
                : "written"
              : undefined,
            mark:
              kept > 0 ? (
                <span className="month__bar" aria-hidden="true">
                  <span style={{ width: `${(kept / most) * 100}%` }} />
                </span>
              ) : (
                page && <span className="month__dot" aria-hidden="true" />
              ),
          };
        }}
      />
      <p className="block__note">
        The longer the bar, the more habits you kept that day.
      </p>
    </div>
  );
}

/* ── The panel ──────────────────────────────────────────────────────── */

interface JournalPanelProps {
  /** What tomorrow could start with */
  firstChoices: string[];
  /** Goes up when a tick or a count writes in the Journal: re-read the page */
  writes: number;
}

export default function JournalPanel({ firstChoices, writes }: JournalPanelProps) {
  const [todayKey, setTodayKey] = useState(() => journalDateKey(new Date()));
  const [dateKey, setDateKey] = useState(todayKey);
  const [page, setPage] = useState<PageModel | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [flip, setFlip] = useState<{ dir: 1 | -1; key: string; page: PageModel } | null>(null);
  const [turning, setTurning] = useState(false);
  // Counts saves, so the month re-reads its bars
  const [saves, setSaves] = useState(0);
  const [activeFormats, setActiveFormats] = useState<Record<FormatCommand, boolean>>({
    bold: false,
    underline: false,
    strikeThrough: false,
  });
  const [bubble, setBubble] = useState<{ x: number; y: number } | null>(null);

  const pageRef = useRef<PageModel | null>(null);
  const dateRef = useRef(dateKey);
  const cache = useRef(new Map<string, PageModel>());
  const pending = useRef<{ key: string; model: PageModel } | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());
  const flipTimer = useRef<number | undefined>(undefined);
  // The last save failed: what is on screen exists nowhere else
  const unsaved = useRef(false);

  /* ── Loading ── */

  const fetchModel = useCallback(async (key: string): Promise<PageModel> => {
    const cached = cache.current.get(key);
    if (cached) return cached;
    const model = toModel(await journalApi.get(key));
    if (!cache.current.has(key)) cache.current.set(key, model);
    return cache.current.get(key)!;
  }, []);

  const prefetch = useCallback(
    (key: string) => {
      for (const k of [shiftDay(key, -1), shiftDay(key, 1)]) fetchModel(k).catch(() => {});
    },
    [fetchModel],
  );

  useEffect(() => {
    const key = dateRef.current;
    fetchModel(key).then(
      (model) => {
        pageRef.current = model;
        setPage(model);
        prefetch(key);
      },
      (err: Error) => setLoadError(err.message),
    );
  }, [fetchModel, prefetch]);

  /* ── Saving ── */

  const flushSave = useCallback((keepalive = false) => {
    window.clearTimeout(saveTimer.current);
    const job = pending.current;
    if (!job) return;
    pending.current = null;
    const { key, model } = job;
    const body = toBody(model);
    const send = async () => {
      // Compared only now: the save before this one may have just landed
      const changes = pageChanges(body, model.seen.body);
      if (!changes) return;
      const saved = await journalApi.save(key, changes, { keepalive });
      model.seen.body = body;
      // Lines were added elsewhere: show them, unless there is newer typing,
      // whose own save brings them
      if (cache.current.get(key) !== model || samePage(pageBody(saved), body)) return;
      const next = adopt(model, saved);
      cache.current.set(key, next);
      if (pageRef.current !== model) return;
      pageRef.current = next;
      setPage(next);
    };
    saveChain.current = saveChain.current
      .catch(() => {})
      .then(send)
      .then(
        () => {
          unsaved.current = false;
          setSaveError(null);
          setSaves((n) => n + 1);
          if (!pending.current) setSaveState("saved");
        },
        (err: Error) => {
          unsaved.current = true;
          setSaveState("idle");
          setSaveError(err.message);
        },
      );
  }, []);

  const commit = useCallback(
    (next: PageModel) => {
      const key = dateRef.current;
      pageRef.current = next;
      cache.current.set(key, next);
      setPage(next);
      pending.current = { key, model: next };
      setSaveState("saving");
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => flushSave(), SAVE_DELAY_MS);
    },
    [flushSave],
  );

  useEffect(() => {
    const onUnload = () => flushSave(true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      flushSave(true);
      window.clearTimeout(flipTimer.current);
    };
  }, [flushSave]);

  // Re-read the page: overnight the server adds the day's summary to Achieved
  // Today, and a tick or a count adds a line while the page is open. A save
  // never writes over them (`pageChanges`); this shows them without one.
  // Anything not saved yet is left alone.
  const reRead = useCallback(async () => {
    if (pending.current || unsaved.current) return;
    const key = dateRef.current;
    const before = pageRef.current;
    if (!before) return;
    for (const k of [...cache.current.keys()]) if (k !== key) cache.current.delete(k);
    try {
      await saveChain.current;
      const model = toModel(await journalApi.get(key));
      // Edited, or turned to another day, while the page was on its way
      if (pageRef.current !== before || dateRef.current !== key || unsaved.current) return;
      if (JSON.stringify(toBody(model)) === JSON.stringify(toBody(before))) return;
      cache.current.set(key, model);
      pageRef.current = model;
      setPage(model);
    } catch {
      // Offline: keep the page as it is; the next return tries again
    }
  }, []);

  // Coming back to the window
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "hidden") void reRead();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [reRead]);

  // A tick or a count wrote in the Journal: let this page's typing be saved
  // first, then read what was added
  const seenWrites = useRef(writes);
  useEffect(() => {
    if (seenWrites.current === writes) return;
    seenWrites.current = writes;
    flushSave();
    void reRead();
  }, [writes, flushSave, reRead]);

  /* ── Line edits ── */

  const updateSection = (sec: JournalSectionKey, lines: Line[]) => {
    const cur = pageRef.current;
    if (cur) commit({ ...cur, [sec]: lines });
  };

  const onLineChange = (sec: JournalSectionKey, id: string, text: string) => {
    const cur = pageRef.current;
    if (!cur) return;
    updateSection(
      sec,
      cur[sec].map((l) => (l.id === id ? { ...l, text } : l)),
    );
  };

  const onLineEnter = (sec: JournalSectionKey, id: string) => {
    const cur = pageRef.current;
    if (!cur) return;
    const idx = cur[sec].findIndex((l) => l.id === id);
    // A new line sits at the same level as the one Enter was pressed on.
    const line = newLine("", cur[sec][idx]?.level ?? 0);
    const lines = [...cur[sec]];
    lines.splice(idx + 1, 0, line);
    updateSection(sec, lines);
    setFocusId(line.id);
  };

  const onLineRemove = (sec: JournalSectionKey, id: string) => {
    const cur = pageRef.current;
    if (!cur) return;
    const idx = cur[sec].findIndex((l) => l.id === id);
    let lines = cur[sec].filter((l) => l.id !== id);
    if (!lines.length) lines = [newLine()];
    updateSection(sec, lines);
    setFocusId(lines[Math.max(0, idx - 1)].id);
  };

  const onLineIndent = (sec: JournalSectionKey, id: string, delta: 1 | -1) => {
    const cur = pageRef.current;
    if (!cur) return;
    const idx = cur[sec].findIndex((l) => l.id === id);
    if (idx < 0) return;
    const level = shiftIndent(
      cur[sec].map((l) => l.level),
      idx,
      delta,
    );
    if (level === cur[sec][idx].level) return;
    updateSection(
      sec,
      cur[sec].map((l) => (l.id === id ? { ...l, level } : l)),
    );
  };

  // The line the caret was last in, for the toolbar's indent buttons.
  const lastLine = useRef<{ sec: JournalSectionKey; id: string } | null>(null);
  const onLineFocus = (sec: JournalSectionKey, id: string) => {
    lastLine.current = { sec, id };
  };

  const indentFromToolbar = (delta: 1 | -1) => {
    const editor = selectionEditor();
    const target = lastLine.current;
    if (!editor?.classList.contains("journal-line__text") || !target) return;
    onLineIndent(target.sec, target.id, delta);
  };

  const onAddLine = (sec: JournalSectionKey) => {
    const cur = pageRef.current;
    if (!cur) return;
    const last = cur[sec][cur[sec].length - 1];
    if (last && isBlankMarkup(last.text)) {
      setFocusId(last.id);
      return;
    }
    const line = newLine();
    updateSection(sec, [...cur[sec], line]);
    setFocusId(line.id);
  };

  const onNotesChange = (notes: string) => {
    const cur = pageRef.current;
    if (cur) commit({ ...cur, notes });
  };

  const clearFocus = useCallback(() => setFocusId(null), []);

  /* ── Turning pages ── */

  const finishFlip = useCallback((dir: 1 | -1, target: string, model: PageModel) => {
    window.clearTimeout(flipTimer.current);
    if (dir < 0 && dateRef.current !== target) {
      dateRef.current = target;
      pageRef.current = model;
      setDateKey(target);
      setPage(model);
    }
    setFlip(null);
    setTurning(false);
  }, []);

  const goTo = useCallback(
    async (target: string) => {
      const from = dateRef.current;
      if (target === from || turning || flip) return;
      setBubble(null);
      flushSave();
      setTurning(true);
      let model: PageModel;
      try {
        model = await fetchModel(target);
      } catch (err) {
        setTurning(false);
        setLoadError((err as Error).message);
        return;
      }
      setLoadError(null);
      setSaveState("idle");
      const outgoing = pageRef.current;
      const show = () => {
        dateRef.current = target;
        pageRef.current = model;
        setDateKey(target);
        setPage(model);
      };
      const dir: 1 | -1 = target > from ? 1 : -1;
      if (prefersReducedMotion() || !outgoing) {
        show();
        setTurning(false);
      } else if (dir > 0) {
        show();
        setFlip({ dir, key: from, page: outgoing });
      } else {
        setFlip({ dir, key: target, page: model });
      }
      // Safety net: never leave a leaf on screen if animationend is missed.
      window.clearTimeout(flipTimer.current);
      flipTimer.current = window.setTimeout(() => finishFlip(dir, target, model), FLIP_MS + 300);
      prefetch(target);
    },
    [turning, flip, fetchModel, flushSave, prefetch, finishFlip],
  );

  const turn = useCallback((days: number) => goTo(shiftDay(dateRef.current, days)), [goTo]);

  const goToday = () => {
    const now = journalDateKey(new Date());
    setTodayKey(now);
    goTo(now);
  };

  // ← / → turn the page when not typing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as Element | null;
      if (t?.closest?.("[contenteditable='true'], input, textarea, select")) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") turn(-1);
      if (e.key === "ArrowRight") turn(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn]);

  // Swipe on touch screens
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dy) < 50) turn(dx < 0 ? 1 : -1);
  };

  /* ── Formatting ── */

  useEffect(() => {
    const onSelection = () => {
      const editor = selectionEditor();
      const state = { bold: false, underline: false, strikeThrough: false };
      if (editor) {
        for (const f of FORMATS) {
          try {
            state[f.cmd] = document.queryCommandState(f.cmd);
          } catch {
            /* unsupported */
          }
        }
      }
      setActiveFormats(state);
      const sel = window.getSelection();
      if (!editor || !sel || sel.isCollapsed || !sel.rangeCount) {
        setBubble(null);
        return;
      }
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect.width) {
        setBubble(null);
        return;
      }
      const x = Math.min(window.innerWidth - 70, Math.max(70, rect.left + rect.width / 2));
      setBubble({ x, y: rect.top });
    };
    const hide = () => setBubble(null);
    document.addEventListener("selectionchange", onSelection);
    window.addEventListener("scroll", hide, true);
    return () => {
      document.removeEventListener("selectionchange", onSelection);
      window.removeEventListener("scroll", hide, true);
    };
  }, []);

  const applyFormat = (cmd: FormatCommand) => {
    if (!selectionEditor()) return;
    document.execCommand(cmd);
  };

  const formatButtons = (variant: "toolbar" | "bubble") =>
    FORMATS.map((f) => (
      <button
        key={f.cmd}
        type="button"
        className={`journal-format journal-format--${f.cmd}${variant === "bubble" ? " journal-format--bubble" : ""}`}
        aria-label={f.label}
        aria-pressed={activeFormats[f.cmd]}
        title={`${f.label} (${f.shortcut})`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => applyFormat(f.cmd)}
      >
        {f.letter}
      </button>
    ));

  /* ── Render ── */

  return (
    <div className="journal-panel">
      <div className="journal-panel__toolbar page-actions">
        <div className="journal-panel__group" role="group" aria-label="Text style">
          {formatButtons("toolbar")}
        </div>
        <div className="journal-panel__group" role="group" aria-label="Nesting">
          <button
            type="button"
            className="icon-btn journal-panel__outdent"
            aria-label="Move line out"
            title="Move line out (⇧Tab)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => indentFromToolbar(-1)}
          >
            <Icon name="outdent" />
          </button>
          <button
            type="button"
            className="icon-btn journal-panel__indent"
            aria-label="Move line in"
            title="Move line in (Tab)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => indentFromToolbar(1)}
          >
            <Icon name="indent" />
          </button>
        </div>
        <div className="journal-panel__group" role="group" aria-label="Pages">
          <button
            type="button"
            className="icon-btn journal-panel__prev"
            aria-label="Previous day"
            title="Previous day"
            disabled={turning}
            onClick={() => turn(-1)}
          >
            <Icon name="chevron-left" />
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm journal-panel__today"
            disabled={turning || dateKey === todayKey}
            onClick={goToday}
          >
            Today
          </button>
          <button
            type="button"
            className="icon-btn journal-panel__next"
            aria-label="Next day"
            title="Next day"
            disabled={turning}
            onClick={() => turn(1)}
          >
            <Icon name="chevron-right" />
          </button>
        </div>
      </div>

      {loadError && (
        <div className="alert alert--danger journal-panel__error" role="alert">
          <Icon name="alert" />
          <span>Couldn't load this page: {loadError}</span>
        </div>
      )}
      {saveError && (
        <div className="alert alert--danger journal-panel__error" role="alert">
          <Icon name="alert" />
          <span>Couldn't save: {saveError}. Your writing is still on the page; it saves again on your next edit.</span>
        </div>
      )}

      {!page && !loadError && <p className="empty-message">Opening your journal…</p>}

      <div className="journal-panel__columns">
      {page && (
        <div className="journal-book-wrap">
          <div className="journal-book" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
            <JournalSheet
              key={dateKey}
              dateKey={dateKey}
              todayKey={todayKey}
              page={page}
              live
              saveState={saveState}
              focusId={focusId}
              onFocusHandled={clearFocus}
              onLineChange={onLineChange}
              onLineEnter={onLineEnter}
              onLineRemove={onLineRemove}
              onLineIndent={onLineIndent}
              onLineFocus={onLineFocus}
              onAddLine={onAddLine}
              onNotesChange={onNotesChange}
              onTurn={turn}
            />
            {flip && (
              <div
                className={`journal-leaf journal-leaf--${flip.dir > 0 ? "forward" : "backward"}`}
                aria-hidden="true"
                onAnimationEnd={(e) => {
                  if (e.target === e.currentTarget) finishFlip(flip.dir, flip.dir > 0 ? dateKey : flip.key, flip.page);
                }}
              >
                <div className="journal-leaf__face journal-leaf__face--front">
                  <JournalSheet dateKey={flip.key} todayKey={todayKey} page={flip.page} live={false} />
                </div>
                <div className="journal-leaf__face journal-leaf__face--back" />
              </div>
            )}
          </div>
        </div>
      )}

        <div className="journal-panel__side">
          <JournalMonth
            dateKey={dateKey}
            todayKey={todayKey}
            refresh={saves}
            onPick={goTo}
          />
          <JournalEvening
            key={dateKey}
            dateKey={dateKey}
            isToday={dateKey === todayKey}
            choices={firstChoices}
          />
        </div>
      </div>

      {bubble && (
        <div
          className="journal-bubble"
          role="toolbar"
          aria-label="Format selection"
          style={{ left: bubble.x, top: bubble.y }}
        >
          {formatButtons("bubble")}
        </div>
      )}
    </div>
  );
}
