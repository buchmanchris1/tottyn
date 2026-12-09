import { type NextRequest, NextResponse } from "next/server";
import { backendAuth } from "@/utils/auth-server";
import { acceptsAdminOrigin } from "@/utils/admin-origin";
import { sessionCookie } from "@/utils/session-cookie";

const headers = { "Cache-Control": "no-store" };
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" } as const;

function error(status: number, message: string, fields?: string[]) {
  return NextResponse.json({ error: { message, fields } }, { status, headers });
}

async function handle(request: NextRequest, { params }: { params: Promise<{ operation: string }> }) {
  const { operation } = await params;
  const method = request.method;
  if (method === "PATCH" ? operation !== "profile" : !["login", "logout", "password"].includes(operation)) {
    return error(404, "Resource not found.");
  }
  const origin = process.env.ADMIN_ORIGIN;
  if (!origin) return error(503, "The admin origin is not configured.");
  if (!acceptsAdminOrigin(request)) return error(403, "Invalid request origin.");
  const token = request.cookies.get(sessionCookie)?.value;
  if (!token && operation === "logout") return new NextResponse(null, { status: 204, headers });
  if (!token && operation !== "login") return error(401, "Please log in.");

  try {
    const response = await backendAuth(operation, {
      method,
      headers: { "Content-Type": "application/json" },
      body: operation === "logout" ? undefined : request.body,
      ...(operation !== "logout" && { duplex: "half" as const }),
    }, token);
    if (response.status === 204) {
      const result = new NextResponse(null, { status: 204, headers });
      result.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
      return result;
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) return error(response.status, data?.error?.message ?? "The request failed. Try again.", data?.error?.fields);
    if (operation === "login") {
      const result = new NextResponse(null, { status: 204, headers });
      result.cookies.set(sessionCookie, data.token, { ...cookieOptions, expires: new Date(data.expiresAt) });
      return result;
    }
    return NextResponse.json(data, { headers });
  } catch {
    return error(503, "The authentication service is temporarily unavailable.");
  }
}

export { handle as PATCH, handle as POST };
