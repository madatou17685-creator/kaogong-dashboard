import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

/** 仅站点部署构建启用：独立 distDir，避免覆盖本地 .next、影响 launchd 的 next start */
const standalone = process.env.KG_STANDALONE === "1";

const nextConfig: NextConfig = {
  /* config options here */
  output: standalone ? "standalone" : undefined,
  distDir: standalone ? ".next-standalone" : ".next",
  outputFileTracingRoot: standalone
    ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
    : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
    serverActions: {
      allowedOrigins: [
        "*.ts.net",
        "127.0.0.1:3108",
        "localhost:3108",
        "127.0.0.1:3107",
        "localhost:3107",
      ],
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
