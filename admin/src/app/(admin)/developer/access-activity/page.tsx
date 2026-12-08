import type { Metadata } from "next";

import AccessActivityPage from "@/views/access-activity-page";

export const metadata: Metadata = {
  title: "Access & Activity | TOTTYN",
};

export default function AccessActivity() {
  return <AccessActivityPage />;
}