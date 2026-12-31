"use client";

import { APP_NAME } from "@/lib/brand";
import { BookOpen, Calculator, CalendarDays, Layers, LayoutDashboard, Scale, ShieldCheck, UserRound, UsersRound, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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
  { href: "/friends", label: "Friends", icon: UsersRound },
  { href: "/calculator", label: "Calculator", icon: Calculator },
  { href: "/methodology", label: "Methods", icon: BookOpen },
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
    <nav aria-label="Main" className="fixed inset-y-0 left-0 z-30 hidden w-20 flex-col gap-1 border-r border-line bg-card/85 px-2 backdrop-blur-lg pt-[calc(1rem+env(safe-area-inset-top))] md:flex lg:w-56 lg:px-3">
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
            }`}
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
            <span className={`relative flex h-7 w-14 items-center justify-center rounded-full transition-colors ${active ? "bg-accent-soft" : ""}`}><Icon className="size-5" aria-hidden="true" /><LinkHint /></span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
