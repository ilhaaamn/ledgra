import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Aledgra — Budgeting",
    short_name: "Aledgra",
    description: "Envelope budgeting with AI receipt capture.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    orientation: "portrait",
    categories: ["finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    screenshots: [
      {
        src: "/screenshot/desktop.png",
        sizes: "3572x1802",
        type: "image/png",
        form_factor: "wide",
      },
      {
        src: "/screenshot/mobile.png",
        sizes: "792x1690",
        type: "image/png",
      },
    ],
  }
}
