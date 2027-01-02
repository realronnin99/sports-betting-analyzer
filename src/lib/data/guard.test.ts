import { afterEach, describe, expect, it, vi } from "vitest";
import { isFlooding, readJson } from "./guard";
import { forgetSaved, onceEverywhere } from "./live/once";

const post = (body: BodyInit) => new Request("http://x", { method: "POST", body, duplex: "half" } as RequestInit);

describe("public endpoint limits", () => {
  it("stops one address without affecting another, then resets", () => {
    const now = 60_000 * 1000;
    expect(Array.from({ length: 4 }, () => isFlooding("a", 3, now))).toEqual([false, false, false, true]);
    expect(isFlooding("b", 3, now)).toBe(false);
    expect(isFlooding("a", 3, now + 60_000)).toBe(false);
  });
  it("reads small JSON and refuses long or broken bodies, even without a stated length", async () => {
    expect(await readJson(post('{"a":"é"}'), 100)).toEqual({ a: "é" });
    expect(await readJson(post("{"), 100)).toBeNull();
    const endless = new ReadableStream({ pull: (c) => c.enqueue(new Uint8Array(64)) });
    expect(await readJson(post(endless), 1000)).toBeNull();
  });
});

describe("one download across servers", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); forgetSaved(); });
  const storage = () => {
    const kv = new Map<string, string>();
    vi.stubEnv("KV_REST_API_URL", "http://kv.test");
    vi.stubEnv("KV_REST_API_TOKEN", "x");
    vi.stubGlobal("fetch", async (_: string, init: { body: string }) => {
      const [name, key, value, nx] = JSON.parse(init.body) as string[];
      if (name === "GET") return Response.json({ result: kv.get(key) ?? null });
      if (name === "DEL") return Response.json({ result: Number(kv.delete(key)) });
      if (nx === "NX" && kv.has(key)) return Response.json({ result: null });
      kv.set(key, value);
      return Response.json({ result: "OK" });
    });
    return kv;
  };
  it("remembers a download, and other servers read its copy instead of paying again", async () => {
    const kv = storage();
    const prices = { games: Array.from({ length: 500 }, (_, i) => ({ id: i, book: "DraftKings", name: "Montréal" })) };
    const task = vi.fn(async () => prices);
    expect(await onceEverywhere("p", task)).toEqual(prices);
    const copy = [...kv.entries()].find(([k]) => k.startsWith("copy:"))!;
    expect(copy[1].length).toBeLessThan(JSON.stringify(prices).length / 4);
    const asked = vi.fn(globalThis.fetch);
    vi.stubGlobal("fetch", asked);
    await onceEverywhere("p", task);
    expect(asked).not.toHaveBeenCalled();
    forgetSaved(); // another server
    expect(await onceEverywhere("p", task)).toEqual(prices);
    expect(task).toHaveBeenCalledTimes(1);
    forgetSaved();
    kv.set(copy[0], "damaged");
    expect(await onceEverywhere("p", task)).toEqual(prices);
    expect(task).toHaveBeenCalledTimes(2);
  });
  it("loads free things without claiming them, and keeps no failures", async () => {
    const kv = storage();
    await expect(onceEverywhere("f", async () => { throw new Error("down"); }, { isPaid: false })).rejects.toThrow("down");
    expect(await onceEverywhere("f", async () => [], { isPaid: false })).toEqual([]);
    expect([...kv.keys()].every((k) => k.startsWith("copy:"))).toBe(true);
  });
  it("waits while another server is downloading, then reads the saved copy", async () => {
    const kv = storage();
    await onceEverywhere("x", async () => 1);
    const key = [...kv.keys()].find((k) => k.startsWith("once:"))!;
    expect(kv.get(key)).toMatch(/^done \d+$/);
    forgetSaved();
    // An older release saved no copy of its own
    kv.delete([...kv.keys()].find((k) => k.startsWith("copy:"))!);
    kv.set(key, "busy");
    let started = false;
    const other = onceEverywhere("x", async () => { started = true; return 2; });
    await new Promise((r) => setTimeout(r, 100));
    expect(started).toBe(false);
    kv.set(key, `done ${Date.now() - 2_300}`);
    await new Promise((r) => setTimeout(r, 300));
    expect(await other).toBe(2);
  });
  it("frees the claim when a download fails", async () => {
    const kv = storage();
    await expect(onceEverywhere("y", async () => { throw new Error("down"); })).rejects.toThrow("down");
    expect(kv.size).toBe(0);
  });
  it("still loads when storage is down", async () => {
    storage();
    vi.stubGlobal("fetch", async () => { throw new Error("no network"); });
    expect(await onceEverywhere("z", async () => 3)).toBe(3);
  });
});
