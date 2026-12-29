"use client";

import { BookOpen, Calculator, CalendarDays, LayoutDashboard, Scale, UserRound, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const MAIN = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/games", label: "Games", icon: CalendarDays },
  { href: "/props", label: "Props", icon: UserRound },
  { href: "/odds", label: "Odds", icon: Scale },
  { href: "/bets", label: "Bets", icon: Wallet },
];
const EXTRA = [
  { href: "/calculator", label: "Calculator", icon: Calculator },
  { href: "/methodology", label: "Methods", icon: BookOpen },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

type NavProps = { hasProps: boolean };
const visible = (items: typeof MAIN, hasProps: boolean) => items.filter((i) => hasProps || i.href !== "/props");

export function SideNav({ hasProps }: NavProps) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-y-0 left-0 z-30 hidden w-20 flex-col gap-1 border-r border-line bg-card px-2 pt-[calc(1rem+env(safe-area-inset-top))] md:flex lg:w-56 lg:px-3">
      <Link href="/" className="mb-4 flex min-h-11 items-center justify-center gap-2.5 text-lg font-semibold lg:justify-start lg:px-2">
        <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#12332a" />
          <path d="M7 21l6-7 5 4 7-9" fill="none" stroke="#3ddc97" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="sr-only lg:not-sr-only">LineScope</span>
      </Link>
      {[...visible(MAIN, hasProps), ...EXTRA].map(({ href, label, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[11px] font-medium lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm ${
              active ? "bg-accent-soft text-accent" : "text-muted hover:bg-raised hover:text-ink"
            }`}
          >
            <Icon className="size-5" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomNav({ hasProps }: NavProps) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
      {visible(MAIN, hasProps).map(({ href, label, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? "text-accent" : "text-muted"}`}
          >
            <Icon className="size-5" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
