import { requireAdmin } from "@/lib/adminAuth";
import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

export async function GET(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    const userId = Number(req.nextUrl.searchParams.get("userId") || 0);
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }
    const pool = getPool();
    await ensureAdminSchema(pool);

    const res = await pool.query(
      `SELECT id, username, email, kyc_status, kyc_doc_type, kyc_doc_number,
              COALESCE(kyc_front_image, '') AS kyc_front_image,
              COALESCE(kyc_back_image, '') AS kyc_back_image
       FROM users WHERE id = $1 LIMIT 1`,
      [userId]
    );
    if ((res.rowCount ?? 0) === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, user: res.rows[0] });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load KYC images" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    const { userId, kycStatus, emailVerified } = await req.json();
    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }
    const pool = getPool();
    await ensureAdminSchema(pool);

    await pool.query(
      `
      UPDATE users
      SET
        kyc_status = COALESCE($2, kyc_status),
        email_verified = COALESCE($3, email_verified)
      WHERE id = $1
      `,
      [
        Number(userId),
        kycStatus || null,
        emailVerified !== undefined ? Boolean(emailVerified) : null,
      ]
    );

    return NextResponse.json({ ok: true, message: "Verification status updated." });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update verification" },
      { status: 500 }
    );
  }
}
