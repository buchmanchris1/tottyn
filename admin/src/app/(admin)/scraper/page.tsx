import type { Metadata } from "next";

import ScraperPage from "@/views/scraper-page";

export const metadata: Metadata = {
  title: "Scraper | TOTTYN",
};

export default function Scraper() {
  return <ScraperPage />;
}
