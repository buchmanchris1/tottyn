import { NextResponse, type NextRequest } from "next/server";
import { sessionCookie } from "@/utils/session-cookie";

export function proxy(request: NextRequest) {
  if (!request.cookies.get(sessionCookie)?.value) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/leads/:path*", "/scraper/:path*", "/profile/:path*", "/settings/:path*", "/mail-profiles/:path*", "/mailers/:path*", "/bmailers/:path*", "/developer/:path*"],
};
