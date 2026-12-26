import type { NextConfig } from "next";
import { buildServerActionAllowedOrigins } from "./src/lib/same-origin.ts";

const allowedOrigins = buildServerActionAllowedOrigins(
  process.env.KG_ALLOWED_HOSTS,
);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
    serverActions: {
      allowedOrigins,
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
