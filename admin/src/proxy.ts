import { NextResponse, type NextRequest } from "next/server";
import { sessionCookie } from "@/utils/session-cookie";

export function proxy(request: NextRequest) {
  const token = request.cookies.get(sessionCookie)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return verifyAndAuthorize(request, token);
}

async function verifyAndAuthorize(request: NextRequest, token: string) {
  let role: "Admin" | "Developer" | "Tester";
  try {
    const response = await fetch(new URL("/api/auth/session", process.env.BACKEND_API_URL ?? "http://localhost:4000"), {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      redirect: "error",
    });
    if (response.status === 401) return NextResponse.redirect(new URL("/login", request.url));
    if (!response.ok) return new NextResponse("Authentication service unavailable.", { status: 503, headers: { "Cache-Control": "no-store" } });
    const session = await response.json() as { profile?: { role?: string } };
    if (!["Admin", "Developer", "Tester"].includes(session.profile?.role ?? "")) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    role = session.profile!.role as typeof role;
  } catch {
    return new NextResponse("Authentication service unavailable.", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const path = request.nextUrl.pathname;
  if (role === "Tester" && path === "/") return NextResponse.redirect(new URL("/leads", request.url));
  const developerRoutes = ["/mail-infrastructure", "/user-management", "/system-operations", "/access-activity"];
  const testerRoutes = ["/leads", "/scrapper", "/scraper", "/mailers", "/bmailers"];
  const adminRoutes = ["/mail-profiles"];
  const isIn = (roots: string[]) => roots.some((root) => path === root || path.startsWith(`${root}/`));
  if (isIn(developerRoutes) && role !== "Developer") {
    return NextResponse.redirect(new URL(role === "Tester" ? "/leads" : "/", request.url));
  }
  if (isIn(adminRoutes) && role !== "Admin") {
    return NextResponse.redirect(new URL(role === "Tester" ? "/leads" : "/", request.url));
  }
  if (isIn(testerRoutes) && role !== "Admin" && role !== "Tester") {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/leads/:path*", "/scrapper/:path*", "/scraper/:path*", "/settings/:path*", "/mail-profiles/:path*", "/mailers/:path*", "/bmailers/:path*", "/mail-infrastructure/:path*", "/user-management/:path*", "/system-operations/:path*", "/access-activity/:path*", "/profile/:path*"],
};
