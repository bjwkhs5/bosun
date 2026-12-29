import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bosun: Brand Deals for Creators",
    short_name: "Bosun",
    description: "Find brands that sponsor creators, send pitches that sound like you.",
    // Keeps existing installs the same app now that start_url has moved.
    id: "/outreach",
    start_url: "/outreach/hub",
    display: "standalone",
    background_color: "#f8f7f3",
    theme_color: "#0e4d64",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
