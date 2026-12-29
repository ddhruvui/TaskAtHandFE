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

  it("suggest calls POST /tasks/suggest with the description", async () => {
    apiFetchMock.mockResolvedValue({ name: "Buy milk", notes: "" });

    const body = { text: "buy milk", headerName: "Home", date: "2026-12-29" };
    const result = await tasksApi.suggest(body);

    expect(apiFetchMock).toHaveBeenCalledWith("/tasks/suggest", {
      method: "POST",
      body: JSON.stringify(body),
    });
    expect(result.name).toBe("Buy milk");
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

  it("remove calls DELETE /tasks/:id without a body", async () => {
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
});
