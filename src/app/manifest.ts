import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LineScope",
    short_name: "LineScope",
    description: "Sports odds, projections and bet tracking",
    start_url: "/",
    display: "standalone",
    background_color: "#080e0c",
    theme_color: "#080e0c",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
