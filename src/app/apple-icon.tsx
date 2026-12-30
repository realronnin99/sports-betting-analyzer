import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "linear-gradient(135deg, #14231d, #070d0b)" }}>
        <svg width="180" height="180" viewBox="0 0 100 100" fill="none" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M66.5 26.5A29 29 0 1 0 76.5 41" stroke="#3ddc97" />
          <path d="M34 60l11-12.5 9.5 7.5L79 23" stroke="#f4fbf7" />
        </svg>
      </div>
    ),
    size,
  );
}
