import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProjectTaskModal from "./ProjectTaskModal";
import { apiFetch } from "../../api/client";

vi.mock("../../api/client", () => ({ apiFetch: vi.fn() }));
const apiFetchMock = vi.mocked(apiFetch);

const TASK = { name: "Old name", notes: "Old notes", date: null };
const describeBox = () => screen.queryByLabelText("Tell AI what you want to get done");

function renderModal(props: Partial<Parameters<typeof ProjectTaskModal>[0]> = {}) {
  const onConfirm = vi.fn();
  render(
    <ProjectTaskModal projectName="Garden" onConfirm={onConfirm} onCancel={vi.fn()} {...props} />,
  );
  return onConfirm;
}

// How the box itself behaves is covered in AddTaskModal.test.tsx
describe("ProjectTaskModal AI box", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("fills a new project task, naming the project as its list", async () => {
    apiFetchMock.mockResolvedValue({ name: "Plant the bulbs", notes: "40 tulips\nBack bed" });
    const onConfirm = renderModal();
    fireEvent.change(describeBox()!, { target: { value: "bulbs, 40 tulips, back bed" } });
    fireEvent.click(screen.getByRole("button", { name: "Suggest name and notes" }));

    await waitFor(() =>
      expect(screen.getByPlaceholderText("Task name…")).toHaveValue("Plant the bulbs"),
    );
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveTextContent("40 tulips");
    const [path, options] = apiFetchMock.mock.calls[0];
    expect(path).toBe("/tasks/suggest");
    expect(JSON.parse(options!.body as string).headerName).toBe("Garden");

    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));
    expect(onConfirm).toHaveBeenCalledWith({
      name: "Plant the bulbs",
      notes: "40 tulips\nBack bed",
      date: null,
    });
  });

  it("is offered on a copy", () => {
    renderModal({ initial: TASK });
    expect(describeBox()).toBeInTheDocument();
  });

  it("is not offered when editing a task", () => {
    renderModal({ task: TASK });
    expect(describeBox()).toBeNull();
  });
});
