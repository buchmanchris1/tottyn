import type { Metadata } from "next";

import LeadsPage from "@/views/leads-page";

export const metadata: Metadata = {
  title: "Leads | TOTTYN",
};

export default function Leads() {
  return <LeadsPage />;
}
