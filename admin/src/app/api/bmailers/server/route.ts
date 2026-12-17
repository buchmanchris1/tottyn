import { type NextRequest, NextResponse } from "next/server";
import { sessionCookie } from "@/utils/session-cookie";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(sessionCookie)?.value;
  if (!token) return NextResponse.json({ error: { message: "Please log in." } }, { status: 401 });
  try {
    const url = new URL("/api/bmailers/server", process.env.BACKEND_API_URL ?? "http://localhost:4000");
    const response = await fetch(url, { headers: { Authorization: "Bearer " + token },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000) });
    return new NextResponse(response.body, { status: response.status, headers: {
      "Cache-Control": "no-store", "Content-Type": "application/json",
    } });
  } catch {
    return NextResponse.json({ error: { message: "Server BMailer is unavailable." } }, { status: 503 });
  }
}
