import { requireAdmin } from "@/lib/adminAuth";
import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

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
