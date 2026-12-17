import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { JournalPage, JournalUnsortedTask } from "../../types";
import * as journalApi from "../../api/journal";
import { Icon } from "../Icon";
import {
  JOURNAL_SECTIONS,
  type JournalSectionKey,
  journalDateKey,
  dateFromKey,
  shiftDay,
  dayOfYear,
  isoWeek,
  monthBounds,
  pageStamp,
  pageBody,
  splitIndent,
  joinIndent,
  lineMarkers,
  shiftIndent,
} from "../../utils/journal";
import { htmlToMarkup, isBlankMarkup, markupToHtml } from "../../utils/journalMarkup";
import "./JournalPanel.css";

/* ═══════════════════════════════════════════════════════════════════════
   Journal: one ruled paper page per local day — Habits, Short tasks and
   Long tasks as "–" pointer lines (nested lines numbered "1." then "a.",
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
  shortTasks: Line[];
  longTasks: Line[];
  notes: string;
  /** Done tasks waiting to be filed as short or long (server-owned) */
  unsorted: JournalUnsortedTask[];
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
    shortTasks: lines(page.shortTasks),
    longTasks: lines(page.longTasks),
    notes: page.notes,
    unsorted: page.unsorted ?? [],
  };
}

function toBody(model: PageModel) {
  return pageBody({
    habits: model.habits.map((l) => joinIndent(l.level, l.text)),
    shortTasks: model.shortTasks.map((l) => joinIndent(l.level, l.text)),
    longTasks: model.longTasks.map((l) => joinIndent(l.level, l.text)),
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
  onSort?: (taskId: string, to: journalApi.JournalSortTarget) => void;
  sorting?: string | null;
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
  onSort,
  sorting,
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
        {page.unsorted.length > 0 && (
          <section className="journal-tray" aria-label="Done tasks to file">
            <h3 className="journal-tray__title">
              Done {stamp === "Today" ? "today" : "this day"} — short or long?
            </h3>
            <ul className="journal-tray__list">
              {page.unsorted.map((t) => {
                const plain = t.text.replace(/\\(.)/g, "$1");
                return (
                  <li key={t.taskId} className="journal-tray__item">
                    <span className="journal-line__dash journal-tray__check" aria-hidden="true">
                      ✓
                    </span>
                    <span
                      className="journal-tray__text"
                      dangerouslySetInnerHTML={{ __html: markupToHtml(t.text) }}
                    />
                    <span className="journal-tray__actions">
                      <button
                        type="button"
                        className="journal-tray__btn"
                        tabIndex={live ? 0 : -1}
                        disabled={sorting === t.taskId}
                        aria-label={`File "${plain}" as a short task`}
                        onClick={() => onSort?.(t.taskId, "shortTasks")}
                      >
                        Short
                      </button>
                      <button
                        type="button"
                        className="journal-tray__btn"
                        tabIndex={live ? 0 : -1}
                        disabled={sorting === t.taskId}
                        aria-label={`File "${plain}" as a long task`}
                        onClick={() => onSort?.(t.taskId, "longTasks")}
                      >
                        Long
                      </button>
                      <button
                        type="button"
                        className="icon-btn journal-tray__skip"
                        tabIndex={live ? 0 : -1}
                        disabled={sorting === t.taskId}
                        aria-label={`Leave "${plain}" out of the journal`}
                        title="Leave it out"
                        onClick={() => onSort?.(t.taskId, "skip")}
                      >
                        <Icon name="x" size={14} />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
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

/* ── Calendar popover ───────────────────────────────────────────────── */

function JournalCalendar({
  dateKey,
  todayKey,
  onPick,
  onClose,
}: {
  dateKey: string;
  todayKey: string;
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const [month, setMonth] = useState(() => monthBounds(dateKey).from);
  const [written, setWritten] = useState<Set<string>>(new Set());
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const { from, to } = monthBounds(month);
    let cancelled = false;
    journalApi.getRange(from, to).then(
      (pages) => {
        if (!cancelled) setWritten(new Set(pages.map((p) => p.date)));
      },
      () => {
        if (!cancelled) setWritten(new Set());
      },
    );
    return () => {
      cancelled = true;
    };
  }, [month]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Element;
      if (!ref.current?.contains(target) && !target.closest?.(".journal-panel__calendar-btn")) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const first = dateFromKey(month);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const shiftMonth = (n: number) =>
    setMonth(journalDateKey(new Date(first.getFullYear(), first.getMonth() + n, 1)));

  return (
    <div className="journal-calendar" ref={ref} role="dialog" aria-label="Pick a journal page">
      <div className="journal-calendar__head">
        <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
          <Icon name="chevron-left" />
        </button>
        <span className="journal-calendar__month">
          {first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
        </span>
        <button type="button" className="icon-btn" aria-label="Next month" onClick={() => shiftMonth(1)}>
          <Icon name="chevron-right" />
        </button>
      </div>
      <div className="journal-calendar__grid" role="grid">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className="journal-calendar__dow" aria-hidden="true">
            {d}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={`pad${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const key = journalDateKey(new Date(first.getFullYear(), first.getMonth(), i + 1));
          const cls = [
            "journal-calendar__day",
            written.has(key) ? "journal-calendar__day--written" : "",
            key === dateKey ? "journal-calendar__day--current" : "",
            key === todayKey ? "journal-calendar__day--today" : "",
          ]
            .filter(Boolean)
            .join(" ");
          const label = dateFromKey(key).toLocaleDateString("en-GB", {
            weekday: "long",
            day: "numeric",
            month: "long",
          });
          return (
            <button
              key={key}
              type="button"
              className={cls}
              aria-label={`${label}${written.has(key) ? ", written" : ""}`}
              aria-current={key === dateKey ? "date" : undefined}
              onClick={() => onPick(key)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ── The panel ──────────────────────────────────────────────────────── */

export default function JournalPanel() {
  const [todayKey, setTodayKey] = useState(() => journalDateKey(new Date()));
  const [dateKey, setDateKey] = useState(todayKey);
  const [page, setPage] = useState<PageModel | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sortError, setSortError] = useState<string | null>(null);
  const [sorting, setSorting] = useState<string | null>(null);
  // Bumped when the page is replaced from the server, so the uncontrolled
  // line editors remount with the new text.
  const [revision, setRevision] = useState(0);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [focusId, setFocusId] = useState<string | null>(null);
  const [flip, setFlip] = useState<{ dir: 1 | -1; key: string; page: PageModel } | null>(null);
  const [turning, setTurning] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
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
    const body = toBody(job.model);
    saveChain.current = saveChain.current
      .catch(() => {})
      .then(() => journalApi.save(job.key, body, { keepalive }))
      .then(
        () => {
          setSaveError(null);
          if (!pending.current) setSaveState("saved");
        },
        (err: Error) => {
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

  /* ── Filing done tasks from the tray ── */

  const onSort = async (taskId: string, to: journalApi.JournalSortTarget) => {
    const key = dateRef.current;
    setSorting(taskId);
    setSortError(null);
    // Let pending writing reach the server first, so the page that comes
    // back (and replaces the local copy) already has it.
    flushSave();
    try {
      await saveChain.current;
      const model = toModel(await journalApi.sort(key, taskId, to));
      if (dateRef.current === key) {
        pageRef.current = model;
        cache.current.set(key, model);
        setPage(model);
        setRevision((r) => r + 1);
      } else {
        cache.current.delete(key);
      }
    } catch (err) {
      setSortError((err as Error).message);
    } finally {
      setSorting(null);
    }
  };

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
      setCalendarOpen(false);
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
          <button
            type="button"
            className="icon-btn journal-panel__calendar-btn"
            aria-label="Pick a page"
            title="Pick a page"
            aria-expanded={calendarOpen}
            onClick={() => setCalendarOpen((o) => !o)}
          >
            <Icon name="calendar" />
          </button>
        </div>
        {calendarOpen && (
          <JournalCalendar
            dateKey={dateKey}
            todayKey={todayKey}
            onPick={goTo}
            onClose={() => setCalendarOpen(false)}
          />
        )}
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

      {sortError && (
        <div className="alert alert--danger journal-panel__error" role="alert">
          <Icon name="alert" />
          <span>Couldn't file that task: {sortError}</span>
        </div>
      )}

      {!page && !loadError && <p className="empty-message">Opening your journal…</p>}

      {page && (
        <div className="journal-book-wrap">
          <div className="journal-book" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
            <JournalSheet
              key={`${dateKey}#${revision}`}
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
              onSort={onSort}
              sorting={sorting}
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
