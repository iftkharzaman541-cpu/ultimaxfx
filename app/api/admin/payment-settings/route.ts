import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function ensurePaymentSettingsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ufx_payment_settings (
      id INTEGER PRIMARY KEY,
      min_deposit NUMERIC(14,2) NOT NULL DEFAULT 20.00,
      min_withdrawal NUMERIC(14,2) NOT NULL DEFAULT 20.00,
      deposits_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      withdrawals_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMP DEFAULT NOW()
    )
  `);
  await pool.query(`
    INSERT INTO ufx_payment_settings (id, min_deposit, min_withdrawal, deposits_enabled, withdrawals_enabled)
    VALUES (1, 20.00, 20.00, TRUE, TRUE)
    ON CONFLICT (id) DO NOTHING
  `);
}

export async function getPaymentSettings() {
  await ensurePaymentSettingsTable();
  const res = await pool.query(
    `SELECT min_deposit, min_withdrawal, deposits_enabled, withdrawals_enabled, updated_at
     FROM ufx_payment_settings WHERE id = 1 LIMIT 1`
  );
  const row = res.rows[0] || {};
  return {
    min_deposit: Number(row.min_deposit ?? 20),
    min_withdrawal: Number(row.min_withdrawal ?? 20),
    deposits_enabled: row.deposits_enabled !== false,
    withdrawals_enabled: row.withdrawals_enabled !== false,
    updated_at: row.updated_at || null,
  };
}

export async function GET() {
  try {
    const settings = await getPaymentSettings();
    return NextResponse.json({ ok: true, settings });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to load settings" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensurePaymentSettingsTable();
    const current = await getPaymentSettings();
    const body = await req.json().catch(() => ({}));

    const minDepositRaw = body?.min_deposit !== undefined ? Number(body.min_deposit) : current.min_deposit;
    const minWithdrawalRaw = body?.min_withdrawal !== undefined ? Number(body.min_withdrawal) : current.min_withdrawal;
    const minDeposit = Number.isFinite(minDepositRaw) && minDepositRaw >= 1 ? minDepositRaw : current.min_deposit;
    const minWithdrawal = Number.isFinite(minWithdrawalRaw) && minWithdrawalRaw >= 1 ? minWithdrawalRaw : current.min_withdrawal;

    const depositsEnabled =
      body?.deposits_enabled !== undefined ? Boolean(body.deposits_enabled) : current.deposits_enabled;
    const withdrawalsEnabled =
      body?.withdrawals_enabled !== undefined ? Boolean(body.withdrawals_enabled) : current.withdrawals_enabled;

    const upd = await pool.query(
      `UPDATE ufx_payment_settings
       SET min_deposit = $1,
           min_withdrawal = $2,
           deposits_enabled = $3,
           withdrawals_enabled = $4,
           updated_at = NOW()
       WHERE id = 1
       RETURNING min_deposit, min_withdrawal, deposits_enabled, withdrawals_enabled, updated_at`,
      [minDeposit, minWithdrawal, depositsEnabled, withdrawalsEnabled]
    );
    const r = upd.rows[0];
    return NextResponse.json({
      ok: true,
      message: "Deposit & Withdrawal settings saved.",
      settings: {
        min_deposit: Number(r.min_deposit),
        min_withdrawal: Number(r.min_withdrawal),
        deposits_enabled: Boolean(r.deposits_enabled),
        withdrawals_enabled: Boolean(r.withdrawals_enabled),
        updated_at: r.updated_at,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to update settings" }, { status: 500 });
  }
}
