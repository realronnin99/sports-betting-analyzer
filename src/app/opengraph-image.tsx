import { ImageResponse } from "next/og";
import { AppIcon } from "@/components/app-icon";
import { APP_NAME } from "@/lib/brand";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = `${APP_NAME}: compare sports odds and track your bets`;

/** The picture shown when someone shares a link to the app. */
export default function LinkPreview() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 80, background: "linear-gradient(160deg, #12332a, #080e0c 55%)", color: "#ecf3ef" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 28, fontSize: 56 }}><AppIcon size={112} radius={26} />{APP_NAME}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: 84, lineHeight: 1.1, letterSpacing: -2, maxWidth: 980 }}>Know if it&apos;s a good price before you bet.</div>
          <div style={{ display: "flex", fontSize: 34, color: "#9db0a7" }}>Compare sportsbooks. Check your slip. Track every bet.</div>
        </div>
        <div style={{ display: "flex", fontSize: 26, color: "#9db0a7" }}>For adults 21 and over. Information only, never a guarantee.</div>
      </div>
    ),
    size,
  );
}
