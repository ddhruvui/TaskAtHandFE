import { Fragment, type ReactNode } from "react";
import { parseMarkup } from "../../utils/journalMarkup";

/**
 * Read-only rendering of marked-up text (`**bold**`, `__underline__`,
 * `~~strike~~` — see `utils/journalMarkup.ts`) as React elements, so stored
 * text never reaches the DOM as HTML. Used for task notes on the todo card
 * and on Projects rows.
 */
export default function FormattedText({ markup }: { markup: string }) {
  return (
    <>
      {parseMarkup(markup).map((r, i) => {
        let node: ReactNode = r.text;
        if (r.s) node = <s>{node}</s>;
        if (r.u) node = <u>{node}</u>;
        if (r.b) node = <b>{node}</b>;
        return <Fragment key={i}>{node}</Fragment>;
      })}
    </>
  );
}
