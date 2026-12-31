import type { Metadata } from "next";
import { LegalBlock, LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy policy" };

/** Describes what the code really does. Change it together with the code. */
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 31, 2026" intro="In short: your bets stay on your device unless you choose to sync, share or get alerts about them. There are no accounts, ads or trackers.">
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
          <li><strong>Results and prices</strong> for your tracked bets are found by asking for a whole league or day. Your bets aren&apos;t sent for this.</li>
          <li><strong>Sync</strong>, if you turn it on, stores a copy of your bets, limit, teams, sportsbooks, friends and record key. It&apos;s encrypted on your device with your sync code, so we can&apos;t read it.</li>
          <li><strong>A proven record</strong>, if you start one, stores the name you type, each pick you lock, its odds, and when you locked it. Anyone with the link can see these. Stakes are never sent.</li>
          <li><strong>Friends&apos; picks</strong> asks for the records you follow each time you open it. Your friends aren&apos;t told, and unless you turn on alerts, we don&apos;t store who you follow.</li>
          <li><strong>Alerts</strong>, if you turn them on, store the address your browser gives us for notifications, your open picks with their games, the records you follow and, for reminders to lock picks, which record is yours. Price alerts add the bet, the odds you want and the sportsbooks you use. Stakes are never sent, nor are your bets&apos; odds or sportsbooks. Alerts reach you through your browser maker&apos;s notification service, such as Apple&apos;s or Google&apos;s, and are encrypted on the way.</li>
          <li><strong>A shared bet link</strong> holds the pick, odds, sportsbook and start time, never your stake. Anyone you send it to can read it. The bet stays in the link itself and isn&apos;t sent to us when the link is opened.</li>
          <li><strong>Send feedback</strong> opens your own email app. The message starts with the page you&apos;re on and your browser type, and you can delete them before sending.</li>
        </ul>
      </LegalBlock>
      <LegalBlock title="Visitor information">
        <p>Like any website, our host receives your internet address and basic browser details when you visit, and may keep them in its logs for a time.</p>
        <p>To stop abuse, sync, proven records and alerts count requests using a scrambled form of your internet address. Those counts are deleted within a day.</p>
        <p>If you turn off any sportsbooks, one cookie remembers which ones you kept, so pages load with the right prices. We don&apos;t store them unless you turn on sync, and we don&apos;t use any other cookies. We don&apos;t run ads, use analytics, or sell or rent anyone&apos;s information.</p>
      </LegalBlock>
      <LegalBlock title="Companies that help run the app">
        <p>Vercel hosts the app, and Upstash holds synced copies, proven records and what alerts need. Odds and results come from The Odds API and SportsGameOdds, which don&apos;t receive any information about you from us.</p>
      </LegalBlock>
      <LegalBlock title="How long it's kept, and deleting it">
        <ul>
          <li>Choose &ldquo;Delete synced copy&rdquo; or &ldquo;Delete record&rdquo; on the Bets page to remove either one at any time.</li>
          <li>Choose &ldquo;Turn off&rdquo; under Alerts to delete what they store. It&apos;s also deleted after 90 days without opening the app.</li>
          <li>Synced copies and records are deleted automatically after 400 days without being opened.</li>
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
