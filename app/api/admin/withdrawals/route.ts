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
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    await client.query("BEGIN");
    const txRes = await client.query(
      "SELECT * FROM transactions WHERE id = $1 FOR UPDATE",
      [Number(txId)]
    );
    if (txRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Withdrawal not found" }, { status: 404 });
    }
    const tx = txRes.rows[0];
    const stLower = String(tx.status || "").toLowerCase();
    if (["approved", "completed", "rejected"].includes(stLower)) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Withdrawal already marked as " + tx.status }, { status: 400 });
    }

    const amt = Math.abs(Number(tx.amount || 0));
    const isCapital = String(tx.description || "").toLowerCase().includes("capital withdrawal");
    const netPaid = isCapital ? Number((amt * 0.8).toFixed(2)) : amt;

    if (decision === "approve") {
      await client.query(
        "UPDATE transactions SET status = 'Approved' WHERE id = $1",
        [Number(txId)]
      );
      await client.query(
        "UPDATE ufx_transactions SET status = 'Approved' WHERE user_id = $1 AND LOWER(type) LIKE '%withdraw%' AND LOWER(status) LIKE '%pending%' AND ABS(ABS(amount) - $2) < 0.01",
        [Number(tx.user_id), amt]
      );
      await client.query(
        "UPDATE users SET total_withdrawn = COALESCE(total_withdrawn, 0) + $2 WHERE id = $1",
        [Number(tx.user_id), netPaid]
      );
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, message: "Withdrawal of $" + netPaid.toFixed(2) + " manually approved." });
    } else {
      await client.query(
        "UPDATE transactions SET status = 'Rejected' WHERE id = $1",
        [Number(txId)]
      );
      await client.query(
        "UPDATE ufx_transactions SET status = 'Rejected' WHERE user_id = $1 AND LOWER(type) LIKE '%withdraw%' AND LOWER(status) LIKE '%pending%' AND ABS(ABS(amount) - $2) < 0.01",
        [Number(tx.user_id), amt]
      );
      if (isCapital) {
        await client.query(
          "UPDATE users SET trading_pool = COALESCE(trading_pool, 0) + $2 WHERE id = $1",
          [Number(tx.user_id), amt]
        );
      } else {
        await client.query(
          "UPDATE users SET withdrawable_balance = COALESCE(withdrawable_balance, 0) + $2 WHERE id = $1",
          [Number(tx.user_id), amt]
        );
      }
      await client.query("COMMIT");
      return NextResponse.json({
        ok: true,
        message: "Withdrawal rejected & $" + amt.toFixed(2) + " refunded to user balance.",
      });
    }
  } catch (err: any) {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: err?.message || "Failed to update withdrawal" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
