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
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      // The tricks game films in-page and has a voice bot, so only its pages may
      // ask for the camera and microphone. A later match overrides the same key.
      {
        source: "/tricks/:path*",
        headers: [
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;