/** The app's public address. The host fills this in; a custom domain takes over once it's the main one. */
export const siteUrl = () => (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
