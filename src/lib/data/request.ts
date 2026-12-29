import { connection } from "next/server";
import { getProvider } from "./index";

/** Use in pages: waits for a real visit, so games and dates are never frozen at build time. */
export async function getRequestProvider() {
  await connection();
  return getProvider();
}
