"use client";

import { usePathname } from "next/navigation";
import PageUnavailable from "@/components/common/page-unavailable";

const pageNames: Record<string, string> = {
  "/login": "Login",
  "/leads": "Leads",
  "/scraper": "Scraper",
  "/profile": "Profile",
};

export default function ErrorPage({ retry, reset }: { retry?: () => void; reset: () => void }) {
  const page = pageNames[usePathname()] ?? "This page";
  return <PageUnavailable page={page} onRetry={retry ?? reset} />;
}
