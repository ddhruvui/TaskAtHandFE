import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AddTaskModal from "./AddTaskModal";
import { apiFetch } from "../../api/client";

vi.mock("../../api/client", () => ({ apiFetch: vi.fn() }));
const apiFetchMock = vi.mocked(apiFetch);

const describeBox = () => screen.getByLabelText("Tell AI what you want to get done");
const suggestButton = () => screen.getByRole("button", { name: "Suggest name and notes" });
const nameField = () => screen.getByPlaceholderText("Task name…");
const notesField = () => screen.getByRole("textbox", { name: "Notes (optional)…" });

function renderModal(props: Partial<Parameters<typeof AddTaskModal>[0]> = {}) {
  const onConfirm = vi.fn();
  render(
    <AddTaskModal headerName="Home" onConfirm={onConfirm} onCancel={vi.fn()} {...props} />,
  );
  return onConfirm;
}

describe("AddTaskModal AI box", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("fills the name and notes, and adds them like typed ones", async () => {
    apiFetchMock.mockResolvedValue({ name: "Call the plumber", notes: "About the tap\nAsk the price" });
    const onConfirm = renderModal();
    expect(suggestButton()).toBeDisabled();

    fireEvent.change(describeBox(), { target: { value: " call plumber re tap " } });
    fireEvent.click(suggestButton());

    await waitFor(() => expect(nameField()).toHaveValue("Call the plumber"));
    expect(notesField()).toHaveTextContent("About the tap");
    const [path, options] = apiFetchMock.mock.calls[0];
    expect(path).toBe("/tasks/suggest");
    expect(JSON.parse(options!.body as string)).toEqual({
      text: "call plumber re tap",
      headerName: "Home",
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });

    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));
    expect(onConfirm).toHaveBeenCalledWith({
      name: "Call the plumber",
      notes: "About the tap\nAsk the price",
      ecd: null,
    });
  });

  it("Undo brings back what was typed, even while the model was thinking", async () => {
    let answer: (v: unknown) => void = () => {};
    apiFetchMock.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderModal({ initial: { name: "Old name", notes: "Old notes", ecd: null } });

    fireEvent.change(describeBox(), { target: { value: "call plumber" } });
    fireEvent.click(suggestButton());
    fireEvent.change(nameField(), { target: { value: "Typed meanwhile" } });
    answer({ name: "Call the plumber", notes: "" });

    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    expect(nameField()).toHaveValue("Typed meanwhile");
    expect(notesField()).toHaveTextContent("Old notes");
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("stops offering Undo once a filled field is edited", async () => {
    apiFetchMock.mockResolvedValue({ name: "Call the plumber", notes: "" });
    renderModal();
    fireEvent.change(describeBox(), { target: { value: "call plumber" } });
    fireEvent.click(suggestButton());
    await screen.findByRole("button", { name: "Undo" });
    fireEvent.change(nameField(), { target: { value: "Call the plumber today" } });
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("shows a failure in the box and leaves the form alone", async () => {
    apiFetchMock.mockRejectedValue(new Error("The AI model is busy right now."));
    renderModal();
    fireEvent.change(nameField(), { target: { value: "My task" } });
    fireEvent.change(describeBox(), { target: { value: "call plumber" } });
    fireEvent.click(suggestButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("The AI model is busy right now.");
    expect(nameField()).toHaveValue("My task");
    expect(suggestButton()).toBeEnabled();
  });
});
