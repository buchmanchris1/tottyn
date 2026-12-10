import type { Metadata } from "next";

import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Profile | TOTTYN",
};

export default function Profile() {
  redirect("/settings");
}
