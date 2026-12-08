import type { Metadata } from "next";

import MailProfilesPage from "@/views/mail-profiles-page";

export const metadata: Metadata = {
  title: "Mail Profiles | TOTTYN",
};

export default function MailProfiles() {
  return <MailProfilesPage />;
}
