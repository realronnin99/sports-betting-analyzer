/** The app's public address, used in link previews, the sitemap and robots.txt. If the domain ever changes, change it here. */
export const siteUrl = () => (process.env.VERCEL ? "https://oddsorbit.app" : "http://localhost:3000");
