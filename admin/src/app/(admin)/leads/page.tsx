import type { Metadata } from "next";

import LeadsPage from "@/views/leads-page";
import { requirePageRole } from "@/utils/auth-server";

export const metadata: Metadata = {
  title: "Leads | TOTTYN",
};

export default async function Leads() {
  await requirePageRole(["Admin", "Tester"]);
  return <LeadsPage />;
}
