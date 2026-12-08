import type { Metadata } from "next";

import MailboxMailerPage from "@/views/mailbox-mailer-page";

export const metadata: Metadata = {
  title: "Mailbox Mailer | TOTTYN",
};

export default function MailboxMailer() {
  return <MailboxMailerPage />;
}
