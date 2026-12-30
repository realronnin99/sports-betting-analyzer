import type { Metadata } from "next";
import Link from "next/link";
import { LegalBlock, LegalPage } from "@/components/legal";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = { title: "Terms of use" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="December 30, 2026" intro={`By using ${APP_NAME} you agree to these terms. If you don't agree, please don't use it.`}>
      <LegalBlock title="Who can use it">
        <p>You must be at least 21. Betting laws differ from place to place, and it&apos;s up to you to know and follow the ones where you are.</p>
      </LegalBlock>
      <LegalBlock title="What it is, and isn't">
        <p>{APP_NAME} is an information tool. It isn&apos;t a sportsbook, never takes bets or holds money, and never places a bet for you.</p>
        <p><strong>Nothing here is betting or financial advice, and no outcome is guaranteed.</strong> Most people who bet lose money over time. What you bet, and what you lose, is your own responsibility.</p>
      </LegalBlock>
      <LegalBlock title="Accuracy">
        <p>Odds, lines and results come from other companies and can be late, incomplete or wrong. Projections, fair prices and slip readings are estimates. Always check with your sportsbook, whose own records decide your bet.</p>
      </LegalBlock>
      <LegalBlock title="Proven records">
        <ul>
          <li>Anything you put in a record is public to anyone with its link.</li>
          <li>Don&apos;t use someone else&apos;s name, or anything hateful, threatening or illegal.</li>
          <li>Don&apos;t use a record to mislead people or to sell &ldquo;guaranteed&rdquo; picks.</li>
          <li>We can remove any record that breaks these rules.</li>
        </ul>
      </LegalBlock>
      <LegalBlock title="Fair use">
        <p>Don&apos;t copy the data in bulk, resell it, build a data service from it, or try to overload, break into or get around the app&apos;s limits.</p>
      </LegalBlock>
      <LegalBlock title="Names and logos">
        <p>Team, league and sportsbook names belong to their owners and are used only to say what a price or game is for. {APP_NAME} isn&apos;t connected to or endorsed by any of them.</p>
      </LegalBlock>
      <LegalBlock title="Your data">
        <p>The <Link href="/privacy" className="text-ink underline underline-offset-2">Privacy policy</Link> explains what stays on your device. Keep your own backup, because we can&apos;t recover lost bets or sync codes.</p>
      </LegalBlock>
      <LegalBlock title="No warranty, and limits on liability">
        <p>The app is provided &ldquo;as is&rdquo;, without promises that it will be correct, available or fit for a particular purpose. As far as the law allows, the people who run it aren&apos;t liable for betting losses or any other loss that comes from using it or relying on it.</p>
      </LegalBlock>
      <LegalBlock title="Changes">
        <p>The app or these terms may change or end at any time. The date at the top shows the latest version. If you keep using the app after a change, the new terms apply.</p>
      </LegalBlock>
      <LegalBlock title="Help with gambling">
        <p>In the US, free and confidential help is available day and night at <a href="tel:18004262537" className="text-ink underline underline-offset-2">1-800-GAMBLER</a>.</p>
      </LegalBlock>
    </LegalPage>
  );
}
