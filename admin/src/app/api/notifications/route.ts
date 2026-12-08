import { type NextRequest, NextResponse } from "next/server";
import { sessionCookie } from "@/utils/session-cookie";

const headers = { "Cache-Control": "no-store" };

async function handle(request: NextRequest) {
  const read = request.method === "GET";
  if (!read && (!process.env.ADMIN_ORIGIN || request.headers.get("origin") !== process.env.ADMIN_ORIGIN)) {
    return new NextResponse(null, { status: 403, headers });
  }
  const token = request.cookies.get(sessionCookie)?.value;
  if (!token) return new NextResponse(null, { status: 401, headers });

  const path = read ? "/api/notifications" : "/api/notifications/read";
  const url = new URL(path, process.env.BACKEND_API_URL ?? "http://localhost:4000");
  try {
    const body = read ? undefined : request.body ?? undefined;
    const response = await fetch(url, {
      method: request.method,
      body,
      ...(body && { duplex: "half" as const }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    });
    return new NextResponse(response.ok ? response.body : null, {
      status: response.status,
      headers: { ...headers, "Content-Type": "application/json" },
    });
  } catch {
    return new NextResponse(null, { status: 503, headers });
  }
}

export { handle as GET, handle as POST };
