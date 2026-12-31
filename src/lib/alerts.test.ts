import { createECDH, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readAlertRequest, resultMessage, toAlertPicks } from "./alerts";
import type { Bet, GameDetail } from "./types";
import type { Watch } from "./watches";

const store = new Map<string, string>();
const devices = new Map<string, string>();
vi.mock("./data/redis", () => ({
  hasStorage: () => true,
  command: async (c: string, key: string, a?: string, b?: string, ...rest: unknown[]) => {
    if (c === "GET") return store.get(key) ?? null;
    if (c === "SET") { if ((b === "NX" || rest.includes("NX")) && store.has(key)) return null; store.set(key, a!); return "OK"; }
    if (c === "HGETALL") return [...devices].flat();
    if (c === "HGET") return devices.get(a!) ?? null;
    if (c === "HLEN") return devices.size;
    if (c === "HSET") return void devices.set(a!, b!);
    if (c === "HDEL") return Number(devices.delete(a!));
    throw new Error(c);
  },
}));
const startsAt = "2026-12-30T18:00:00.000Z";
const results = vi.fn(async () => [{ startsAt, home: "Cincinnati Bengals", away: "Baltimore Ravens", homeScore: 20, awayScore: 24, players: {} }]);
vi.mock("./data/index", () => ({ getProvider: () => ({ info: { isSimulated: false, hasProps: true }, results, listGames }) }));
const listGames = vi.fn(async (): Promise<GameDetail[]> => []);
const lockedPicks: Bet[] = [];
vi.mock("./data/proven", () => ({ canProve: () => true, loadProven: async () => ({ name: "Me", createdAt: "", picks: lockedPicks }) }));
const { publicKey, removeDevice, saveDevice, sendPrices, sendReminders, sendResults, tellFollowers } = await import("./data/alerts");
const ece = createRequire(createRequire(import.meta.url).resolve("web-push"))("http_ece") as { decrypt(body: Buffer, o: object): Buffer };

function phone(name: string) {
  const own = createECDH("prime256v1");
  own.generateKeys();
  const auth = randomBytes(16);
  return { own, auth, address: { endpoint: `https://web.push.apple.com/${name}`, keys: { p256dh: own.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } } };
}
const bet = (id: string, selection: string, over: Partial<Bet> = {}): Bet => ({ id, league: "nfl", event: "BAL @ CIN", market: "Moneyline", selection, book: "FanDuel", odds: 120, stake: 55, result: "pending", placedAt: "2026-12-30T12:00:00.000Z", startsAt, ...over });
const morning = Date.parse("2026-12-31T13:00:00Z");
const yes = async () => true;
const FRIEND = "a".repeat(24);

