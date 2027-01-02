import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isComplete, isTailgate, parseSlip } from "./slip";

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
      league: "nba", market: "Player prop", selection: "Jalen Brunson Over 27.5 Points", event: "BOS Celtics @ NY Knicks", odds: 105, stake: 20, result: "won", missing: [], notes: [],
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
    // Baltimore at Cincinnati could be football or baseball, and only a big total settles it
    expect(slip("Over 44.5 | -110", "Total", "Wager: $20.00", "BAL Today 20:15 Watch CIN")).toMatchObject({ event: "BAL @ CIN", selection: "Over 44.5", league: "nfl", missing: [] });
    expect(slip("Over 8.5 | -110", "Total", "Wager: $20.00", "BAL Today 20:15 Watch CIN")).toMatchObject({ event: "BAL @ CIN", selection: "Over 8.5", missing: ["league"] });
  });
  it("splits a parlay into picks with their own games", () => {
    const r = slip("3 Pick Parlay +595", "Boston Celtics", "Moneyline", "BOS Celtics @ NY Knicks", "Josh Allen 250+", "Passing Yards", "BUF Bills @ KC Chiefs", "Over 6.5", "Total Goals", "NY Rangers @ BOS Bruins", "Wager: $10.00 To Pay: $69.50");
    expect(r.legs).toEqual([
      { league: "nba", market: "Moneyline", selection: "Boston Celtics", event: "BOS Celtics @ NY Knicks", result: "pending" },
      { league: "nfl", market: "Player prop", selection: "Josh Allen 250+ Passing Yards", event: "BUF Bills @ KC Chiefs", result: "pending" },
      { league: "nhl", market: "Total", selection: "Over 6.5", event: "NY Rangers @ BOS Bruins", result: "pending" },
    ]);
    expect(r.notes).toEqual([]);
    const same = slip("Same Game Parlay", "4 Picks", "+850", "BUF Bills @ KC Chiefs", "Josh Allen 250+", "Passing Yards", "KC Chiefs ML", "Wager: $5.00 To Pay: $47.50");
    expect(same.legs?.map((l) => [l.selection, l.event])).toEqual([["Josh Allen 250+ Passing Yards", "BUF Bills @ KC Chiefs"], ["KC Chiefs ML", "BUF Bills @ KC Chiefs"]]);
    expect(same.notes[0]).toMatch(/4 picks, but 2 were found/);
  });
  it("reads a prop from DraftKings' My Activity screen without the app around it", () => {
    // Copied from what the reader made of a real screenshot
    const lines = ["18:41 wl = 68%", ". [J", "My Activity (1%) Depo o pA joy", "Bets Trades Pick'Em Horse Bets Betting Groups Pools", "-9 | a) Cash Out Live Settled", "§ Over 27.5 1 -122 Open", "abd Lauri Markkanen Points + Rebounds + Assists O/U", "Wager: $20.86 | To Pay: $37.95", ":",
      "® BOS Today 21:40 UTA", "< Share @ Track on Lock Screen", "Bet BetID: DK639344436153075400 Placed: Jan 1, 2027, 18:40:15", "5) «@ [+] ©", "Home Live My Activity Casino Rewards"];
    const pick = { league: "nba", market: "Player prop", event: "BOS @ UTA", selection: "Lauri Markkanen Over 27.5 Points + Rebounds + Assists", book: "DraftKings", odds: -122, stake: 20.86, result: "pending", missing: [], notes: [] };
    expect(slip(...lines)).toEqual(pick);
    // A wrapped statistic, a scrap in place of the price, small type without capitals
    expect(slip(...lines.slice(0, 5), "Over 27.5 1 =", "CJ) Lauri Markkanen Points + Rebounds (a", "ry + Assists O/U", "Wager: $20.86 | To Pay: $37.95", "Lj Bos Today 21:40 uta [", ...lines.slice(10))).toEqual(pick);
    const won = slip("My Activity", "Under 21.5 | +102 Lost", "CJ McCollum Points + Assists O/U", "Wager: $6.00 | Paid: $0.00", "WAS 90 Final 121 CLE");
    expect(won).toMatchObject({ league: "nba", event: "WAS @ CLE", selection: "CJ McCollum Under 21.5 Points + Assists", odds: 102, result: "lost" });
  });
  it("reads amounts above their labels, and a game joined by at", () => {
    expect(slip("My Bets", "Active Settled", "Detroit Pistons -259", "MONEYLINE", "Orlando Magic @ Detroit Pistons", "Fri 9:40PM ET", "$10.00 $13.86", "TOTAL WAGER TOTAL PAYOUT", "BET ID: 0/1234567/0000123")).toMatchObject({ league: "nba", market: "Moneyline", selection: "Detroit Pistons", book: "FanDuel", odds: -259, stake: 10, result: "pending", missing: [] });
    expect(slip("Open Settled Cash Out", "Single Won", "Georgia Bulldogs -809", "Money Line", "BYU Cougars at Georgia Bulldogs", "Stake Payout", "$50.00 $56.18")).toMatchObject({ event: "BYU Cougars @ Georgia Bulldogs", selection: "Georgia Bulldogs", result: "won", missing: ["league"] });
  });
  it("reads scorers and milestones", () => {
    expect(slip("Saquon Barkley", "Anytime Touchdown Scorer -135", "Dallas Cowboys @ Philadelphia Eagles", "Wager: $20.00 To Pay: $34.81").selection).toBe("Saquon Barkley Anytime Touchdown Scorer");
    expect(slip("Hard Rock Bet", "Single Bet Lost", "Stephen Curry 25+", "Points -115", "Los Angeles Lakers @ Golden State Warriors", "Wager: $10.00 Paid: $0.00")).toMatchObject({ league: "nba", selection: "Stephen Curry 25+ Points", odds: -115, result: "lost", book: "Hard Rock Bet" });
  });
  it("never gives a parlay pick another pick's game", () => {
    const lines = ["3 Pick Parlay | +386 Open", "Wager: $10.00 | To Pay: $48.60", "Over 27.5 | -122", "Lauri Markkanen Points + Rebounds + Assists O/U", "BOS Today 21:40 UTA", "[] Kansas City Chiefs | -180", "Moneyline", "Bac Sun 13:00 Lxc", "Over 3.5 | -125", "Connor McDavid Shots on Goal O/U", "EDM Sun 13:00 CGY"];
    const r = slip(...lines);
    expect(r.legs?.map((l) => [l.league, l.event])).toEqual([["nba", "BOS @ UTA"], ["nfl", ""], ["nhl", "EDM @ CGY"]]);
    expect(r).toMatchObject({ event: "3 games", odds: 386 });
    expect(r.notes.join()).toMatch(/too blurry/);
    // The second look can still find it
    const two = parseSlip(lines.join("\n"), lines.join("\n").replace("Bac Sun 13:00 Lxc", "KC\nSun 13:00\nLAC"));
    expect(two.legs?.[1]).toMatchObject({ league: "nfl", event: "KC @ LAC" });
    expect(two.notes).toEqual([]);
  });
  it("reads the first of several bets, and nothing from a screen without one", () => {
    const r = slip("Over 27.5 | -122", "Lauri Markkanen Points O/U", "Wager: $20.00 | To Pay: $36.39", "BOS Today 21:40 UTA", "Bet ID: DK639344436153075400", "Detroit Pistons | -259", "Moneyline", "Wager: $10.00 | To Pay: $13.86", "ORL Today 21:40 DET", "Bet ID: DK639344436153075401");
    expect(r).toMatchObject({ event: "BOS @ UTA", selection: "Lauri Markkanen Over 27.5 Points", stake: 20 });
    expect(r.notes.join()).toMatch(/more than one bet/);
    const none = slip("$10.00 + °", "$0.09 @ Jo", "Play $5+ on Slots or $25+ on", "Available Balance", "Wager $20+ on Casino to earn", "Withdrawable");
    expect([none.odds, none.stake, none.event]).toEqual([undefined, undefined, undefined]);
    // A second look can't turn that screen into a bet either
    const again = parseSlip("$0.09 @ Jo\nAvailable Balance", "Wager $100\nTo Pay: $101.00");
    expect([again.odds, again.stake]).toEqual([undefined, undefined]);
  });
  describe("a mixed parlay with a college team", () => {
    beforeEach(() => { vi.useFakeTimers({ now: new Date("2027-01-02T18:00:00Z"), toFake: ["Date"] }); });
    afterEach(() => { vi.useRealTimers(); });
    const picks = (r: ReturnType<typeof parseSlip>) => r.legs?.map((l) => [l.league, l.event, l.market, l.selection]);
    // Both copied from what the reader made of real screenshots
    it("reads DraftKings' share screen, with its small and garbled team codes", () => {
      const text = ["13:09 TH A", "Share Your Activity", "Your post is ready!", "3 Pick Parlay 1 +245 Open", "JAX Jaguars, Under 13.5, UCLA", "Wager: $20.00 1 To Pay: $69.09", "oO = JAX Jaguars -302", "Moneyline", "W WAS Today 16:30 JAX BB", "-124", "0 e Under 13.5",
        "84 Andrew Nembhard Points O/U", "@ MN Today 19:10 IND /®", "o [] UCLA 229", "Moneyline", "§ ucta Today 18:00 MARY §", "Preview: Recipients see full bet. Hide Stake", "Share", "Copy Save Image Messages More"].join("\n");
      const r = parseSlip(text);
      expect(r).toMatchObject({ market: "Parlay", event: "3 games", odds: 245, stake: 20, result: "pending", missing: [], selection: "3-leg parlay: JAX Jaguars, Andrew Nembhard Under 13.5 Points, UCLA" });
      expect(picks(r)).toEqual([["nfl", "WAS @ JAX", "Moneyline", "JAX Jaguars"], ["nba", "MIN @ IND", "Player prop", "Andrew Nembhard Under 13.5 Points"], ["ncaab", "UCLA @ MARY", "Moneyline", "UCLA"]]);
      expect(r.notes).toEqual([expect.stringMatching(/Check the league on your college picks/)]);
    });
    it("reads a bet slip that hasn't been placed, when only the second look finds every pick", () => {
      const first = ["13:06 1 ‘oA87}", "Bet Slip Clear All £¥", "* $0.09", "Parlay Singles Round Robins", "3 Pick Parlay cashout GO) +245", "© UCLA | Moneyline", "+$1 +$5 +$20", "Place Bet $20.00", "otal Payout: $69.0"].join("\n");
      const second = ["Bet Slip", "Clear All", "Parlay Singles Round Robins", "3 Pick Parlay", "cashout ©)", "+245", "RRAAL dh 4 LLIN NMA S240 20)", "WAS_Commanders @ JAX Jaguars_e Today 16:30", "(> JAX Jaguars | Moneyline", "RAL BELLS L AREAS Ah SES 6", "MIN Timberwolves @ IND_Pacers Today 19:10",
        "(> Under 13.5 | Andrew Nembhard Points O/U", "UCLA @ Maryland_e Today 18:00", "© UCLA | Moneyline", "+$1", "+$5", "+$20", "Place Bet $20.00"].join("\n");
      expect(isComplete(parseSlip(first))).toBe(false);
      const r = parseSlip(first, second);
      expect(r).toMatchObject({ odds: 245, stake: 20, event: "3 games" });
      expect(picks(r)).toEqual([["nfl", "WAS Commanders @ JAX Jaguars", "Moneyline", "JAX Jaguars"], ["nba", "MIN Timberwolves @ IND Pacers", "Player prop", "Andrew Nembhard Under 13.5 Points"], ["ncaab", "UCLA @ Maryland", "Moneyline", "UCLA"]]);
      expect(r.notes.join()).toMatch(/hasn't been placed yet/);
    });
    it("leaves a game blank rather than reuse the one before", () => {
      const r = slip("Bet Slip Clear All", "2 Pick Parlay +167", "WAS Commanders @ JAX Jaguars Today 16:30", "JAX Jaguars | Moneyline", "Under 13.5 | Andrew Nembhard Points O/U", "Place Bet $10.00");
      expect(picks(r)?.map((l) => l[1])).toEqual(["WAS Commanders @ JAX Jaguars", ""]);
      // Notre Dame isn't Indiana with a letter missing
      expect(slip("2 Pick Parlay +167 Open", "Miami", "Moneyline", "ND Today 16:30 MIA", "UCLA", "Moneyline", "UCLA Today 18:00 MARY", "Wager: $10.00 | To Pay: $26.70").legs?.[0].event).toBe("ND @ MIA");
    });
  });
  it("copes with long junk", () => {
    const start = Date.now();
    parseSlip("a @ b vs c ".repeat(5000));
    parseSlip("Mon ".repeat(5000));
    expect(Date.now() - start).toBeLessThan(1000);
  });
});
