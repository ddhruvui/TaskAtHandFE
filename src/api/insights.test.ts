import { beforeEach, describe, expect, it, vi } from "vitest";
import * as insightsApi from "./insights";
import { apiFetch } from "./client";

vi.mock("./client", () => ({
  apiFetch: vi.fn(),
}));

const apiFetchMock = vi.mocked(apiFetch);

describe("insightsApi", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("getStats calls GET /insights/stats?days=28 by default", async () => {
    const stats = { periodDays: 28, eventCount: 0, habits: [] };
    apiFetchMock.mockResolvedValue(stats);

    const result = await insightsApi.getStats();

    expect(apiFetchMock).toHaveBeenCalledWith("/insights/stats?days=28");
    expect(result).toEqual(stats);
  });

  it("getStats calls GET /insights/stats with explicit days param", async () => {
    apiFetchMock.mockResolvedValue({ periodDays: 7, eventCount: 0, habits: [] });

    await insightsApi.getStats(7);

    expect(apiFetchMock).toHaveBeenCalledWith("/insights/stats?days=7");
  });

  it("getLatest calls GET /insights/latest", async () => {
    const insight = {
      _id: "i1",
      generatedAt: "2026-01-01T00:00:00.000Z",
      periodDays: 28,
    };
    apiFetchMock.mockResolvedValue(insight);

    const result = await insightsApi.getLatest();

    expect(apiFetchMock).toHaveBeenCalledWith("/insights/latest");
    expect(result).toEqual(insight);
  });

  it("generate calls POST /insights/generate with days body", async () => {
    apiFetchMock.mockResolvedValue({
      _id: "i1",
      generatedAt: "2026-01-01T00:00:00.000Z",
      periodDays: 14,
    });

    await insightsApi.generate(14);

    expect(apiFetchMock).toHaveBeenCalledWith("/insights/generate", {
      method: "POST",
      body: JSON.stringify({ days: 14 }),
    });
  });

  it("generate calls POST /insights/generate with empty body when days is omitted", async () => {
    apiFetchMock.mockResolvedValue({
      _id: "i1",
      generatedAt: "2026-01-01T00:00:00.000Z",
      periodDays: 28,
    });

    await insightsApi.generate();

    expect(apiFetchMock).toHaveBeenCalledWith("/insights/generate", {
      method: "POST",
      body: JSON.stringify({}),
    });
  });

  it("getJournal calls GET /insights/journal with the day and time zone", async () => {
    const view = { date: "2026-12-16", taskCount: 0, groups: [], summary: null, stale: false };
    apiFetchMock.mockResolvedValue(view);

    const result = await insightsApi.getJournal("2026-12-16", "America/New_York");

    expect(apiFetchMock).toHaveBeenCalledWith(
      "/insights/journal?date=2026-12-16&tz=America%2FNew_York",
    );
    expect(result).toEqual(view);
  });

  it("generateJournal calls POST /insights/journal with the day and time zone", async () => {
    apiFetchMock.mockResolvedValue({ date: "2026-12-16" });

    await insightsApi.generateJournal("2026-12-16", "America/New_York");

    expect(apiFetchMock).toHaveBeenCalledWith("/insights/journal", {
      method: "POST",
      body: JSON.stringify({ date: "2026-12-16", tz: "America/New_York" }),
    });
  });
});
