import type { LeagueId, StatKind } from "../../types";

/** Fictional sportsbooks, so invented prices are never attributed to a real one. */
export const BOOKS = [
  { bookId: "a", bookName: "Book A" },
  { bookId: "b", bookName: "Book B" },
  { bookId: "c", bookName: "Book C" },
  { bookId: "d", bookName: "Book D" },
];

/** Real team names, invented numbers. Listed as [abbreviation, name], away/home pairs. */
export const TEAMS: Record<LeagueId, [string, string][]> = {
  nfl: [["BUF", "Buffalo Bills"], ["KC", "Kansas City Chiefs"], ["PHI", "Philadelphia Eagles"], ["DAL", "Dallas Cowboys"], ["SF", "San Francisco 49ers"], ["SEA", "Seattle Seahawks"], ["DET", "Detroit Lions"], ["GB", "Green Bay Packers"]],
  nba: [["BOS", "Boston Celtics"], ["NYK", "New York Knicks"], ["DEN", "Denver Nuggets"], ["LAL", "Los Angeles Lakers"], ["MIL", "Milwaukee Bucks"], ["CLE", "Cleveland Cavaliers"], ["OKC", "Oklahoma City Thunder"], ["DAL", "Dallas Mavericks"]],
  mlb: [["NYY", "New York Yankees"], ["BOS", "Boston Red Sox"], ["LAD", "Los Angeles Dodgers"], ["SD", "San Diego Padres"], ["ATL", "Atlanta Braves"], ["PHI", "Philadelphia Phillies"], ["HOU", "Houston Astros"], ["TEX", "Texas Rangers"]],
  nhl: [["TOR", "Toronto Maple Leafs"], ["BOS", "Boston Bruins"], ["EDM", "Edmonton Oilers"], ["COL", "Colorado Avalanche"], ["NYR", "New York Rangers"], ["CAR", "Carolina Hurricanes"], ["VGK", "Vegas Golden Knights"], ["DAL", "Dallas Stars"]],
  ncaaf: [["MICH", "Michigan Wolverines"], ["OSU", "Ohio State Buckeyes"], ["ALA", "Alabama Crimson Tide"], ["UGA", "Georgia Bulldogs"], ["TEX", "Texas Longhorns"], ["OU", "Oklahoma Sooners"], ["ORE", "Oregon Ducks"], ["PSU", "Penn State Nittany Lions"]],
  ncaab: [["DUKE", "Duke Blue Devils"], ["UNC", "North Carolina Tar Heels"], ["KU", "Kansas Jayhawks"], ["UK", "Kentucky Wildcats"], ["CONN", "UConn Huskies"], ["GONZ", "Gonzaga Bulldogs"], ["HOU", "Houston Cougars"], ["PUR", "Purdue Boilermakers"]],
  wnba: [["IND", "Indiana Fever"], ["LVA", "Las Vegas Aces"], ["NYL", "New York Liberty"], ["MIN", "Minnesota Lynx"], ["PHX", "Phoenix Mercury"], ["SEA", "Seattle Storm"], ["ATL", "Atlanta Dream"], ["GSV", "Golden State Valkyries"]],
  // Invented numbers would be about real people, so the demo has no fights.
  mma: [],
};

/** How far apart simulated team strengths are, and days between games. */
export const SIM: Record<LeagueId, { talentSd: number; restDays: number }> = {
  nfl: { talentSd: 4, restDays: 7 },
  nba: { talentSd: 4.5, restDays: 2 },
  mlb: { talentSd: 0.6, restDays: 1 },
  nhl: { talentSd: 0.4, restDays: 2 },
  ncaaf: { talentSd: 6, restDays: 7 },
  ncaab: { talentSd: 5, restDays: 3 },
  wnba: { talentSd: 4, restDays: 3 },
  mma: { talentSd: 0, restDays: 1 },
};

export interface PropSpec {
  stat: string;
  kind: StatKind;
  /** Range of simulated per-game averages. */
  avg: [number, number];
  /** Game-to-game spread as a fraction of the average (yardage only). */
  cv?: number;
}

export const ROSTER: Record<LeagueId, { position: string; props: PropSpec[] }[]> = {
  nfl: [
    { position: "QB", props: [{ stat: "Passing yards", kind: "continuous", avg: [200, 285], cv: 0.27 }, { stat: "Passing TDs", kind: "count", avg: [1.1, 2.2] }] },
    { position: "RB", props: [{ stat: "Rushing yards", kind: "continuous", avg: [45, 90], cv: 0.42 }] },
    { position: "WR", props: [{ stat: "Receiving yards", kind: "continuous", avg: [45, 90], cv: 0.45 }, { stat: "Receptions", kind: "count", avg: [3.5, 7] }] },
  ],
  nba: [
    { position: "G", props: [{ stat: "Points", kind: "count", avg: [17, 29] }, { stat: "Assists", kind: "count", avg: [4, 9] }, { stat: "Three-pointers", kind: "count", avg: [1.8, 3.8] }] },
    { position: "F", props: [{ stat: "Points", kind: "count", avg: [13, 26] }, { stat: "Rebounds", kind: "count", avg: [5, 11] }] },
  ],
  mlb: [
    { position: "SP", props: [{ stat: "Strikeouts", kind: "count", avg: [4.2, 7.8] }] },
    { position: "OF", props: [{ stat: "Total bases", kind: "count", avg: [1.2, 2.1] }, { stat: "Hits", kind: "count", avg: [0.8, 1.2] }] },
  ],
  nhl: [
    { position: "C", props: [{ stat: "Shots on goal", kind: "count", avg: [2.2, 4.2] }, { stat: "Points", kind: "count", avg: [0.6, 1.3] }] },
    { position: "G", props: [{ stat: "Saves", kind: "count", avg: [23, 30] }] },
  ],
  ncaaf: [
    { position: "QB", props: [{ stat: "Passing yards", kind: "continuous", avg: [190, 290], cv: 0.3 }] },
    { position: "RB", props: [{ stat: "Rushing yards", kind: "continuous", avg: [55, 105], cv: 0.42 }] },
    { position: "WR", props: [{ stat: "Receiving yards", kind: "continuous", avg: [45, 90], cv: 0.48 }] },
  ],
  ncaab: [
    { position: "G", props: [{ stat: "Points", kind: "count", avg: [11, 20] }, { stat: "Assists", kind: "count", avg: [2.5, 6] }] },
    { position: "F", props: [{ stat: "Rebounds", kind: "count", avg: [5, 9.5] }] },
  ],
  wnba: [
    { position: "G", props: [{ stat: "Points", kind: "count", avg: [12, 23] }, { stat: "Assists", kind: "count", avg: [3, 8] }] },
    { position: "F", props: [{ stat: "Points", kind: "count", avg: [11, 22] }, { stat: "Rebounds", kind: "count", avg: [5, 10] }] },
  ],
  mma: [],
};

/** Fictional players: invented statistics are never attached to a real athlete. */
export const FIRST_NAMES = ["Dax", "Corvin", "Teo", "Bram", "Jarek", "Osric", "Kellan", "Zeph", "Ansel", "Rourke", "Idris", "Lucan", "Matteo", "Nico", "Quill", "Stellan", "Thane"];
export const LAST_NAMES = ["Marrowby", "Fenwright", "Oakhollow", "Tressler", "Vandermoor", "Quillfeather", "Brightwater", "Stonemere", "Halloran-Pike", "Ashgrove", "Wexcombe", "Larkspur", "Thornbury"];
