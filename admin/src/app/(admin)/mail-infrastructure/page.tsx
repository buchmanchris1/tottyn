import type { Metadata } from "next";
import { requirePageRole } from "@/utils/auth-server";
import MailInfrastructurePage from "@/views/mail-infrastructure-page";

export const metadata: Metadata = { title: "Mail Infrastructure | TOTTYN" };

export default async function MailInfrastructure() {
  await requirePageRole(["Developer"]);
  return <MailInfrastructurePage />;
}
