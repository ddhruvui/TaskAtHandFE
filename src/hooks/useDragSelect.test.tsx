import { useState } from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { useDragSelect } from "./useDragSelect";

function List({ initial = [] as number[] }) {
  const [selected, setSelected] = useState(new Set(initial));
  const { itemProps } = useDragSelect({ selected, onChange: setSelected });
  return (
    <ul>
      {["a", "b", "c", "d"].map((name, i) => (
        <li key={name} data-testid={`row-${name}`} {...itemProps(i)}>
          <button data-reorder-handle={name} aria-label={`grip ${name}`} />
          <button
            role="checkbox"
            aria-checked={selected.has(i)}
            aria-label={name}
          />
        </li>
      ))}
    </ul>
  );
}

const checked = () =>
  screen
    .getAllByRole("checkbox")
    .filter((c) => c.getAttribute("aria-checked") === "true")
    .map((c) => c.getAttribute("aria-label"));

/** jsdom has no layout: point elementFromPoint at the row we "hover". */
function hover(name: string) {
  const row = screen.getByTestId(`row-${name}`);
  document.elementFromPoint = vi.fn(() => row);
  fireEvent.pointerMove(window, { clientX: 1, clientY: 1 });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("useDragSelect", () => {
  it("toggles one row on click (keyboard / touch path)", () => {
    render(<List />);
    fireEvent.click(screen.getByRole("checkbox", { name: "b" }));
    expect(checked()).toEqual(["b"]);
    fireEvent.click(screen.getByRole("checkbox", { name: "b" }));
    expect(checked()).toEqual([]);
  });

  it("paints every row the mouse passes over while pressed", () => {
    vi.useFakeTimers();
    render(<List />);
    const a = screen.getByTestId("row-a");
    fireEvent.pointerDown(a, { button: 0, pointerType: "mouse" });
    expect(checked()).toEqual(["a"]);
    hover("c");
    expect(checked()).toEqual(["a", "b", "c"]);
    // Back up un-paints the rows it leaves
    hover("b");
    expect(checked()).toEqual(["a", "b"]);
    fireEvent.pointerUp(window);
    // The click after the press doesn't undo it
    fireEvent.click(a);
    expect(checked()).toEqual(["a", "b"]);
    vi.runAllTimers();
    // Moving after release paints nothing
    hover("d");
    expect(checked()).toEqual(["a", "b"]);
  });

  it("unticks when the press starts on a ticked row", () => {
    render(<List initial={[0, 1, 2, 3]} />);
    fireEvent.pointerDown(screen.getByTestId("row-b"), {
      button: 0,
      pointerType: "mouse",
    });
    hover("d");
    fireEvent.pointerUp(window);
    expect(checked()).toEqual(["a"]);
  });

  it("leaves the grip to reorder and touch to scroll", () => {
    render(<List />);
    fireEvent.pointerDown(screen.getByLabelText("grip a"), {
      button: 0,
      pointerType: "mouse",
    });
    fireEvent.click(screen.getByLabelText("grip a"));
    expect(checked()).toEqual([]);
    fireEvent.pointerDown(screen.getByTestId("row-c"), {
      button: 0,
      pointerType: "touch",
    });
    expect(checked()).toEqual([]);
  });
});
