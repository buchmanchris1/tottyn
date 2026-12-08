import type { Metadata } from "next";

import RootLayout from "./layout";

import Error404Page from "@/views/error-404-page";

export const metadata: Metadata = { title: "404 | TOTTYN" };

export default function GlobalNotFound() {
  return (
    <RootLayout>
      <Error404Page />
    </RootLayout>
  );
}
