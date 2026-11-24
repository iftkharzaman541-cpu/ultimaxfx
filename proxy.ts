import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIES = ["ultimaxfx_session", "ultimax_session", "session", "token", "auth_token", "user_session"];

function hasSessionCookie(req: NextRequest): boolean {
  return SESSION_COOKIES.some((name) => {
    const val = req.cookies.get(name)?.value;
    return typeof val === "string" && val.trim().length > 0;
  });
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    if (!hasSessionCookie(req)) {
      return NextResponse.redirect(new URL("/signin", req.url));
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard", "/dashboard/:path*"],
};
