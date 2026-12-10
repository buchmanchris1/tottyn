import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { PersonalInfo } from "@/components/includes/profile/personal-information/types";
import { sessionCookie } from "./session-cookie";

export interface AuthSession {
  profile: PersonalInfo;
  expiresAt: string;
}

export type AppRole = PersonalInfo["role"];

export function backendAuth(path: string, options: RequestInit = {}, token?: string) {
  const origin = process.env.BACKEND_API_URL ?? "http://localhost:4000";
  return fetch(new URL("/api/auth/" + path, origin), {
    ...options,
    headers: { ...options.headers, ...(token && { Authorization: "Bearer " + token }) },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
}

export const getSession = cache(async (): Promise<(AuthSession & { expiresInMs: number }) | null> => {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;
  const response = await backendAuth("session", {}, token);
  if (response.status === 401) return null;
  if (!response.ok) throw new Error("Session verification is temporarily unavailable.");
  const session: AuthSession = await response.json();
  return { ...session, expiresInMs: Math.max(0, Date.parse(session.expiresAt) - Date.now()) };
});

export async function requireRole(roles: readonly AppRole[]) {
  const session = await getSession();
  if (!session) return { session: null, authorized: false as const };
  return { session, authorized: roles.includes(session.profile.role) as boolean };
}

export async function requirePageRole(roles: readonly AppRole[]) {
  const result = await requireRole(roles);
  if (!result.session) redirect("/login");
  if (!result.authorized) redirect("/");
  return result.session;
}
