import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: process.env.ADMIN_LAN_ORIGIN
    ? [new URL(process.env.ADMIN_LAN_ORIGIN).hostname]
    : [],
  experimental: {
    globalNotFound: true,
  },
  images: {
    localPatterns: [
      {
        pathname: "/**",
      },
    ],
  },
  turbopack: {
    root: __dirname,
  },
  rewrites() {
    return [
      { source: "/api/mailers/mailboxes/:path*", destination: "/api/mailboxes/:path*" },
      { source: "/api/bmailers/mailboxes/:path*", destination: "/api/mailboxes/bmailer/:path*" },
    ];
  },
  redirects() {
    return [
      {
        source: "/developer/app-management",
        destination: "/mail-infrastructure",
        permanent: true,
      },
      {
        source: "/campaign-management/mail-profiles",
        destination: "/mail-profiles",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
