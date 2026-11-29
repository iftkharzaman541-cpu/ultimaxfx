import { isWeekendMarketClosed } from "@/lib/marketSchedule";
import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function POST(req: NextRequest) {
  const client = await pool.connect();
  let step = "init";
  try {
    const reqBodyPeek = await req.clone().json().catch(() => ({}));
    if (isWeekendMarketClosed(new Date(), reqBodyPeek?.email)) {
      return NextResponse.json({ ok: false, error: "Market closed" }, { status: 403 });
    }
    const body = await req.json();
    const rawTradeId = Number(body?.tradeId); const tradeId = Number.isInteger(rawTradeId) && rawTradeId > 0 ? rawTradeId : 0;
    const clientTradeId = String(body?.clientTradeId || "").trim();
    const closeReason = String(body?.reason || "User Closed").trim() || "User Closed";
    let userId = Math.max(0, Math.round(Number(body?.userId) || 0));
    const realizedPnl = Number(body?.realizedPnl);
    const exitPrice = Number.isFinite(Number(body?.exitPrice)) ? Number(body.exitPrice) : 0;
    const entryPrice = Number.isFinite(Number(body?.entryPrice)) && Number(body?.entryPrice) > 0 ? Number(body.entryPrice) : exitPrice;
    const lotSize = Number.isFinite(Number(body?.lotSize)) && Number(body?.lotSize) > 0 ? Number(body.lotSize) : 0.01;

    if (!Number.isFinite(realizedPnl)) {
      return NextResponse.json(
        { ok: false, error: "Invalid realizedPnl" },
        { status: 400 }
      );
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS trades (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        symbol VARCHAR(32) DEFAULT 'XAUUSD',
        side VARCHAR(16) DEFAULT 'BUY',
        lot_size NUMERIC(12,4) DEFAULT 0.01,
        entry_price NUMERIC(14,4) DEFAULT 0,
        exit_price NUMERIC(14,4) DEFAULT 0,
        status VARCHAR(24) DEFAULT 'CLOSED',
        pnl NUMERIC(14,4) DEFAULT 0,
        trading_pool_after NUMERIC(14,4) DEFAULT 0,
        available_balance_after NUMERIC(14,4) DEFAULT 0,
        pool_target_after NUMERIC(14,4) DEFAULT 0,
        ticket_code VARCHAR(64),
        created_at TIMESTAMP DEFAULT NOW(),
        closed_at TIMESTAMP DEFAULT NOW()
      )
    `).catch(() => {});
    await client.query(`ALTER TABLE trades ADD COLUMN IF NOT EXISTS ticket_code VARCHAR(64)`).catch(() => {});
    await client.query(`ALTER TABLE trades ADD COLUMN IF NOT EXISTS client_trade_id VARCHAR(120)`).catch(() => {});
    await client.query(`ALTER TABLE trades ADD COLUMN IF NOT EXISTS close_reason VARCHAR(64)`).catch(() => {});
    await client.query(`ALTER TABLE trades ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()`).catch(() => {});
    await client.query(`ALTER TABLE trades ALTER COLUMN lot_size TYPE NUMERIC(12,4) USING COALESCE(lot_size::numeric, 0.01)`).catch(() => {});
    await client.query(`ALTER TABLE trades ALTER COLUMN entry_price TYPE NUMERIC(14,4) USING COALESCE(entry_price::numeric, 0)`).catch(() => {});
    await client.query(`ALTER TABLE trades ALTER COLUMN exit_price TYPE NUMERIC(14,4) USING COALESCE(exit_price::numeric, 0)`).catch(() => {});
    await client.query(`ALTER TABLE trades ALTER COLUMN pnl TYPE NUMERIC(14,4) USING COALESCE(pnl::numeric, 0)`).catch(() => {});
    await client.query(`ALTER TABLE trades ALTER COLUMN trading_pool_after TYPE NUMERIC(14,4) USING COALESCE(trading_pool_after::numeric, 0)`).catch(() => {});
    await client.query(`ALTER TABLE trades ALTER COLUMN available_balance_after TYPE NUMERIC(14,4) USING COALESCE(available_balance_after::numeric, 0)`).catch(() => {});
    await client.query(`ALTER TABLE trades ALTER COLUMN pool_target_after TYPE NUMERIC(14,4) USING COALESCE(pool_target_after::numeric, 0)`).catch(() => {});
    await client.query("BEGIN");

    if (!userId) {
      const emailHint = String(body?.email || "").trim();
      if (emailHint) {
        const byEmail = await client.query(
          `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
          [emailHint]
        );
        if ((byEmail.rowCount ?? 0) > 0) {
          userId = Number(byEmail.rows[0].id);
        }
      }
    }

    if (!userId) {
      const firstU = await client.query(`SELECT id FROM users ORDER BY id ASC LIMIT 1`);
      if ((firstU.rowCount ?? 0) > 0) {
        userId = Number(firstU.rows[0].id);
      }
    }

    if (!userId) {
      await client.query("ROLLBACK");
      return NextResponse.json({ ok: false, error: "User not found" }, { status: 404 });
    }

    const symbol = String(body?.symbol || "XAUUSD");
    const side = String(body?.side || "BUY");

    const uRes = await client.query(
      `SELECT COALESCE(trading_pool, 0)::float AS trading_pool,
              COALESCE(withdrawable_balance, 0)::float AS withdrawable_balance,
              COALESCE(pool_target, 0)::float AS pool_target
       FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    if ((uRes.rowCount ?? 0) === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ ok: false, error: "User record not found" }, { status: 404 });
    }

    const curPool = Number(uRes.rows[0]?.trading_pool ?? 0);
    const curAvail = Number(uRes.rows[0]?.withdrawable_balance ?? 0);
    const curTarget = Number(uRes.rows[0]?.pool_target ?? 0);

    let calcPool = curPool;
    let calcAvail = curAvail;
    if (realizedPnl >= 0) {
      calcAvail = Math.round((curAvail + realizedPnl) * 100) / 100;
    } else {
      const loss = Math.abs(realizedPnl);
      if (curAvail >= loss) {
        calcAvail = Math.round((curAvail - loss) * 100) / 100;
      } else {
        const remainingLoss = loss - Math.max(0, curAvail);
        calcAvail = 0;
        calcPool = Math.max(0, Math.round((curPool - remainingLoss) * 100) / 100);
      }
    }

    let nextPool =
      body?.tradingPool !== undefined && Number.isFinite(Number(body.tradingPool))
        ? Math.max(0, Math.round(Number(body.tradingPool) * 100) / 100)
        : calcPool;
    let nextAvail =
      body?.availableBalance !== undefined && Number.isFinite(Number(body.availableBalance))
        ? Math.round(Number(body.availableBalance) * 100) / 100
        : calcAvail;

    if (nextAvail < 0) {
      nextPool = Math.max(0, Math.round((nextPool + nextAvail) * 100) / 100);
      nextAvail = 0;
    }
    const nextTarget =
      body?.poolTarget !== undefined && Number.isFinite(Number(body.poolTarget))
        ? Math.round(Number(body.poolTarget) * 100) / 100
        : curTarget;

    await client.query(
      `UPDATE users
       SET trading_pool = $1,
           withdrawable_balance = $2,
           pool_target = $3
       WHERE id = $4`,
      [nextPool, nextAvail, nextTarget, userId]
    );

    const tier = nextPool + nextAvail >= 1000 ? "Prime" : "Standard";
    const incomingTicket = String(body?.ticketCode || clientTradeId || "").trim();
    const ticketCode = incomingTicket || `UFX-TKT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    let updatedCount = 0;
    step = "upd_by_id"; if (tradeId > 0) {
      const updRes = await client.query(
        `UPDATE trades
         SET status = 'CLOSED',
             ticket_code = COALESCE(NULLIF(ticket_code, ''), $10),
             lot_size = CASE WHEN $1 > 0 THEN $1 ELSE lot_size END,
             entry_price = CASE WHEN $2 > 0 THEN $2 ELSE entry_price END,
             exit_price = CASE WHEN $3 > 0 THEN $3 ELSE exit_price END,
             pnl = $4,
             trading_pool_after = $5,
             available_balance_after = $6,
             pool_target_after = $7,
             closed_at = NOW()
         WHERE id = $8 AND user_id = $9`,
        [
          lotSize,
          entryPrice,
          exitPrice,
          realizedPnl,
          nextPool,
          nextAvail,
          nextTarget,
          tradeId,
          userId,
          ticketCode,
        ]
      );
      updatedCount = updRes.rowCount ?? 0;
    }
    step = "upd_by_client_id"; if (updatedCount === 0 && clientTradeId) {
      const byClientId = await client.query(
        `UPDATE trades
         SET status = 'CLOSED',
             close_reason = $1,
             ticket_code = COALESCE(NULLIF(ticket_code, ''), $2),
             lot_size = CASE WHEN $3::numeric > 0 THEN $3::numeric ELSE lot_size END,
             entry_price = CASE WHEN $4::numeric > 0 THEN $4::numeric ELSE entry_price END,
             exit_price = CASE WHEN $5::numeric > 0 THEN $5::numeric ELSE exit_price END,
             pnl = $6::numeric,
             trading_pool_after = $7::numeric,
             available_balance_after = $8::numeric,
             pool_target_after = $9::numeric,
             updated_at = NOW(),
             closed_at = NOW()
         WHERE user_id = $10::integer AND UPPER(COALESCE(status, '')) = 'OPEN' AND (client_trade_id = $11::text OR ticket_code = $11::text OR CAST(id AS TEXT) = $11::text)`,
        [
          closeReason,
          ticketCode,
          lotSize,
          entryPrice,
          exitPrice,
          realizedPnl,
          nextPool,
          nextAvail,
          nextTarget,
          userId,
          clientTradeId,
        ]
      );
      updatedCount = byClientId.rowCount ?? 0;
    }
    step = "upd_by_open_match"; if (updatedCount === 0) {
      const byOpenMatch = await client.query(
        `UPDATE trades
         SET status = 'CLOSED',
             close_reason = $1::text,
             ticket_code = COALESCE(NULLIF(ticket_code, ''), $2::text),
             exit_price = CASE WHEN $3::numeric > 0 THEN $3::numeric ELSE exit_price END,
             pnl = $4::numeric,
             trading_pool_after = $5::numeric,
             available_balance_after = $6::numeric,
             pool_target_after = $7::numeric,
             updated_at = NOW(),
             closed_at = NOW()
         WHERE id = (
           SELECT id FROM trades
           WHERE user_id = $8::integer AND UPPER(status) = 'OPEN' AND UPPER(side) = UPPER($9::text)
             AND ABS(COALESCE(entry_price::numeric, 0) - $10::numeric) < 0.05
           ORDER BY id DESC LIMIT 1
         )`,
        [
          String(closeReason),
          String(ticketCode),
          Number(exitPrice || 0),
          Number(realizedPnl || 0),
          Number(nextPool || 0),
          Number(nextAvail || 0),
          Number(nextTarget || 0),
          Math.round(Number(userId)),
          String(side),
          Number(entryPrice || 0),
        ]
      );
      updatedCount = byOpenMatch.rowCount ?? 0;
    }
    step = "insert_closed";
    if (updatedCount === 0 && clientTradeId) {
      const existingClosed = await client.query(
        `SELECT id FROM trades WHERE user_id = $1 AND client_trade_id = $2 AND UPPER(COALESCE(status, '')) = 'CLOSED' LIMIT 1`,
        [userId, clientTradeId]
      );
      if ((existingClosed.rowCount ?? 0) > 0) {
        updatedCount = existingClosed.rowCount ?? 1;
      }
    }
    if (updatedCount === 0) {
      await client.query(
        `INSERT INTO trades
           (user_id, client_trade_id, symbol, side, lot_size, entry_price, exit_price, status, close_reason, pnl, trading_pool_after, available_balance_after, pool_target_after, ticket_code, created_at, updated_at, closed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'CLOSED', $8, $9, $10, $11, $12, $13, NOW(), NOW(), NOW())`,
        [
          userId,
          clientTradeId || null,
          symbol,
          side,
          lotSize > 0 ? lotSize : 0.01,
          entryPrice,
          exitPrice,
          closeReason,
          realizedPnl,
          nextPool,
          nextAvail,
          nextTarget,
          ticketCode,
        ]
      );
    }

    await client.query("COMMIT");

    const totalAssets = Math.round((nextPool + nextAvail) * 100) / 100;

    return NextResponse.json({
      ok: true,
      userId,
      tier,
      balances: {
        trading_pool: nextPool,
        available_balance: nextAvail,
        withdrawable_balance: nextAvail,
        pool_target: nextTarget,
        total_assets: totalAssets,
      },
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { ok: false, error: `[${step}] ${err?.message || "Trade close failed"}` },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
