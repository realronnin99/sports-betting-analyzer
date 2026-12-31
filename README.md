# OddsOrbit: sports betting analytics

A mobile-friendly dashboard for comparing odds, studying matchups and player props, and tracking bets across the NFL, NBA, WNBA, MLB, NHL, UFC/MMA, and college football and basketball.

> **Sports data is simulated unless you turn on real odds (below).** In sample mode, team names are real, but scores, statistics, schedules and prices are randomly generated. The players and sportsbooks are fictional. Nothing here is betting advice, and no outcome is guaranteed.

## Preview it

### On an iPhone, iPad or any browser (easiest)

Vercel is a hosting service with a free plan for personal projects.

1. Go to [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. Choose **Import** next to `sports-betting-analyzer`. If it isn't listed, let Vercel access the repository when prompted.
3. Leave every setting as it is and choose **Deploy**.
4. Open the link you get. On iPhone or iPad, use Safari's **Share > Add to Home Screen** to keep it like an app.

Vercel publishes the `main` branch as your main site. Other branches get their own preview links under **Deployments**.

### On your computer

1. Install the LTS version of [Node.js](https://nodejs.org) (22 or newer).
2. On GitHub, pick the branch you want, then choose **Code > Download ZIP** and unzip it.
3. Open a terminal in that folder and run:

   ```bash
   npm install
   npm run dev
   ```

4. Open <http://localhost:3000>. Press `Ctrl+C` in the terminal to stop.

## What's inside

| Page | What it does |
| --- | --- |
| Dashboard | Your results and open bets, games for the teams you follow, the day's best-priced bets, upcoming games and model disagreements; switch between five color themes |
| Games | Matchups with projections, 80% ranges, recent form and every book's prices |
| Props | Player history, hit rates and projections, with search, and buttons that move the line up and down |
| Odds | Side-by-side moneyline, spread and total prices from every sportsbook both feeds cover |
| Bets | Scan a photo of a bet slip or add bets by hand, including parlays pick by pick; set a spending limit; see profit, win rate and where you win and lose; look back week by week; back up, restore and sync |
| My sportsbooks | All on by default. Turn off any you don't want to see |
| Slip Check | Scan or type a bet before placing it to see its average cost, fair chance and which book pays more |
| Parlay builder | Tap prices anywhere to combine them, then see which sportsbook pays the most and the fair chance |
| Promo helper | What a bonus bet or odds boost is really worth, which games to use a bonus on, and how much to bet on the other side |
| Leaderboard | Ranks you and the friends you follow by locked picks |
| Alerts | Phone notifications when a bet settles, a friend locks a pick, a pick still needs locking or a watched price comes in |
| Honest Mirror | Your settled bets replayed without parlays, props or other habits |
| Proven record | A shareable page of picks the server locked before their games; needs real data and the database below |
| Calculator | Implied probability, the book's margin and expected value |
| Methods | How each number is calculated and its limits |

Bets are stored in the browser you use, so save a backup from the Bets page. They sync between devices once you [turn on sync](#turning-on-sync).

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run locally with live reload |
| `npm test` | Run the tests |
| `npm run lint` | Check code style |
| `npm run typecheck` | Check types |
| `npm run build` then `npm start` | Build and run the production version |

## Turning on real odds

Real games and odds come from [The Odds API](https://the-odds-api.com), which has a free plan.

1. In Vercel, open the project, then **Settings > Environment Variables**.
2. Add `DATA_PROVIDER` with the value `live`, and `ODDS_API_KEY` with your key. Choose **Production** only, so previews don't use your credits.
3. Open **Deployments**, choose the latest one, and select **Redeploy**.

Each league refreshes at most once a day, when someone first visits from about four hours before most of its games. That fits the free plan's 500 monthly credits. Only US-licensed books are shown. Projections stay hidden until a source of past results is connected.

### Real player props

Props come from [SportsGameOdds](https://sportsgameodds.com), which also has a free plan. Add `SPORTSGAMEODDS_API_KEY` in the same place, then redeploy. Without it, the Props page is hidden. Each league is downloaded at most once a day, after 17:00 UTC, and only for games starting soon, to fit 2,500 games a month. College basketball is limited to 15 games a day.

The same key settles tracked bets from final scores, the morning after each game. Only days with open bets are downloaded. College basketball, the WNBA and fights are settled by hand, and the last two have no player props on the free plan.

A player's recent games load only when someone chooses "Show recent games". Each lookup uses up to 12 of the monthly allowance and is kept for two days.

### NFL injury reports

NFL games show the teams' official injury reports from [nflverse](https://github.com/nflverse/nflverse-data), updated daily. It needs no key. The data is licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), so keep the credit on every page that shows it.

## Turning on sync

Sync needs a small online database. Without one, the app hides it.

1. In Vercel, open the project, then **Storage**, and create an **Upstash for Redis** database on the free plan.
2. Connect it to the project for **Production**. Vercel adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` for you.
3. Redeploy.
4. On the Bets page, select **Turn on sync**, then enter the code on your other device.

There are no accounts. The code encrypts the bets before they leave the device, so the database holds only unreadable text. Copies unused for 400 days are deleted.

## Proven records

These need the same setup as the shared pick record below, and turn on by themselves when it exists. The server sets the time, checks the odds and grades results. Stakes are never sent, and only a hash of the owner's key is stored. Sync carries the key to the owner's other devices.

## The shared pick record

With real odds, player props and the database above, the app keeps one record of its "Best value" picks that every visitor sees. `vercel.json` checks for picks at set hours each day, which Vercel's free plan allows. These reuse each league's one daily price check. Shortly before a pick's game, one more small check (1 credit per bet type) finds the closing price, but only when enough credits would be left for the rest of the month.

## Going public

- **Name:** change `APP_NAME` in `src/lib/brand.ts` to rename the app everywhere.
- **Contact:** set `CONTACT_EMAIL` in Vercel and redeploy to show it on the Privacy and Terms pages. Use an address made for the app, since everyone can see it.
- **Privacy:** `src/app/privacy/page.tsx` describes what the code does today. Update it before adding analytics, ads, accounts or payments.
- **Hosting:** Vercel's free plan is for non-commercial use, so move to a paid plan before earning anything.
- **Removing a proven record:** delete the key `record:` followed by the id in its address, in the Upstash data browser.

## Adding another data source

Every page reads through one interface, `SportsDataProvider` in `src/lib/data/provider.ts`.

1. Create `src/lib/data/<name>/provider.ts` that implements it and converts the vendor's responses into the types in `src/lib/types.ts`.
2. Set `info.isSimulated` to `false` only if all of its numbers come from a real feed. This flag controls every sample-data label.
3. Add it to `PROVIDERS` in `src/lib/data/index.ts`.
4. Set `DATA_PROVIDER` and your API key in `.env.local`, or in your host's environment settings. Never prefix a key with `NEXT_PUBLIC_`, which would expose it to visitors, and never commit it.

Cache vendor responses, since most odds APIs limit requests. An unknown `DATA_PROVIDER` stops with an error rather than quietly showing simulated numbers.

Before relying on projections, replace the assumptions in `src/lib/leagues.ts` with values fitted to real results, and backtest the models in `src/lib/model/`.

## Responsible gambling

Bet only where it's legal and only what you can afford to lose. In the US, call 1-800-GAMBLER for free, confidential help.

## Running it

- **Is it working?** `/api/health` answers 200 when prices and storage work, and 503 when they don't. Point a free uptime monitor at it to get an email when something breaks. It never uses up data allowance.
- **Logs:** errors are in the host's logs. They never contain keys, bets or addresses.
- **Undo a release:** in Vercel, open Deployments, choose the last good one, and select Instant Rollback. Bets live on each person's device, so a rollback doesn't touch them.
- **Checks:** GitHub runs the linter, types, tests, build and a dependency audit on every pull request.
