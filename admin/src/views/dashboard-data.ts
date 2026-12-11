"use server";

import { cookies } from "next/headers";
import { sessionCookie } from "@/utils/session-cookie";

type Counts = { leads: number; sent: number };
export type DashboardData = { today: Counts; yesterday: Counts; week: Counts[]; accepted: number; failed: number; unknown: number };

export async function loadDashboard(): Promise<DashboardData | null> {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) return null;
  try {
    const response = await fetch(new URL("/api/dashboard", process.env.BACKEND_API_URL ?? "http://localhost:4000"), {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
