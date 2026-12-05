import { beforeEach, describe, expect, it, vi } from "vitest";
import * as tasksApi from "./tasks";
import { apiFetch } from "./client";

vi.mock("./client", () => ({
  apiFetch: vi.fn(),
}));

const apiFetchMock = vi.mocked(apiFetch);

describe("tasksApi", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("getAll calls GET /tasks?headerId=:id", async () => {
    apiFetchMock.mockResolvedValue([]);

    await tasksApi.getAll("h1");

    expect(apiFetchMock).toHaveBeenCalledWith("/tasks?headerId=h1");
  });

  it("create calls POST /tasks with body", async () => {
    apiFetchMock.mockResolvedValue({
      _id: "t1",
      name: "T1",
      headerId: "h1",
      priority: 0,
      done: false,
      notes: "",
      ecd: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    await tasksApi.create({ name: "T1", headerId: "h1" });

    expect(apiFetchMock).toHaveBeenCalledWith("/tasks", {
      method: "POST",
      body: JSON.stringify({ name: "T1", headerId: "h1" }),
    });
  });

  it("update calls PUT /tasks/:id with partial body", async () => {
    apiFetchMock.mockResolvedValue({
      _id: "t1",
      name: "Updated",
      headerId: "h1",
      priority: 0,
      done: true,
      notes: "",
      ecd: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });

    await tasksApi.update("t1", { name: "Updated" });

    expect(apiFetchMock).toHaveBeenCalledWith("/tasks/t1", {
      method: "PUT",
      body: JSON.stringify({ name: "Updated" }),
    });
  });

  it("update adds the local journalDate when marking a task done", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 4, 23, 30)); // late evening, local time
    try {
      apiFetchMock.mockResolvedValue({});
      await tasksApi.update("t1", { done: true });
      expect(apiFetchMock).toHaveBeenCalledWith("/tasks/t1", {
        method: "PUT",
        body: JSON.stringify({ done: true, journalDate: "2026-12-04" }),
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("update leaves done: false and an explicit journalDate alone", async () => {
    apiFetchMock.mockResolvedValue({});
    await tasksApi.update("t1", { done: false });
    await tasksApi.update("t2", { done: true, journalDate: "2026-11-30" });
    expect(apiFetchMock).toHaveBeenNthCalledWith(1, "/tasks/t1", {
      method: "PUT",
      body: JSON.stringify({ done: false }),
    });
    expect(apiFetchMock).toHaveBeenNthCalledWith(2, "/tasks/t2", {
      method: "PUT",
      body: JSON.stringify({ done: true, journalDate: "2026-11-30" }),
    });
  });

  it("remove calls DELETE /tasks/:id without a body when no reason is given", async () => {
    apiFetchMock.mockResolvedValue({ deleted: "t1" });

    await tasksApi.remove("t1");

    expect(apiFetchMock).toHaveBeenCalledWith("/tasks/t1", {
      method: "DELETE",
    });
  });

  it("makeUp calls POST /tasks/:id/makeup with no body", async () => {
    apiFetchMock.mockResolvedValue({ dueDate: "2026-11-30", restores: 5 });

    const result = await tasksApi.makeUp("t1");

    expect(apiFetchMock).toHaveBeenCalledWith("/tasks/t1/makeup", {
      method: "POST",
    });
    expect(result.restores).toBe(5);
  });

  it("remove sends the reason in the body when deleting an undone task", async () => {
    apiFetchMock.mockResolvedValue({ deleted: "t1" });

    await tasksApi.remove("t1", "no longer needed");

    expect(apiFetchMock).toHaveBeenCalledWith("/tasks/t1", {
      method: "DELETE",
      body: JSON.stringify({ reason: "no longer needed" }),
    });
  });

  it("remove sends noLongerRequired (and no reason) for a valid delete", async () => {
    apiFetchMock.mockResolvedValue({ deleted: "t1" });

    await tasksApi.remove("t1", undefined, true);

    expect(apiFetchMock).toHaveBeenCalledWith("/tasks/t1", {
      method: "DELETE",
      body: JSON.stringify({ noLongerRequired: true }),
    });
  });
});

describe("tasksApi vacationMove", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("passes vacationMove through on update", async () => {
    apiFetchMock.mockResolvedValue({});

    await tasksApi.update("t1", {
      ecd: { type: "date", value: "2026-09-16" },
      vacationMove: true,
    });

    expect(apiFetchMock).toHaveBeenCalledWith("/tasks/t1", {
      method: "PUT",
      body: JSON.stringify({
        ecd: { type: "date", value: "2026-09-16" },
        vacationMove: true,
      }),
    });
  });
});
