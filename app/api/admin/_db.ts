import { Pool } from "pg";

const globalForPg = globalThis as unknown as { __ufxAdminPool?: Pool };

export function getPool(): Pool {
  if (!globalForPg.__ufxAdminPool) {
    const connStr =
      process.env.DATABASE_URL ||
      "postgresql://postgres:postgres@127.0.0.1:5432/ultimaxfx";
    globalForPg.__ufxAdminPool = new Pool({ connectionString: connStr });
  }
  return globalForPg.__ufxAdminPool;
}

let adminSchemaReady = false;
let adminSchemaPromise: Promise<void> | null = null;

export async function ensureAdminSchema(pool: Pool) {
  if (adminSchemaReady) return;
  if (adminSchemaPromise) return adminSchemaPromise;
  adminSchemaPromise = (async () => {
    try {
      await _runAdminSchema(pool);
      adminSchemaReady = true;
    } finally {
      adminSchemaPromise = null;
    }
  })();
  return adminSchemaPromise;
}

async function _runAdminSchema(pool: Pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      full_name TEXT DEFAULT 'Ultimax Trader',
      username TEXT DEFAULT 'trader',
      email TEXT UNIQUE,
      phone TEXT DEFAULT '',
      country TEXT DEFAULT 'Pakistan',
      password_hash TEXT,
      referral_code TEXT,
      referred_by TEXT,
      trading_pool NUMERIC DEFAULT 0,
      withdrawable_balance NUMERIC DEFAULT 0,
      total_earnings NUMERIC DEFAULT 0,
      profit_earnings NUMERIC DEFAULT 0,
      bonuses NUMERIC DEFAULT 0,
      builder_salary NUMERIC DEFAULT 0,
      total_deposited NUMERIC DEFAULT 0,
      total_withdrawn NUMERIC DEFAULT 0,
      email_verified BOOLEAN DEFAULT FALSE,
      kyc_status TEXT DEFAULT 'Unverified',
      kyc_doc_type TEXT DEFAULT '',
      kyc_doc_number TEXT DEFAULT '',
      withdrawal_wallet TEXT DEFAULT '',
      withdrawal_wallet_label TEXT DEFAULT '',
      has_pin BOOLEAN DEFAULT FALSE,
      withdrawal_pin TEXT DEFAULT '',
      two_fa_enabled BOOLEAN DEFAULT FALSE,
      telegram_connected BOOLEAN DEFAULT FALSE,
      ultimax_ai_enabled BOOLEAN DEFAULT FALSE,
      is_blocked BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      amount NUMERIC NOT NULL,
      status TEXT DEFAULT 'Pending',
      description TEXT DEFAULT '',
      tx_hash TEXT DEFAULT '',
      network TEXT DEFAULT 'BEP20',
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_doc_type TEXT DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_doc_number TEXT DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_front_image TEXT DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_back_image TEXT DEFAULT '';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN DEFAULT FALSE;
    ALTER TABLE transactions ADD COLUMN IF NOT EXISTS tx_hash TEXT DEFAULT '';
    ALTER TABLE transactions ADD COLUMN IF NOT EXISTS network TEXT DEFAULT 'BEP20';
  `);
}
