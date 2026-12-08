import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/utils/auth-server";

import LoginPage from "@/views/login-page";

export const metadata: Metadata = {
  title: "Login | TOTTYN",
};

export default async function Login() {
  if (await getSession()) redirect("/");
  return <LoginPage />;
}
