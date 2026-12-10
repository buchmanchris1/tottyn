import type { Metadata } from "next";

import MailProfilesPage from "@/views/mail-profiles-page";
import { requirePageRole } from "@/utils/auth-server";

export const metadata: Metadata = {
  title: "Mail Profiles | TOTTYN",
};

export default async function MailProfiles() {
  await requirePageRole(["Admin"]);
  return <MailProfilesPage />;
}
