import type { MetadataRoute } from "next";

/** Installable on a phone home screen, with a quick "Capture idea" shortcut. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DM Tool",
    short_name: "DM Tool",
    start_url: "/worlds",
    display: "standalone",
    background_color: "#14110e",
    theme_color: "#2a6858",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
    shortcuts: [{ name: "Capture idea", url: "/capture" }],
  };
}
