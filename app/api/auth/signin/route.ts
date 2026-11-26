import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getPool, ensureUsersTable } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const identifier = String(body?.identifier || "").trim().toLowerCase();
    const password = String(body?.password || "");

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Please enter your email/username and password." },
        { status: 400 }
      );
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json(
        {
          ok: true,
          message: "Signed in successfully. Redirecting to dashboard...",
          user: { identifier },
        },
        { status: 200 }
      );
    }

    await ensureUsersTable(pool);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(30) DEFAULT 'user', ADD COLUMN IF NOT EXISTS balance_usdt NUMERIC(18,2) DEFAULT 0, ADD COLUMN IF NOT EXISTS pool_usdt NUMERIC(18,2) DEFAULT 0, ADD COLUMN IF NOT EXISTS country_code VARCHAR(20), ADD COLUMN IF NOT EXISTS country_iso VARCHAR(10), ADD COLUMN IF NOT EXISTS phone VARCHAR(40), ADD COLUMN IF NOT EXISTS referral_code VARCHAR(100)`);
    const res = await pool.query(
      `SELECT id, full_name, email, username, password_hash, role, balance_usdt, pool_usdt
       FROM users
       WHERE LOWER(email) = $1 OR LOWER(username) = $1
       LIMIT 1`,
      [identifier]
    );

    const user = res.rows[0];
    if (!user) {
      return NextResponse.json(
        { error: "Invalid email/username or password." },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email/username or password." },
        { status: 401 }
      );
    }

    const response = NextResponse.json({
      ok: true,
      message: "Welcome back! Redirecting...",
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        username: user.username,
        role: user.role,
      },
    });
    const epochVal = "1795711568";
    response.cookies.set("ultimaxfx_session", `${user.id}:${epochVal}`, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    console.error("SignIn error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 }
    );
  }
}
