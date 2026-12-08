import type { Metadata } from "next";

import SystemOperationsPage from "@/views/system-operations-page";

export const metadata: Metadata = {
  title: "System Operations | TOTTYN",
};

export default function SystemOperations() {
  return <SystemOperationsPage />;
}
