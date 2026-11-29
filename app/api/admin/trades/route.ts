import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { ensureAdminSchema, getPool } from "@/app/api/admin/_db";

let schemaReady = false;
async function ensureTradesSchema(pool: ReturnType<typeof getPool>) {
  if (schemaReady) return;
  await ensureAdminSchema(pool);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS trades (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      client_trade_id VARCHAR(120),
      symbol VARCHAR(32) DEFAULT 'XAUUSD',
      side VARCHAR(16) DEFAULT 'BUY',
      lot_size NUMERIC(12,4) DEFAULT 0.01,
      entry_price NUMERIC(14,4) DEFAULT 0,
      exit_price NUMERIC(14,4) DEFAULT 0,
      tp NUMERIC(14,4),
      sl NUMERIC(14,4),
      margin NUMERIC(14,4) DEFAULT 0,
      leverage NUMERIC(10,2) DEFAULT 1,
      status VARCHAR(24) DEFAULT 'OPEN',
      close_reason VARCHAR(64),
      pnl NUMERIC(14,4) DEFAULT 0,
      trading_pool_after NUMERIC(14,4) DEFAULT 0,
      available_balance_after NUMERIC(14,4) DEFAULT 0,
      pool_target_after NUMERIC(14,4) DEFAULT 0,
      ticket_code VARCHAR(64),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW(),
      closed_at TIMESTAMP
    )
  `).catch(() => {});

  schemaReady = true;
  await pool.query(`
    ALTER TABLE trades
      ADD COLUMN IF NOT EXISTS client_trade_id VARCHAR(120),
      ADD COLUMN IF NOT EXISTS tp NUMERIC(14,4),
      ADD COLUMN IF NOT EXISTS sl NUMERIC(14,4),
      ADD COLUMN IF NOT EXISTS margin NUMERIC(14,4) DEFAULT 0,
      ADD COLUMN IF NOT EXISTS leverage NUMERIC(10,2) DEFAULT 1,
      ADD COLUMN IF NOT EXISTS close_reason VARCHAR(64),
      ADD COLUMN IF NOT EXISTS ticket_code VARCHAR(64),
      ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS last_mark_price NUMERIC(14,4),
      ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP
  `).catch(() => {});
}

async function getCurrentGoldPrice(pool: ReturnType<typeof getPool>, req?: NextRequest): Promise<number> {
  // 1) First fetch exact same /api/market/gold price that user dashboard chart uses
  try {
    const origin = req?.nextUrl?.origin || "http://127.0.0.1:3000";
    const r = await fetch(origin + "/api/market/gold?tf=1m", { cache: "no-store" });
    if (r.ok) {
      const j = await r.json();
      const livePx = Number(j?.price || 0);
      if (Number.isFinite(livePx) && livePx > 100) return Number(livePx.toFixed(2));
    }
  } catch {}
  try {
    const res = await pool.query(
      `SELECT COALESCE(NULLIF(live_signal_price, 0), NULLIF(target_price, 0), NULLIF(start_price, 0), 3612.43)::float AS px
       FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1`
    );
    const dbPx = Number(res.rows?.[0]?.px || 0);
    if (Number.isFinite(dbPx) && dbPx > 100) return Number(dbPx.toFixed(2));
  } catch {}
  return 3612.43;
}

function getSideMarkPrice(side: string, baseChartPrice: number): number {
  const isSell = String(side || "BUY").toUpperCase() === "SELL";
  const mark = isSell ? baseChartPrice + 0.25 : baseChartPrice - 0.25;
  return Number(mark.toFixed(2));
}

function calcPnl(side: string, entryPrice: number, exitPrice: number, lotSize: number): number {
  const diff = String(side || "BUY").toUpperCase() === "SELL"
    ? entryPrice - exitPrice
    : exitPrice - entryPrice;
  const lotVal = Math.max(0.01, Number(lotSize || 0.01));
  return Number((diff * (lotVal / 0.01)).toFixed(2));
}

export async function GET(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    const pool = getPool();
    await ensureTradesSchema(pool);

    const q = String(req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
    const statusFilter = String(req.nextUrl.searchParams.get("status") || "all").trim().toLowerCase();

    const rowsRes = await pool.query(`
      SELECT
        t.id,
        t.user_id,
        COALESCE(t.client_trade_id, '') AS client_trade_id,
        COALESCE(t.symbol, 'XAUUSD') AS symbol,
        COALESCE(t.side, 'BUY') AS side,
        COALESCE(t.lot_size, 0.01)::float AS lot_size,
        COALESCE(t.entry_price, 0)::float AS entry_price,
        COALESCE(t.last_mark_price, 0)::float AS last_mark_price,
        COALESCE(t.exit_price, 0)::float AS exit_price,
        t.tp::float AS tp,
        t.sl::float AS sl,
        COALESCE(t.margin, 0)::float AS margin,
        COALESCE(t.leverage, 1)::float AS leverage,
        UPPER(COALESCE(t.status, 'OPEN')) AS status,
        COALESCE(t.close_reason, '') AS close_reason,
        COALESCE(t.pnl, 0)::float AS pnl,
        COALESCE(t.trading_pool_after, 0)::float AS trading_pool_after,
        COALESCE(t.available_balance_after, 0)::float AS available_balance_after,
        COALESCE(t.ticket_code, '') AS ticket_code,
        t.created_at,
        COALESCE(t.updated_at, t.created_at) AS updated_at,
        t.closed_at,
        COALESCE(u.full_name, '') AS full_name,
        COALESCE(u.username, '') AS username,
        COALESCE(u.email, '') AS email
      FROM trades t
      LEFT JOIN users u ON u.id = t.user_id
      ORDER BY t.id DESC
      LIMIT 300
    `);

    const marketPrice = await getCurrentGoldPrice(pool, req);

    let allTrades = (rowsRes.rows || []).map((r: any) => {
      const isOpen = String(r.status || "").toUpperCase() === "OPEN";
      const sideMark = isOpen ? getSideMarkPrice(r.side, marketPrice) : Number(r.exit_price || marketPrice);
      const livePnl = isOpen
        ? calcPnl(r.side, Number(r.entry_price || sideMark), sideMark, Number(r.lot_size || 0.01))
        : Number(r.pnl || 0);
      return {
        ...r,
        status: isOpen ? "OPEN" : "CLOSED",
        current_mark: sideMark,
        live_pnl: livePnl,
      };
    });

    if (q) {
      allTrades = allTrades.filter((t: any) => {
        const hay = [
          t.id,
          t.user_id,
          t.client_trade_id,
          t.symbol,
          t.side,
          t.email,
          t.username,
          t.full_name,
          t.ticket_code,
        ]
          .map((v) => String(v || "").toLowerCase())
          .join(" ");
        return hay.includes(q);
      });
    }

    const openTrades = allTrades
      .filter((t: any) => t.status === "OPEN")
      .sort((a: any, b: any) => Number(b.id) - Number(a.id));

    const closedTrades = allTrades
      .filter((t: any) => t.status !== "OPEN")
      .sort((a: any, b: any) => {
        const ta = new Date(b.closed_at || b.updated_at || b.created_at || 0).getTime();
        const tb = new Date(a.closed_at || a.updated_at || a.created_at || 0).getTime();
        return ta - tb || Number(b.id) - Number(a.id);
      });

    const filteredTrades =
      statusFilter === "open"
        ? openTrades
        : statusFilter === "closed"
        ? closedTrades
        : [...openTrades, ...closedTrades];

    return NextResponse.json({
      ok: true,
      marketPrice,
      counts: {
        all: allTrades.length,
        open: openTrades.length,
        closed: closedTrades.length,
      },
      openTrades,
      closedTrades,
      trades: filteredTrades,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || "Failed to load trades" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await ensureTradesSchema(pool);
    const body = await req.json();
    const action = String(body?.action || "sync_open").trim();

    if (action === "update_tpsl") {
      let tUserId = Number(body?.userId || 0);
      const tEmail = String(body?.email || "").trim();
      if (!tUserId && tEmail) {
        const uRes = await client.query(
          `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
          [tEmail]
        );
        if ((uRes.rowCount ?? 0) > 0) tUserId = Number(uRes.rows[0].id);
      }
      if (!tUserId) {
        client.release();
        return NextResponse.json({ ok: false, error: "User not found" }, { status: 400 });
      }
      const cId = String(body?.clientTradeId || "").trim();
      const tSide = String(body?.side || "").toUpperCase();
      const tEntry = Number(body?.entryPrice || 0);
      const rawTp = body?.tp === null || body?.tp === undefined || body?.tp === "" ? null : Number(body.tp);
      const rawSl = body?.sl === null || body?.sl === undefined || body?.sl === "" ? null : Number(body.sl);
      const cleanTp = rawTp !== null && Number.isFinite(rawTp) && rawTp > 0 ? rawTp : null;
      const cleanSl = rawSl !== null && Number.isFinite(rawSl) && rawSl > 0 ? rawSl : null;

      let updated = 0;
      if (cId) {
        const r1 = await client.query(
          `UPDATE trades
           SET tp = $1, sl = $2, updated_at = NOW()
           WHERE user_id = $3 AND client_trade_id = $4 AND UPPER(status) = 'OPEN'`,
          [cleanTp, cleanSl, tUserId, cId]
        );
        updated = r1.rowCount ?? 0;
      }
      if (!updated) {
        await client.query(
          `UPDATE trades
           SET tp = $1, sl = $2, updated_at = NOW()
           WHERE id = (
             SELECT id FROM trades
             WHERE user_id = $3 AND UPPER(status) = 'OPEN'
               AND ($4 = '' OR UPPER(side) = $4)
               AND ($5 <= 0 OR ABS(COALESCE(entry_price, 0) - $5) < 0.05)
             ORDER BY id DESC LIMIT 1
           )`,
          [cleanTp, cleanSl, tUserId, tSide, tEntry]
        );
      }
      client.release();
      return NextResponse.json({ ok: true, tp: cleanTp, sl: cleanSl });
    }

    if (action === "reconcile_open") {
      let rUserId = Number(body?.userId || 0);
      const rEmail = String(body?.email || "").trim();
      if (!rUserId && rEmail) {
        const uRes = await client.query(`SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`, [rEmail]);
        if ((uRes.rowCount ?? 0) > 0) rUserId = Number(uRes.rows[0].id);
      }
      if (!rUserId) {
        client.release();
        return NextResponse.json({ ok: true });
      }
      const activeIds: string[] = Array.isArray(body?.activeClientTradeIds)
        ? body.activeClientTradeIds.map((x: any) => String(x)).filter(Boolean)
        : [];
      const markPx = Number(body?.markPrice || 0) > 100 ? Number(body.markPrice) : await getCurrentGoldPrice(pool);

      const staleRes = activeIds.length > 0
        ? await client.query(
            `SELECT id, side, lot_size::float, entry_price::float FROM trades
             WHERE user_id = $1 AND UPPER(status) = 'OPEN' AND client_trade_id IS NOT NULL AND client_trade_id <> ''
               AND NOT (client_trade_id = ANY($2::text[]))`,
            [rUserId, activeIds]
          )
        : await client.query(
            `SELECT id, side, lot_size::float, entry_price::float FROM trades
             WHERE user_id = $1 AND UPPER(status) = 'OPEN'`,
            [rUserId]
          );

      for (const st of staleRes.rows || []) {
        const pnl = calcPnl(st.side, Number(st.entry_price || markPx), markPx, Number(st.lot_size || 0.01));
        await client.query(
          `UPDATE trades
           SET status = 'CLOSED',
               close_reason = COALESCE(NULLIF(close_reason, ''), 'User Closed'),
               exit_price = $1,
               pnl = $2,
               updated_at = NOW(),
               closed_at = NOW()
           WHERE id = $3 AND UPPER(status) = 'OPEN'`,
          [markPx, pnl, st.id]
        );
      }
      client.release();
      return NextResponse.json({ ok: true, reconciled: staleRes.rowCount ?? 0 });
    }

    if (action === "user_status") {
      let qUserId = Number(body?.userId || 0);
      const qEmail = String(body?.email || "").trim();
      if (!qUserId && qEmail) {
        const uRes = await client.query(
          `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
          [qEmail]
        );
        if ((uRes.rowCount ?? 0) > 0) qUserId = Number(uRes.rows[0].id);
      }
      if (!qUserId) {
        client.release();
        return NextResponse.json({ ok: true, closedTrades: [], balances: null });
      }
      const clientIds: string[] = Array.isArray(body?.clientTradeIds)
        ? body.clientTradeIds.map((x: any) => String(x)).filter(Boolean)
        : [];
      let closedRows: any[] = [];
      if (clientIds.length > 0) {
        const cRes = await client.query(
          `SELECT id, client_trade_id, symbol, side, lot_size::float, entry_price::float, exit_price::float,
                  margin::float, leverage::float, pnl::float, close_reason, closed_at,
                  trading_pool_after::float, available_balance_after::float, pool_target_after::float
           FROM trades
           WHERE user_id = $1 AND UPPER(status) = 'CLOSED' AND client_trade_id = ANY($2::text[])
           ORDER BY id DESC`,
          [qUserId, clientIds]
        );
        closedRows = cRes.rows || [];
      }
      const balRes = await client.query(
        `SELECT COALESCE(trading_pool, 0)::float AS trading_pool,
                COALESCE(withdrawable_balance, 0)::float AS withdrawable_balance,
                COALESCE(pool_target, 0)::float AS pool_target
         FROM users WHERE id = $1 LIMIT 1`,
        [qUserId]
      );
      client.release();
      return NextResponse.json({
        ok: true,
        closedTrades: closedRows,
        balances: balRes.rows?.[0] || null,
      });
    }

    if (action === "admin_close") {
      const authErr = await requireAdmin(req);
      if (authErr) {
        client.release();
        return authErr;
      }

      const tradeId = Number(body?.tradeId || 0);
      if (!tradeId) {
        client.release();
        return NextResponse.json({ ok: false, error: "Invalid tradeId" }, { status: 400 });
      }

      await client.query("BEGIN");
      const tRes = await client.query(
        `SELECT * FROM trades WHERE id = $1 FOR UPDATE`,
        [tradeId]
      );
      if ((tRes.rowCount ?? 0) === 0) {
        await client.query("ROLLBACK");
        client.release();
        return NextResponse.json({ ok: false, error: "Trade not found" }, { status: 404 });
      }

      const trade = tRes.rows[0];
      if (String(trade.status || "").toUpperCase() === "CLOSED") {
        await client.query("ROLLBACK");
        client.release();
        return NextResponse.json({ ok: true, alreadyClosed: true, trade });
      }

      const userId = Number(trade.user_id);
      const uRes = await client.query(
        `SELECT id,
                COALESCE(trading_pool, 0)::float AS trading_pool,
                COALESCE(withdrawable_balance, 0)::float AS withdrawable_balance,
                COALESCE(pool_target, 0)::float AS pool_target
         FROM users WHERE id = $1 FOR UPDATE`,
        [userId]
      );
      if ((uRes.rowCount ?? 0) === 0) {
        await client.query("ROLLBACK");
        client.release();
        return NextResponse.json({ ok: false, error: "User not found" }, { status: 404 });
      }

      const marketPrice =
        Number(body?.exitPrice || 0) > 0
          ? Number(body.exitPrice)
          : Number(trade.last_mark_price || 0) > 100
          ? Number(trade.last_mark_price)
          : await getCurrentGoldPrice(pool);
      const entryPrice = Number(trade.entry_price || marketPrice);
      const lotSize = Math.max(0.01, Number(trade.lot_size || 0.01));
      const realizedPnl = calcPnl(trade.side, entryPrice, marketPrice, lotSize);

      const curPool = Number(uRes.rows[0].trading_pool || 0);
      const curAvail = Number(uRes.rows[0].withdrawable_balance || 0);
      const curTarget = Number(uRes.rows[0].pool_target || curPool);
      const nextAvail = Math.round((curAvail + realizedPnl) * 100) / 100;

      await client.query(
        `UPDATE users
         SET withdrawable_balance = $1
         WHERE id = $2`,
        [nextAvail, userId]
      );

      const ticketCode = String(trade.ticket_code || trade.client_trade_id || "").trim() || `UFX-TKT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

      const updRes = await client.query(
        `UPDATE trades
         SET status = 'CLOSED',
             close_reason = 'Admin Closed',
             exit_price = $1,
             pnl = $2,
             trading_pool_after = $3,
             available_balance_after = $4,
             pool_target_after = $5,
             ticket_code = $6,
             updated_at = NOW(),
             closed_at = NOW()
         WHERE id = $7
         RETURNING *`,
        [marketPrice, realizedPnl, curPool, nextAvail, curTarget, ticketCode, tradeId]
      );

      await client.query("COMMIT");
      client.release();

      return NextResponse.json({
        ok: true,
        trade: updRes.rows[0],
        realizedPnl,
        exitPrice: marketPrice,
        balances: {
          trading_pool: curPool,
          available_balance: nextAvail,
          withdrawable_balance: nextAvail,
          pool_target: curTarget,
          total_assets: Math.round((curPool + nextAvail) * 100) / 100,
        },
      });
    }

    // Sync open trade / TP & SL update from user dashboard
    let userId = Number(body?.userId || 0);
    const emailHint = String(body?.email || "").trim();
    if (!userId && emailHint) {
      const uByEmail = await client.query(
        `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
        [emailHint]
      );
      if ((uByEmail.rowCount ?? 0) > 0) userId = Number(uByEmail.rows[0].id);
    }
    if (!userId) {
      const cookieHeader = req.headers.get("cookie") || "";
      const tokenMatch = cookieHeader.match(/(?:^|;\s*)(?:ufx_token|token|session)=([^;]+)/);
      if (tokenMatch && tokenMatch[1]) {
        try {
          const raw = decodeURIComponent(tokenMatch[1]);
          const parts = raw.split(".");
          if (parts.length >= 2) {
            const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
            const subId = Number(payload?.userId || payload?.id || payload?.sub || 0);
            if (subId > 0) userId = subId;
            if (!userId && payload?.email) {
              const uByJwt = await client.query(
                `SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1`,
                [String(payload.email)]
              );
              if ((uByJwt.rowCount ?? 0) > 0) userId = Number(uByJwt.rows[0].id);
            }
          }
        } catch {}
      }
    }

    if (!userId) {
      client.release();
      return NextResponse.json({ ok: false, error: "Missing userId" }, { status: 400 });
    }

    const clientTradeId = String(body?.clientTradeId || "").trim();
    const symbol = String(body?.symbol || "XAUUSD").trim() || "XAUUSD";
    const side = String(body?.side || "BUY").toUpperCase() === "SELL" ? "SELL" : "BUY";
    const lotSize = Number.isFinite(Number(body?.lotSize)) && Number(body?.lotSize) > 0 ? Number(body.lotSize) : 0.01;
    const entryPrice = Number.isFinite(Number(body?.entryPrice)) ? Number(body.entryPrice) : 0;
    const markPrice = Number.isFinite(Number(body?.markPrice)) ? Number(body.markPrice) : 0;
    const margin = Number.isFinite(Number(body?.margin)) ? Number(body.margin) : 0;
    const leverage = Math.max(1, Math.round(Number.isFinite(Number(body?.leverage)) && Number(body?.leverage) > 0 ? Number(body.leverage) : 1));
    const tp = body?.tp === "" || body?.tp === null || body?.tp === undefined ? null : Number(body.tp);
    const sl = body?.sl === "" || body?.sl === null || body?.sl === undefined ? null : Number(body.sl);

    if (clientTradeId) {
      const existing = await client.query(
        `SELECT id, status FROM trades WHERE user_id = $1 AND client_trade_id = $2 ORDER BY id DESC LIMIT 1`,
        [userId, clientTradeId]
      );
      if ((existing.rowCount ?? 0) > 0) {
        const row = existing.rows[0];
        if (String(row.status || "").toUpperCase() === "CLOSED") {
          client.release();
          return NextResponse.json({ ok: true, id: row.id, status: "CLOSED" });
        }
        await client.query(
          `UPDATE trades
           SET symbol = $1,
               side = $2,
               lot_size = $3,
               entry_price = CASE WHEN $4 > 0 THEN $4 ELSE entry_price END,
               margin = CASE WHEN $5 > 0 THEN $5 ELSE margin END,
               leverage = CASE WHEN $6 > 0 THEN $6 ELSE leverage END,
               tp = $7,
               sl = $8,
               last_mark_price = CASE WHEN $9 > 100 THEN $9 ELSE last_mark_price END,
               updated_at = NOW()
           WHERE id = $10`,
          [symbol, side, lotSize, entryPrice, margin, leverage, Number.isFinite(tp) ? tp : null, Number.isFinite(sl) ? sl : null, markPrice, row.id]
        );
        client.release();
        return NextResponse.json({ ok: true, id: row.id, status: "OPEN" });
      }
    }

    const ins = await client.query(
      `INSERT INTO trades
         (user_id, client_trade_id, ticket_code, symbol, side, lot_size, entry_price, tp, sl, margin, leverage, last_mark_price, status, created_at, updated_at)
       VALUES ($1, $2, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'OPEN', NOW(), NOW())
       RETURNING id`,
      [
        userId,
        clientTradeId || null,
        symbol,
        side,
        lotSize,
        entryPrice,
        Number.isFinite(tp) ? tp : null,
        Number.isFinite(sl) ? sl : null,
        margin,
        leverage,
        markPrice > 100 ? markPrice : null,
      ]
    );

    client.release();
    return NextResponse.json({ ok: true, id: ins.rows[0]?.id, status: "OPEN" });
  } catch (err: any) {
    try { await client.query("ROLLBACK"); } catch {}
    client.release();
    return NextResponse.json(
      { ok: false, error: err?.message || "Trade sync failed" },
      { status: 500 }
    );
  }
}
