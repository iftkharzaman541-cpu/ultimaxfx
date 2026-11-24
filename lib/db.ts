import { Pool } from "pg";

const globalForPg = globalThis as unknown as { pgPool?: Pool };

export function getPool(): Pool | null {
  const connStr = process.env.DATABASE_URL;
  if (!connStr) return null;

  if (!globalForPg.pgPool) {
    globalForPg.pgPool = new Pool({
      connectionString: connStr,
      max: 10,
    });
  }
  return globalForPg.pgPool;
}

export async function ensureUsersTable(pool: Pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      full_name VARCHAR(120) NOT NULL,
      email VARCHAR(180) UNIQUE NOT NULL,
      username VARCHAR(80) UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      country_code VARCHAR(15) NOT NULL DEFAULT '+92',
      country_iso VARCHAR(8) NOT NULL DEFAULT 'PK',
      phone VARCHAR(40) NOT NULL,
      referral_code VARCHAR(60) NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'user',
      balance_usdt NUMERIC(14,2) NOT NULL DEFAULT 0,
      pool_usdt NUMERIC(14,2) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
}
