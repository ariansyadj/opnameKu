import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone", // untuk image Docker
  // cacheComponents dimatikan: aplikasi ini butuh redirect sesi klasik
  // (307 asli) — dengan cacheComponents, redirect() hanya terjadi di
  // dalam payload RSC yang ditunda dan tidak terlihat sebagai redirect HTTP.
  cacheComponents: false,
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
