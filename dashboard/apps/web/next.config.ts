import type { NextConfig } from "next";

function parseExtraAllowedOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  const results: string[] = [];
  for (const part of raw.split(",")) {
    const trimmed = part.trim().toLowerCase();
    if (!trimmed) continue;
    try {
      const parsed = new URL(
        trimmed.includes("://") ? trimmed : `https://${trimmed}`,
      );
      if (parsed.host) {
        results.push(parsed.host);
      }
    } catch {
      // Ignore malformed host entry
    }
  }
  return results;
}

const allowedOrigins = Array.from(
  new Set([
    "127.0.0.1:3108",
    "localhost:3108",
    "127.0.0.1:3107",
    "localhost:3107",
    ...parseExtraAllowedOrigins(process.env.KG_ALLOWED_HOSTS),
  ]),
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
