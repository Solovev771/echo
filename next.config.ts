import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // PPR/streaming left some desktops (Yandex, filtered networks) stuck on the
  // warehouse boot placeholder. Classic SSR sends each page in one response.
  cacheComponents: false,
  serverExternalPackages: ["tesseract.js"],
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["./scripts/legacy-css-loader.cjs", "@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
