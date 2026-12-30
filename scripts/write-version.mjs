// Gives each build its own number, so an open app can tell when a newer one is live.
import { writeFileSync } from "node:fs";

writeFileSync(new URL("../public/version.json", import.meta.url), JSON.stringify({ version: String(Date.now()) }));
