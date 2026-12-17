import type { Metadata } from "next";

import ServerBMailerPage from "@/views/server-bmailer-page";
import { requirePageRole } from "@/utils/auth-server";

export const metadata: Metadata = {
  title: "Server BMailer | TOTTYN",
};

export default async function ServerBMailer() {
  await requirePageRole(["Admin", "Tester"]);
  return <ServerBMailerPage />;
}
