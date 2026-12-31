"use client";

import { APP_NAME } from "@/lib/brand";
import { Bell, BookOpen, Calculator, CalendarDays, Gift, Layers, Landmark, LayoutDashboard, Menu, Scale, ShieldCheck, Sparkles, Star, UserRound, UsersRound, Wallet, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Logo } from "./logo";
import { LinkHint } from "./link-hint";

const MAIN = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/games", label: "Games", icon: CalendarDays },
  { href: "/props", label: "Props", icon: UserRound },
  { href: "/odds", label: "Odds", icon: Scale },
  { href: "/bets", label: "Bets", icon: Wallet },
];
const EXTRA = [
  { href: "/check", label: "Slip Check", icon: ShieldCheck },
  { href: "/parlay", label: "Parlay", icon: Layers },
  { href: "/promos", label: "Promos", icon: Gift },
  { href: "/calculator", label: "Calculator", icon: Calculator },
  { href: "/sportsbooks", label: "My books", icon: Landmark },
  { href: "/friends", label: "Friends", icon: UsersRound },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/methodology", label: "Methods", icon: BookOpen },
];
/** A thin line above these splits the side menu into groups. */
const STARTS_GROUP = ["/check", "/sportsbooks", "/methodology"];

/** What doesn't fit in the phone's bottom bar. */
const MORE = [
  { title: "Before you bet", items: [
    { href: "/check", label: "Slip Check", icon: ShieldCheck },
    { href: "/parlay", label: "Parlay builder", icon: Layers },
    { href: "/promos", label: "Promo helper", icon: Gift },
    { href: "/calculator", label: "Calculator", icon: Calculator },
  ] },
  { title: "Yours", items: [
    { href: "/sportsbooks", label: "My sportsbooks", icon: Landmark },
    { href: "/teams", label: "My teams", icon: Star },
    { href: "/friends", label: "Friends", icon: UsersRound },
    { href: "/alerts", label: "Alerts", icon: Bell },
  ] },
  { title: "Help", items: [
    { href: "/methodology", label: "How it works", icon: BookOpen },
    { href: "/?tour", label: "Take the tour", icon: Sparkles },
  ] },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

/** Slides the next page in from the side its tab is on. Cleared so later changes on the page don't slide too. */
let clearing: ReturnType<typeof setTimeout> | undefined;
function slide(path: string, href: string) {
  const [from, to] = [path, href].map((p) => [...MAIN, ...EXTRA].findIndex((i) => isActive(p, i.href)));
  if (from === to) return;
  document.documentElement.dataset.slide = from < 0 || from < to ? "right" : "left";
  clearTimeout(clearing);
  clearing = setTimeout(() => { delete document.documentElement.dataset.slide; }, 1200);
}

type NavProps = { hasProps: boolean };
const visible = (items: typeof MAIN, hasProps: boolean) => items.filter((i) => hasProps || i.href !== "/props");

export function SideNav({ hasProps }: NavProps) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-y-0 left-0 z-30 hidden w-20 flex-col gap-1 overflow-y-auto border-r border-line bg-card/85 px-2 backdrop-blur-lg pt-[calc(1rem+env(safe-area-inset-top))] md:flex lg:w-56 lg:px-3">
      <Link href="/" className="mb-4 flex min-h-11 items-center justify-center gap-2.5 text-lg font-semibold lg:justify-start lg:px-2">
        <Logo />
        <span className="sr-only lg:not-sr-only">{APP_NAME}</span>
      </Link>
      {[...visible(MAIN, hasProps), ...EXTRA].map(({ href, label, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            onClick={() => slide(path, href)}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium whitespace-nowrap lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm ${
              active ? "bg-accent-soft text-accent" : "text-muted hover:bg-raised hover:text-ink"
            } ${STARTS_GROUP.includes(href) ? "mt-3 before:absolute before:inset-x-3 before:-top-2 before:border-t before:border-line" : ""}`}
          >
            <Icon className="size-5" aria-hidden="true" />
            {label}
            <LinkHint />
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ hasProps }: NavProps) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-card/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
      {visible(MAIN, hasProps).map(({ href, label, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            onClick={() => slide(path, href)}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? "text-accent" : "text-muted"}`}
          >
            <span className={`relative flex h-7 w-12 items-center justify-center rounded-full transition-colors ${active ? "bg-accent-soft" : ""}`}><Icon className="size-5" aria-hidden="true" /><LinkHint /></span>
            {label === "Dashboard" ? "Home" : label}
          </Link>
        );
      })}
      <MoreMenu path={path} />
    </nav>
  );
}

function MoreMenu({ path }: { path: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const isHere = MORE.flatMap((g) => g.items).some((i) => !i.href.includes("?") && isActive(path, i.href));
  const close = () => dialog.current?.close();
  useEffect(() => {
    // Turning a small tablet hides this bar. A menu left open inside it would be invisible yet still block every tap.
    const wide = matchMedia("(min-width: 48rem)");
    const onTurn = () => { if (wide.matches) dialog.current?.close(); };
    wide.addEventListener("change", onTurn);
    return () => wide.removeEventListener("change", onTurn);
  }, []);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className={`flex min-h-16 flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-[11px] font-medium ${isHere ? "text-accent" : "text-muted"}`}>
        <span className={`flex h-7 w-12 items-center justify-center rounded-full ${isHere ? "bg-accent-soft" : ""}`}><Menu className="size-5" aria-hidden="true" /></span>
        More
      </button>
      {/* Taps on the dimmed page land on the dialog itself. */}
      <dialog ref={dialog} aria-label="More" onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        className="more-menu mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-line bg-card text-ink">
        <div className="px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">More</h2><button type="button" aria-label="Close" onClick={close} className="-mr-2 flex size-11 cursor-pointer items-center justify-center text-muted hover:text-ink"><X className="size-5" aria-hidden="true" /></button></div>
          {MORE.map(({ title, items }) => (
            <section key={title} aria-label={title} className="mt-3 first-of-type:mt-0">
              <h3 className="mb-1.5 text-sm text-muted">{title}</h3>
              <ul className="grid grid-cols-2 gap-2">
            {items.map(({ href, label, icon: Icon }) => {
              const active = !href.includes("?") && isActive(path, href);
              return <li key={href} className="grid"><Link href={href} onClick={() => { slide(path, href); close(); }} aria-current={active ? "page" : undefined} className={`flex min-h-14 items-center gap-3 rounded-xl border px-3 text-sm font-medium ${active ? "border-accent bg-accent-soft text-accent" : "border-line bg-raised"}`}><Icon className={`size-5 shrink-0 ${active ? "" : "text-muted"}`} aria-hidden="true" />{label}</Link></li>;
            })}
              </ul>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
