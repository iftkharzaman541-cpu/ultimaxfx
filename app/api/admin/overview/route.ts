import { ensureUltimaxAiSchema } from "@/lib/ultimaxAiEngine";
import { requireAdmin } from "@/lib/adminAuth";
import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

export async function GET(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    const pool = getPool();
    await ensureAdminSchema(pool);
      await ensureUltimaxAiSchema(pool);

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
        (COALESCE(kyc_front_image, '') <> '') AS has_kyc_front,
        (COALESCE(kyc_back_image, '') <> '') AS has_kyc_back,
        COALESCE(withdrawal_wallet, '') AS withdrawal_wallet,
        COALESCE(withdrawal_wallet_label, '') AS withdrawal_wallet_label,
        COALESCE(ultimax_ai_enabled, false) AS ultimax_ai_enabled,
          COALESCE(ultimax_ai_locked, 0)::float AS ultimax_ai_locked,
          COALESCE(ultimax_ai_profit, 0)::float AS ultimax_ai_profit,
          COALESCE(ultimax_ai_target, 0)::float AS ultimax_ai_target,
          ultimax_ai_started_at,
          ultimax_ai_unlock_at,
          ultimax_ai_doubled_at,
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
    let locksByUser: Record<number, any[]> = {};
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ufx_compounding_locks (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL,
          amount NUMERIC(14,2) NOT NULL,
          term_days INTEGER NOT NULL,
          status VARCHAR(32) DEFAULT 'Active',
          unlock_at TIMESTAMP NOT NULL,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);
      await pool.query(`
        WITH expired AS (
          UPDATE ufx_compounding_locks
          SET status = 'Unlocked'
          WHERE LOWER(COALESCE(status, 'Active')) = 'active' AND unlock_at <= NOW()
          RETURNING user_id, amount
        ),
        grouped AS (
          SELECT user_id, COALESCE(SUM(amount), 0)::numeric(14,2) AS released_amt
          FROM expired
          GROUP BY user_id
        )
        UPDATE users u
        SET trading_pool = COALESCE(u.trading_pool, 0) + g.released_amt
        FROM grouped g
        WHERE u.id = g.user_id AND g.released_amt > 0
      `).catch(() => {});

      const locksRes = await pool.query(`
        SELECT
          id,
          user_id,
          COALESCE(amount, 0)::float AS amount,
          COALESCE(term_days, 30)::int AS term_days,
          COALESCE(status, 'Active') AS status,
          unlock_at,
          created_at,
          (unlock_at IS NULL OR unlock_at > NOW()) AS is_not_expired
        FROM ufx_compounding_locks
        ORDER BY id DESC
      `);
      for (const lr of locksRes.rows || []) {
        const uid = Number(lr.user_id);
        if (!locksByUser[uid]) locksByUser[uid] = [];
        locksByUser[uid].push(lr);
      }
    } catch {
      locksByUser = {};
    }

    const users = usersRes.rows.map((u: any) => {
      const uLocks = locksByUser[Number(u.id)] || [];
      const activeLocks = uLocks.filter(
        (l: any) =>
          String(l.status || "Active").toLowerCase() === "active" &&
          Boolean(l.is_not_expired)
      );
      const lockedBalance = activeLocks.reduce(
        (sum: number, l: any) => sum + Number(l.amount || 0),
        0
      );
      return {
        ...u,
        all_locks: uLocks,
        active_locks: activeLocks,
        locked_balance: lockedBalance,
      };
    });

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

    
    let signalBoosts: any[] = [];
    try {
      const bRes = await pool.query(
        `SELECT l.id, l.user_id, u.username, u.email, l.action_type, l.details, l.created_at
         FROM ufx_user_logs l
         LEFT JOIN users u ON u.id = l.user_id
         WHERE l.action_type IN ('Signal Boost Selected', 'Signal Boost Activated')
         ORDER BY l.created_at DESC LIMIT 30`
      );
      signalBoosts = bRes.rows || [];
    } catch {
      signalBoosts = [];
    }

    const tradesRes = await pool.query(`SELECT * FROM trades ORDER BY id DESC LIMIT 300`).catch((e) => { console.error('[overview trades]', e.message); return { rows: [] }; });
    const formattedTrades = (tradesRes.rows || []).map((t: any) => ({
      ...t,
      user_id: Number(t.user_id),
      ticket_code: t.ticket_code || `UFX-TKT-${String(t.id).padStart(6, '0')}`,
      available_balance_after: Number(t.available_balance_after ?? t.withdrawable_balance_after ?? 0),
      trading_pool_after: Number(t.trading_pool_after ?? 0),
    }));
    return NextResponse.json({
      trades: formattedTrades,
      signalBoosts,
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
