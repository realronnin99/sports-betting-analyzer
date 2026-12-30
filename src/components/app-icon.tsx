/** The app's icon as a picture, for phones and link previews. */
export function AppIcon({ size, padding = 0, radius = 0 }: { size: number; padding?: number; radius?: number }) {
  const inner = size - padding * 2;
  return (
    <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: radius, background: "linear-gradient(135deg, #14231d, #070d0b)" }}>
      <svg width={inner} height={inner} viewBox="0 0 100 100" fill="none" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M66.5 26.5A29 29 0 1 0 76.5 41" stroke="#3ddc97" />
        <path d="M34 60l11-12.5 9.5 7.5L79 23" stroke="#f4fbf7" />
      </svg>
    </div>
  );
}
