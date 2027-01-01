import { describe, expect, it } from "vitest";
import { isTailgate, parseSlip } from "./slip";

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
  it("reads a Tailgate position, fixing the reader's usual mistakes", () => {
    const text = ["20:14 all =", "Someone12", "@Handle97", "0 Followers 16 Following", "MY STATS", "+$17.74 >", "$$ Pro Basketball", "fon] ® Q110:45 MEM", "Sa 4-3", "\"« Y Someone12", "[1] Open Position",
      "CAS Stephon Castle Over 14.5 Points", "$3717 @ -194 = $54.86", "Odds -194 > --", "Vat $24.42", "What cashing out pays now, after fees*", "Buy More Sell"].join("\n");
    const r = parseSlip(text);
    expect(r).toMatchObject({ league: "nba", market: "Player prop", selection: "Stephon Castle Over 14.5 Points", stake: 37.17, odds: -210, result: "pending", book: "Tailgate", missing: [] });
    expect(r.notes[0]).toMatch(/shows −194.*−210/);
    expect(r.event?.split(" @ ").sort()).toEqual(["MEM", "SAS"]);
    const sparse = "Pro Basketball\nSAS\n4-3\nSa\nMem\nSomeone12\nOpen Position";
    expect(parseSlip(text, sparse).event).toBe("SAS @ MEM");
    // No repair that makes the sum work: leave the stake out
    expect(parseSlip(text.replace("$3717", "$91")).missing).toEqual(["stake"]);
  });
  it("reads Tailgate's helmet layout, where only the second look finds the price", () => {
    const text = ["19:45 ull 565 CO", "{ep", "Someone12", "@Handle97", "0 Followers 16 Following", "MY STATS", "+$63.81 >", "© NFL", "~ Today, 8:15PM 3", "Ravens Bengals", "I\" Y Someone12", "O n n", "Bengals to win", "-510", "$149.22", "What cashing out pays now, after fees*"].join("\n");
    const sparse = ["{ep", "Someone12", "MY STATS", "+$63.81", "© NFL", "Today, 8:15PM", "Ravens", "Bengals", "Someone12", "Bengals to win", "~ Xi", "$153", "-510", "$180", "-500", "$149.22", "What cashing out pays now, after fees*", "Sell"].join("\n\n");
    expect(isTailgate(text)).toBe(true);
    const r = parseSlip(text, sparse);
    expect(r).toMatchObject({ league: "nfl", market: "Moneyline", event: "BAL @ CIN", selection: "Bengals", stake: 153, odds: -567, result: "pending", book: "Tailgate", missing: [] });
    expect(r.notes[0]).toMatch(/shows −510.*−567.*whole dollars/);
  });
  it("reads a parlay in Tailgate's feed without the rest of the screen", () => {
    const text = ["7s", "ia", "08:00 wl =", "\\ Someone12 LY)", "[1] @Handle97 (", ". Someone12 .", "‘0 6m ago :", "Parlay - 3 Picks - Filled", "Bought $176 To Win $236", "@ College Basketball", "PA Murray State Racers To Win", "Drake Bulldogs ®@ Murray State Racers -1456", "(3 Marist Red Foxes To Win 787", "Canisius Golden Griffins @ Marist Red Foxes",
      "© College Football", "Georgia Bulldogs To Win -809", "BYU Cougars @ Georgia Bulldogs", "Hide All A", "0 +0 CID", "Amma", "Cash Balance", "1.76", "Deposit Withdraw", "Winn dc1oNn", "> a v 8 (©", "PEAVEY)"].join("\n");
    expect(isTailgate(text)).toBe(true);
    const r = parseSlip(text);
    expect(r).toMatchObject({ league: "ncaab", market: "Parlay", selection: "3-leg parlay", event: "3 games", stake: 176, odds: -293, result: "pending", book: "Tailgate", missing: [] });
    expect(r.legs).toEqual([
      { league: "ncaab", market: "Moneyline", selection: "Murray State Racers", event: "Drake Bulldogs @ Murray State Racers", result: "pending" },
      { league: "ncaab", market: "Moneyline", selection: "Marist Red Foxes", event: "Canisius Golden Griffins @ Marist Red Foxes", result: "pending" },
      { league: "ncaaf", market: "Moneyline", selection: "Georgia Bulldogs", event: "BYU Cougars @ Georgia Bulldogs", result: "pending" },
    ]);
    const other = parseSlip(["Parlay - 2 Picks - Filled", "Bought $10.00 To Win $36.40", "Pro Basketball", "Stephon Castle Over 14.5 Points -110", "Memphis Grizzlies @ San Antonio Spurs", "Pro Football", "Kansas City Chiefs -3.5 -110", "Buffalo Bills @ Kansas City Chiefs", "Hide All"].join("\n"));
    expect(other.legs?.map((l) => [l.league, l.market, l.selection])).toEqual([["nba", "Player prop", "Stephon Castle Over 14.5 Points"], ["nfl", "Spread", "Kansas City Chiefs -3.5"]]);
    expect(other.notes).toEqual([]);
  });
  it("leaves the picks out when it reads far more than the slip says", () => {
    const r = slip("2 Pick Parlay", "+264", "Home Feed", "Search things", "Boston Celtics", "Moneyline", "BOS Celtics @ NY Knicks", "Lots More", "Wager: $10.00 To Pay: $36.40");
    expect(r.legs).toBeUndefined();
    expect(r.notes.join()).toMatch(/add them by hand/);
  });
  it("reads a prop on DraftKings' share screen", () => {
    const lines = ["19:59 ul’ 56% ED", "Share Your Activity X", "Your post is ready!", "A shareable post was created in DK Social. Customize your post by V4", "adding a message and adjusting audience settings.", "Under 8.5 1 -120 Open", "Samaje Perine Rushing Attempts O/U",
      "Wager: $20.00 | To Pay: $36.66", "Gn", "If the bet is cashed out the promo will be forfeited", "“> BAL Today 20:15 CIN", "Preview: Recipients see full bet. Hide Stake", "Share", "& 4 (_) -", "Copy Save Image Messages More"];
    expect(slip(...lines)).toMatchObject({ league: "nfl", market: "Player prop", event: "BAL @ CIN", selection: "Samaje Perine Under 8.5 Rushing Attempts", odds: -120, stake: 20, result: "pending", book: "DraftKings", missing: [], notes: [] });
    // Without a statistic, Baltimore at Cincinnati could be football or baseball
    expect(slip("Over 44.5 | -110", "Total", "Wager: $20.00", "BAL Today 20:15 Watch CIN")).toMatchObject({ event: "BAL @ CIN", selection: "Over 44.5", missing: ["league"] });
  });
  it("splits a parlay into picks with their own games", () => {
    const r = slip("3 Pick Parlay +595", "Boston Celtics", "Moneyline", "BOS Celtics @ NY Knicks", "Josh Allen 250+", "Passing Yards", "BUF Bills @ KC Chiefs", "Over 6.5", "Total Goals", "NY Rangers @ BOS Bruins", "Wager: $10.00 To Pay: $69.50");
    expect(r.legs).toEqual([
      { league: "nba", market: "Moneyline", selection: "Boston Celtics", event: "BOS Celtics @ NY Knicks", result: "pending" },
      { league: "nfl", market: "Player prop", selection: "Josh Allen 250+, Passing Yards", event: "BUF Bills @ KC Chiefs", result: "pending" },
      { league: "nhl", market: "Total", selection: "Over 6.5", event: "NY Rangers @ BOS Bruins", result: "pending" },
    ]);
    expect(r.notes).toEqual([]);
    const same = slip("Same Game Parlay", "4 Picks", "+850", "BUF Bills @ KC Chiefs", "Josh Allen 250+", "Passing Yards", "KC Chiefs ML", "Wager: $5.00 To Pay: $47.50");
    expect(same.legs?.map((l) => [l.selection, l.event])).toEqual([["Josh Allen 250+, Passing Yards", "BUF Bills @ KC Chiefs"], ["KC Chiefs ML", "BUF Bills @ KC Chiefs"]]);
    expect(same.notes[0]).toMatch(/4 picks, but 2 were found/);
  });
  it("copes with long junk", () => {
    const start = Date.now();
    parseSlip("a @ b vs c ".repeat(5000));
    parseSlip("Mon ".repeat(5000));
    expect(Date.now() - start).toBeLessThan(1000);
  });
});
