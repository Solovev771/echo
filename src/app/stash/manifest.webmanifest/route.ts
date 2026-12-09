import type { MetadataRoute } from "next";

const manifest: MetadataRoute.Manifest = {
  id: "/stash",
  name: "Аура · Склад",
  short_name: "Аура Склад",
  description: "Склад табака HookahPlace Aura — остатки, приход, расход и журнал.",
  lang: "ru",
  start_url: "/stash",
  scope: "/stash",
  display: "standalone",
  orientation: "any",
  // Splash/install chrome uses yellow mark; in-app UI stays dark via page theme-color.
  background_color: "#f5b83a",
  theme_color: "#0b0b0b",
  icons: [
    { src: "/stash/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/stash/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/stash/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

export function GET() {
  return Response.json(manifest, {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8" },
  });
}
