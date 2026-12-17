import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts"],
    staleTimes: {
      dynamic: 180,
      static: 300,
    },
  },
  async rewrites() {
    return {
      // Photos are normally served straight from /public/images.
      // If that folder is missing (e.g. dropped by a ZIP export), fall back to the
      // embedded copies in src/lib/embedded-images.ts so images never break.
      beforeFiles: [],
      afterFiles: [],
      fallback: [
        {
          source: "/images/:name",
          destination: "/embedded-images/:name",
        },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/images/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
