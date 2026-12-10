import { type NextRequest, NextResponse } from "next/server";
import { acceptsAdminOrigin } from "@/utils/admin-origin";
import { sessionCookie } from "@/utils/session-cookie";

async function handle(request: NextRequest, { params }: { params: Promise<{ path?: string[] }> }) {
  const token = request.cookies.get(sessionCookie)?.value;
  if (!token) return NextResponse.json({ error: { message: "Please log in." } }, { status: 401 });
  if (request.method !== "GET" && !acceptsAdminOrigin(request)) {
    return NextResponse.json({ error: { message: "Invalid request origin." } }, { status: 403 });
  }
  const path = (await params).path?.join("/") ?? "";
  if (path && !/^[0-9a-f-]{36}$/i.test(path)) return new NextResponse(null, { status: 404 });
  try {
    const url = new URL("/api/users" + (path ? `/${path}` : ""), process.env.BACKEND_API_URL ?? "http://localhost:4000");
    const upstream = await fetch(url, {
      method: request.method, cache: "no-store", redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(12000)]),
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: ["POST", "PATCH"].includes(request.method) ? await request.text() : undefined,
    });
    return new NextResponse(upstream.body, { status: upstream.status, headers: {
      "Cache-Control": "no-store", "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
    } });
  } catch {
    return NextResponse.json({ error: { message: "The user service is unavailable." } }, { status: 503 });
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
