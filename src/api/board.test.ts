import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as countsApi from "./counts";
import * as dreamsApi from "./dreams";
import * as photosApi from "./photos";
import * as remindersApi from "./reminders";
import * as insightsApi from "./insights";
import { apiFetch } from "./client";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));
const api = vi.mocked(apiFetch);
const lastCall = () => {
  const [path, init] = api.mock.calls.at(-1)!;
  return [init?.method ?? "GET", path, init?.body && JSON.parse(init.body as string)];
};

beforeEach(() => {
  api.mockReset();
  api.mockResolvedValue({});
});
afterEach(() => vi.unstubAllGlobals());

describe("counts, dreams, reminders and all-time totals", () => {
  it("call their endpoints", async () => {
    const count = { date: "2026-12-24", habitName: "Dhun", count: 2400, minutes: null };
    await countsApi.create(count);
    expect(lastCall()).toEqual(["POST", "/counts", count]);
    await countsApi.update("c1", { count: 3 });
    expect(lastCall()).toEqual(["PUT", "/counts/c1", { count: 3 }]);
    await countsApi.remove("c1");
    expect(lastCall().slice(0, 2)).toEqual(["DELETE", "/counts/c1"]);
    await dreamsApi.create("Pottery");
    expect(lastCall()).toEqual(["POST", "/dreams", { name: "Pottery" }]);
    await remindersApi.update({ evening: { on: false } });
    expect(lastCall()).toEqual(["PUT", "/reminders", { evening: { on: false } }]);
    await insightsApi.getAllTime();
    expect(lastCall().slice(0, 2)).toEqual(["GET", "/insights/alltime"]);
    await insightsApi.getHistory(5);
    expect(lastCall().slice(0, 2)).toEqual(["GET", "/insights/history?limit=5"]);
  });
});

describe("photos", () => {
  const auth = {
    token: "t", expire: 99, signature: "s", publicKey: "public", urlEndpoint: "u", folder: "/dreams",
  };

  it("sends the file straight to ImageKit, then puts it on the board", async () => {
    api.mockResolvedValueOnce(auth).mockResolvedValueOnce({ _id: "p1" });
    const send = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ url: "https://ik/x.jpg", fileId: "f", width: 4, height: 3 }),
    });
    vi.stubGlobal("fetch", send);

    await photosApi.upload(new Blob(["x"]), "x.jpg", { caption: "Home", goalId: null });

    const [url, init] = send.mock.calls[0];
    expect(url).toBe("https://upload.imagekit.io/api/v1/files/upload");
    expect(init.body.get("signature")).toBe("s");
    expect(init.body.get("folder")).toBe("/dreams");
    expect(lastCall()).toEqual([
      "POST", "/photos",
      { url: "https://ik/x.jpg", fileId: "f", width: 4, height: 3, caption: "Home", goalId: null },
    ]);
  });

  it("puts nothing on the board when ImageKit refuses", async () => {
    api.mockResolvedValueOnce(auth);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, json: async () => ({ message: "Too big" }) }),
    );
    await expect(
      photosApi.upload(new Blob(["x"]), "x.jpg", { caption: "", goalId: null }),
    ).rejects.toThrow("Too big");
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("asks for the size it shows", () => {
    expect(photosApi.sized("https://ik/x.jpg", 500)).toBe("https://ik/x.jpg?tr=w-500,q-80");
    expect(photosApi.sized("https://ik/x.jpg?v=2", 500)).toBe("https://ik/x.jpg?v=2&tr=w-500,q-80");
  });
});
