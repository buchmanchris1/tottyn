import type { Metadata } from "next";

import MailInfrastructurePage from "@/views/mail-infrastructure-page";

export const metadata: Metadata = {
  title: "Mail Infrastructure | TOTTYN",
};

export default function MailInfrastructure() {
  return <MailInfrastructurePage />;
}
