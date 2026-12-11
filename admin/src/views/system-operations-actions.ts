"use server";

import { cookies } from "next/headers";
import { sessionCookie } from "@/utils/session-cookie";

export type Status = {
  health: { name: string; healthy: boolean; latencyMs: number | null }[];
  services: { name: string; enabled: boolean | null }[];
};

export async function systemRequest<T>(method: "GET" | "PATCH" | "DELETE", change?: { service: string; enabled: boolean }): Promise<T> {
  if (!["GET", "PATCH", "DELETE"].includes(method)) throw new Error("Invalid operation.");
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) throw new Error("Please log in.");
  const response = await fetch(new URL("/api/system-operations", process.env.BACKEND_API_URL ?? "http://localhost:4000"), {
    method,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: method === "PATCH" ? JSON.stringify(change) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("System Operations request failed.");
  return response.json();
}
