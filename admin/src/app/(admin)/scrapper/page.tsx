import type { Metadata } from "next";
import { requirePageRole } from "@/utils/auth-server";
import ScraperPage from "@/views/scraper-page";

export const metadata: Metadata = { title: "Scrapper | TOTTYN" };

export default async function Scrapper() {
  await requirePageRole(["Admin", "Tester"]);
  return <ScraperPage />;
}
