import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  cacheComponents: true,
  // Desktop sidebar keeps many stash links in view; partial prefetch pulled
  // heavy pages (history ~350KB) and made laptops feel slower than phones.
  partialPrefetching: false,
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
