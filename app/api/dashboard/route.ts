import { syncUltimaxAiForUser } from "@/lib/ultimaxAiEngine";
import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 4000,
  idleTimeoutMillis: 10000,
});

let schemaReady = false;

async function ensureSchemaOnce() {
  if (schemaReady) return;
  try {
    await pool.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS trading_pool NUMERIC(14,2) DEFAULT 0.00;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS withdrawable_balance NUMERIC(14,2) DEFAULT 0.00;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS total_earnings NUMERIC(14,2) DEFAULT 0.00;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS profit_earnings NUMERIC(14,2) DEFAULT 0.00;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS bonuses NUMERIC(14,2) DEFAULT 0.00;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS builder_salary NUMERIC(14,2) DEFAULT 0.00;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS total_deposited NUMERIC(14,2) DEFAULT 0.00;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS total_withdrawn NUMERIC(14,2) DEFAULT 0.00;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status VARCHAR(32) DEFAULT 'Unverified';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_doc_type VARCHAR(64);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_doc_number VARCHAR(128);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS withdrawal_wallet VARCHAR(128);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS withdrawal_wallet_label VARCHAR(64);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS withdrawal_pin VARCHAR(32);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS two_fa_enabled BOOLEAN DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS telegram_connected BOOLEAN DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS ultimax_ai_enabled BOOLEAN DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code VARCHAR(32);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by VARCHAR(32);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS country VARCHAR(64) DEFAULT 'Pakistan';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_email BOOLEAN DEFAULT TRUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_payout BOOLEAN DEFAULT TRUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_referral BOOLEAN DEFAULT TRUE;

      CREATE TABLE IF NOT EXISTS ufx_transactions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        type VARCHAR(48) NOT NULL,
        description TEXT NOT NULL,
        amount NUMERIC(14,2) NOT NULL,
        status VARCHAR(32) DEFAULT 'Completed',
        tx_hash VARCHAR(128),
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ufx_compounding_locks (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        amount NUMERIC(14,2) NOT NULL,
        term_days INTEGER NOT NULL,
        status VARCHAR(32) DEFAULT 'Active',
        unlock_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ufx_support_tickets (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        subject VARCHAR(160) NOT NULL,
        message TEXT NOT NULL,
        reply TEXT,
        status VARCHAR(32) DEFAULT 'Open',
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ufx_support_messages (
        id SERIAL PRIMARY KEY,
        ticket_id INTEGER NOT NULL,
        sender_role VARCHAR(16) NOT NULL,
        sender_id INTEGER,
        body TEXT NOT NULL,
        attachment_url TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ufx_read_notifications (
        user_id INTEGER NOT NULL,
        notif_id VARCHAR(191) NOT NULL,
        read_at TIMESTAMP DEFAULT NOW(),
        PRIMARY KEY (user_id, notif_id)
      );
    `);
    schemaReady = true;
  } catch {}
}

function defaultPayload() {
  return {
    authenticated: false,
    user: {
      id: 0,
      full_name: "",
      username: "",
      email: "",
      phone: "+92 300 0000000",
      country: "Pakistan",
      created_at: new Date().toISOString(),
      trading_pool: 0,
      withdrawable_balance: 0,
      total_earnings: 0,
      profit_earnings: 0,
      bonuses: 0,
      builder_salary: 0,
      total_deposited: 0,
      total_withdrawn: 0,
      email_verified: false,
      kyc_status: "Unverified",
      withdrawal_wallet: "",
      withdrawal_wallet_label: "",
      has_pin: false,
      two_fa_enabled: false,
      telegram_connected: false,
      ultimax_ai_enabled: false,
      referral_code: "",
      notify_email: true,
      notify_payout: true,
      notify_referral: true,
    },
    transactions: [],
    referrals: [],
    teamDownline: [],
    tickets: [],
    notifications: [],
    locks: [],
    openTrades: [],
    closedTrades: [],
    readNotifIds: [],
    dashboardState: null,
  };
}

function resolveSessionUserId(req: NextRequest): number {
  const names = ["ultimaxfx_session", "ultimax_session", "session", "token", "auth_token", "user_session"];
  for (const n of names) {
    const raw = req.cookies.get(n)?.value?.trim();
    if (!raw) continue;
    if (/^\d+$/.test(raw)) return Number(raw);
    const colonParts = raw.split(":");
    if (colonParts.length >= 2 && /^\d+$/.test(colonParts[0])) {
      const id = Number(colonParts[0]);
      if (Number.isFinite(id) && id > 0) return id;
    }
    try {
      if (raw.includes(".")) {
        const p = JSON.parse(Buffer.from(raw.split(".")[1], "base64url").toString("utf8"));
        const id = Number(p?.id || p?.userId || p?.sub);
        if (Number.isFinite(id) && id > 0) return id;
      }
      const parsed = JSON.parse(decodeURIComponent(raw));
      if (typeof parsed === "number" && Number.isFinite(parsed) && parsed > 0) return parsed;
      const id = Number(parsed?.id || parsed?.userId);
      if (Number.isFinite(id) && id > 0) return id;
    } catch {}
  }
  return 0;
}

async function safeQuery(sql: string, params: any[] = []) {
  try {
    const res = await pool.query(sql, params);
    return res.rows || [];
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  try {
    await ensureSchemaOnce();

    const sessionUserId = resolveSessionUserId(req);
    const emailParam = String(req.nextUrl.searchParams.get("email") || "").trim().toLowerCase();

    let u: any = null;
    if (sessionUserId > 0) {
      const byId = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [sessionUserId]);
      u = byId.rows?.[0] || null;
    }
    if (!u && emailParam) {
      const byEmail = await pool.query("SELECT * FROM users WHERE LOWER(email) = $1 LIMIT 1", [emailParam]);
      u = byEmail.rows?.[0] || null;
    }

    if (!u) {
      return NextResponse.json(defaultPayload());
    }

    try {
      await syncUltimaxAiForUser(pool, Number(u.id));
      const refreshed = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [u.id]);
      if (refreshed.rows?.[0]) u = refreshed.rows[0];
    } catch {}

    const refCode = String(u.referral_code || "").trim() || `UFX${Number(u.id) + 8800}`;

    const [txRows, refRows, l2Rows, l3Rows, ticketRows, lockRows] = await Promise.all([
      safeQuery("SELECT * FROM ufx_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50", [u.id]),
      safeQuery("SELECT id, username, email, trading_pool, referral_code, referred_by, created_at FROM users WHERE referred_by = $1 ORDER BY created_at DESC", [refCode]),
      safeQuery("SELECT u2.id, u2.username, u2.email, u2.trading_pool, u2.referral_code, u2.referred_by, u2.created_at, u1.username AS sponsor_username FROM users u2 INNER JOIN users u1 ON u2.referred_by = u1.referral_code WHERE u1.referred_by = $1 ORDER BY u2.created_at DESC", [refCode]),
      safeQuery("SELECT u3.id, u3.username, u3.email, u3.trading_pool, u3.referral_code, u3.referred_by, u3.created_at, u2.username AS sponsor_username FROM users u3 INNER JOIN users u2 ON u3.referred_by = u2.referral_code INNER JOIN users u1 ON u2.referred_by = u1.referral_code WHERE u1.referred_by = $1 ORDER BY u3.created_at DESC", [refCode]),
      safeQuery("SELECT * FROM ufx_support_tickets WHERE user_id = $1 ORDER BY created_at DESC", [u.id]),
      safeQuery("SELECT * FROM ufx_compounding_locks WHERE user_id = $1 ORDER BY created_at DESC", [u.id]),
    ]);

    const ticketIds = (ticketRows || []).map((t: any) => Number(t.id)).filter(Boolean);
    let msgRows: any[] = [];
    if (ticketIds.length > 0) {
      msgRows = await safeQuery(
        "SELECT * FROM ufx_support_messages WHERE ticket_id = ANY($1::int[]) ORDER BY created_at ASC, id ASC",
        [ticketIds]
      );
    }

    const msgByTicket = new Map<number, any[]>();
    for (const m of msgRows) {
      const tid = Number(m.ticket_id);
      if (!msgByTicket.has(tid)) msgByTicket.set(tid, []);
      msgByTicket.get(tid)!.push({
        id: m.id,
        sender_role: m.sender_role || "user",
        sender_id: m.sender_id || null,
        body: m.body || "",
        attachment_url: m.attachment_url || null,
        created_at: m.created_at,
      });
    }

    const finalUserTickets = (ticketRows || []).map((t: any) => {
      const tid = Number(t.id);
      const msgs = msgByTicket.get(tid) || [];
      return {
        ...t,
        messages: msgs,
      };
    });

    const readRows = await safeQuery("SELECT notif_id FROM ufx_read_notifications WHERE user_id = $1", [u.id]);
    const readNotifIds = (readRows || []).map((r: any) => String(r.notif_id));

    const openTrades = await (async () => {
      try {
        const oRes = await pool.query(
          `SELECT id, ticket_code, client_trade_id, symbol, side, lot_size, entry_price, tp, sl, created_at
           FROM trades
           WHERE user_id = $1 AND UPPER(COALESCE(status, '')) = 'OPEN'
           ORDER BY created_at DESC
           LIMIT 100`,
          [u.id]
        );
        return (oRes.rows || []).map((r: any) => {
          const lot = Math.max(0.01, Number(r.lot_size || 0.01));
          return {
            id: String(r.client_trade_id || r.ticket_code || r.id),
            side: String(r.side || "BUY").toUpperCase() === "SELL" ? "SELL" : "BUY",
            entryPrice: Number(r.entry_price || 0),
            margin: Math.max(1, lot * 100),
            leverage: 1,
            lotSize: lot,
            sizeOz: lot,
            tp: r.tp != null ? Number(r.tp) : undefined,
            sl: r.sl != null ? Number(r.sl) : undefined,
            createdAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
          };
        });
      } catch {
        return [];
      }
    })();

    const closedTradesList = await (async () => {
      try {
        const tRes = await pool.query(
          `SELECT * FROM (
             SELECT DISTINCT ON (COALESCE(NULLIF(client_trade_id, ''), NULLIF(ticket_code, ''), CAST(id AS TEXT)))
                    id, ticket_code, client_trade_id, symbol, side, lot_size, entry_price, exit_price, pnl, close_reason, trading_pool_after, available_balance_after, created_at, updated_at, closed_at
             FROM trades
             WHERE user_id = $1 AND UPPER(COALESCE(status, '')) = 'CLOSED'
             ORDER BY COALESCE(NULLIF(client_trade_id, ''), NULLIF(ticket_code, ''), CAST(id AS TEXT)),
                      COALESCE(closed_at, updated_at, created_at) DESC, id DESC
           ) sub
           ORDER BY COALESCE(closed_at, updated_at, created_at) DESC, id DESC
           LIMIT 200`,
          [u.id]
        );
        return (tRes.rows || []).map((r: any) => {
          const entry = Number(r.entry_price || 0);
          const exit = Number(r.exit_price || 0);
          const pnl = Number(r.pnl || 0);
          const lot = Math.max(0.01, Number(r.lot_size || 0.01));
          const margin = Math.max(1, lot * 100);
          const roe = Number(((pnl / margin) * 100).toFixed(2));
          return {
            id: String(r.client_trade_id || r.ticket_code || r.id),
            side: String(r.side || "BUY").toUpperCase() === "SELL" ? "SELL" : "BUY",
            entryPrice: entry,
            exitPrice: exit,
            margin,
            leverage: 1,
            lotSize: lot,
            sizeOz: lot,
            pnl,
            roe,
            reason: r.close_reason || "Closed",
            closedAt: r.closed_at ? new Date(r.closed_at).toISOString() : (r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString()),
            tradingPoolAfter: r.trading_pool_after != null ? Number(r.trading_pool_after) : undefined,
            availableBalanceAfter: r.available_balance_after != null ? Number(r.available_balance_after) : undefined,
          };
        });
      } catch {
        return [];
      }
    })();

    const latestClosed = Array.isArray(closedTradesList) && closedTradesList.length > 0 ? closedTradesList[0] : null;
    const latestSnapSum = latestClosed
      ? Number(latestClosed.tradingPoolAfter ?? 0) + Number(latestClosed.availableBalanceAfter ?? 0)
      : null;
    const lossZeroed = Boolean(
      latestClosed &&
      Number(latestClosed.pnl || 0) < 0 &&
      latestSnapSum !== null &&
      latestSnapSum <= 0
    );
    const effectivePool = lossZeroed ? 0 : Number(u.trading_pool || 0);
    const effectiveWithdrawable = lossZeroed ? 0 : Number(u.withdrawable_balance || 0);
    if (lossZeroed && (Number(u.trading_pool || 0) !== 0 || Number(u.withdrawable_balance || 0) !== 0)) {
      await pool.query(
        "UPDATE users SET trading_pool = 0, withdrawable_balance = 0 WHERE id = $1",
        [u.id]
      ).catch(() => {});
    }

    const finalUserObj = {
      id: u.id,
      full_name: u.full_name || "Ultimax Trader",
      username: u.username || (u.email ? String(u.email).split("@")[0] : "trader"),
      email: u.email || "",
      phone: u.phone || u.phone_number || "",
      country: u.country || "Pakistan",
      created_at: u.created_at || new Date().toISOString(),
      trading_pool: effectivePool,
      withdrawable_balance: effectiveWithdrawable,
      total_earnings: Number(u.total_earnings || 0),
      profit_earnings: Number(u.profit_earnings || 0),
      bonuses: Number(u.bonuses || 0),
      builder_salary: Number(u.builder_salary || 0),
      total_deposited: Number(u.total_deposited || 0),
      total_withdrawn: Number(u.total_withdrawn || 0),
      email_verified: Boolean(u.email_verified),
      kyc_status: u.kyc_status || "Unverified",
      withdrawal_wallet: u.withdrawal_wallet || "",
      withdrawal_wallet_label: u.withdrawal_wallet_label || "",
      has_pin: Boolean(u.withdrawal_pin),
      two_fa_enabled: Boolean(u.two_fa_enabled),
      telegram_connected: Boolean(u.telegram_connected),
      ultimax_ai_enabled: Boolean(u.ultimax_ai_enabled),
      referral_code: refCode,
      notify_email: u.notify_email !== false,
      notify_payout: u.notify_payout !== false,
      notify_referral: u.notify_referral !== false,
    };
    const userNotifRows = await safeQuery(
      "SELECT id, user_id, title, message, kind, is_read, created_at FROM user_notifications WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50",
      [u.id]
    );
    const userLogRows = await safeQuery(
      "SELECT id, user_id, action_type, details, actor, created_at FROM ufx_user_logs WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 30",
      [u.id]
    );

    const seenNotifIds = new Set<string>();
    const mergedNotifs: Array<{
      id: string;
      title: string;
      message: string;
      body: string;
      kind: string;
      time: string;
      read: boolean;
      unread: boolean;
      ts: number;
    }> = [];

    for (const r of userNotifRows || []) {
      const nid = String(r?.id ?? "");
      if (!nid || seenNotifIds.has(nid)) continue;
      seenNotifIds.add(nid);
      const ts = r?.created_at ? new Date(r.created_at).getTime() : Date.now();
      const isRead = Boolean(r?.is_read) || readNotifIds.includes(nid);
      const msgText = String(r?.message || "");
      mergedNotifs.push({
        id: nid,
        title: String(r?.title || r?.kind || "Notification"),
        message: msgText,
        body: msgText,
        kind: String(r?.kind || "info"),
        time: new Date(ts).toISOString(),
        read: isRead,
        unread: !isRead,
        ts,
      });
    }

    for (const t of txRows || []) {
      const nid = `tx_${u.id}_${t?.id}`;
      if (seenNotifIds.has(nid)) continue;
      seenNotifIds.add(nid);
      const ts = t?.created_at ? new Date(t.created_at).getTime() : Date.now();
      const isRead = readNotifIds.includes(nid);
      const amtStr = t?.amount != null ? ` (${Number(t.amount).toFixed(2)} USDT)` : "";
      const stStr = t?.status ? ` — ${t.status}` : "";
      const msgText = `${String(t?.description || "")}${stStr}`.trim();
      mergedNotifs.push({
        id: nid,
        title: `${String(t?.type || "Transaction")}${amtStr}`,
        message: msgText,
        body: msgText,
        kind: "transaction",
        time: new Date(ts).toISOString(),
        read: isRead,
        unread: !isRead,
        ts,
      });
    }

    for (const l of userLogRows || []) {
      const nid = `log_${u.id}_${l?.id}`;
      if (seenNotifIds.has(nid)) continue;
      seenNotifIds.add(nid);
      const ts = l?.created_at ? new Date(l.created_at).getTime() : Date.now();
      const isRead = readNotifIds.includes(nid);
      const msgText = String(l?.details || "");
      mergedNotifs.push({
        id: nid,
        title: String(l?.action_type || "Activity"),
        message: msgText,
        body: msgText,
        kind: "activity",
        time: new Date(ts).toISOString(),
        read: isRead,
        unread: !isRead,
        ts,
      });
    }

    mergedNotifs.sort((a, b) => b.ts - a.ts);
    const cleanNotifications = mergedNotifs.slice(0, 30).map(({ ts, ...rest }) => rest);

    return NextResponse.json({
      authenticated: true,
      user: finalUserObj,
      transactions: txRows,
      referrals: refRows,
      teamDownline: [
        ...(Array.isArray(refRows) ? refRows : []).map((r: any) => ({ ...r, level: 1, sponsor: u.username || refCode })),
        ...(Array.isArray(l2Rows) ? l2Rows : []).map((r: any) => ({ ...r, level: 2, sponsor: r.sponsor_username || r.referred_by || "" })),
        ...(Array.isArray(l3Rows) ? l3Rows : []).map((r: any) => ({ ...r, level: 3, sponsor: r.sponsor_username || r.referred_by || "" })),
      ],
      tickets: finalUserTickets,
      notifications: cleanNotifications,
      locks: lockRows,
      openTrades,
      closedTrades: closedTradesList,
      readNotifIds,
      dashboardState: null,
    });
  } catch (err) {
    console.error("Dashboard GET error:", err);
    return NextResponse.json(defaultPayload());
  }
}
