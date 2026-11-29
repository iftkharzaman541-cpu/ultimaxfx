import { Pool } from "pg";

const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

export interface UltimaxAiPlanRow {
  id: number;
  user_id: number;
  status: string;
  locked_capital: number;
  target_profit: number;
  accrued_profit: number;
  principal_returned: boolean;
  started_at: string;
  unlock_at: string;
  doubled_at: string | null;
  last_accrual_date: string | null;
  addons_count: number;
}

export async function ensureUltimaxAiSchema(pool: Pool) {
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS ultimax_ai_enabled BOOLEAN DEFAULT FALSE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS ultimax_ai_locked NUMERIC(14,2) DEFAULT 0.00;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS ultimax_ai_profit NUMERIC(14,2) DEFAULT 0.00;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS ultimax_ai_target NUMERIC(14,2) DEFAULT 0.00;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS ultimax_ai_started_at TIMESTAMP;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS ultimax_ai_unlock_at TIMESTAMP;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS ultimax_ai_doubled_at TIMESTAMP;

    CREATE TABLE IF NOT EXISTS ufx_ultimax_ai_plans (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      status VARCHAR(32) DEFAULT 'Active',
      locked_capital NUMERIC(14,2) NOT NULL DEFAULT 0.00,
      target_profit NUMERIC(14,2) NOT NULL DEFAULT 0.00,
      accrued_profit NUMERIC(14,2) NOT NULL DEFAULT 0.00,
      principal_returned BOOLEAN DEFAULT FALSE,
      started_at TIMESTAMP NOT NULL DEFAULT NOW(),
      unlock_at TIMESTAMP NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
      doubled_at TIMESTAMP,
      last_accrual_date VARCHAR(16),
      addons_count INTEGER DEFAULT 0,
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);
}

function deterministicDailyRate(userId: number, dateStr: string): number {
  let hash = userId * 31;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 33 + dateStr.charCodeAt(i)) % 10000;
  }
  // Range: 0.0050 (0.50%) to 0.0070 (0.70%)
  const step = (hash % 201) / 100000;
  return Number((0.005 + step).toFixed(5));
}

function toUtcDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function syncUltimaxAiForUser(pool: Pool, userId: number): Promise<UltimaxAiPlanRow | null> {
  await ensureUltimaxAiSchema(pool);

  const planRes = await pool.query(
    `SELECT * FROM ufx_ultimax_ai_plans
     WHERE user_id = $1 AND LOWER(COALESCE(status, 'Active')) IN ('active', 'doubled', 'completed')
     ORDER BY id DESC LIMIT 1`,
    [userId]
  );

  if (planRes.rowCount === 0) {
    return null;
  }

  const row = planRes.rows[0];
  let lockedCapital = r2(row.locked_capital);
  let targetProfit = r2(row.target_profit || lockedCapital);
  let accruedProfit = r2(row.accrued_profit);
  let principalReturned = Boolean(row.principal_returned);
  let status = String(row.status || "Active");
  let doubledAt: string | null = row.doubled_at ? new Date(row.doubled_at).toISOString() : null;
  const startedAt = new Date(row.started_at);
  const unlockAt = new Date(row.unlock_at);
  const now = new Date();

  let cursor = row.last_accrual_date
    ? new Date(`${row.last_accrual_date}T00:00:00.000Z`)
    : new Date(Date.UTC(startedAt.getUTCFullYear(), startedAt.getUTCMonth(), startedAt.getUTCDate()));

  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  let newProfitAdded = 0;
  let lastProcessedDate = row.last_accrual_date || toUtcDateStr(cursor);

  // Iterate day by day up to today (Monday-Friday only; Saturday=6, Sunday=0 OFF)
  while (cursor.getTime() < todayUtc.getTime()) {
    cursor = new Date(cursor.getTime() + 86400000);
    const dayOfWeek = cursor.getUTCDay();
    const dStr = toUtcDateStr(cursor);
    lastProcessedDate = dStr;

    if (dayOfWeek === 0 || dayOfWeek === 6) {
      // Saturday & Sunday OFF
      continue;
    }

    if (lockedCapital > 0) {
      const rate = deterministicDailyRate(userId, dStr);
      const dayGain = r2(lockedCapital * rate);
      if (dayGain > 0) {
        accruedProfit = r2(accruedProfit + dayGain);
        newProfitAdded = r2(newProfitAdded + dayGain);
      }
    }
  }

  let principalToReturnNow = 0;
  if (!principalReturned && lockedCapital > 0 && accruedProfit >= targetProfit) {
    principalReturned = true;
    principalToReturnNow = lockedCapital;
    doubledAt = doubledAt || now.toISOString();
    status = now.getTime() >= unlockAt.getTime() ? "Completed" : "Doubled";
  } else if (principalReturned && now.getTime() >= unlockAt.getTime() && status !== "Completed") {
    status = "Completed";
  }

  if (newProfitAdded > 0 || principalToReturnNow > 0 || status !== row.status || lastProcessedDate !== row.last_accrual_date) {
    await pool.query(
      `UPDATE ufx_ultimax_ai_plans
       SET accrued_profit = $1,
           principal_returned = $2,
           status = $3,
           doubled_at = COALESCE($4, doubled_at),
           last_accrual_date = $5,
           updated_at = NOW()
       WHERE id = $6`,
      [accruedProfit, principalReturned, status, doubledAt, lastProcessedDate, row.id]
    );

    if (newProfitAdded > 0) {
      await pool.query(
        `UPDATE users
         SET withdrawable_balance = COALESCE(withdrawable_balance, 0) + $1,
             profit_earnings = COALESCE(profit_earnings, 0) + $1,
             total_earnings = COALESCE(total_earnings, 0) + $1
         WHERE id = $2`,
        [newProfitAdded, userId]
      );
      await pool.query(
        `INSERT INTO ufx_transactions (user_id, type, description, amount, status)
         VALUES ($1, 'AI Profit', $2, $3, 'Completed')`,
        [userId, `UltimaxAI Daily Profit (Mon-Fri Auto Settlement)`, newProfitAdded]
      ).catch(() => {});
    }

    if (principalToReturnNow > 0) {
      await pool.query(
        `UPDATE users
         SET trading_pool = COALESCE(trading_pool, 0) + $1,
             pool_target = GREATEST(COALESCE(pool_target, 0), COALESCE(trading_pool, 0) + $1)
         WHERE id = $2`,
        [principalToReturnNow, userId]
      );
      await pool.query(
        `INSERT INTO ufx_transactions (user_id, type, description, amount, status)
         VALUES ($1, 'UltimaxAI 2x Release', $2, $3, 'Completed')`,
        [userId, `UltimaxAI 2x Milestone Reached — $${principalToReturnNow.toFixed(2)} Principal Returned to Trading Pool`, principalToReturnNow]
      ).catch(() => {});
    }

    const activeLockedForDisplay = principalReturned ? 0 : lockedCapital;
    await pool.query(
      `UPDATE users
       SET ultimax_ai_enabled = $1,
           ultimax_ai_locked = $2,
           ultimax_ai_profit = $3,
           ultimax_ai_target = $4,
           ultimax_ai_doubled_at = COALESCE($5, ultimax_ai_doubled_at)
       WHERE id = $6`,
      [
        !principalReturned || now.getTime() < unlockAt.getTime(),
        activeLockedForDisplay,
        accruedProfit,
        r2(lockedCapital * 2),
        doubledAt,
        userId,
      ]
    );
  }

  return {
    id: row.id,
    user_id: userId,
    status,
    locked_capital: lockedCapital,
    target_profit: targetProfit,
    accrued_profit: accruedProfit,
    principal_returned: principalReturned,
    started_at: startedAt.toISOString(),
    unlock_at: unlockAt.toISOString(),
    doubled_at: doubledAt,
    last_accrual_date: lastProcessedDate,
    addons_count: Number(row.addons_count || 0),
  };
}


