import PageBreadcrumb from "@/components/common/page-breadcrumb";
import ScraperSkeleton from "@/components/includes/scraper/scraper-skeleton";

export default function Loading() {
  return (
    <div>
      <PageBreadcrumb pageTitle="Scraper" />
      <ScraperSkeleton />
    </div>
  );
}
