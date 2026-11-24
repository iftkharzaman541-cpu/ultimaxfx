import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

export async function POST(req: NextRequest) {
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
    const alreadyDone = ["completed", "approved", "rejected"].includes(
      String(tx.status || "").toLowerCase()
    );
    if (alreadyDone) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: `Transaction already marked as ${tx.status}` },
        { status: 400 }
      );
    }

    if (decision === "reject") {
      await client.query(
        `UPDATE transactions SET status = 'Rejected' WHERE id = $1`,
        [Number(txId)]
      );
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, message: "Deposit rejected." });
    }

    const amount = Math.abs(Number(tx.amount || 0));
    await client.query(
      `UPDATE transactions SET status = 'Completed' WHERE id = $1`,
      [Number(txId)]
    );

    const userRes = await client.query(
      `
      UPDATE users
      SET
        trading_pool = COALESCE(trading_pool, 0) + $2,
        total_deposited = COALESCE(total_deposited, 0) + $2
      WHERE id = $1
      RETURNING id, referred_by, username
      `,
      [Number(tx.user_id), amount]
    );

    // 7% / 2% / 1% referral bonus distribution if referred_by exists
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
            VALUES ($1, 'Referral Bonus', $2, 'Completed', $3, $4)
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

    await client.query("COMMIT");
    return NextResponse.json({
      ok: true,
      message: `Deposit of $${amount.toFixed(2)} approved and credited to Trading Pool.`,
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
