import { syncUltimaxAiForUser } from "@/lib/ultimaxAiEngine";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { Pool } from "pg";
import crypto from "crypto";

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
    `);
    schemaReady = true;
  } catch {
    // Ignore schema error if table structure differs; still allow dashboard load
  }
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
    tickets: [],
    locks: [],
      closedTrades: [],
      openTrades: [],
    readNotifIds: [],
    dashboardState: null,
  };
}

async function decodeSession(req: NextRequest): Promise<{ id?: number; email?: string; username?: string }> {
  const names = ["ultimaxfx_session", "ultimax_session", "session", "token", "auth_token", "user_session"];
  for (const n of names) {
    let val = req.cookies.get(n)?.value;
    if (!val) {
      try {
        const jar = await cookies();
        val = jar.get(n)?.value;
      } catch {}
    }
    if (!val) continue;
    const trimmed = val.trim();
    const minTs = 1795711458;
    if (/^\d+$/.test(trimmed)) {
      return {};
    }
    if (/^\d+:\d+$/.test(trimmed)) {
      const [idPart, tsPart] = trimmed.split(":");
      if (Number(tsPart) < minTs) return {};
      return { id: Number(idPart) };
    }
    try {
      if (trimmed.includes(".")) {
        const p = JSON.parse(Buffer.from(trimmed.split(".")[1], "base64url").toString("utf8"));
        return { id: Number(p.id || p.userId || p.sub) || undefined, email: p.email, username: p.username };
      }
      const parsed = JSON.parse(decodeURIComponent(trimmed));
      if (typeof parsed === "number" && Number.isFinite(parsed)) {
        return { id: parsed };
      }
      return { id: Number(parsed?.id || parsed?.userId) || undefined, email: parsed?.email, username: parsed?.username };
    } catch {}
  }
  return {};
}

export async function GET(req: NextRequest) {
  try {
    await ensureSchemaOnce();
    const s = await decodeSession(req);
    if (!s.id && !s.email && !s.username) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    let userRes;
    if (s.id) userRes = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [s.id]);
    else if (s.email) userRes = await pool.query("SELECT * FROM users WHERE email = $1 LIMIT 1", [s.email]);
    else userRes = await pool.query("SELECT * FROM users WHERE username = $1 LIMIT 1", [s.username]);

    if (!userRes || userRes.rows.length === 0) {
      return NextResponse.json(defaultPayload(), { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } });
    }

    const u = userRes.rows[0];
    let refCode = String(u.referral_code || "").trim();
    let needsUniqueCode = !refCode || refCode === "UFX8842X" || (u.referred_by && refCode.toLowerCase() === String(u.referred_by).trim().toLowerCase());
    if (!needsUniqueCode) {
      try {
        const dupRes = await pool.query("SELECT id FROM users WHERE UPPER(referral_code) = UPPER($1) AND id <> $2 LIMIT 1", [refCode, u.id]);
        if (dupRes.rows.length > 0) needsUniqueCode = true;
      } catch {}
    }
    if (needsUniqueCode) {
      for (let attempt = 0; attempt < 15; attempt++) {
        const candidate = "UFX" + crypto.randomBytes(3).toString("hex").toUpperCase();
        try {
          const check = await pool.query("SELECT id FROM users WHERE UPPER(referral_code) = $1 LIMIT 1", [candidate]);
          if (check.rows.length === 0) {
            refCode = candidate;
            break;
          }
        } catch {
          refCode = candidate;
          break;
        }
      }
      await pool.query("UPDATE users SET referral_code = $1 WHERE id = $2", [refCode, u.id]).catch(() => {});
    }

    const safeQuery = async (sql: string, params: any[]) => {
      try {
        const r = await pool.query(sql, params);
        return r.rows;
      } catch {
        return [];
      }
    };


    const releaseExpiredLocks = async (uid: number) => {
      try {
        const expRes = await pool.query(
          `SELECT id, amount, term_days FROM ufx_compounding_locks
           WHERE user_id = $1 AND LOWER(COALESCE(status, 'Active')) = 'active' AND unlock_at <= NOW()`,
          [uid]
        );
        for (const row of expRes.rows || []) {
          const amt = Number(row.amount || 0);
          const upd = await pool.query(
            `UPDATE ufx_compounding_locks SET status = 'Unlocked'
             WHERE id = $1 AND LOWER(COALESCE(status, 'Active')) = 'active' RETURNING id`,
            [row.id]
          );
          if (upd.rowCount && upd.rowCount > 0 && amt > 0) {
            await pool.query(
              "UPDATE users SET trading_pool = COALESCE(trading_pool, 0) + $2 WHERE id = $1",
              [uid, amt]
            );
            await pool.query(
              `INSERT INTO ufx_transactions (user_id, type, description, amount, status, tx_hash, created_at)
               VALUES ($1, 'Compounding Unlock', $2, $3, 'Completed', $4, NOW())`,
              [
                uid,
                `Compounding lock #${row.id} (${row.term_days}d) completed & unlocked to Trading Pool`,
                amt,
                `CMP-UNLOCK-${row.id}-${Date.now()}`,
              ]
            ).catch(() => {});
          }
        }
      } catch {}
    };
    await releaseExpiredLocks(Number(u.id));

    const stateRows = await safeQuery(
      "SELECT signals_tf, last_shown_sig, trade_state_json FROM user_dashboard_state WHERE user_id = $1 LIMIT 1",
      [u.id]
    ).catch(async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS user_dashboard_state (
          user_id INTEGER PRIMARY KEY,
          signals_tf VARCHAR(16) DEFAULT '1m',
          last_shown_sig TEXT DEFAULT '',
          trade_state_json TEXT DEFAULT '{}',
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `).catch(() => {});
      return [];
    });
    const readNotifRows = await safeQuery(
      "SELECT notif_id FROM ufx_read_notifications WHERE user_id = $1",
      [u.id]
    );
    const [txRows, refRows, l2Rows, l3Rows, ticketRows, lockRows] = await Promise.all([
      safeQuery("SELECT * FROM ufx_transactions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50", [u.id]),
      safeQuery('SELECT id, username, email, trading_pool, referral_code, referred_by, created_at FROM users WHERE referred_by = $1 ORDER BY created_at DESC', [refCode]),
      safeQuery('SELECT u2.id, u2.username, u2.email, u2.trading_pool, u2.referral_code, u2.referred_by, u2.created_at, u1.username AS sponsor_username FROM users u2 INNER JOIN users u1 ON u2.referred_by = u1.referral_code WHERE u1.referred_by = $1 ORDER BY u2.created_at DESC', [refCode]),
      safeQuery('SELECT u3.id, u3.username, u3.email, u3.trading_pool, u3.referral_code, u3.referred_by, u3.created_at, u2.username AS sponsor_username FROM users u3 INNER JOIN users u2 ON u3.referred_by = u2.referral_code INNER JOIN users u1 ON u2.referred_by = u1.referral_code WHERE u1.referred_by = $1 ORDER BY u3.created_at DESC', [refCode]),
      safeQuery("SELECT * FROM ufx_support_tickets WHERE user_id = $1 ORDER BY created_at DESC", [u.id]),
      safeQuery("SELECT * FROM ufx_compounding_locks WHERE user_id = $1 ORDER BY created_at DESC", [u.id]),
    ]);

    const ticketIds = (ticketRows || []).map((t: any) => Number(t.id)).filter(Boolean);
    let chatMsgRows: any[] = [];
    if (ticketIds.length > 0) {
      chatMsgRows = await safeQuery(
        `SELECT id, ticket_id, sender_role, sender_id, body, COALESCE(attachment_url, '') AS attachment_url, created_at FROM ufx_support_messages WHERE ticket_id = ANY($1::int[]) ORDER BY id ASC`,
        [ticketIds]
      );
    }
    const groupedMsgs = new Map<number, any[]>();
    for (const m of chatMsgRows) {
      const k = Number(m.ticket_id);
      if (!groupedMsgs.has(k)) groupedMsgs.set(k, []);
      groupedMsgs.get(k)!.push(m);
    }
    const enrichedTickets = (ticketRows || []).map((t: any) => {
      const list = groupedMsgs.get(Number(t.id)) || [];
      if (list.length === 0) {
        if (t.message) {
          list.push({
            id: `init-${t.id}`,
            ticket_id: t.id,
            sender_role: "user",
            sender_id: t.user_id,
            body: t.message,
            created_at: t.created_at,
          });
        }
        if (t.reply) {
          list.push({
            id: `rep-${t.id}`,
            ticket_id: t.id,
            sender_role: "admin",
            sender_id: null,
            body: t.reply,
            created_at: t.created_at,
          });
        }
      }
      return { ...t, messages: list };
    });
    const userSingleMap = new Map<number, any>();
    for (const t of enrichedTickets) {
      const uid = Number(t.user_id);
      const msgs = Array.isArray(t.messages) ? t.messages : [];
      if (!userSingleMap.has(uid)) {
        userSingleMap.set(uid, { ...t, messages: [...msgs] });
      } else {
        const cur = userSingleMap.get(uid);
        cur.messages = [...msgs, ...cur.messages];
        if (!cur.subject && t.subject) cur.subject = t.subject;
      }
    }
    const finalUserTickets = Array.from(userSingleMap.values());


    return NextResponse.json({
      authenticated: true,
      ultimaxAi: await syncUltimaxAiForUser(pool, Number(userRes.rows[0].id)).catch(() => null),
      user: {
        id: u.id,
        full_name: u.full_name || u.name || u.username || "Investor",
        username: u.username || (u.email ? u.email.split("@")[0] : "Trader"),
        email: u.email || "trader@ultimaxfx.com",
        phone: u.phone || u.phone_number || "",
        country: u.country || "Pakistan",
        created_at: u.created_at || new Date().toISOString(),
        trading_pool: Number(u.trading_pool || 0),
        withdrawable_balance: Number(u.withdrawable_balance || 0),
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
      },
      transactions: txRows,
      referrals: refRows,
      teamDownline: [
        ...(Array.isArray(refRows) ? refRows : []).map((r: any) => ({ ...r, level: 1, sponsor: u.username || refCode })),
        ...(Array.isArray(l2Rows) ? l2Rows : []).map((r: any) => ({ ...r, level: 2, sponsor: r.sponsor_username || r.referred_by || '' })),
        ...(Array.isArray(l3Rows) ? l3Rows : []).map((r: any) => ({ ...r, level: 3, sponsor: r.sponsor_username || r.referred_by || '' })),
      ],
      tickets: finalUserTickets,
      notifications: await (async () => {
        const readSet = new Set<string>();
        try {
          await pool.query(`
            CREATE TABLE IF NOT EXISTS ufx_read_notifications (
              user_id INTEGER NOT NULL,
              notif_id VARCHAR(191) NOT NULL,
              read_at TIMESTAMP DEFAULT NOW(),
              PRIMARY KEY (user_id, notif_id)
            )
          `);
          const rRes = await pool.query(
            "SELECT notif_id FROM ufx_read_notifications WHERE user_id = $1",
            [u.id]
          );
          for (const row of rRes.rows || []) {
            if (row?.notif_id) readSet.add(String(row.notif_id));
          }
        } catch {}
        const fmtNotifTime = (raw: any) => {
          const d = raw ? new Date(raw) : new Date();
          if (Number.isNaN(d.getTime())) return "";
          return d.toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
        };
        const items: Array<{ id: string; unread: boolean; title: string; body: string; time?: string; createdAtMs?: number }> = [];
        try {
          const sigRes = await pool.query(
            `SELECT
               COALESCE(live_signal_active, false) AS live_signal_active,
               COALESCE(live_signal_side, direction, 'BUY') AS side,
               COALESCE(live_signal_price, target_price, 0)::float AS entry_price,
               COALESCE(live_signal_tp, target_price, 0)::float AS tp_price,
               COALESCE(live_signal_sl, 0)::float AS sl_price,
               updated_at
             FROM admin_chart_controls
             WHERE id = 1
             LIMIT 1`
          );
          const sigRow = sigRes.rows?.[0];
          if (sigRow?.live_signal_active) {
            const side = String(sigRow.side || "BUY").toUpperCase();
            const entryPrice = Number(sigRow.entry_price || 0);
            const tpPrice = Number(sigRow.tp_price || 0);
            const slPrice = Number(sigRow.sl_price || 0);
            const sigId = `ufx_sig_${side}-${entryPrice}-${tpPrice}-${slPrice}`;
            const sigMs = sigRow.updated_at ? new Date(sigRow.updated_at).getTime() : Date.now();
            items.push({
              id: sigId,
              unread: !readSet.has(sigId),
              title: `📡 ${side} Signal Active`,
              body: `XAU/USD ${side}${entryPrice > 0 ? ` @ ${entryPrice.toFixed(2)}` : ""}${tpPrice > 0 ? ` | TP ${tpPrice.toFixed(2)}` : ""}${slPrice > 0 ? ` | SL ${slPrice.toFixed(2)}` : ""}. Open Signals to trade.`,
              time: fmtNotifTime(sigRow.updated_at || new Date()),
              createdAtMs: sigMs,
            });
          }
        } catch {}
        try {
          const logRes = await pool.query(
            `SELECT id, action_type, details, created_at FROM ufx_user_logs
             WHERE user_id = $1
             ORDER BY created_at DESC LIMIT 12`,
            [u.id]
          );
          for (const r of logRes.rows || []) {
            const act = String(r.action_type || "Account Update");
            const det = String(r.details || "").replace(/\|/g, " · ");
            const logMs = r.created_at ? new Date(r.created_at).getTime() : 0;
            items.push({
              id: `ufx_log_${r.id}`,
              unread: !readSet.has(`ufx_log_${r.id}`),
              title: `🔔 ${act}`,
              body: det || "Account updated",
              time: fmtNotifTime(r.created_at),
              createdAtMs: logMs,
            });
          }
        } catch {}
        for (const t of (Array.isArray(txRows) ? txRows : []).slice(0, 10)) {
          const __txId = `ufx_tx_${t.id ?? t.tx_hash ?? t.created_at ?? Math.random()}`;
          const txMs = t.created_at ? new Date(t.created_at).getTime() : 0;
          items.push({
            id: __txId,
            unread: readSet.has(__txId) ? false : (String(t.status || "").toLowerCase() !== "approved"),
            title: `💳 ${t.type || "Transaction"} (${t.status || "Updated"})`,
            body: `${Number(t.amount || 0).toFixed(2)} USDT${t.network ? ` · ${t.network}` : ""}`,
            time: fmtNotifTime(t.created_at),
            createdAtMs: txMs,
          });
        }
        items.sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
        return items.slice(0, 20);
      })(),
      locks: lockRows,
      openTrades: await (async () => {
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
              margin: Number((lot * 1000).toFixed(2)),
              leverage: 1,
              sizeOz: lot,
              lotSize: lot,
              tp: r.tp != null && Number(r.tp) > 0 ? Number(r.tp) : undefined,
              sl: r.sl != null && Number(r.sl) > 0 ? Number(r.sl) : undefined,
              openedAt: r.created_at ? new Date(r.created_at).toISOString() : new Date().toISOString(),
            };
          });
        } catch {
          return [];
        }
      })(),
      closedTrades: await (async () => {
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
             LIMIT 2000`,
            [u.id]
          );
          return (tRes.rows || []).map((r: any) => {
            const lot = Math.max(0.01, Number(r.lot_size || 0.01));
            const margin = Number((lot * 1000).toFixed(2));
            const pnl = Number(r.pnl || 0);
            const roe = margin > 0 ? Number(((pnl / margin) * 100).toFixed(2)) : 0;
            return {
              id: String(r.client_trade_id || r.ticket_code || r.id),
              dbId: r.id,
              ticketCode: r.ticket_code || String(r.id),
              pair: r.symbol || "XAU/USD",
              symbol: r.symbol || "XAU/USD",
              side: String(r.side || "BUY").toUpperCase() === "SELL" ? "SELL" : "BUY",
              lot,
              entryPrice: Number(r.entry_price || 0),
              exitPrice: Number(r.exit_price || 0),
              margin,
              leverage: 1,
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
      })(),
      activeBoost: await (async () => {
        try {
          const bRes = await pool.query(
            `SELECT id, details, created_at FROM ufx_user_logs
             WHERE user_id = $1 AND action_type IN ('Signal Boost Selected', 'Signal Boost Activated')
             ORDER BY created_at DESC LIMIT 1`,
            [u.id]
          );
          const row = bRes.rows?.[0];
          if (!row?.details) return null;
          const map: Record<string, string> = {};
          for (const part of String(row.details).split("|")) {
            const idx = part.indexOf("=");
            if (idx > 0) map[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
          }
          if (!map.BOOST_TIER) return null;
          const expMs = map.EXPIRES ? Date.parse(map.EXPIRES) : NaN;
          if (Number.isFinite(expMs) && expMs <= Date.now()) return null;
          return {
            tier: map.BOOST_TIER,
            amount: Number(map.AMOUNT || 0),
            dailySignals: Number(map.DAILY_SIGNALS || 3),
            days: Number(map.DAYS || 3),
            maxTrades: Number(map.MAX_TRADES || 9),
            activatedAt: row.created_at || null,
            expiresAt: map.EXPIRES || null,
            status: map.STATUS || "Active",
          };
        } catch {
          return null;
        }
      })(),
    });
  } catch {
    return NextResponse.json(defaultPayload());
  }
}
