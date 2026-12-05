import { describe, expect, test } from "vitest";
import {
  parseMarkup,
  serializeRuns,
  plainText,
  isBlankMarkup,
  markupToHtml,
  htmlToMarkup,
} from "./journalMarkup";

const el = (html: string) => {
  const d = document.createElement("div");
  d.innerHTML = html;
  return d;
};

describe("parseMarkup", () => {
  test("plain text is one unstyled run", () => {
    expect(parseMarkup("Dhun - 100ct")).toEqual([{ text: "Dhun - 100ct", b: false, u: false, s: false }]);
  });

  test("reads bold, underline and strike markers", () => {
    expect(parseMarkup("**a**__b__~~c~~")).toEqual([
      { text: "a", b: true, u: false, s: false },
      { text: "b", b: false, u: true, s: false },
      { text: "c", b: false, u: false, s: true },
    ]);
  });

  test("markers toggle, so styles can overlap in any order", () => {
    expect(parseMarkup("**a__b**c__")).toEqual([
      { text: "a", b: true, u: false, s: false },
      { text: "b", b: true, u: true, s: false },
      { text: "c", b: false, u: true, s: false },
    ]);
  });

  test("an unclosed marker runs to the end", () => {
    expect(parseMarkup("x **y")).toEqual([
      { text: "x ", b: false, u: false, s: false },
      { text: "y", b: true, u: false, s: false },
    ]);
  });

  test("backslash escapes a marker character and itself", () => {
    expect(plainText("\\*\\*not bold\\*\\* a\\\\b")).toBe("**not bold** a\\b");
  });

  test("single marker characters are literal", () => {
    expect(plainText("snake_case 2*3 ~5")).toBe("snake_case 2*3 ~5");
  });
});

describe("serializeRuns", () => {
  test.each([
    "Dhun - 100ct",
    "**Dhun** - 100ct",
    "__u__ and ~~s~~",
    "**b__bu__**",
    "a\\*\\*b",
    "back\\\\slash",
    "snake_case",
  ])("round-trips %s", (markup) => {
    expect(serializeRuns(parseMarkup(markup))).toBe(markup);
  });

  test("escapes marker characters that would be misread", () => {
    const runs = [
      { text: "a*", b: false, u: false, s: false },
      { text: "b", b: true, u: false, s: false },
    ];
    const out = serializeRuns(runs);
    expect(out).toBe("a\\***b**");
    expect(parseMarkup(out)).toEqual(runs);
  });

  test("closes open styles at the end", () => {
    expect(serializeRuns([{ text: "x", b: true, u: true, s: false }])).toBe("**__x__**");
  });
});

describe("isBlankMarkup", () => {
  test("whitespace and bare markers are blank", () => {
    expect(isBlankMarkup("")).toBe(true);
    expect(isBlankMarkup("  **  ** ")).toBe(true);
    expect(isBlankMarkup("**a**")).toBe(false);
  });
});

describe("markupToHtml", () => {
  test("escapes HTML so stored text cannot inject markup", () => {
    expect(markupToHtml('<img src=x onerror="1">')).toBe("&lt;img src=x onerror=&quot;1&quot;&gt;");
  });

  test("wraps styled runs in b/u/s", () => {
    expect(markupToHtml("**__~~x~~__**")).toBe("<b><u><s>x</s></u></b>");
  });

  test("multiline renders one block per line, <br> for empty ones", () => {
    expect(markupToHtml("a\n\n**b**", true)).toBe("<div>a</div><div><br></div><div><b>b</b></div>");
  });
});

describe("htmlToMarkup", () => {
  test("reads the tags browsers produce for B/U/S", () => {
    expect(htmlToMarkup(el("<b>a</b> <u>b</u> <strike>c</strike> <strong>d</strong> <del>e</del>"))).toBe(
      "**a** __b__ ~~c~~ **d** ~~e~~",
    );
  });

  test("reads styled spans, including un-bolding inside bold", () => {
    expect(
      htmlToMarkup(el('<b>x<span style="font-weight: normal">y</span></b><span style="text-decoration-line: underline line-through">z</span>')),
    ).toBe("**x**y__~~z~~__");
  });

  test("keeps only the text of other elements", () => {
    expect(htmlToMarkup(el('<a href="#">link</a> <i>it</i>'))).toBe("link it");
  });

  test("single-line mode turns breaks into spaces", () => {
    expect(htmlToMarkup(el("a<br>b"))).toBe("a b");
  });

  test.each([
    ["a<div>b</div>", "a\nb"],
    ["<div>a</div><div><br></div><div>b</div>", "a\n\nb"],
    ["a<div><br></div>", "a\n"],
    ["a<br>b", "a\nb"],
    ["a<br>", "a"],
    ["a<br><br>", "a\n"],
    ["<div><div>x</div></div>", "x"],
  ])("multiline reads %s", (html, expected) => {
    expect(htmlToMarkup(el(html), true)).toBe(expected);
  });

  test("round-trips through multiline HTML", () => {
    const markup = "**Quiet** day\n\n~~Gym~~ tomorrow";
    expect(htmlToMarkup(el(markupToHtml(markup, true)), true)).toBe(markup);
  });

  test("turns non-breaking spaces into spaces", () => {
    expect(htmlToMarkup(el("a&nbsp;b"))).toBe("a b");
  });
});
