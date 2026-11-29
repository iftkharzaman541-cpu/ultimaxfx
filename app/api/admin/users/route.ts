import { adminTurnOffUltimaxAi } from "@/lib/ultimaxAiEngine";
import bcrypt from "bcryptjs";
import { requireAdmin } from "@/lib/adminAuth";
import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

export async function POST(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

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


    if (String(body?.action || "") === "turn_off_ultimax_ai") {
      const uid = Number(body?.userId || body?.id);
      if (!uid) return NextResponse.json({ ok: false, error: "Invalid userId" }, { status: 400 });
      const resOff = await adminTurnOffUltimaxAi(pool, uid);
      return NextResponse.json({ ok: true, message: `UltimaxAI turned OFF ($${resOff.returnedAmount.toFixed(2)} returned to Trading Pool)` });
    }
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

    if (body.action === "unlock_compound") {
      const targetLockId = body.lockId ? Number(body.lockId) : null;
      const lockRows = targetLockId
        ? (
            await pool.query(
              `SELECT id, amount, term_days FROM ufx_compounding_locks
               WHERE id = $1 AND user_id = $2 AND LOWER(COALESCE(status, 'Active')) = 'active'`,
              [targetLockId, Number(userId)]
            )
          ).rows
        : (
            await pool.query(
              `SELECT id, amount, term_days FROM ufx_compounding_locks
               WHERE user_id = $1 AND LOWER(COALESCE(status, 'Active')) = 'active'
               ORDER BY id ASC`,
              [Number(userId)]
            )
          ).rows;

      if (!lockRows || lockRows.length === 0) {
        return NextResponse.json(
          { error: "No active compounding lock found for this user." },
          { status: 400 }
        );
      }

      let totalUnlocked = 0;
      for (const lk of lockRows) {
        const amt = Number(lk.amount || 0);
        const updLock = await pool.query(
          `UPDATE ufx_compounding_locks SET status = 'Unlocked'
           WHERE id = $1 AND LOWER(COALESCE(status, 'Active')) = 'active' RETURNING id`,
          [lk.id]
        );
        if (updLock.rowCount && updLock.rowCount > 0 && amt > 0) {
          totalUnlocked += amt;
          await pool.query(
            "UPDATE users SET trading_pool = COALESCE(trading_pool, 0) + $2 WHERE id = $1",
            [Number(userId), amt]
          );
          await pool.query(
            `INSERT INTO ufx_transactions (user_id, type, description, amount, status, tx_hash, created_at)
             VALUES ($1, 'Compounding Unlocked', $2, $3, 'Completed', $4, NOW())`,
            [
              Number(userId),
              `Early compounding unlock by Admin (Lock #${lk.id}, ${lk.term_days}d)`,
              amt,
              `ADMIN-UNLOCK-${lk.id}-${Date.now()}`,
            ]
          ).catch(() => {});
        }
      }

      await pool.query(
        "INSERT INTO ufx_user_logs (user_id, action_type, details, actor, created_at) VALUES ($1, $2, $3, 'Admin', NOW())",
        [
          Number(userId),
          "Compounding Unlocked by Admin",
          `Unlocked $${totalUnlocked.toFixed(2)} early into Trading Pool${targetLockId ? ` (Lock #${targetLockId})` : ""}.`,
        ]
      );

      return NextResponse.json({
        ok: true,
        message: `Unlocked $${totalUnlocked.toFixed(2)} compounding balance to Trading Pool.`,
      });
    }

    if (body.action === "reset_password") {
      const nextPassword = String(body.newPassword || "");
      if (nextPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters." },
          { status: 400 }
        );
      }
      const passwordHash = await bcrypt.hash(nextPassword, 10);
      const updRes = await pool.query(
        "UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING id",
        [passwordHash, Number(userId)]
      );
      if (!updRes.rowCount || updRes.rowCount === 0) {
        return NextResponse.json({ error: "User not found." }, { status: 404 });
      }
      await pool.query(
        "INSERT INTO ufx_user_logs (user_id, action_type, details, actor, created_at) VALUES ($1, $2, $3, 'Admin', NOW())",
        [Number(userId), "Password Reset by Admin", "Admin reset user account password."]
      ).catch(() => {});
      return NextResponse.json({ ok: true, message: "Password updated successfully." });
    }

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
