import { NextResponse } from "next/server";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  for (const c of ["ultimaxfx_session", "ultimax_session", "session", "token", "auth_token", "user_session"]) {
    res.cookies.set(c, "", { maxAge: 0, path: "/" });
  }
  return res;
}
