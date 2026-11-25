import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME } from "@/lib/adminAuth";

function clearCookie(res: NextResponse, secure: boolean) {
  res.cookies.delete(ADMIN_COOKIE_NAME);
  res.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

export async function POST() {
  const res = NextResponse.json(
    { ok: true, message: "Admin signed out." },
    { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
  );
  clearCookie(res, true);
  clearCookie(res, false);
  return res;
}

export async function GET() {
  return POST();
}
