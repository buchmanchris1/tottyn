import type { Metadata } from "next";

import MailboxBMailerPage from "@/views/mailbox-bmailer-page";
import { requirePageRole } from "@/utils/auth-server";

export const metadata: Metadata = {
  title: "Mailbox BMailer | TOTTYN",
};

export default async function MailboxBMailer() {
  await requirePageRole(["Admin", "Tester"]);
  return <MailboxBMailerPage />;
}
