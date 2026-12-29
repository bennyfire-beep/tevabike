import type { NextConfig } from "next";

// Baseline hardening headers only — additive, low-risk, and don't depend on
// knowing every script/style/image source the app loads (unlike a Content-
// Security-Policy, which needs a careful per-page pass before it's safe to
// turn on — that's tracked separately, not bundled in here).
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  // When this version was built. lib/site-knowledge.ts re-reads the site after
  // every new version, so the bots and the MCP answer from the live pages.
  env: { SITE_BUILT_AT: new Date().toISOString() },
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  // English vision page for the Haifa park. A static page on purpose: it has its
  // own look, without the Hebrew menu, chat and popups of the rest of the site.
  async rewrites() {
    return [{ source: "/haifa-park", destination: "/haifa-park/index.html" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;