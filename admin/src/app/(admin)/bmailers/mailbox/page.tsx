import type { Metadata } from "next";

import MailboxBMailerPage from "@/views/mailbox-bmailer-page";

export const metadata: Metadata = {
  title: "Mailbox BMailer | TOTTYN",
};

export default function MailboxBMailer() {
  return <MailboxBMailerPage />;
}
