"use client";

import { MessageSquare } from "lucide-react";
import { APP_NAME } from "@/lib/brand";

/** Opens the person's own email app. They see everything in the message and can change it before sending. */
const mail = (email: string, body: string) => `mailto:${email}?${new URLSearchParams({ subject: `${APP_NAME} feedback`, body }).toString().replaceAll("+", "%20")}`;

export function FeedbackLink({ email }: { email: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <a href={mail(email, "")} className="btn" onClick={(e) => {
        const app = matchMedia("(display-mode: standalone)").matches ? "Home Screen app" : "browser";
        e.currentTarget.href = mail(email, `What's confusing, broken or missing?\r\n\r\n\r\n\r\nThis helps us find the problem. Delete it if you'd rather not share it.\r\nPage: ${location.pathname} (${app})\r\nDevice: ${navigator.userAgent}`);
      }}><MessageSquare className="size-4 text-accent" aria-hidden="true" />Send feedback</a>
      <p className="min-w-0 text-xs text-muted">Something off or missing? Email <span className="break-words text-ink select-all">{email}</span></p>
    </div>
  );
}
