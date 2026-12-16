import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { htmlToMarkup, markupToHtml } from "../../utils/journalMarkup";
import "./RichNotesField.css";

/**
 * Task notes editor: a multi-line contenteditable with a Bold / Underline
 * toolbar (and ⌘B / ⌘U). Selected text is marked or unmarked in place; with
 * nothing selected the next characters typed take the style.
 *
 * The value is stored as the same inline markup the Journal uses
 * (`**bold**`, `__underline__` — see `utils/journalMarkup.ts`), so the
 * backend never sees HTML and Shleeji reads/writes the same text. The editor
 * is uncontrolled: `value` fills it once on mount and every edit is read back
 * into markup through `onChange`.
 */

type FormatCommand = "bold" | "underline";

const FORMATS: { cmd: FormatCommand; label: string; letter: string; shortcut: string }[] = [
  { cmd: "bold", label: "Bold", letter: "B", shortcut: "⌘B" },
  { cmd: "underline", label: "Underline", letter: "U", shortcut: "⌘U" },
];

interface RichNotesFieldProps {
  value: string;
  onChange: (markup: string) => void;
  /** Visible label above the editor; without one, `placeholder` names it. */
  label?: string;
  placeholder?: string;
  /** Extra classes for the wrapper (BEM hooks of the host dialog). */
  className?: string;
  /** Extra classes for the editable box (e.g. the old textarea hook). */
  editorClassName?: string;
  autoFocus?: boolean;
  /** Keys other than the formatting shortcuts (e.g. ⌘Enter to save). */
  onKeyDown?: (e: ReactKeyboardEvent<HTMLDivElement>) => void;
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

export default function RichNotesField({
  value,
  onChange,
  label,
  placeholder,
  className,
  editorClassName,
  autoFocus = false,
  onKeyDown,
}: RichNotesFieldProps) {
  const ref = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const [active, setActive] = useState<Record<FormatCommand, boolean>>({
    bold: false,
    underline: false,
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.innerHTML = markupToHtml(value, true);
    if (autoFocus) placeCaretAtEnd(el);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectionInside = () => {
    const sel = window.getSelection();
    const el = ref.current;
    return !!(el && sel && sel.rangeCount && el.contains(sel.anchorNode));
  };

  // Light up B / U while the caret or selection sits in styled text.
  useEffect(() => {
    const onSelection = () => {
      const next = { bold: false, underline: false };
      if (selectionInside()) {
        for (const f of FORMATS) {
          try {
            next[f.cmd] = document.queryCommandState(f.cmd);
          } catch {
            /* unsupported */
          }
        }
      }
      setActive((cur) =>
        cur.bold === next.bold && cur.underline === next.underline ? cur : next,
      );
    };
    document.addEventListener("selectionchange", onSelection);
    return () => document.removeEventListener("selectionchange", onSelection);
  }, []);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    if (el.innerHTML === "<br>" || el.innerHTML === "<div><br></div>") el.innerHTML = "";
    onChange(htmlToMarkup(el, true));
  };

  const apply = (cmd: FormatCommand) => {
    const el = ref.current;
    if (!el) return;
    if (!selectionInside()) placeCaretAtEnd(el);
    document.execCommand(cmd);
    setActive((cur) => ({ ...cur, [cmd]: document.queryCommandState(cmd) }));
    // Toggling with a selection changes the DOM; with a bare caret it only
    // arms the style for the next keystroke, and the read-back is a no-op.
    emit();
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const mod = e.metaKey || e.ctrlKey;
    const key = e.key.toLowerCase();
    if (mod && !e.shiftKey && !e.altKey && (key === "b" || key === "u")) {
      e.preventDefault();
      apply(key === "b" ? "bold" : "underline");
      return;
    }
    // Italic isn't a stored style — don't show what wouldn't be saved.
    if (mod && !e.shiftKey && key === "i") {
      e.preventDefault();
      return;
    }
    onKeyDown?.(e);
  };

  const handlePaste = (e: ReactClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
  };

  return (
    <div className={["field", "rich-notes", className].filter(Boolean).join(" ")}>
      <div className="rich-notes__header">
        {label && (
          <span id={labelId} className="field__label rich-notes__label">
            {label}
          </span>
        )}
        <div className="rich-notes__toolbar" role="toolbar" aria-label="Notes formatting">
          {FORMATS.map((f) => (
            <button
              key={f.cmd}
              type="button"
              className={`rich-notes__format rich-notes__format--${f.cmd}`}
              aria-label={f.label}
              aria-pressed={active[f.cmd]}
              title={`${f.label} (${f.shortcut})`}
              // Keep the selection in the editor while clicking.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => apply(f.cmd)}
            >
              {f.letter}
            </button>
          ))}
        </div>
      </div>
      <div
        ref={ref}
        className={["textarea", "rich-notes__editor", editorClassName].filter(Boolean).join(" ")}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : placeholder}
        aria-placeholder={placeholder}
        // A real `placeholder` attribute (not typed for <div>) drives the
        // :empty hint in CSS and lets tests find the field like a textarea.
        {...{ placeholder }}
        onInput={emit}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
      />
    </div>
  );
}
