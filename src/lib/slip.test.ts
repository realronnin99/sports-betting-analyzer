import { describe, expect, it } from "vitest";
import { parseSlip } from "./slip";

// Layouts are modeled on common slips, not copied from a real receipt.
const slip = (...lines: string[]) => parseSlip(lines.join("\n"));

describe("parseSlip", () => {
  it("reads a straight bet", () => {
    expect(slip("Buffalo Bills -3.5  −110", "Spread", "BUF Bills @ KC Chiefs", "Sun 4:25 PM", "Open", "Wager: $11.00  To Pay: $21.00", "Placed: Dec 29, 2026, 7:15:02 PM", "Bet ID: DK638712345678901234")).toEqual({
      league: "nfl", market: "Spread", event: "BUF Bills @ KC Chiefs", selection: "Buffalo Bills -3.5", book: "DraftKings", odds: -110, stake: 11, result: "pending", missing: [], notes: [],
    });
  });
  it("reads a player prop with the statistic on its own line", () => {
    expect(slip("DraftKings Sportsbook", "WON", "Jalen Brunson Over 27.5", "+105", "Points O/U", "BOS Celtics at NY Knicks", "Wager", "Paid", "$20.00", "$41.00")).toMatchObject({
      league: "nba", market: "Player prop", selection: "Jalen Brunson Over 27.5, Points O/U", event: "BOS Celtics @ NY Knicks", odds: 105, stake: 20, result: "won", missing: [], notes: [],
    });
  });
  it("keeps a parlay's own price, not a leg's", () => {
    const r = slip("3 Pick Parlay", "Boston Celtics -150", "Moneyline", "BOS Celtics @ NY Knicks", "Denver Nuggets -200", "Moneyline", "DEN Nuggets @ LA Lakers", "Wager: $10.00", "To Pay: $60.00");
    expect(r).toMatchObject({ market: "Parlay", odds: 500, event: "2 games", league: "nba", selection: "3-leg parlay: Boston Celtics, Denver Nuggets", stake: 10 });
    expect(slip("SGP +450", "Over 45.5 -110", "Wager: $10.00 To Pay: $55.00").odds).toBe(450);
  });
  it("prefers the boosted price that explains the payout", () => {
    expect(slip("Lakers +100 +150", "Moneyline", "Wager: $10 To Pay: $25").odds).toBe(150);
  });
  it("leaves out what it can't tell instead of guessing", () => {
    // Both names exist in other leagues
    const r = slip("Kings -120", "Moneyline", "Wager: $5.00");
    expect(r.league).toBeUndefined();
    expect(r.missing).toEqual(["league", "game"]);
    expect(r.result).toBeUndefined();
    expect(slip("hello there").missing).toEqual(["league", "bet type", "game", "odds", "stake"]);
    expect(parseSlip("").missing).toHaveLength(6);
  });
  it("doesn't mistake ids, dates or money for odds", () => {
    expect(slip("Bet ID: DK-12345678 555-1234", "2026-12-29", "Wager: $1,250.00", "-$100").odds).toBeUndefined();
    expect(slip("Wager: $1,250.00").stake).toBe(1250);
  });
  it("warns about cases the tracker can't represent", () => {
    expect(slip("Cashed Out", "Wager: $10", "Cash Out: $8.20").notes[0]).toMatch(/cashed out/);
    expect(slip("Bonus Bet", "Wager: $10").notes[0]).toMatch(/bonus/);
    expect(slip("Wager: $10", "Wager: $5").notes[0]).toMatch(/one at a time/);
  });
  it("ignores screen furniture around the bet", () => {
    expect(slip("19:28 Tue Dec 29 21%", "My Bets", "Open Settled Won Lost", "Duke Blue Devils -7.5 -108", "Spread", "UNC @ Duke", "College Basketball", "Wager: $10.00 To Pay: $19.26"))
      .toMatchObject({ league: "ncaab", selection: "Duke Blue Devils -7.5", event: "UNC @ Duke", odds: -108, missing: [] });
    for (const when of [" | Jan 3, 1:00 PM ET", ", Sun 1:00 PM", " Today 1:00 PM", " - Sunday, Jan 3"]) {
      expect(slip(`BUF Bills @ KC Chiefs${when}`).event).toBe("BUF Bills @ KC Chiefs");
    }
    expect(slip("Oklahoma City Thunder @ Phoenix Suns").event).toBe("Oklahoma City Thunder @ Phoenix Suns");
    expect(slip("Marshall @ Maryland").event).toBe("Marshall @ Maryland");
  });
  it("keeps part-of-game bets apart from full-game ones", () => {
    expect(slip("KC Chiefs -1.5 -110", "Spread - 1st Half", "BUF Bills @ KC Chiefs").selection).toBe("KC Chiefs -1.5 (Spread - 1st Half)");
  });
  it("copes with long junk", () => {
    const start = Date.now();
    parseSlip("a @ b vs c ".repeat(5000));
    parseSlip("Mon ".repeat(5000));
    expect(Date.now() - start).toBeLessThan(1000);
  });
});
