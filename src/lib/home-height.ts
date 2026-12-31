export const HEIGHT_KEY = "betorbit.home.v1";

/** Runs before the first paint, so the space kept for the cards below matches what this person saw last time. */
export const HOME_SCRIPT = `try{var v=localStorage.getItem("${HEIGHT_KEY}"),h=+v;if(v&&h>=0&&h<4e3)document.documentElement.style.setProperty("--home-top",h+"px")}catch(e){}`;
