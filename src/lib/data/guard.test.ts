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
  it("waits while another server is downloading, then reads the saved copy", async () => {
    const kv = storage();
    await onceEverywhere("x", async () => 1);
    const [key] = [...kv.keys()];
    expect(kv.get(key)).toMatch(/^done \d+$/);
    forgetSaved();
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
