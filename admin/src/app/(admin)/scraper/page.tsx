import type { Metadata } from "next";

import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Scrapper | TOTTYN",
};

export default function Scraper() { redirect("/scrapper"); }
