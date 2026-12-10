import type { Metadata } from "next";

import MailboxMailerPage from "@/views/mailbox-mailer-page";
import { requirePageRole } from "@/utils/auth-server";

export const metadata: Metadata = {
  title: "Mailbox Mailer | TOTTYN",
};

export default async function MailboxMailer() {
  await requirePageRole(["Admin", "Tester"]);
  return <MailboxMailerPage />;
}
