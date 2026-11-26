import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";
import { runTradingPoolEngine } from "@/lib/tradingPoolEngine";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function GET() {
  try {
    const res = await pool.query(`
      SELECT id, email, name,
             COALESCE(trading_pool, 0)::numeric AS trading_pool,
             COALESCE(withdrawable_balance, 0)::numeric AS available_balance,
             COALESCE(pool_target, COALESCE(trading_pool, 0))::numeric AS pool_target
      FROM users
      ORDER BY id DESC
      LIMIT 200
    `);
    return NextResponse.json({ ok: true, users: res.rows });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || "Failed to load users" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const client = await pool.connect();
  try {
    const body = await req.json();
    const userId = Number(body?.userId);
    const action = (body?.action || "ADMIN_SET") as "DEPOSIT" | "TRADE_CLOSE" | "ADMIN_SET";
    const amount = Number(body?.amount ?? body?.tradingPool ?? 0);

    if (!userId || !Number.isFinite(amount)) {
      return NextResponse.json({ ok: false, error: "Invalid userId or amount" }, { status: 400 });
    }

    await client.query("BEGIN");

    const uRes = await client.query(
      `SELECT id,
              COALESCE(trading_pool, 0)::numeric AS trading_pool,
              COALESCE(withdrawable_balance, 0)::numeric AS available_balance,
              COALESCE(pool_target, COALESCE(trading_pool, 0))::numeric AS pool_target
       FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    if (uRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ ok: false, error: "User not found" }, { status: 404 });
    }

    const u = uRes.rows[0];
    const result = runTradingPoolEngine({
      current: {
        tradingPool: Number(u.trading_pool),
        availableBalance: Number(u.available_balance),
        poolTarget: Number(u.pool_target),
      },
      action,
      amount,
      tradeMeta: {
        adminAvailableBalance:
          body?.availableBalance !== undefined ? Number(body.availableBalance) : undefined,
        adminPoolTarget:
          body?.poolTarget !== undefined ? Number(body.poolTarget) : undefined,
      },
    });

    const updated = await client.query(
      `UPDATE users
       SET trading_pool = $1,
           withdrawable_balance = $2,
           pool_target = $3,
           updated_at = NOW()
       WHERE id = $4
       RETURNING id,
                 COALESCE(trading_pool, 0)::numeric AS trading_pool,
                 COALESCE(withdrawable_balance, 0)::numeric AS available_balance,
                 COALESCE(pool_target, 0)::numeric AS pool_target`,
      [result.state.tradingPool, result.state.availableBalance, result.state.poolTarget, userId]
    );

    await client.query("COMMIT");

    return NextResponse.json({
      ok: true,
      tier: result.tier,
      user: updated.rows[0],
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    return NextResponse.json({ ok: false, error: err?.message || "Admin update failed" }, { status: 500 });
  } finally {
    client.release();
  }
}
