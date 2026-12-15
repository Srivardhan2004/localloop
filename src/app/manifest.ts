import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LocalLoop — Local Business & Loyalty Platform",
    short_name: "LocalLoop",
    description:
      "Manage inventory, expiry alerts, POS billing, appointments, gym memberships, and digital customer loyalty cards.",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#4f46e5",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
