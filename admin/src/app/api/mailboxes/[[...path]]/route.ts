import { type NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/utils/auth-server";
import { acceptsAdminOrigin } from "@/utils/admin-origin";
import { sessionCookie } from "@/utils/session-cookie";

async function handle(request: NextRequest, { params }: { params: Promise<{ path?: string[] }> }) {
  const token = request.cookies.get(sessionCookie)?.value;
  if (!token) return NextResponse.json({ error: { message: "Please log in." } }, { status: 401 });
  if (request.method !== "GET" && !acceptsAdminOrigin(request)) {
    return NextResponse.json({ error: { message: "Invalid request origin." } }, { status: 403 });
  }
  const path = (await params).path?.join("/") ?? "";
  const tests = /^server\/[a-f0-9-]{36}\/tests(?:\/[a-f0-9-]{36}\/refresh)?$/i.test(path);
  if (path && !tests && !/^(settings|server\/settings|send|lead|(?:account|server)(?:\/[\da-f-]{36}(?:\/test)?)?)$/i.test(path)) {
    return new NextResponse(null, { status: 404 });
  }
  try {
    if (tests) {
      const {authorized}=await requireRole(["Developer"]);
      if(!authorized) return new NextResponse(null,{status:403});
      if(!["GET","POST"].includes(request.method)) return new NextResponse(null,{status:405});
      if(Number(request.headers.get("content-length"))>8192) return new NextResponse(null,{status:413});
    }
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
