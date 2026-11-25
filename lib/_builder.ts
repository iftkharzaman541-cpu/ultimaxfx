import { getPool } from "../app/api/admin/_db";

export interface BuilderRankDef {
  rank: number;
  name: string;
  bonus: string;
  extraSignals: number;
  req: string;
  target: number;
  salary: number;
  metricKey: "funded500Single" | "builders" | "proBuilders" | "eliteBuilders" | "masterBuilders" | "directors";
}

export const BUILDER_RANKS: BuilderRankDef[] = [
  {
    rank: 1,
    name: "Builder",
    bonus: "+1 signal/day",
    extraSignals: 1,
    req: "5 direct referrals who each funded at least $500 in one go",
    target: 5,
    salary: 50,
    metricKey: "funded500Single",
  },
  {
    rank: 2,
    name: "Pro Builder",
    bonus: "+1 signal/day",
    extraSignals: 1,
    req: "3 direct referrals who are Builders",
    target: 3,
    salary: 100,
    metricKey: "builders",
  },
  {
    rank: 3,
    name: "Elite Builder",
    bonus: "+1 signal/day",
    extraSignals: 1,
    req: "5 direct referrals who are Builders",
    target: 5,
    salary: 150,
    metricKey: "builders",
  },
  {
    rank: 4,
    name: "Master Builder",
    bonus: "",
    extraSignals: 0,
    req: "7 direct referrals who are Builders",
    target: 7,
    salary: 200,
    metricKey: "builders",
  },
  {
    rank: 5,
    name: "Director",
    bonus: "",
    extraSignals: 0,
    req: "5 direct referrals who are Pro Builders",
    target: 5,
    salary: 300,
    metricKey: "proBuilders",
  },
  {
    rank: 6,
    name: "Ambassador",
    bonus: "",
    extraSignals: 0,
    req: "5 direct referrals who are Elite Builders",
    target: 5,
    salary: 500,
    metricKey: "eliteBuilders",
  },
  {
    rank: 7,
    name: "Legend",
    bonus: "",
    extraSignals: 0,
    req: "5 direct referrals who are Master Builders",
    target: 5,
    salary: 750,
    metricKey: "masterBuilders",
  },
  {
    rank: 8,
    name: "Icon",
    bonus: "",
    extraSignals: 0,
    req: "5 direct referrals who are Directors",
    target: 5,
    salary: 1000,
    metricKey: "directors",
  },
];

export async function ensureBuilderSchema() {
  const db = await getPool();
  await db.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS builder_rank INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS builder_rank_name VARCHAR(64) NOT NULL DEFAULT 'Unranked';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS builder_salary NUMERIC(14,2) NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS last_builder_claim_week VARCHAR(24);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS builder_qualified_override INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS builder_bonus_signals INTEGER NOT NULL DEFAULT 0;
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS builder_salary_claims (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      week_key VARCHAR(24) NOT NULL,
      rank_number INTEGER NOT NULL,
      rank_name VARCHAR(64) NOT NULL,
      amount NUMERIC(14,2) NOT NULL,
      claimed_at TIMESTAMP NOT NULL DEFAULT NOW(),
      UNIQUE (user_id, week_key)
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS user_notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      title VARCHAR(160) NOT NULL,
      message TEXT NOT NULL,
      kind VARCHAR(40) NOT NULL DEFAULT 'builder',
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);
}

export function getKarachiNowParts() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const isSunday = parts.weekday === "Sun";
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;

  const baseUtc = new Date(`${dateStr}T00:00:00Z`);
  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dow = dayMap[parts.weekday] ?? 0;
  const sundayUtc = new Date(baseUtc.getTime() - dow * 86400000);
  const weekKey = sundayUtc.toISOString().slice(0, 10);

  return {
    isSunday,
    dateStr,
    weekKey,
    claimWindowHours: isSunday ? 24 : 0,
    windowLabelPKT: "Sunday 12:00 AM – 12:00 AM (24h PKT)",
  };
}

export async function sendBuilderNotification(userId: number, title: string, message: string, kind = "builder") {
  try {
    const db = await getPool();
    await db.query(
      `INSERT INTO user_notifications (user_id, title, message, kind) VALUES ($1, $2, $3, $4)`,
      [userId, title, message, kind]
    );
  } catch {}
}

