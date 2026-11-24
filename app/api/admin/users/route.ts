import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      tradingPool,
      withdrawableBalance,
      bonuses,
      emailVerified,
      kycStatus,
      isBlocked,
    } = body;

    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }

    const pool = getPool();
    await ensureAdminSchema(pool);

    await pool.query(
      `
      UPDATE users
      SET
        trading_pool = COALESCE($2, trading_pool),
        withdrawable_balance = COALESCE($3, withdrawable_balance),
        bonuses = COALESCE($4, bonuses),
        email_verified = COALESCE($5, email_verified),
        kyc_status = COALESCE($6, kyc_status),
        is_blocked = COALESCE($7, is_blocked)
      WHERE id = $1
      `,
      [
        Number(userId),
        tradingPool !== undefined ? Number(tradingPool) : null,
        withdrawableBalance !== undefined ? Number(withdrawableBalance) : null,
        bonuses !== undefined ? Number(bonuses) : null,
        emailVerified !== undefined ? Boolean(emailVerified) : null,
        kycStatus || null,
        isBlocked !== undefined ? Boolean(isBlocked) : null,
      ]
    );

    return NextResponse.json({ ok: true, message: "User record updated." });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update user" },
      { status: 500 }
    );
  }
}
