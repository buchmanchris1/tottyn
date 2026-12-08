import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSession } from "@/utils/auth-server";

import ProfileProvider from "@/context/profile-context";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import AppHeader from "@/components/layout/app-layout/header";
import AppSidebar from "@/components/layout/app-layout/sidebar";

function AdminShell({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <AppHeader />
        <div className="mx-auto w-full max-w-(--breakpoint-2xl) p-4 md:p-6">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <ProfileProvider initialProfile={session.profile} expiresInMs={session.expiresInMs}>
      <AdminShell>{children}</AdminShell>
    </ProfileProvider>
  );
}
