import type { Metadata } from "next";
import { requirePageRole } from "@/utils/auth-server";
import AccessActivityPage from "@/views/access-activity-page";

export const metadata: Metadata = { title: "Access Activity | TOTTYN" };

export default async function AccessActivity() {
  await requirePageRole(["Developer"]);
  return <AccessActivityPage />;
}