export async function evaluateAndSyncUserBuilderRank(userId: number, visitedIds = new Set<number>()) {
  if (visitedIds.has(userId)) return null;
  visitedIds.add(userId);

  await ensureBuilderSchema();
  const db = await getPool();

  const uRes = await db.query(
    `SELECT id, username, referral_code, referred_by, builder_rank, builder_rank_name, builder_salary,
            last_builder_claim_week, builder_qualified_override, builder_bonus_signals
     FROM users WHERE id = $1 LIMIT 1`,
    [userId]
  );
  const u = uRes.rows[0];
  if (!u) return null;

  const myCode = String(u.referral_code || u.username || "").trim();
  let directRows: any[] = [];
  if (myCode) {
    try {
      const refRes = await db.query(
        `SELECT id, username, builder_rank, builder_salary FROM users WHERE referred_by = $1`,
        [myCode]
      );
      directRows = refRes.rows || [];
    } catch {
      directRows = [];
    }
  }

  let funded500Single = Number(u.builder_qualified_override || 0);
  for (const r of directRows) {
    let qualifiedSingleDeposit = false;
    try {
      const depRes = await db.query(
        `SELECT COALESCE(MAX(amount), 0) AS max_single_deposit
         FROM deposits
         WHERE user_id = $1 AND LOWER(COALESCE(status, '')) IN ('approved', 'completed', 'success', 'paid', 'verified')`,
        [r.id]
      );
      if (Number(depRes.rows[0]?.max_single_deposit || 0) >= 500) {
        qualifiedSingleDeposit = true;
      }
    } catch {}
    if (qualifiedSingleDeposit) {
      funded500Single += 1;
    }
  }

  const builders = directRows.filter((r) => Number(r.builder_rank || 0) >= 1).length;
  const proBuilders = directRows.filter((r) => Number(r.builder_rank || 0) >= 2).length;
  const eliteBuilders = directRows.filter((r) => Number(r.builder_rank || 0) >= 3).length;
  const masterBuilders = directRows.filter((r) => Number(r.builder_rank || 0) >= 4).length;
  const directors = directRows.filter((r) => Number(r.builder_rank || 0) >= 5).length;

  const metrics = {
    funded500Single,
    builders,
    proBuilders,
    eliteBuilders,
    masterBuilders,
    directors,
  };

  let achievedRank: BuilderRankDef | null = null;
  for (const def of BUILDER_RANKS) {
    if (metrics[def.metricKey] >= def.target) {
      achievedRank = def;
    }
  }

  const prevRankNum = Number(u.builder_rank || 0);
  const newRankNum = achievedRank ? achievedRank.rank : 0;
  const newRankName = achievedRank ? achievedRank.name : "Unranked";
  const newSalary = achievedRank ? achievedRank.salary : 0;
  const dailyBonusSignals = BUILDER_RANKS
    .filter((d) => d.rank <= newRankNum)
    .reduce((sum, d) => sum + d.extraSignals, 0);

  if (
    newRankNum !== prevRankNum ||
    Number(u.builder_salary || 0) !== newSalary ||
    Number(u.builder_bonus_signals || 0) !== dailyBonusSignals
  ) {
    await db.query(
      `UPDATE users
       SET builder_rank = $1, builder_rank_name = $2, builder_salary = $3, builder_bonus_signals = $4
       WHERE id = $5`,
      [newRankNum, newRankName, newSalary, dailyBonusSignals, userId]
    );

    if (newRankNum > prevRankNum && achievedRank) {
      const signalNote = dailyBonusSignals > 0 ? ` Bonus Signals: +${dailyBonusSignals}/day.` : "";
      await sendBuilderNotification(
        userId,
        `🏆 Rank Upgraded: ${achievedRank.rank}. ${achievedRank.name}!`,
        `Aapki requirements poori honay par aapka rank "${achievedRank.rank}. ${achievedRank.name}" ($${achievedRank.salary}/WEEK) ho gaya hai.${signalNote}`
      );
    }
  }

  // Cascade rank check up the referral chain so higher levels auto-update as referrals rank up
  if (u.referred_by) {
    const invRes = await db.query(
      `SELECT id FROM users WHERE referral_code = $1 OR username = $1 LIMIT 1`,
      [String(u.referred_by).trim()]
    ).catch(() => ({ rows: [] as any[] }));
    const invId = Number(invRes.rows?.[0]?.id || 0);
    if (invId > 0 && !visitedIds.has(invId)) {
      await evaluateAndSyncUserBuilderRank(invId, visitedIds);
    }
  }

  const { isSunday, weekKey, claimWindowHours, windowLabelPKT } = getKarachiNowParts();
  const claimedRes = await db.query(
    `SELECT id, claimed_at, amount FROM builder_salary_claims WHERE user_id = $1 AND week_key = $2 LIMIT 1`,
    [userId, weekKey]
  );
  const alreadyClaimedThisWeek = claimedRes.rows.length > 0;
  const canClaimSunday = isSunday && newSalary > 0 && !alreadyClaimedThisWeek;

  if (canClaimSunday) {
    const existingSundayNotif = await db.query(
      `SELECT id FROM user_notifications
       WHERE user_id = $1 AND kind = 'sunday_claim' AND created_at::date = (NOW() AT TIME ZONE 'Asia/Karachi')::date
       LIMIT 1`,
      [userId]
    ).catch(() => ({ rows: [] as any[] }));

    if (!existingSundayNotif.rows.length) {
      await sendBuilderNotification(
        userId,
        `🗓️ Sunday Salary Claim Open ($${newSalary}/WEEK · 24h)`,
        `Aaj Sunday hai (${windowLabelPKT})! Apni ${newRankName} salary ($${newSalary}) claim karein — claim hotay hi withdrawable balance mein add ho jayegi.`,
        "sunday_claim"
      );
    }
  }

  const unlockedSignalsCount = Math.min(5, 2 + dailyBonusSignals);
  const rankProgress = BUILDER_RANKS.map((def) => {
    const current = metrics[def.metricKey];
    return {
      rank: def.rank,
      name: def.name,
      bonus: def.bonus,
      extraSignals: def.extraSignals,
      req: def.req,
      current,
      target: def.target,
      salary: def.salary,
      completed: current >= def.target,
      activeRank: newRankNum === def.rank,
    };
  });

  return {
    userId,
    rankNumber: newRankNum,
    rankName: newRankName,
    weeklySalary: newSalary,
    dailyBonusSignals,
    qualifiedBuildersCount: funded500Single,
    totalReferralsCount: directRows.length,
    unlockedSignalsCount,
    isSunday,
    claimWindowHours,
    windowLabelPKT,
    weekKey,
    canClaimSunday,
    showClaimBonusButton: canClaimSunday,
    alreadyClaimedThisWeek,
    lastClaimedAt: claimedRes.rows[0]?.claimed_at || null,
    metrics,
    rankProgress,
  };
}

