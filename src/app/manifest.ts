import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "9class — Class 9 study companion",
    short_name: "9class",
    description:
      "Official PCTB chapters, AI-marked tests, Quran and typing practice for Lahore Board Class 9.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#fafaf9",
    theme_color: "#059669",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Subjects",
        short_name: "Subjects",
        url: "/subjects",
        icons: [{ src: "/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Muse",
        short_name: "Muse",
        url: "/chat",
        icons: [{ src: "/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Quran",
        short_name: "Quran",
        url: "/quran",
        icons: [{ src: "/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
