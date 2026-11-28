import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["tesseract.js"],
  experimental: {
    agentUpgrade: "security",
    // Soft client cache so bouncing brands / sections feels light; stock mutations still router.refresh().
    staleTimes: {
      dynamic: 20,
      static: 180,
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
