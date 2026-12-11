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
        destination: "/developer/mail-infrastructure",
        permanent: true,
      },
      {
        source: "/campaign-management/mail-profiles",
        destination: "/mail-profiles",
        permanent: true,
      },
      {
        source: "/modals",
        destination: "/dialogs",
        permanent: true,
      },
      {
        source: "/text-generator",
        destination: "/ai-chat/text",
        permanent: true,
      },
      {
        source: "/image-generator",
        destination: "/ai-chat/image",
        permanent: true,
      },
      {
        source: "/code-generator",
        destination: "/ai-chat/code",
        permanent: true,
      },
      {
        source: "/video-generator",
        destination: "/ai-chat/video",
        permanent: true,
      },
      {
        source: "/ai-settings",
        destination: "/ai-settings/account",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
