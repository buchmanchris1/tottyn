import { setTimeout } from "node:timers/promises";
import { type NextRequest, NextResponse } from "next/server";
import { sessionCookie } from "@/utils/session-cookie";
import { acceptsAdminOrigin } from "@/utils/admin-origin";

const headers = { "Cache-Control": "no-store" };

async function handle(request: NextRequest, { params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  const read = request.method === "GET";
  if (resource !== "batch" && !(resource === "leads" && (read || request.method === "POST"))
      && !(resource === "flush" && ["POST", "DELETE"].includes(request.method))
      && !(resource === "review" && request.method === "PATCH")) {
    return new NextResponse(null, { status: 404, headers });
  }
  if (!read && !acceptsAdminOrigin(request)) {
    return NextResponse.json({ error: { message: "Invalid request origin." } }, { status: 403, headers });
  }
  const token = request.cookies.get(sessionCookie)?.value;
  if (!token) return new NextResponse(null, { status: 401, headers });

  const url = new URL("/api/scraper/" + resource, process.env.BACKEND_API_URL ?? "http://localhost:4000");
  const cancel = new AbortController();
  const signal = AbortSignal.any([request.signal, cancel.signal]);
  const upstream = (body?: ReadableStream) => fetch(url, {
    method: request.method, body, cache: "no-store", redirect: "error",
    ...(body && { duplex: "half" as const }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(resource === "review" ? 18000 : resource === "leads" && request.method === "POST" ? 20000 : 8000)]),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
  });

  try {
    const initial = await upstream(read ? undefined : request.body ?? undefined);
    if (!initial.ok || !read || request.nextUrl.searchParams.get("stream") !== "1") {
      return new NextResponse(initial.body, {
        status: initial.status, headers: { ...headers, "Content-Type": "application/json" },
      });
    }

    const encoder = new TextEncoder();
    let response = initial;
    let previous = "";
    let frames = 0;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          if (frames++) {
            await setTimeout(3500, undefined, { signal });
            response = await upstream();
          }
          if (!response.ok) {
            controller.enqueue(encoder.encode(`event: unavailable\ndata: ${response.status}\n\n`));
            controller.close();
            return;
          }
          const snapshot = JSON.stringify(await response.json());
          controller.enqueue(encoder.encode(snapshot === previous ? ": heartbeat\n\n" : `data: ${snapshot}\n\n`));
          previous = snapshot;
          if (frames === 8) controller.close();
        } catch {
          if (!signal.aborted) {
            controller.enqueue(encoder.encode("event: unavailable\ndata: 503\n\n"));
            controller.close();
          }
        }
      },
      cancel() { cancel.abort(); },
    });
    return new NextResponse(stream, { headers: { ...headers, "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" } });
  } catch {
    return NextResponse.json({ error: { message: "The scraper service is unavailable." } }, { status: 503, headers });
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
