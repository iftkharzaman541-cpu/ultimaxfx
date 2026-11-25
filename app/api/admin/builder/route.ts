import { requireAdmin } from "@/lib/adminAuth";
import { NextRequest, NextResponse } from "next/server";
import { getPool } from "../_db";
import { BUILDER_RANKS, ensureBuilderSchema, evaluateAndSyncUserBuilderRank, getKarachiNowParts, sendBuilderNotification } from "@/lib/_builder";

export async function GET(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    await ensureBuilderSchema();
    const { isSunday, weekKey } = getKarachiNowParts();

    const usersRes = await (await getPool()).query(`
      SELECT id, username, full_name, email, referral_code,
             COALESCE(builder_rank, 0) AS builder_rank,
             COALESCE(builder_rank_name, 'Unranked') AS builder_rank_name,
             COALESCE(builder_salary, 0) AS builder_salary,
             COALESCE(builder_qualified_override, 0) AS builder_qualified_override,
             COALESCE(withdrawable_balance, 0) AS withdrawable_balance,
             last_builder_claim_week
      FROM users
      ORDER BY COALESCE(builder_rank, 0) DESC, id DESC
      LIMIT 200
    `);

    const claimsRes = await (await getPool()).query(
      `SELECT COUNT(*)::int AS total_claims, COALESCE(SUM(amount), 0)::numeric AS total_claimed_amount
       FROM builder_salary_claims WHERE week_key = $1`,
      [weekKey]
    );

    return NextResponse.json({
      ok: true,
      isSunday,
      weekKey,
      ranks: BUILDER_RANKS,
      weekSummary: claimsRes.rows[0] || { total_claims: 0, total_claimed_amount: 0 },
      builders: usersRes.rows || [],
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || "Admin builder fetch failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    await ensureBuilderSchema();
    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");

    if (action === "set_rank") {
      const targetUserId = Number(body?.userId || 0);
      const rankNum = Math.max(0, Math.min(8, Number(body?.rankNumber ?? 0)));
      const overrideCount = Math.max(0, Number(body?.qualifiedOverride ?? 0));
      if (!targetUserId) return NextResponse.json({ ok: false, error: "Invalid userId" }, { status: 400 });

      const rankObj = BUILDER_RANKS.find((r) => r.rank === rankNum) || null;
      const rankName = rankObj ? rankObj.name : "Unranked";
      const salary = rankObj ? rankObj.salary : 0;

      await (await getPool()).query(
        `UPDATE users
         SET builder_rank = $1, builder_rank_name = $2, builder_salary = $3, builder_qualified_override = $4
         WHERE id = $5`,
        [rankNum, rankName, salary, overrideCount, targetUserId]
      );

      if (rankNum > 0) {
        await sendBuilderNotification(
          targetUserId,
          `🏆 Rank Updated: ${rankName}`,
          `Aapka Builder rank "${rankNum}. ${rankName}" set kar diya gaya hai ($${salary}/week).`
        );
      }

      return NextResponse.json({ ok: true, message: `Updated user #${targetUserId} to ${rankName} ($${salary}/wk)` });
    }

    if (action === "notify_sunday_eligible") {
      const { weekKey } = getKarachiNowParts();
      const eligibleRes = await (await getPool()).query(
        `SELECT u.id, u.builder_rank_name, u.builder_salary
         FROM users u
         WHERE COALESCE(u.builder_salary, 0) > 0
           AND NOT EXISTS (
             SELECT 1 FROM builder_salary_claims c WHERE c.user_id = u.id AND c.week_key = $1
           )`,
        [weekKey]
      );
      let notified = 0;
      for (const row of eligibleRes.rows || []) {
        await sendBuilderNotification(
          Number(row.id),
          `🗓️ Weekly Salary Claim Reminder ($${Number(row.builder_salary)})`,
          `Aapki ${row.builder_rank_name} weekly salary $${Number(row.builder_salary)} claim ke liye available hai.`,
          "sunday_claim"
        );
        notified += 1;
      }
      return NextResponse.json({ ok: true, message: `Sent Sunday claim notifications to ${notified} eligible builders.` });
    }

    if (action === "sync_all") {
      const allRes = await (await getPool()).query(`SELECT id FROM users LIMIT 500`);
      for (const r of allRes.rows || []) {
        await evaluateAndSyncUserBuilderRank(Number(r.id));
      }
      return NextResponse.json({ ok: true, message: `Synced ranks for ${allRes.rows.length} users.` });
    }

    return NextResponse.json({ ok: false, error: "Unsupported action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || "Admin builder action failed" }, { status: 500 });
  }
}
