import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static files only, so the same build runs on the web and inside Capacitor.
  // Static export does not support cacheComponents or partialPrefetching.
  output: "export",
  trailingSlash: true, // writes maal/index.html, which Capacitor and any static host can open
  images: { unoptimized: true },
  devIndicators: false, // its badge covers the first tab on phones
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
