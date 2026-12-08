import type { Metadata } from "next";

import SettingsPage from "@/views/settings-page";

export const metadata: Metadata = {
  title: "Settings | TOTTYN",
};

export default function Settings() {
  return <SettingsPage />;
}
