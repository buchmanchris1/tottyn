"use client";

import { usePathname } from "next/navigation";
import PageUnavailable from "@/components/common/page-unavailable";

const pageNames: Record<string, string> = {
  "/login": "Login",
  "/leads": "Leads",
  "/scrapper": "Scrapper",
  "/settings": "Settings",
  "/mail-infrastructure": "Mail Infrastructure",
  "/user-management": "User Management",
  "/system-operations": "System Operations",
  "/access-activity": "Access Activity",
};

export default function ErrorPage({ retry, reset }: { retry?: () => void; reset: () => void }) {
  const page = pageNames[usePathname()] ?? "This page";
  return <PageUnavailable page={page} onRetry={retry ?? reset} />;
}
