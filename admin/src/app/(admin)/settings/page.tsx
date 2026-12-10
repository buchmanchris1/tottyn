import type { Metadata } from "next";

import ProfilePage from "@/views/profile-page";
import { requirePageRole } from "@/utils/auth-server";

export const metadata: Metadata = {
  title: "Settings | TOTTYN",
};

export default async function Settings() {
  await requirePageRole(["Admin", "Developer", "Tester"]);
  return <ProfilePage />;
}
