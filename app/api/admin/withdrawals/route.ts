import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

export async function POST(req: NextRequest) {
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
      `SELECT * FROM transactions WHERE id = $1 FOR UPDATE`,
      [Number(txId)]
    );
    if (txRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Withdrawal not found" }, { status: 404 });
    }
    const tx = txRes.rows[0];
    const amt = Math.abs(Number(tx.amount || 0));

    if (decision === "approve") {
      await client.query(
        `UPDATE transactions SET status = 'Completed' WHERE id = $1`,
        [Number(txId)]
      );
      await client.query(
        `
        UPDATE users
        SET total_withdrawn = COALESCE(total_withdrawn, 0) + $2
        WHERE id = $1
        `,
        [Number(tx.user_id), amt]
      );
      await client.query("COMMIT");
      return NextResponse.json({ ok: true, message: "Withdrawal approved." });
    } else {
      await client.query(
        `UPDATE transactions SET status = 'Rejected' WHERE id = $1`,
        [Number(txId)]
      );
      await client.query(
        `
        UPDATE users
        SET withdrawable_balance = COALESCE(withdrawable_balance, 0) + $2
        WHERE id = $1
        `,
        [Number(tx.user_id), amt]
      );
      await client.query("COMMIT");
      return NextResponse.json({
        ok: true,
        message: "Withdrawal rejected & balance refunded.",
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