describe("alerts", () => {
  let sent: { url: string; body: Buffer; headers: Record<string, string> }[] = [];
  let status = 201;
  const opened = (p: ReturnType<typeof phone>, i = -1) => JSON.parse(ece.decrypt(sent.at(i)!.body, { version: "aes128gcm", privateKey: p.own, authSecret: p.auth.toString("base64url") }).toString());
  beforeEach(() => {
    store.clear(); devices.clear(); sent = []; status = 201; results.mockClear();
    vi.stubGlobal("fetch", async (url: string, o: { body: Uint8Array; headers: Record<string, string> }) => { sent.push({ url, body: Buffer.from(o.body), headers: o.headers }); return new Response(null, { status }); });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("never sends stakes, odds or books", () => {
    expect(JSON.stringify(toAlertPicks([bet("a", "BAL")]))).not.toMatch(/55|120|FanDuel/);
    expect(toAlertPicks([bet("b", "BAL", { result: "won" }), bet("c", "BAL", { fromSampleData: true })])).toEqual([]);
  });
  it("only accepts real notification services and tidy requests", () => {
    const { address } = phone("x");
    const ask = (over: object) => readAlertRequest({ address, picks: toAlertPicks([bet("a", "BAL")]), friends: [FRIEND], ...over });
    expect(ask({})?.picks).toHaveLength(1);
    for (const endpoint of ["http://web.push.apple.com/x", "https://169.254.169.254/latest", "https://localhost/x", "https://web.push.apple.com.evil.test/x", "https://web.push.apple.com:8443/x", "https://a@web.push.apple.com/x", "nope"]) expect(ask({ address: { ...address, endpoint } })).toBeNull();
    for (const over of [{ picks: [{}] }, { picks: Array(61).fill(toAlertPicks([bet("a", "BAL")])[0]) }, { friends: ["x"] }, { record: "x" }, { address: { ...address, keys: { p256dh: "a", auth: "b" } } }]) expect(ask(over)).toBeNull();
  });
  it("says hello, then announces each result once, in a form only that phone can read", async () => {
    const p = phone("one");
    const request = { address: p.address, picks: toAlertPicks([bet("w", "BAL"), bet("l", "CIN")]), friends: [] };
    expect(await saveDevice(request, morning, yes)).toBe("ok");
    expect(opened(p).title).toBe("Alerts are on");
    expect(sent[0].headers.Authorization).toContain(await publicKey());
    expect(await sendResults(morning)).toBe(1);
    expect(opened(p)).toMatchObject({ title: "2 bets settled", body: "1 won, 1 lost", url: "/bets" });
    expect(results).toHaveBeenCalledTimes(1);
    // The phone hasn't been opened yet, so it still lists both as open.
    store.delete("alerts:busy");
    await saveDevice(request, morning, yes);
    expect(await sendResults(morning)).toBe(0);
    expect(sent).toHaveLength(2);
  });
  it("doesn't run twice at once, and names a single bet", async () => {
    const p = phone("two");
    await saveDevice({ address: p.address, picks: toAlertPicks([bet("w", "BAL")]), friends: [] }, morning, yes);
    expect((await Promise.all([sendResults(morning), sendResults(morning)])).sort()).toEqual([0, 1]);
    expect(opened(p)).toMatchObject({ title: "Won: BAL", body: "BAL @ CIN" });
  });
  it("tells only followers about a lock, without flooding them", async () => {
    const [fan, other] = [phone("fan"), phone("other")];
    await saveDevice({ address: fan.address, picks: [], friends: [FRIEND] }, morning, yes);
    await saveDevice({ address: other.address, picks: [], friends: [] }, morning, yes);
    sent = [];
    await tellFollowers(FRIEND, "Tay", bet("k", "BAL"));
    await tellFollowers(FRIEND, "Tay", bet("k2", "CIN"));
    expect(sent.map((s) => s.url)).toEqual([fan.address.endpoint]);
    expect(opened(fan)).toMatchObject({ title: "Tay locked a pick", body: "BAL to win, BAL @ CIN", url: "/friends" });
  });
  it("forgets phones that are gone, silent or turned off", async () => {
    const save = (name: string) => saveDevice({ address: phone(name).address, picks: toAlertPicks([bet("w", "BAL")]), friends: [] }, morning, yes);
    await save("gone");
    status = 410;
    await sendResults(morning);
    expect(devices.size).toBe(0);
    expect(await save("refused")).toBe("unreachable");
    expect(devices.size).toBe(0);
    status = 201;
    store.delete("alerts:busy");
    await save("silent");
    await sendResults(morning + 91 * 86_400_000);
    expect(devices.size).toBe(0);
    const p = phone("off");
    await saveDevice({ address: p.address, picks: [], friends: [] }, morning, yes);
    await removeDevice(p.address.endpoint);
    expect(devices.size).toBe(0);
    expect(await saveDevice({ address: p.address, picks: [], friends: [] }, morning, async () => false)).toBe("full");
  });
  it("reminds once about picks that start soon and aren't locked", async () => {
    const p = phone("remind");
    const before = Date.parse("2026-12-30T16:20:00Z");
    lockedPicks.splice(0, 9, bet("a", "BAL"));
    const later = "2026-12-31T18:00:00.000Z";
    // Locked, the other side of a locked game, too far off, a parlay, and one that still needs locking.
    const picks = toAlertPicks([bet("a", "BAL"), bet("b", "CIN"), bet("c", "KC", { event: "KC @ LV", startsAt: later }), bet("d", "2-leg parlay", { market: "Parlay" }), bet("e", "Over 47.5", { market: "Total" })]);
    const request = { address: p.address, picks, friends: [], record: FRIEND };
    await saveDevice(request, before, yes);
    sent = [];
    expect(await sendReminders(before)).toBe(1);
    expect(opened(p)).toMatchObject({ title: "Not locked yet: Over 47.5", url: "/bets#proven" });
    store.delete("alerts:reminding");
    await saveDevice(request, before, yes);
    expect(await sendReminders(before)).toBe(0);
    // Switched off, or no record.
    devices.clear();
    store.delete("alerts:reminding");
    await saveDevice({ ...request, record: undefined }, before, yes);
    expect(await sendReminders(before)).toBe(0);
  });
  describe("prices", () => {
    const noon = Date.parse("2026-12-30T12:00:00Z");
    const team = (name: string, abbr: string) => ({ id: abbr, league: "nfl" as const, name, abbr });
    const priced = (books: Record<string, number>, at = startsAt): GameDetail[] => [{ game: { id: "g", league: "nfl", startsAt: at, home: team("Cincinnati Bengals", "CIN"), away: team("Baltimore Ravens", "BAL") }, odds: Object.entries(books).map(([bookName, away]) => ({ bookId: bookName, bookName, moneyline: { home: -140, away } })), homeLog: [], awayLog: [] }];
    const watch = (id: string, target: number, over: Partial<Watch> = {}): Watch => ({ id, league: "nfl", event: "BAL @ CIN", market: "Moneyline", selection: "BAL", startsAt, target, ...over });
    const save = async (p: ReturnType<typeof phone>, watches: Watch[], books: string[] = []) => { await saveDevice({ address: p.address, picks: [], friends: [], watches, books }, noon, yes); sent = []; store.delete("alerts:pricing"); };
    const run = () => { store.delete("alerts:pricing"); return sendPrices(noon); };

    it("tells once, when the price is reached", async () => {
      const p = phone("price");
      await save(p, [watch("a", 130)]);
      listGames.mockResolvedValue(priced({ FanDuel: 125 }));
      expect(await run()).toBe(0);
      listGames.mockResolvedValue(priced({ FanDuel: 125, DraftKings: 130 }));
      expect(await run()).toBe(1);
      expect(opened(p)).toMatchObject({ title: "BAL to win is now +130", body: "At DraftKings, BAL @ CIN. You wanted +130 or better. Check it before you bet.", url: "/alerts" });
      expect(sent[0].headers.TTL).toBe("14400");
      // The phone still lists it, and says so again.
      await saveDevice({ address: p.address, picks: [], friends: [], watches: [watch("a", 130)], books: [] }, noon, yes);
      expect(await run()).toBe(0);
      // A new alert on the same bet can be sent.
      await save(p, [watch("b", 130)]);
      expect(await run()).toBe(1);
    });
    it("only counts someone's own sportsbooks, and only that game", async () => {
      const p = phone("mine");
      await save(p, [watch("a", 130)], ["fanduel"]);
      listGames.mockResolvedValue(priced({ FanDuel: 125, DraftKings: 150 }));
      expect(await run()).toBe(0);
      await save(p, [watch("a", 130)], ["draftkings"]);
      expect(await run()).toBe(1);
      // The same teams meet again two weeks later.
      await save(p, [watch("c", 130)]);
      listGames.mockResolvedValue(priced({ DraftKings: 150 }, "2027-01-13T18:00:00.000Z"));
      expect(await run()).toBe(0);
    });
    it("combines several, skips started games, and survives a league that won't load", async () => {
      const p = phone("many");
      await save(p, [watch("a", 130), watch("b", -145, { selection: "CIN" }), watch("old", 100, { startsAt: "2026-12-30T11:00:00.000Z" }), watch("n", 100, { league: "nba", event: "BOS @ NYK", selection: "NYK" })]);
      listGames.mockImplementation((async (l: string) => { if (l === "nba") throw new Error("down"); return priced({ FanDuel: 135 }); }) as never);
      expect(await run()).toBe(1);
      expect(sent).toHaveLength(1);
      expect(opened(p)).toMatchObject({ title: "2 prices you're watching are in", body: "BAL to win is +135 at FanDuel. Tap to see them all." });
    });
    it("asks for nothing when nobody is waiting, and doesn't run twice at once", async () => {
      listGames.mockReset();
      listGames.mockResolvedValue(priced({ FanDuel: 135 }));
      expect(await run()).toBe(0);
      expect(listGames).not.toHaveBeenCalled();
      await save(phone("both"), [watch("a", 130)]);
      expect((await Promise.all([sendPrices(noon), sendPrices(noon)])).sort()).toEqual([0, 1]);
    });
    it("only accepts tidy requests, and drops anything extra", () => {
      const { address } = phone("x");
      const ask = (over: object) => readAlertRequest({ address, picks: [], friends: [], ...over });
      expect(ask({ watches: [{ ...watch("a", 130), stake: 50 }], books: ["fanduel"] })).toMatchObject({ watches: [watch("a", 130)], books: ["fanduel"] });
      expect(JSON.stringify(ask({ watches: [{ ...watch("a", 130), stake: 50 }] }))).not.toContain("stake");
      expect(ask({ watches: [] })).not.toHaveProperty("watches");
      for (const over of [{ watches: [watch("a", 50)] }, { watches: [watch("a", 130, { market: "Parlay" })] }, { watches: [watch("a", 130, { startsAt: "x" })] }, { watches: Array(21).fill(watch("a", 130)) }, { watches: "a" }, { books: ["<b>"] }, { books: [1] }]) expect(ask(over)).toBeNull();
    });
  });
  it("counts pushes", () => {
    expect(resultMessage([bet("a", "A", { result: "won" }), bet("b", "B", { result: "push" })]).body).toBe("1 won, 1 pushed");
  });
});
