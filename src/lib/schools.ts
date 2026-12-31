import { COLLEGE } from "./college-colors";

/** Names that capitalizing each word gets wrong. */
const WRITTEN: Record<string, string> = {
  "alabama am": "Alabama A&M", "am corpus christi": "Texas A&M-Corpus Christi", "app state": "App State", "army west point": "Army", "boston u": "Boston University", "bethune cookman": "Bethune-Cookman", byu: "BYU",
  "csu bakersfield": "CSU Bakersfield", csun: "CSUN", depaul: "DePaul", "east texas am": "East Texas A&M", etsu: "ETSU", fdu: "FDU", fgcu: "FGCU", fiu: "FIU", "florida am": "Florida A&M", "gardner webb": "Gardner-Webb",
  "iu indy": "IU Indy", "le moyne": "Le Moyne", liu: "LIU", "lmu ca": "Loyola Marymount", lsu: "LSU", "loyola chicago": "Loyola Chicago", mcneese: "McNeese", "miami fl": "Miami", "miami oh": "Miami (OH)",
  "mississippi valley": "Mississippi Valley State", "mount state marys": "Mount St. Mary's", "n c at": "North Carolina A&T", "n c central": "North Carolina Central", "nc state": "NC State", niu: "Northern Illinois", njit: "NJIT",
  "prairie view": "Prairie View A&M", "queens nc": "Queens", "saint bonaventure": "St. Bonaventure", "saint francis": "Saint Francis", "saint johns ny": "St. John's", "saint josephs": "Saint Joseph's", "saint marys ca": "Saint Mary's",
  "saint peters": "Saint Peter's", "saint thomas mn": "St. Thomas", "seattle u": "Seattle", sfa: "Stephen F. Austin", siue: "SIUE", smu: "SMU", "southern california": "USC", "southern u": "Southern", tcu: "TCU", "texas am": "Texas A&M",
  uab: "UAB", ualbany: "UAlbany", "uc davis": "UC Davis", "uc irvine": "UC Irvine", "uc riverside": "UC Riverside", "uc san diego": "UC San Diego", "uc santa barbara": "UC Santa Barbara", ucf: "UCF", ucla: "UCLA", uconn: "UConn",
  uic: "UIC", uiw: "Incarnate Word", ulm: "UL Monroe", "umass lowell": "UMass Lowell", massachusetts: "UMass", umbc: "UMBC", umes: "Maryland Eastern Shore", "unc asheville": "UNC Asheville", "unc greensboro": "UNC Greensboro", uncw: "UNCW",
  uni: "Northern Iowa", unlv: "UNLV", "usc upstate": "USC Upstate", "ut arlington": "UT Arlington", "ut martin": "UT Martin", utep: "UTEP", utrgv: "UTRGV", utsa: "UTSA", vcu: "VCU", vmi: "VMI", "william mary": "William & Mary",
  pittsburgh: "Pitt", "arkansas pine bluff": "Arkansas-Pine Bluff",
};

/** The ones most people look for. Every other school is one tap or a search away. */
const POPULAR = new Set(("illinois,indiana,iowa,maryland,michigan,michigan state,minnesota,nebraska,northwestern,ohio state,oregon,penn state,purdue,rutgers,southern california,ucla,washington,wisconsin," +
  "alabama,arkansas,auburn,florida,georgia,kentucky,lsu,ole miss,mississippi state,missouri,oklahoma,south carolina,tennessee,texas,texas am,vanderbilt," +
  "clemson,duke,florida state,louisville,miami fl,north carolina,nc state,notre dame,pittsburgh,syracuse,virginia,virginia tech," +
  "arizona,arizona state,baylor,byu,cincinnati,colorado,houston,iowa state,kansas,kansas state,oklahoma state,tcu,texas tech,utah,west virginia," +
  "uconn,gonzaga,villanova,temple,saint johns ny").split(","));

export interface School {
  name: string;
  isPopular: boolean;
}

const title = (key: string) => key.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ").replace(/\bOf\b/g, "of");

/** Every Division I school, by name. */
export const SCHOOLS: School[] = COLLEGE.trim().split("\n").map((line) => {
  const key = line.split("=")[0].split("|")[0];
  return { name: WRITTEN[key] ?? title(key), isPopular: POPULAR.has(key) };
}).sort((x, y) => x.name.localeCompare(y.name));
