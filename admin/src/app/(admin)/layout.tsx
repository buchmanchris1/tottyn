import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { getSession } from "@/utils/auth-server";

import ProfileProvider from "@/context/profile-context";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import AppHeader from "@/components/layout/app-layout/header";
import AppSidebar from "@/components/layout/app-layout/sidebar";
import LoadingContent from "@/components/layout/app-layout/loading-content";

function AdminShell({ children, loadingAccount = false }: { children: ReactNode; loadingAccount?: boolean }) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <AppHeader loadingAccount={loadingAccount} />
        <div className="mx-auto w-full max-w-(--breakpoint-2xl) p-4 md:p-6">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

async function AuthenticatedAdmin({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <ProfileProvider initialProfile={session.profile} expiresInMs={session.expiresInMs}>
      <AdminShell>{children}</AdminShell>
    </ProfileProvider>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<AdminShell loadingAccount><LoadingContent /></AdminShell>}>
      <AuthenticatedAdmin>{children}</AuthenticatedAdmin>
    </Suspense>
  );
}
