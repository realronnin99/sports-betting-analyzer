import type { Metadata } from "next";
import Link from "next/link";
import { InjurySource } from "@/components/injury-report";
import { PageHeader } from "@/components/ui";
import { getProvider } from "@/lib/data";
import { TEAM_LEAGUES } from "@/lib/leagues";

export const metadata: Metadata = { title: "How the numbers work" };

function Block({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-8 max-w-2xl scroll-mt-20">
      <h2 className="mb-2 text-lg font-semibold">{title}</h2>
      <div className="grid gap-3 text-sm leading-relaxed text-muted">{children}</div>
    </section>
  );
}

export default function MethodologyPage() {
  const { info } = getProvider();
  return (
    <>
      <PageHeader title="How the numbers work">What each figure means, how it&apos;s calculated, and where it falls short.</PageHeader>
      <Link href="/calculator" className="btn">Open the odds calculator</Link>
      <Block id="data" title="Where the data comes from">
        {info.isSimulated ? (
          <>
            <p><strong className="text-ink">Everything on screen is simulated.</strong> Scores, schedules, statistics and prices come from a random number generator. Team names are real so the app is easy to read, but the numbers say nothing about those teams.</p>
            <p>Players and sportsbooks are fictional. Game dates move forward each day so there&apos;s always something to explore. Don&apos;t use any of it to place a bet.</p>
          </>
        ) : <p>Data is supplied by {info.name}. Always confirm prices with the sportsbook, because odds move quickly.</p>}
      </Block>
      <Block title="Implied probability and fair price">
        <p>Odds of −110 need a 52.4% win rate to break even. That&apos;s the implied probability. Both sides add up to more than 100%, and the excess is the book&apos;s margin.</p>
        <p>The fair price scales both sides back to 100%, then averages the books offering the most common line, or the middle line when they all differ. It&apos;s the market&apos;s estimate, not the truth.</p>
      </Block>
      <Block title="Price arrows">
        <p>Each sportsbook&apos;s price is compared with the same book&apos;s price at the check before. An up arrow means the bet is better for you than it was: it pays more, or the spread or total is more favorable. A down arrow means it&apos;s worse. Two-way arrows mean a better line came with a lower payout, or the reverse.</p>
        <p>Prices are checked about once a day, so moves in between aren&apos;t shown. Fights are checked on Wednesdays, Fridays and Saturdays, the WNBA on days with a game, and a sport with no games in the next five days once a week. Prices more than a day old say when they&apos;re from. An arrow says what changed. It doesn&apos;t say who will win.</p>
      </Block>
      <Block title="My sportsbooks">
        <p>Every sportsbook is on until you turn one off. The ones you turn off are hidden and don&apos;t count toward best prices. When none of the others has a price, a hidden one can still show, marked &ldquo;turned off&rdquo;. Fair chances always average every sportsbook, because more prices make a better estimate.</p>
      </Block>
      <Block title="Slip Check">
        <p>Each pick is compared with every listed sportsbook at the same line. A bet&apos;s average cost is the gap between its odds and the fair price. &ldquo;Normal&rdquo; means it costs no more than about 6.5% per pick, close to a standard −110 bet.</p>
        <p>A parlay&apos;s chance is its picks&apos; chances multiplied together, which only works for different games. Prices are checked about once a day, so yours may have moved since.</p>
      </Block>
      <Block title="Promo helper">
        <p>A bonus bet&apos;s winnings are paid but the bonus isn&apos;t, so it&apos;s worth less than its face value. The suggested games compare who wins at one sportsbook with the other team at another, using prices no more than about a day old. Odds longer than +400 are left out because the second bet gets large. So are pairs that look too good, since one price is usually out of date.</p>
        <p>A boost is judged against the fair chance from both sides&apos; usual odds, so better than usual can still be a bad price. The amounts for the second bet only hold if both bets are accepted at the odds shown. A tie or a canceled game is settled by each sportsbook&apos;s own rules.</p>
      </Block>
      <Block title="Game projections">
        <p>Each team&apos;s expected score combines its scoring average with what its opponent allows. Both are pulled toward the league average, because ten games is a small sample. Home advantage is then added.</p>
        <p>The model ignores injuries, weather, rest, lineups and strength of schedule. Low-scoring sports fit its bell-curve assumption less well. It hasn&apos;t been tested against real results.</p>
        <div className="card overflow-x-auto">
          <table className="w-full">
            <thead><tr className="border-b border-line"><th scope="col" className="th">Assumptions</th><th scope="col" className="th text-right">Avg score</th><th scope="col" className="th text-right">Margin spread</th><th scope="col" className="th text-right">Home edge</th></tr></thead>
            <tbody>{TEAM_LEAGUES.map((l) => (
              <tr key={l.id} className="border-b border-line last:border-0"><th scope="row" className="td text-left font-medium text-ink">{l.label}</th><td className="td text-right tabular-nums">{l.avgScore}</td><td className="td text-right tabular-nums">±{l.marginSd}</td><td className="td text-right tabular-nums">{l.homeAdvantage}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <p>These are rough round numbers, not measurements. &ldquo;Margin spread&rdquo; is one standard deviation.</p>
      </Block>
      <Block title="Injury reports">
        <p>NFL games show the teams&apos; official injury reports, which update once a day. &ldquo;Questionable&rdquo; means it&apos;s uncertain whether the player will play, and &ldquo;Doubtful&rdquo; means it&apos;s unlikely. Changes shortly before kickoff aren&apos;t included. <InjurySource />. We shorten the wording.</p>
        <p>The projections don&apos;t use these reports. Other sports don&apos;t have one here, because we haven&apos;t found a source we&apos;re free to use.</p>
      </Block>
      <Block title="Player projections">
        <p>The projected average weights recent games more: a game eight back counts half as much as the latest. The chance of going over a line comes from how much the player&apos;s own results vary. It uses about ten games and skips any where the player recorded nothing, which can hide a rare true zero.</p>
      </Block>
      <Block title="Reading the 80% ranges">
        <p>On scores and player stats, the range covers about 8 in 10 outcomes if the model is right. On probabilities, it shows how much the estimate could move because so few games are available.</p>
        <p>Neither range covers the model itself being wrong, so real uncertainty is wider. When the market sits inside the range, there&apos;s no meaningful disagreement. When it sits outside, the market usually knows something the model doesn&apos;t.</p>
      </Block>
      <Block title="Your results">
        <p>Return on stakes is profit divided by settled stakes, with pushes included. Win rates over a few dozen bets are mostly luck.</p>
        <p>A losing bonus bet counts as $0, because it wasn&apos;t your money. A winning one adds to your profit, but isn&apos;t part of your return or your spending limit.</p>
        <p>The closing price is the last one the app saw before the game started, up to 12 hours earlier. It fills in for winners, spreads and totals when someone opens the app that day, using your sportsbook&apos;s price or the middle of the others. If the line moved, there&apos;s nothing fair to compare, so it stays empty. You can also type one in yourself.</p>
        <p>Doing better than closing means your price needed fewer wins to break even. That&apos;s often an early sign of good betting, though not a promise of profit.</p>
        <p>The winning and losing groups need at least five settled bets each. &ldquo;Probably more than luck&rdquo; means the 80% range of your win rate doesn&apos;t reach the rate you needed to break even. With many groups, one or two can still get there by chance.</p>
      </Block>
      <Block title="Honest Mirror">
        <p>It adds up your settled bets again without the kinds you take out. &ldquo;Biggest bets&rdquo; are at least twice your middle stake. Bonus bets are left out. It says what did happen, not what would happen next time.</p>
      </Block>
      <Block title="Proven records">
        <p>The server stamps the time, refuses games that have started, and refuses odds more than 5% above the best payout it can see. Every pick counts as one unit, and results come from final scores the next morning. Picks can&apos;t be changed one by one, but the owner can delete the whole record.</p>
      </Block>
      <Block title="Staying in control">
        <p>Most people who bet lose money over time. Set a limit before you start and never chase losses. In the US, free and confidential help is available at 1-800-GAMBLER.</p>
      </Block>
    </>
  );
}
