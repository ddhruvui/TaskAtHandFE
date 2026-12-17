import { beforeEach, describe, expect, it, vi } from "vitest";
import * as journalApi from "./journal";
import { apiFetch } from "./client";

vi.mock("./client", () => ({
  apiFetch: vi.fn(),
}));

const apiFetchMock = vi.mocked(apiFetch);

const page = {
  _id: "j1",
  date: "2026-12-04",
  habits: ["**Dhun** - 100ct"],
  shortTasks: [],
  longTasks: [],
  notes: "",
  unsorted: [],
  capturedTaskIds: [],
  createdAt: "2026-12-04T08:00:00.000Z",
  updatedAt: "2026-12-04T08:00:00.000Z",
};

describe("journalApi", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("getRange calls GET /journal with from/to", async () => {
    apiFetchMock.mockResolvedValue([page]);
    const result = await journalApi.getRange("2026-12-01", "2026-12-31");
    expect(apiFetchMock).toHaveBeenCalledWith("/journal?from=2026-12-01&to=2026-12-31");
    expect(result).toEqual([page]);
  });

  it("getRange without bounds calls GET /journal", async () => {
    apiFetchMock.mockResolvedValue([]);
    await journalApi.getRange();
    expect(apiFetchMock).toHaveBeenCalledWith("/journal");
  });

  it("get calls GET /journal/:date", async () => {
    apiFetchMock.mockResolvedValue(page);
    expect(await journalApi.get("2026-12-04")).toEqual(page);
    expect(apiFetchMock).toHaveBeenCalledWith("/journal/2026-12-04");
  });

  it("save calls PUT /journal/:date with the body", async () => {
    apiFetchMock.mockResolvedValue(page);
    const body = { habits: ["**Dhun** - 100ct"], shortTasks: [], longTasks: [], notes: "" };
    await journalApi.save("2026-12-04", body);
    expect(apiFetchMock).toHaveBeenCalledWith("/journal/2026-12-04", {
      method: "PUT",
      body: JSON.stringify(body),
    });
  });

  it("save passes keepalive when asked", async () => {
    apiFetchMock.mockResolvedValue(page);
    await journalApi.save("2026-12-04", { notes: "x" }, { keepalive: true });
    expect(apiFetchMock).toHaveBeenCalledWith("/journal/2026-12-04", {
      method: "PUT",
      body: JSON.stringify({ notes: "x" }),
      keepalive: true,
    });
  });

  it("sort calls POST /journal/:date/sort with taskId and target", async () => {
    apiFetchMock.mockResolvedValue(page);
    await journalApi.sort("2026-12-04", "t1", "longTasks");
    expect(apiFetchMock).toHaveBeenCalledWith("/journal/2026-12-04/sort", {
      method: "POST",
      body: JSON.stringify({ taskId: "t1", to: "longTasks" }),
    });
  });

  it("summarise calls POST /journal/:date/summary and returns the page with the lines added", async () => {
    const result = {
      page: { ...page, shortTasks: ["__Home__:", "Called the bank."] },
      lines: ["__Home__:", "Called the bank."],
    };
    apiFetchMock.mockResolvedValue(result);
    expect(await journalApi.summarise("2026-12-04")).toEqual(result);
    expect(apiFetchMock).toHaveBeenCalledWith("/journal/2026-12-04/summary", { method: "POST" });
  });

  it("remove calls DELETE /journal/:date", async () => {
    apiFetchMock.mockResolvedValue({ deleted: "2026-12-04" });
    expect(await journalApi.remove("2026-12-04")).toEqual({ deleted: "2026-12-04" });
    expect(apiFetchMock).toHaveBeenCalledWith("/journal/2026-12-04", { method: "DELETE" });
  });
});
