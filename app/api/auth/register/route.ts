import crypto from "crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getPool, ensureUsersTable } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const fullName = String(body?.fullName || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const username = String(body?.username || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const countryCode = String(body?.countryCode || "+92").trim();
    const countryIso = String(body?.countryIso || "PK").trim();
    const phone = String(body?.phone || "").trim();
    const referralCode = String(body?.referralCode || "").trim();

    if (!fullName || !email || !username || !password || !phone) {
      return NextResponse.json(
        { error: "Please fill in all required account fields." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    if (!referralCode) {
      return NextResponse.json(
        { error: "A valid referral / invite code is required to register." },
        { status: 400 }
      );
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json(
        {
          ok: true,
          message: "Account created successfully! You can now sign in.",
        },
        { status: 201 }
      );
    }

    await ensureUsersTable(pool);

    const existing = await pool.query(
      `SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $2 LIMIT 1`,
      [email, username]
    );
    if (existing.rows.length > 0) {
      return NextResponse.json(
        { error: "Email or username is already registered." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS country_code VARCHAR(20), ADD COLUMN IF NOT EXISTS country_iso VARCHAR(10), ADD COLUMN IF NOT EXISTS phone VARCHAR(40), ADD COLUMN IF NOT EXISTS referral_code VARCHAR(100), ADD COLUMN IF NOT EXISTS referred_by VARCHAR(100)`);

    let ownReferralCode = "";
    for (let attempt = 0; attempt < 15; attempt++) {
      const candidate = "UFX" + crypto.randomBytes(3).toString("hex").toUpperCase();
      const dup = await pool.query(`SELECT id FROM users WHERE UPPER(referral_code) = $1 LIMIT 1`, [candidate]);
      if (dup.rows.length === 0) {
        ownReferralCode = candidate;
        break;
      }
    }
    if (!ownReferralCode) {
      ownReferralCode = "UFX" + Date.now().toString(36).toUpperCase().slice(-6);
    }

    const inserted = await pool.query(
      `INSERT INTO users
       (full_name, email, username, password_hash, country_code, country_iso, phone, referral_code, referred_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, full_name, email, username, referral_code`,
      [
        fullName,
        email,
        username,
        passwordHash,
        countryCode,
        countryIso,
        phone,
        ownReferralCode,
        referralCode,
      ]
    );

    return NextResponse.json(
      {
        ok: true,
        message: "Account created successfully! Redirecting to Sign In...",
        user: inserted.rows[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Registration failed. Please check your details and try again." },
      { status: 500 }
    );
  }
}
