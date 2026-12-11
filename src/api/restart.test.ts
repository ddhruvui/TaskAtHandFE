import { beforeEach, describe, expect, it, vi } from "vitest";
import * as restartApi from "./restart";
import { apiFetch } from "./client";

vi.mock("./client", () => ({
  apiFetch: vi.fn(),
}));

const apiFetchMock = vi.mocked(apiFetch);

const RESTART = {
  _id: "r1",
  date: "2026-12-11",
  restartedAt: "2026-12-11T14:02:31.512Z",
  cleared: { taskArchive: 412, archiveSummary: 3, insights: 40, insightStats: 1 },
};

describe("restartApi", () => {
  beforeEach(() => {
    apiFetchMock.mockReset();
  });

  it("getLatest calls GET /restart and returns the restart", async () => {
    apiFetchMock.mockResolvedValue(RESTART);

    const result = await restartApi.getLatest();

    expect(apiFetchMock).toHaveBeenCalledWith("/restart");
    expect(result).toEqual(RESTART);
  });

  it("getLatest passes through null when there has never been a restart", async () => {
    apiFetchMock.mockResolvedValue(null);

    expect(await restartApi.getLatest()).toBeNull();
  });

  it("restart POSTs /restart with confirm: true", async () => {
    apiFetchMock.mockResolvedValue(RESTART);

    const result = await restartApi.restart();

    expect(apiFetchMock).toHaveBeenCalledWith("/restart", {
      method: "POST",
      body: JSON.stringify({ confirm: true }),
    });
    expect(result).toEqual(RESTART);
  });
});
