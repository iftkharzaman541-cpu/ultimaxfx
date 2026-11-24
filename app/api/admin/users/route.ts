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
      walletAction,
      withdrawalWallet,
      withdrawalWalletLabel,
    } = body;

    if (!userId) {
      return NextResponse.json({ error: "userId is required" }, { status: 400 });
    }

    const pool = getPool();
    await ensureAdminSchema(pool);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ufx_user_logs (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        action_type VARCHAR(60) NOT NULL,
        details TEXT NOT NULL,
        actor VARCHAR(40) DEFAULT 'User',
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    const prevRes = await pool.query(
      "SELECT withdrawal_wallet, withdrawal_wallet_label FROM users WHERE id = $1 LIMIT 1",
      [Number(userId)]
    );
    const prevWallet = String(prevRes.rows[0]?.withdrawal_wallet || "");

    if (walletAction === "reset_wallet") {
      await pool.query(
        "UPDATE users SET withdrawal_wallet = '', withdrawal_wallet_label = '' WHERE id = $1",
        [Number(userId)]
      );
      await pool.query(
        "INSERT INTO ufx_user_logs (user_id, action_type, details, actor, created_at) VALUES ($1, $2, $3, 'Admin', NOW())",
        [
          Number(userId),
          "Wallet Reset by Admin",
          prevWallet
            ? `Admin reset previous wallet (${prevWallet}). User can now add a new wallet.`
            : "Admin reset wallet slot for user.",
        ]
      );
      return NextResponse.json({
        ok: true,
        message: "User wallet reset. User can now add a new BEP20 wallet.",
      });
    }

    if (walletAction === "set_wallet") {
      const nextWallet = String(withdrawalWallet || "").trim();
      const nextLabel = String(withdrawalWalletLabel || "BEP20 Wallet").trim() || "BEP20 Wallet";
      if (!/^0x[a-fA-F0-9]{40}$/.test(nextWallet)) {
        return NextResponse.json(
          { error: "Enter a valid 0x... BEP20 wallet address (42 characters)." },
          { status: 400 }
        );
      }
      await pool.query(
        "UPDATE users SET withdrawal_wallet = $2, withdrawal_wallet_label = $3 WHERE id = $1",
        [Number(userId), nextWallet, nextLabel]
      );
      await pool.query(
        "INSERT INTO ufx_user_logs (user_id, action_type, details, actor, created_at) VALUES ($1, $2, $3, 'Admin', NOW())",
        [
          Number(userId),
          "Wallet Changed by Admin",
          `Changed from ${prevWallet || "None"} to ${nextWallet} (Label: ${nextLabel})`,
        ]
      );
      return NextResponse.json({
        ok: true,
        message: "User BEP20 wallet updated and locked.",
      });
    }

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

    await pool.query(
      "INSERT INTO ufx_user_logs (user_id, action_type, details, actor, created_at) VALUES ($1, $2, $3, 'Admin', NOW())",
      [
        Number(userId),
        "Admin Account Update",
        `Updated balances/status (Pool: ${tradingPool ?? "unchanged"}, Withdrawable: ${withdrawableBalance ?? "unchanged"}, Bonuses: ${bonuses ?? "unchanged"})`,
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
