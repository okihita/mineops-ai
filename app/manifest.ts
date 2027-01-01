import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MineOps AI — Mining Operations MIS",
    short_name: "MineOps AI",
    description:
      "Coal hauling, fleet, fuel, P2H evidence, port & barge dispatch and Ops Intelligence — field-ready with offline P2H capture.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#fbfaf7",
    theme_color: "#d97706",
    categories: ["business", "productivity"],
    icons: [
      {
        src: "/app-icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/app-icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/app-icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "New field check",
        short_name: "Field check",
        description: "Capture a P2H pre-start check",
        url: "/field-checks",
        icons: [
          {
            src: "/app-icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
        ],
      },
      {
        name: "Ops Intelligence",
        short_name: "Intelligence",
        description: "Predictive maintenance and hauling recovery",
        url: "/intelligence",
        icons: [
          {
            src: "/app-icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
        ],
      },
    ],
  };
}
