import { APP_NAME } from "@/lib/brand";
import { Logo } from "./logo";

/**
 * Runs before the first paint. The opening plays once each time the app is opened: not when a page reloads,
 * and not for newcomers, whose welcome screen plays it instead.
 */
export const SPLASH_SCRIPT = `try{var s=sessionStorage;if(!s.getItem("betorbit.opened")&&localStorage.getItem("betorbit.age.v1")==="true")document.documentElement.dataset.opening="";s.setItem("betorbit.opened","1")}catch(e){}`;

/** The logo drawing itself as the app opens. It's only CSS, so it always clears, even if scripts are slow. */
export function Splash() {
  return (
    <div aria-hidden="true" className="splash">
      <Logo draws className="size-24" />
      <span className="splash-name text-2xl font-bold tracking-tight">{APP_NAME}</span>
    </div>
  );
}
