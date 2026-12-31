import { APP_NAME } from "@/lib/brand";
import { AgeGate } from "@/components/age-gate";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { GeistSans } from "geist/font/sans";
import { Suspense } from "react";
import { AlertAgent } from "@/components/alerts-card";
import { AutoUpdate } from "@/components/auto-update";
import { DataStatus } from "@/components/data-status";
import { FeedbackLink } from "@/components/feedback-link";
import { Logo } from "@/components/logo";
import { BottomNav, SideNav } from "@/components/nav";
import { Splash, SPLASH_SCRIPT } from "@/components/splash";
import { PriceAlertAgent } from "@/components/price-alert";
import { ParlayBar } from "@/components/parlay-bar";
import { SyncAgent } from "@/components/sync-card";
import { WinToast } from "@/components/win-toast";
import { getProvider } from "@/lib/data";
import { BooksAgent } from "@/lib/use-books";
import { HOME_SCRIPT } from "@/lib/home-height";
import { siteUrl } from "@/lib/site";
import { THEME_SCRIPT } from "@/lib/themes";
import "./globals.css";

const DESCRIPTION = "Compare sportsbook odds, check a bet slip before you place it, and track how your bets really do. Free, with no account.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${APP_NAME}: compare odds and track bets`, template: `%s · ${APP_NAME}` },
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: APP_NAME, title: APP_NAME, description: DESCRIPTION },
  twitter: { card: "summary_large_image" },
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#080e0c", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { info } = getProvider();
  const email = process.env.CONTACT_EMAIL;
  return (
    <html lang="en" className={GeistSans.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `${THEME_SCRIPT};${SPLASH_SCRIPT};${HOME_SCRIPT}` }} /></head>
      <body className="min-h-dvh antialiased">
        <Splash />
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:p-3">
          Skip to content
        </a>
        <Suspense fallback={null}>
          <SideNav hasProps={info.hasProps} />
        </Suspense>
        <Suspense fallback={null}><AgeGate /></Suspense>
        <SyncAgent />
        <BooksAgent />
        <AlertAgent />
        <WinToast />
        <Suspense fallback={null}><AutoUpdate /></Suspense>
        <div className="md:pl-20 lg:pl-56">
          <div role="region" aria-label="Data status" className={`sticky top-0 z-20 flex min-h-12 items-center justify-between gap-3 border-b px-4 pt-[calc(0.375rem+env(safe-area-inset-top))] pb-1.5 text-right text-[11px] leading-tight md:min-h-0 md:justify-center md:text-center md:text-sm ${info.isSimulated ? "border-[#57471c] bg-warn-soft text-warn" : "border-line bg-card/85 text-muted backdrop-blur-lg"}`}>
            <Link href="/" className="-my-1.5 flex min-h-11 shrink-0 items-center gap-2 text-base font-bold tracking-tight text-ink md:hidden"><Logo className="size-6" />{APP_NAME}</Link>
            <p className="text-balance">
              {info.isSimulated ? (
                <><strong className="font-semibold">Sample data.</strong> Games, odds and stats are simulated, not real.{" "}
                  <Link href="/methodology#data" className="whitespace-nowrap underline underline-offset-2">Learn more</Link></>
              ) : <Suspense fallback="Checking odds…"><DataStatus /></Suspense>}
            </p>
          </div>
          <main id="main" className="mx-auto max-w-6xl px-4 pb-8 pt-6 sm:px-6 lg:px-8">
            {children}
          </main>
          <footer className="mx-auto max-w-6xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] text-xs leading-relaxed text-muted sm:px-6 md:pb-8 lg:px-8">
            <div className="border-t border-line pt-4">
              {email ? <FeedbackLink email={email} /> : null}
              <p>
                For information only, not betting advice. Odds change often, so confirm them with the sportsbook. Projections are estimates and can be wrong; no outcome is
                guaranteed. Bet only where it&apos;s legal and only what you can afford to lose.
              </p>
              <p className="mt-2">
                Gambling problem? In the US, call{" "}
                <a href="tel:18004262537" className="text-ink underline underline-offset-2">1-800-GAMBLER</a>.{" "}
                <Link href="/methodology" className="text-ink underline underline-offset-2">How the numbers work</Link>{" · "}
                <Link href="/calculator" className="text-ink underline underline-offset-2">Odds calculator</Link>{" · "}
                <Link href="/?tour" className="text-ink underline underline-offset-2">Take the tour</Link>{" · "}
                <Link href="/privacy" className="text-ink underline underline-offset-2">Privacy</Link>{" · "}
                <Link href="/terms" className="text-ink underline underline-offset-2">Terms</Link>
              </p>
              <p className="mt-2">For adults 21 and over. {APP_NAME} is independent and isn&apos;t connected to any league, team or sportsbook.</p>
            </div>
          </footer>
        </div>
        <Suspense fallback={null}>
          <ParlayBar />
          <PriceAlertAgent />
          <BottomNav hasProps={info.hasProps} />
        </Suspense>
      </body>
    </html>
  );
}
