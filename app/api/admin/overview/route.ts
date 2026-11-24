import { NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

export async function GET() {
  try {
    const pool = getPool();
    await ensureAdminSchema(pool);

    const usersRes = await pool.query(`
      SELECT
        id, full_name, username, email, phone, country,
        referral_code, referred_by,
        COALESCE(trading_pool, 0)::float AS trading_pool,
        COALESCE(withdrawable_balance, 0)::float AS withdrawable_balance,
        COALESCE(total_earnings, 0)::float AS total_earnings,
        COALESCE(profit_earnings, 0)::float AS profit_earnings,
        COALESCE(bonuses, 0)::float AS bonuses,
        COALESCE(total_deposited, 0)::float AS total_deposited,
        COALESCE(total_withdrawn, 0)::float AS total_withdrawn,
        COALESCE(email_verified, false) AS email_verified,
        COALESCE(kyc_status, 'Unverified') AS kyc_status,
        COALESCE(kyc_doc_type, '') AS kyc_doc_type,
        COALESCE(kyc_doc_number, '') AS kyc_doc_number,
        COALESCE(kyc_front_image, '') AS kyc_front_image,
        COALESCE(kyc_back_image, '') AS kyc_back_image,
        COALESCE(withdrawal_wallet, '') AS withdrawal_wallet,
        COALESCE(withdrawal_wallet_label, '') AS withdrawal_wallet_label,
        COALESCE(ultimax_ai_enabled, false) AS ultimax_ai_enabled,
        COALESCE(is_blocked, false) AS is_blocked,
        created_at
      FROM users
      ORDER BY id DESC
      LIMIT 300
    `);

    const txRes = await pool.query(`
      SELECT
        t.id, t.user_id, t.type,
        COALESCE(t.amount, 0)::float AS amount,
        COALESCE(t.status, 'Pending') AS status,
        COALESCE(t.description, '') AS description,
        COALESCE(t.tx_hash, '') AS tx_hash,
        COALESCE(t.network, 'BEP20') AS network,
        t.created_at,
        u.username, u.email, u.referral_code, u.referred_by
      FROM transactions t
      LEFT JOIN users u ON u.id = t.user_id
      ORDER BY t.id DESC
      LIMIT 300
    `);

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
    const logsRes = await pool.query(`
      SELECT id, user_id, action_type, details, actor, created_at
      FROM ufx_user_logs
      ORDER BY id DESC
      LIMIT 1000
    `);
    const users = usersRes.rows;
    const transactions = txRes.rows;

    const totalUsers = users.length;
    const totalPool = users.reduce((s, u) => s + Number(u.trading_pool || 0), 0);
    const totalDeposited = users.reduce((s, u) => s + Number(u.total_deposited || 0), 0);
    const totalBonuses = users.reduce((s, u) => s + Number(u.bonuses || 0), 0);
    const pendingDeposits = transactions.filter(
      (t) =>
        String(t.type).toLowerCase().includes("deposit") &&
        String(t.status).toLowerCase().includes("pending")
    ).length;
    const pendingKyc = users.filter(
      (u) => String(u.kyc_status).toLowerCase().includes("pending")
    ).length;
    const referredUsersCount = users.filter((u) => Boolean(u.referred_by)).length;

    return NextResponse.json({
      stats: {
        totalUsers,
        totalPool,
        totalDeposited,
        totalBonuses,
        pendingDeposits,
        pendingKyc,
        referredUsersCount,
      },
      users,
      transactions,
      userLogs: logsRes.rows,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load admin overview" },
      { status: 500 }
    );
  }
}
