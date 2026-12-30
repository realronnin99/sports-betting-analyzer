"use client";

/** Shown only when the page frame itself breaks, so it can't rely on the app's styles. */
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#080e0c", color: "#ecf3ef", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <title>Something went wrong</title>
        <main style={{ padding: 24 }}>
          <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
          <p style={{ color: "#9db0a7" }}>Your saved bets aren&apos;t affected.</p>
          <button type="button" onClick={() => window.location.reload()} style={{ marginTop: 16, minHeight: 44, padding: "0 20px", border: 0, borderRadius: 12, background: "#3ddc97", color: "#04130d", fontSize: 16, fontWeight: 600 }}>Reload</button>
        </main>
      </body>
    </html>
  );
}
