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
  const bulk = path === "bmailer" || path.startsWith("bmailer/");
  const backendPath = bulk ? path.replace(/^bmailer\/?/, "") : path;
  if (bulk) {
    if (backendPath && !/^(reset|run(?:\/[\da-f-]{36})?|review(?:\/[\d]+(?:\/retry)?)?)$/i.test(backendPath)) return new NextResponse(null, { status: 404 });
    try {
      const url = new URL("/api/bmailers/mailboxes/" + backendPath, process.env.BACKEND_API_URL ?? "http://localhost:4000");
      const upstream = await fetch(url, { method: request.method, cache: "no-store", redirect: "error", signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]), headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: ["POST","PATCH","DELETE"].includes(request.method) ? await request.text() : undefined });
      return new NextResponse(upstream.body, { status: upstream.status, headers: { "Cache-Control": "no-store", "Content-Type": upstream.headers.get("Content-Type") ?? "application/json" } });
    } catch { return NextResponse.json({ error: { message: "The bulk mail service is unavailable." } }, { status: 503 }); }
  }
  if (path && !/^(settings|send|account(?:\/[\da-f-]{36}(?:\/test)?)?)$/i.test(path)) {
    return new NextResponse(null, { status: 404 });
  }
  try {
    const url = new URL("/api/mailers/mailboxes/" + path, process.env.BACKEND_API_URL ?? "http://localhost:4000");
    const upstream = await fetch(url, {
      method: request.method, cache: "no-store", redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(path === "send" ? 45000 : 12000)]),
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: request.method === "PUT" || request.method === "PATCH" || request.method === "POST" ? await request.text() : undefined,
    });
    return new NextResponse(upstream.body, { status: upstream.status, headers: {
      "Cache-Control": "no-store", "Content-Type": upstream.headers.get("Content-Type") ?? "application/json",
    } });
  } catch {
    return NextResponse.json({ error: { message: "The mailbox service is unavailable." } }, { status: 503 });
  }
}

export { handle as GET, handle as PUT, handle as PATCH, handle as DELETE, handle as POST };
