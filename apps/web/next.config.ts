import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // keep `next dev` from rewriting our AGENTS.md
  async redirects() {
    return [
      { source: '/house', destination: '/', permanent: false },
      { source: '/welcome', destination: '/', permanent: false },
      { source: '/portfolio', destination: '/me', permanent: false },
    ];
  },
  // lets a second local origin (127.0.0.1) run as a separate test wallet in dev
  allowedDevOrigins: ['127.0.0.1'],
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
    // @anchor-lang/core's browser build contains a `require("fs")` (Node-only wallet loader). Stub it for the browser.
    resolveAlias: { fs: { browser: "./src/lib/empty-module.ts" } },
  },
};

export default nextConfig;
