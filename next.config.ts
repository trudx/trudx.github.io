//* Utils Imports
import { aiDevelopmentRewrites } from "./lib/ai/transport.ts";
import "./lib/env.ts";

//* Types Imports
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // O proxy de dev corta em 30 s por padrão; modelos com raciocínio levam mais que isso.
    ...(process.env.NODE_ENV === "development" && { proxyTimeout: 120_000 }),
  },
  ...(process.env.NODE_ENV === "development"
    ? {
        rewrites: async () => aiDevelopmentRewrites(),
      }
    : { output: "export" as const }),

  images: {
    unoptimized: true,
  },
};

export default nextConfig;
