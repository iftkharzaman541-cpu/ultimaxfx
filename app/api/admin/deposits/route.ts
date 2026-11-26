import { requireAdmin } from "@/lib/adminAuth";
import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

export async function POST(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  const pool = getPool();
  await ensureAdminSchema(pool);
  const client = await pool.connect();

  try {
    const { txId, decision } = await req.json();
    if (!txId || !["approve", "reject"].includes(decision)) {
      return NextResponse.json(
        { error: "txId and valid decision (approve/reject) are required" },
        { status: 400 }
      );
    }

    await client.query("BEGIN");

    const txRes = await client.query(
      `SELECT * FROM transactions WHERE id = $1 FOR UPDATE`,
      [Number(txId)]
    );
    if (txRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }

    const tx = txRes.rows[0];
    const stLower = String(tx.status || "").toLowerCase();
    const alreadyDone = ["completed", "approved", "rejected"].includes(stLower);
    if (alreadyDone) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: `Transaction already marked as ${tx.status}` },
        { status: 400 }
      );
    }

    const amount = Math.abs(Number(tx.amount || 0));

    if (decision === "reject") {
      await client.query(
        `UPDATE transactions SET status = 'Rejected' WHERE id = $1`,
        [Number(txId)]
      );
      await client.query(
        `UPDATE ufx_transactions SET status = 'Rejected' WHERE user_id = $1 AND LOWER(type) = 'deposit' AND LOWER(status) LIKE '%pending%' AND ABS(amount - $2) < 0.01`,
        [Number(tx.user_id), amount]
      );
      await client.query("COMMIT");
      return NextResponse.json({
        ok: true,
        message: "Deposit rejected. No balance was added.",
      });
    }

    await client.query(
      `UPDATE transactions SET status = 'Approved' WHERE id = $1`,
      [Number(txId)]
    );
    await client.query(
      `UPDATE ufx_transactions SET status = 'Approved' WHERE user_id = $1 AND LOWER(type) = 'deposit' AND LOWER(status) LIKE '%pending%' AND ABS(amount - $2) < 0.01`,
      [Number(tx.user_id), amount]
    );

    const userRes = await client.query(
      `
      UPDATE users
      SET
        trading_pool = COALESCE(trading_pool, 0) + $2,
        pool_target = GREATEST(COALESCE(pool_target, 0), COALESCE(trading_pool, 0) + $2),
        total_deposited = COALESCE(total_deposited, 0) + $2
      WHERE id = $1
      RETURNING id, referred_by, username
      `,
      [Number(tx.user_id), amount]
    );

    const userRow = userRes.rows[0];
    if (userRow?.referred_by && amount > 0) {
      const rates = [0.07, 0.02, 0.01];
      let currentCode = String(userRow.referred_by).trim();
      for (let level = 0; level < rates.length && currentCode; level++) {
        const refOwnerRes = await client.query(
          `SELECT id, referral_code, referred_by FROM users WHERE referral_code = $1 OR username = $1 LIMIT 1`,
          [currentCode]
        );
        if (refOwnerRes.rowCount === 0) break;
        const owner = refOwnerRes.rows[0];
        const bonusAmt = Number((amount * rates[level]).toFixed(2));
        if (bonusAmt > 0) {
          await client.query(
            `
            UPDATE users
            SET
              bonuses = COALESCE(bonuses, 0) + $2,
              withdrawable_balance = COALESCE(withdrawable_balance, 0) + $2,
              total_earnings = COALESCE(total_earnings, 0) + $2
            WHERE id = $1
            `,
            [owner.id, bonusAmt]
          );
          await client.query(
            `
            INSERT INTO transactions (user_id, type, amount, status, description, network)
            VALUES ($1, 'Referral Bonus', $2, 'Approved', $3, $4)
            `,
            [
              owner.id,
              bonusAmt,
              `Level ${level + 1} (${Math.round(rates[level] * 100)}%) bonus from ${userRow.username || "user"} deposit`,
              tx.network || "BEP20",
            ]
          );
        }
        currentCode = String(owner.referred_by || "").trim();
      }
    }

    
    if (amount >= 500) {
      const tierCfg =
        amount >= 2000
          ? { tier: "ELITE", days: 5, maxTrades: 15, dailySignals: 3 }
          : amount >= 1000
          ? { tier: "PRO", days: 4, maxTrades: 12, dailySignals: 3 }
          : { tier: "STARTER", days: 3, maxTrades: 9, dailySignals: 3 };

      const prevBoostRes = await client.query(
        `SELECT details FROM ufx_user_logs
         WHERE user_id = $1 AND action_type = 'Signal Boost Activated'
         ORDER BY created_at DESC LIMIT 1`,
        [Number(tx.user_id)]
      );
      let finalTier = tierCfg.tier;
      let finalDays = tierCfg.days;
      let finalMaxTrades = tierCfg.maxTrades;
      let newExpires = new Date(Date.now() + tierCfg.days * 86400000);

      const prevRaw = prevBoostRes.rows?.[0]?.details;
      if (prevRaw) {
        const pMap: Record<string, string> = {};
        for (const p of String(prevRaw).split("|")) {
          const i = p.indexOf("=");
          if (i > 0) pMap[p.slice(0, i).trim()] = p.slice(i + 1).trim();
        }
        const prevExpMs = pMap.EXPIRES ? Date.parse(pMap.EXPIRES) : NaN;
        if (Number.isFinite(prevExpMs) && prevExpMs > Date.now()) {
          const rank: Record<string, number> = { STARTER: 1, PRO: 2, ELITE: 3 };
          if ((rank[pMap.BOOST_TIER] || 0) > (rank[finalTier] || 0)) {
            finalTier = pMap.BOOST_TIER;
            finalDays = Number(pMap.DAYS || finalDays);
            finalMaxTrades = Number(pMap.MAX_TRADES || finalMaxTrades);
          }
          if (prevExpMs > newExpires.getTime()) {
            newExpires = new Date(prevExpMs);
          }
        }
      }

      const boostDetails = `BOOST_TIER=${finalTier}|AMOUNT=${amount}|DAYS=${finalDays}|DAILY_SIGNALS=3|MAX_TRADES=${finalMaxTrades}|EXPIRES=${newExpires.toISOString()}|STATUS=Active`;
      await client.query(
        `INSERT INTO ufx_user_logs (user_id, action_type, details, actor, created_at)
         VALUES ($1, 'Signal Boost Activated', $2, 'Admin', NOW())`,
        [Number(tx.user_id), boostDetails]
      );
    }

    await client.query("COMMIT");
    return NextResponse.json({
      ok: true,
      message: `Deposit of $${amount.toFixed(2)} approved and credited to user balance.`,
    });
  } catch (err: any) {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: err?.message || "Failed to process deposit" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
