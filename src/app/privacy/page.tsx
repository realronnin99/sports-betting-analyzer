import type { Metadata } from "next";
import { LegalBlock, LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy policy" };

/** Describes what the code really does. Change it together with the code. */
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 30, 2026" intro="In short: your bets stay on your device unless you choose to sync or share them. There are no accounts, ads or trackers.">
      <LegalBlock title="What stays on your device">
        <ul>
          <li>Your bets, spending limit, followed teams and friends, color choice and your answer to the age question.</li>
          <li>Photos of bet slips. They&apos;re read on your device and never uploaded.</li>
        </ul>
        <p>Clearing this site&apos;s data in your browser deletes all of it.</p>
      </LegalBlock>
      <LegalBlock title="What is sent when you use a feature">
        <ul>
          <li><strong>Slip Check</strong> sends the picks you&apos;re checking so their prices can be looked up. Your stake isn&apos;t sent, and the picks aren&apos;t stored.</li>
          <li><strong>Results and prices</strong> for your tracked bets are found by asking for a whole league or day. Your bets aren&apos;t sent.</li>
          <li><strong>Sync</strong>, if you turn it on, stores a copy of your bets, limit, teams, friends and record key. It&apos;s encrypted on your device with your sync code, so we can&apos;t read it.</li>
          <li><strong>A proven record</strong>, if you start one, stores the name you type, each pick you lock, its odds, and when you locked it. Anyone with the link can see these. Stakes are never sent.</li>
          <li><strong>Friends&apos; picks</strong> asks for the records you follow each time you open it. We don&apos;t keep a list of who follows whom, and your friends aren&apos;t told.</li>
          <li><strong>A shared bet link</strong> holds the pick, odds, sportsbook and start time, never your stake. Anyone you send it to can read it. The bet stays in the link itself and isn&apos;t sent to us when the link is opened.</li>
          <li><strong>Send feedback</strong> opens your own email app. The message starts with the page you&apos;re on and your browser type, and you can delete them before sending.</li>
        </ul>
      </LegalBlock>
      <LegalBlock title="Visitor information">
        <p>Like any website, our host receives your internet address and basic browser details when you visit, and may keep them in its logs for a time.</p>
        <p>To stop abuse, sync and proven records count requests using a scrambled form of your internet address. Those counts are deleted within a day.</p>
        <p>We don&apos;t set cookies, run ads, use analytics, or sell or rent anyone&apos;s information.</p>
      </LegalBlock>
      <LegalBlock title="Companies that help run the app">
        <p>Vercel hosts the app, and Upstash holds synced copies and proven records. Odds and results come from The Odds API and SportsGameOdds, which don&apos;t receive any information about you from us.</p>
      </LegalBlock>
      <LegalBlock title="How long it's kept, and deleting it">
        <ul>
          <li>Choose &ldquo;Delete synced copy&rdquo; or &ldquo;Delete record&rdquo; on the Bets page to remove either one at any time.</li>
          <li>Both are deleted automatically after 400 days without being opened.</li>
        </ul>
      </LegalBlock>
      <LegalBlock title="Age">
        <p>The app is only for people 21 and over. We don&apos;t knowingly collect anything from anyone younger.</p>
      </LegalBlock>
      <LegalBlock title="Changes">
        <p>If the app starts handling information differently, this page will change first, along with the date at the top.</p>
      </LegalBlock>
    </LegalPage>
  );
}
