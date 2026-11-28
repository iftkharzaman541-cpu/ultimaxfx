import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const DEFAULTS = {
  deposit_enabled: true,
  withdrawal_enabled: true,
  min_deposit: 20,
  min_withdrawal: 20,
  deposit_off_message: "Temporarily deposit off",
  withdrawal_off_message: "Temporarily withdrawal off",
  manual_address_bep20: "0x8A9F4c7129E0B3e5C4a9F881D740E392C7B5A120",
  manual_address_trc20: "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE",
};

let gwTableReady = false;
let gwCache: { data: typeof DEFAULTS; expiresAt: number } | null = null;

export async function ensureGatewayTable() {
  if (gwTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ufx_gateway_settings (
      id INTEGER PRIMARY KEY,
      deposit_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      withdrawal_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      min_deposit NUMERIC(14,2) NOT NULL DEFAULT 20.00,
      min_withdrawal NUMERIC(14,2) NOT NULL DEFAULT 20.00,
      deposit_off_message TEXT NOT NULL DEFAULT 'Temporarily deposit off',
      withdrawal_off_message TEXT NOT NULL DEFAULT 'Temporarily withdrawal off',
      updated_at TIMESTAMP DEFAULT NOW()
    )
  `);
  await pool.query(`ALTER TABLE ufx_gateway_settings ADD COLUMN IF NOT EXISTS manual_address_bep20 TEXT NOT NULL DEFAULT '0x8A9F4c7129E0B3e5C4a9F881D740E392C7B5A120'`);
  await pool.query(`ALTER TABLE ufx_gateway_settings ADD COLUMN IF NOT EXISTS manual_address_trc20 TEXT NOT NULL DEFAULT 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE'`);
  await pool.query(
    `INSERT INTO ufx_gateway_settings
      (id, deposit_enabled, withdrawal_enabled, min_deposit, min_withdrawal, deposit_off_message, withdrawal_off_message)
     VALUES (1, TRUE, TRUE, 20.00, 20.00, 'Temporarily deposit off', 'Temporarily withdrawal off')
     ON CONFLICT (id) DO NOTHING`
  );
  gwTableReady = true;
}

export async function getGatewaySettings(forceRefresh = false) {
  const now = Date.now();
  
  try {
    await ensureGatewayTable();
    const res = await pool.query("SELECT * FROM ufx_gateway_settings WHERE id = 1 LIMIT 1");
    const row = res.rows?.[0];
    const parsed = !row
      ? DEFAULTS
      : {
          deposit_enabled: Boolean(row.deposit_enabled),
          withdrawal_enabled: Boolean(row.withdrawal_enabled),
          min_deposit: Number(row.min_deposit ?? 20),
          min_withdrawal: Number(row.min_withdrawal ?? 20),
          deposit_off_message: String(row.deposit_off_message || "Temporarily deposit off"),
          withdrawal_off_message: String(row.withdrawal_off_message || "Temporarily withdrawal off"),
          manual_address_bep20: String(row.manual_address_bep20 || DEFAULTS.manual_address_bep20),
          manual_address_trc20: String(row.manual_address_trc20 || DEFAULTS.manual_address_trc20),
        };
    gwCache = { data: parsed, expiresAt: now + 5000 };
    return parsed;
  } catch {
    return gwCache?.data || DEFAULTS;
  }
}

function jsonNoStore(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      Pragma: "no-cache",
    },
  });
}

export async function GET() {
  try {
    const settings = await getGatewaySettings(false);
    return jsonNoStore({ ok: true, settings });
  } catch (err: any) {
    return jsonNoStore({ error: err?.message || "Failed to load settings" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureGatewayTable();
    const body = await req.json().catch(() => ({}));
    const depositEnabled = body?.deposit_enabled !== undefined ? Boolean(body.deposit_enabled) : true;
    const withdrawalEnabled = body?.withdrawal_enabled !== undefined ? Boolean(body.withdrawal_enabled) : true;
    const minDeposit = Number(body?.min_deposit);
    const minWithdrawal = Number(body?.min_withdrawal);
    const depositOffMsg = String(body?.deposit_off_message || "Temporarily deposit off").trim() || "Temporarily deposit off";
    const withdrawalOffMsg = String(body?.withdrawal_off_message || "Temporarily withdrawal off").trim() || "Temporarily withdrawal off";
    const manualAddressBep20 = String(body?.manual_address_bep20 ?? "").trim() || DEFAULTS.manual_address_bep20;
    const manualAddressTrc20 = String(body?.manual_address_trc20 ?? "").trim() || DEFAULTS.manual_address_trc20;

    if (!Number.isFinite(minDeposit) || minDeposit < 0) {
      return jsonNoStore({ error: "Enter a valid minimum deposit amount." }, 400);
    }
    if (!Number.isFinite(minWithdrawal) || minWithdrawal < 0) {
      return jsonNoStore({ error: "Enter a valid minimum withdrawal amount." }, 400);
    }

    const res = await pool.query(
      `UPDATE ufx_gateway_settings
       SET deposit_enabled = $1,
           withdrawal_enabled = $2,
           min_deposit = $3,
           min_withdrawal = $4,
           deposit_off_message = $5,
           withdrawal_off_message = $6,
           manual_address_bep20 = $7,
           manual_address_trc20 = $8,
           updated_at = NOW()
       WHERE id = 1
       RETURNING *`,
      [depositEnabled, withdrawalEnabled, minDeposit, minWithdrawal, depositOffMsg, withdrawalOffMsg, manualAddressBep20, manualAddressTrc20]
    );

    const row = res.rows?.[0];
    const nextSettings = {
      deposit_enabled: Boolean(row?.deposit_enabled),
      withdrawal_enabled: Boolean(row?.withdrawal_enabled),
      min_deposit: Number(row?.min_deposit ?? minDeposit),
      min_withdrawal: Number(row?.min_withdrawal ?? minWithdrawal),
      deposit_off_message: String(row?.deposit_off_message || depositOffMsg),
      withdrawal_off_message: String(row?.withdrawal_off_message || withdrawalOffMsg),
      manual_address_bep20: String(row?.manual_address_bep20 || manualAddressBep20),
      manual_address_trc20: String(row?.manual_address_trc20 || manualAddressTrc20),
    };
    gwCache = { data: nextSettings, expiresAt: Date.now() + 5000 };

    return jsonNoStore({
      ok: true,
      message: `Saved! Min Deposit: $${nextSettings.min_deposit}, Min Withdraw: $${nextSettings.min_withdrawal}.`,
      settings: nextSettings,
    });
  } catch (err: any) {
    return jsonNoStore({ error: err?.message || "Failed to save settings" }, 500);
  }
}
