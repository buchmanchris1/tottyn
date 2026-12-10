"use client";

import { usePathname } from "next/navigation";
import PageBreadcrumb from "@/components/common/page-breadcrumb";
import ProfileSkeleton from "@/components/includes/profile/profile-skeleton";
import LeadsSkeleton from "@/components/includes/leads/pool/leads-skeleton";
import ScraperSkeleton from "@/components/includes/scraper/scraper-skeleton";

const pages = {
  "/settings": { title: "Settings", Skeleton: ProfileSkeleton },
  "/leads": { title: "Leads", Skeleton: LeadsSkeleton },
  "/scrapper": { title: "Scrapper", Skeleton: ScraperSkeleton },
} as const;

export default function LoadingContent() {
  const pathname = usePathname();
  const page = pages[pathname as keyof typeof pages];
  if (!page) return null;
  return (
    <div>
      <PageBreadcrumb pageTitle={page.title} />
      <page.Skeleton />
    </div>
  );
}