export async function computeUserFreeTradingPool(pool: Pool, userId: number): Promise<number> {
  const uRes = await pool.query(
    "SELECT COALESCE(trading_pool, 0)::float AS trading_pool, COALESCE(total_deposited, 0)::float AS total_deposited FROM users WHERE id = $1 LIMIT 1",
    [userId]
  );
  if (uRes.rowCount === 0) return 0;
  const curPool = Math.max(0, r2(uRes.rows[0].trading_pool));
  const depRaw = Math.max(0, r2(uRes.rows[0].total_deposited));
  const tRes = await pool
    .query("SELECT pnl FROM trades WHERE user_id = $1 AND UPPER(COALESCE(status, '')) = 'CLOSED' ORDER BY COALESCE(closed_at, updated_at, created_at) ASC", [userId])
    .catch(() => ({ rows: [] as any[] }));
  const closedList = Array.isArray(tRes.rows) ? tRes.rows : [];
  if (closedList.length > 0) {
    let poolBal = depRaw > 0 ? depRaw : curPool;
    let availBal = 0;
    for (const tr of closedList) {
      const pnlVal = Number(tr?.pnl ?? 0);
      if (!Number.isFinite(pnlVal) || pnlVal === 0) continue;
      if (pnlVal > 0) {
        availBal = r2(availBal + pnlVal);
      } else {
        const loss = Math.abs(pnlVal);
        const fromAvail = Math.min(availBal, loss);
        availBal = r2(availBal - fromAvail);
        const remLoss = r2(loss - fromAvail);
        if (remLoss > 0) {
          poolBal = Math.max(0, r2(poolBal - remLoss));
        }
      }
    }
    return Math.min(curPool, poolBal);
  }
  return curPool;
}