export async function claimSundayBuilderSalary(userId: number) {
  const status = await evaluateAndSyncUserBuilderRank(userId);
  if (!status) return { ok: false, error: "User not found" };
  if (!status.isSunday) {
    return { ok: false, error: "Salary claim har Sunday raat 12:00 AM se aglay 24 ghantay (PKT) open hota hai." };
  }
  if (status.weeklySalary <= 0 || status.rankNumber <= 0) {
    return { ok: false, error: "Abhi koi active Builder rank ya weekly salary unlock nahi hui." };
  }
  if (status.alreadyClaimedThisWeek) {
    return { ok: false, error: "Is Sunday ki 24-hour salary pehle hi claim ki ja chuki hai." };
  }

  const db = await getPool();
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const ins = await client.query(
      `INSERT INTO builder_salary_claims (user_id, week_key, rank_number, rank_name, amount)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, week_key) DO NOTHING
       RETURNING id`,
      [userId, status.weekKey, status.rankNumber, status.rankName, status.weeklySalary]
    );
    if (!ins.rows.length) {
      await client.query("ROLLBACK");
      return { ok: false, error: "Is Sunday ki salary pehle hi claim ho chuki hai." };
    }

    const balRes = await client.query(
      `UPDATE users
       SET withdrawable_balance = COALESCE(withdrawable_balance, 0) + $1,
           last_builder_claim_week = $2
       WHERE id = $3
       RETURNING withdrawable_balance`,
      [status.weeklySalary, status.weekKey, userId]
    );

    await client.query(
      `INSERT INTO user_notifications (user_id, title, message, kind)
       VALUES ($1, $2, $3, 'salary_claimed')`,
      [
        userId,
        `💵 Salary Claimed: +$${status.weeklySalary} Withdrawable`,
        `Aapki ${status.rankName} weekly salary ($${status.weeklySalary}) withdrawable balance mein fori add kar di gayi hai.`,
      ]
    );

    await client.query("COMMIT");
    return {
      ok: true,
      claimedAmount: status.weeklySalary,
      withdrawableBalance: Number(balRes.rows[0]?.withdrawable_balance || 0),
      weekKey: status.weekKey,
      rankName: status.rankName,
      message: `$${status.weeklySalary} withdrawable balance mein fori add ho gaya hai.`,
    };
  } catch (err: any) {
    await client.query("ROLLBACK");
    return { ok: false, error: err?.message || "Claim failed" };
  } finally {
    client.release();
  }
}