export async function activateOrAddUltimaxAi(pool: Pool, userId: number, requestedAmount?: number) {
  await ensureUltimaxAiSchema(pool);
  await syncUltimaxAiForUser(pool, userId);

  const uRes = await pool.query(`SELECT id, trading_pool FROM users WHERE id = $1 LIMIT 1`, [userId]);
  if (uRes.rowCount === 0) {
    throw new Error("User not found.");
  }
  const freePool = await computeUserFreeTradingPool(pool, userId);
  const rawBase = freePool > 0 ? freePool : r2(uRes.rows[0].trading_pool);
  const poolBal =
    requestedAmount !== undefined && Number.isFinite(Number(requestedAmount)) && Number(requestedAmount) > 0
      ? r2(Math.min(rawBase, Number(requestedAmount)))
      : rawBase;
  if (poolBal < 500) {
    throw new Error("Your Trading Pool balance is below $500. You can activate UltimaxAI with a $500 deposit.");
  }

  const existingRes = await pool.query(
    `SELECT * FROM ufx_ultimax_ai_plans
     WHERE user_id = $1 AND LOWER(COALESCE(status, 'Active')) IN ('active', 'doubled') AND principal_returned = FALSE
     ORDER BY id DESC LIMIT 1`,
    [userId]
  );

  // Move entire current trading_pool into UltimaxAI lock and hide from trading_pool
  await pool.query(
    `UPDATE users
     SET trading_pool = 0,
         ultimax_ai_enabled = TRUE
     WHERE id = $1`,
    [userId]
  );

  let plan: any;
  if (existingRes.rowCount && existingRes.rowCount > 0) {
    const cur = existingRes.rows[0];
    const newLocked = r2(Number(cur.locked_capital || 0) + poolBal);
    const newTargetProfit = newLocked; // 2x total = locked_capital + target_profit
    const upd = await pool.query(
      `UPDATE ufx_ultimax_ai_plans
       SET locked_capital = $1,
           target_profit = $2,
           status = 'Active',
           principal_returned = FALSE,
           addons_count = COALESCE(addons_count, 0) + 1,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [newLocked, newTargetProfit, cur.id]
    );
    plan = upd.rows[0];
  } else {
    const todayStr = toUtcDateStr(new Date());
    const ins = await pool.query(
      `INSERT INTO ufx_ultimax_ai_plans
       (user_id, status, locked_capital, target_profit, accrued_profit, principal_returned, started_at, unlock_at, last_accrual_date, addons_count)
       VALUES ($1, 'Active', $2, $2, 0, FALSE, NOW(), NOW() + INTERVAL '30 days', $3, 0)
       RETURNING *`,
      [userId, poolBal, todayStr]
    );
    plan = ins.rows[0];
  }

  const totalLocked = r2(plan.locked_capital);
  await pool.query(
    `UPDATE users
     SET ultimax_ai_enabled = TRUE,
         ultimax_ai_locked = $1,
         ultimax_ai_profit = $2,
         ultimax_ai_target = $3,
         ultimax_ai_started_at = $4,
         ultimax_ai_unlock_at = $5
     WHERE id = $6`,
    [totalLocked, r2(plan.accrued_profit), r2(totalLocked * 2), plan.started_at, plan.unlock_at, userId]
  );

  await pool.query(
    `INSERT INTO ufx_transactions (user_id, type, description, amount, status)
     VALUES ($1, 'UltimaxAI Lock', $2, $3, 'Locked')`,
    [
      userId,
      `UltimaxAI Activated — $${poolBal.toFixed(2)} moved from Trading Pool (30-Day Lock, 2x Target: $${(totalLocked * 2).toFixed(2)})`,
      -poolBal,
    ]
  ).catch(() => {});

  return {
    addedAmount: poolBal,
    totalLocked,
    twoXTarget: r2(totalLocked * 2),
    unlockAt: plan.unlock_at,
  };
}


export async function adminTurnOffUltimaxAi(pool: Pool, userId: number) {
  await ensureUltimaxAiSchema(pool);
  const uRes = await pool.query(
    "SELECT id, COALESCE(ultimax_ai_locked, 0)::float AS locked FROM users WHERE id = $1 LIMIT 1",
    [userId]
  );
  if (uRes.rowCount === 0) throw new Error("User not found.");
  const lockedAmt = r2(uRes.rows[0].locked);

  await pool.query(
    "UPDATE ufx_ultimax_ai_plans SET status = 'Stopped', principal_returned = TRUE WHERE user_id = $1 AND LOWER(COALESCE(status, 'Active')) IN ('active', 'doubled')",
    [userId]
  );

  await pool.query(
    `UPDATE users
     SET trading_pool = COALESCE(trading_pool, 0) + $1,
         ultimax_ai_enabled = FALSE,
         ultimax_ai_locked = 0,
         ultimax_ai_target = 0,
         ultimax_ai_started_at = NULL,
         ultimax_ai_unlock_at = NULL,
         ultimax_ai_doubled_at = NULL
     WHERE id = $2`,
    [lockedAmt, userId]
  );

  if (lockedAmt > 0) {
    await pool.query(
      `INSERT INTO ufx_transactions (user_id, type, description, amount, status)
       VALUES ($1, 'UltimaxAI Stopped', $2, $3, 'Completed')`,
      [userId, `UltimaxAI turned OFF by Admin — $${lockedAmt.toFixed(2)} returned to Trading Pool`, lockedAmt]
    ).catch(() => {});
  }

  return { ok: true, returnedAmount: lockedAmt };
}
