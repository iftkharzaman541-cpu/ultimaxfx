import { requireAdmin } from "@/lib/adminAuth";
import { NextRequest, NextResponse } from "next/server";
import { ensureAdminSchema, getPool } from "@/app/api/admin/_db";

async function ensureTable(pool: ReturnType<typeof getPool>) {
  await ensureAdminSchema(pool);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ufx_gold_chart_control (
      id SERIAL PRIMARY KEY,
      active BOOLEAN DEFAULT FALSE,
      target_price NUMERIC DEFAULT 0,
      start_price NUMERIC DEFAULT 0,
      duration_sec INTEGER DEFAULT 30,
      return_mode VARCHAR(30) DEFAULT 'return_smooth',
      started_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW(),
      releasing BOOLEAN DEFAULT FALSE,
      release_from_price NUMERIC DEFAULT 0,
      release_duration_sec INTEGER DEFAULT 25,
      released_at TIMESTAMP,
      signal_times_json TEXT DEFAULT '["12:00","15:00","19:15"]',
      signal_side VARCHAR(10) DEFAULT 'BUY',
      direction VARCHAR(10) DEFAULT 'BUY'
    )
  `);
  await pool.query(`
    ALTER TABLE ufx_gold_chart_control
      ADD COLUMN IF NOT EXISTS releasing BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS release_from_price NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS release_duration_sec INTEGER DEFAULT 25,
      ADD COLUMN IF NOT EXISTS released_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS signal_times_json TEXT DEFAULT '["12:00","15:00","19:15"]',
      ADD COLUMN IF NOT EXISTS signal_side VARCHAR(10) DEFAULT 'BUY',
      ADD COLUMN IF NOT EXISTS direction VARCHAR(10) DEFAULT 'BUY',
      ADD COLUMN IF NOT EXISTS live_signal_active BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS live_signal_side VARCHAR(10) DEFAULT 'BUY',
      ADD COLUMN IF NOT EXISTS live_signal_price NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS live_signal_tp NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS live_signal_sl NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS live_schedule_time VARCHAR(20) DEFAULT '',
      ADD COLUMN IF NOT EXISTS waiting_mode BOOLEAN DEFAULT FALSE
  `);
}

function normalizeTimes(raw: unknown): string[] {
  const defaults = ["12:00", "15:00", "19:15"];
  if (!Array.isArray(raw)) return defaults;
  return [0, 1, 2].map((i) => {
    const val = String(raw[i] ?? "").trim();
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(val) ? val : defaults[i];
  });
}

export async function GET(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    const pool = getPool();
    await ensureTable(pool);
    const res = await pool.query(
      "SELECT id, active, target_price::float AS target_price, start_price::float AS start_price, duration_sec, return_mode, started_at, releasing, release_from_price::float AS release_from_price, release_duration_sec, released_at, signal_times_json, signal_side, direction, live_signal_active, live_signal_side, live_signal_price::float AS live_signal_price, live_signal_tp::float AS live_signal_tp, live_signal_sl::float AS live_signal_sl, live_schedule_time, waiting_mode FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1"
    );
    return NextResponse.json({ control: res.rows[0] || null });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    const body = await req.json();
    const action = String(body?.action || "start");
    const pool = getPool();
    await ensureTable(pool);

    if (action === "broadcast_signal") {
      const sigSide = body?.signalSide === "SELL" ? "SELL" : "BUY";
      const sigPrice = Number(body?.signalPrice || 0);
      const sigTp = Number(body?.signalTp || 0);
      const sigSl = Number(body?.signalSl || 0);
      const schedTime = body?.waitingMode ? "" : String(body?.scheduleTime || "").trim();
      const showFlag = body?.showSignal !== false;
      const isWaiting = Boolean(body?.waitingMode) || !showFlag;
      const existing = await pool.query("SELECT id FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1");
      if (existing.rowCount && existing.rowCount > 0) {
        await pool.query(
          "UPDATE ufx_gold_chart_control SET live_signal_active = $1, live_signal_side = $2, live_signal_price = $3, live_signal_tp = $4, live_signal_sl = $5, live_schedule_time = $6, waiting_mode = $7, updated_at = NOW() WHERE id = $8",
          [showFlag, sigSide, sigPrice, sigTp, sigSl, schedTime, isWaiting, existing.rows[0].id]
        );
      } else {
        await pool.query(
          "INSERT INTO ufx_gold_chart_control (active, live_signal_active, live_signal_side, live_signal_price, live_signal_tp, live_signal_sl, live_schedule_time, updated_at) VALUES (FALSE, $1, $2, $3, $4, $5, $6, $7, NOW())",
          [showFlag, sigSide, sigPrice, sigTp, sigSl, schedTime, isWaiting]
        );
      }
      return NextResponse.json({
        ok: true,
        message: showFlag
          ? (schedTime ? `Schedule Time (${schedTime}) broadcast live to users.` : `Signal (${sigSide} @ ${sigPrice.toFixed(2)}) broadcast live to users.`)
          : "Waiting — users now see Waiting until next signal is shown.",
      });
    }

    if (action === "update_schedule") {
      const cleanTimes = normalizeTimes(body?.signalTimes);
      const side = body?.signalSide === "SELL" ? "SELL" : "BUY";
      const existing = await pool.query("SELECT id FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1");
      if (existing.rowCount && existing.rowCount > 0) {
        await pool.query(
          "UPDATE ufx_gold_chart_control SET signal_times_json = $1, signal_side = $2, waiting_mode = FALSE, updated_at = NOW() WHERE id = $3",
          [JSON.stringify(cleanTimes), side, existing.rows[0].id]
        );
      } else {
        await pool.query(
          "INSERT INTO ufx_gold_chart_control (active, signal_times_json, signal_side, waiting_mode, updated_at) VALUES (FALSE, $1, $2, FALSE, NOW())",
          [JSON.stringify(cleanTimes), side]
        );
      }
      return NextResponse.json({
        ok: true,
        signalTimes: cleanTimes,
        signalSide: side,
        message: "PKT signal schedule updated (" + cleanTimes.join(", ") + " PKT).",
      });
    }

    if (action === "normal_mode" || action === "stop") {
      const releaseSec = Math.max(25, Math.min(300, Number(body?.releaseSec || 45)));
      const existing = await pool.query(
        "SELECT id, active, start_price::float AS start_price, target_price::float AS target_price, duration_sec, started_at, releasing, release_from_price::float AS release_from_price, release_duration_sec, released_at FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1"
      );
      let fromPrice = Number(body?.currentPrice || 0);
      const row = existing.rows[0] || null;
      if (!(fromPrice > 0) && row) {
        if (row.active && Number(row.target_price || 0) > 0) {
          const sP = Number(row.start_price || row.target_price);
          const tP = Number(row.target_price);
          const dur = Math.max(2, Number(row.duration_sec || 30));
          const elapsed = Math.max(0, (Date.now() - (new Date(row.started_at).getTime() || Date.now())) / 1000);
          const ratio = Math.max(0, Math.min(1, elapsed / dur));
          const eased = 0.5 - 0.5 * Math.cos(Math.PI * ratio);
          fromPrice = Number((sP + (tP - sP) * eased).toFixed(2));
        } else if (row.releasing && Number(row.release_from_price || 0) > 0 && row.released_at) {
          const relDur = Math.max(25, Number(row.release_duration_sec || 45));
          const relElapsed = Math.max(0, (Date.now() - (new Date(row.released_at).getTime() || Date.now())) / 1000);
          const ratio = Math.max(0, Math.min(1, relElapsed / relDur));
          const eased = 0.5 - 0.5 * Math.cos(Math.PI * ratio);
          const baseFallback = Number(row.start_price || row.release_from_price);
          fromPrice = Number((Number(row.release_from_price) + (baseFallback - Number(row.release_from_price)) * eased).toFixed(2));
        }
      }
      if (fromPrice > 0) {
        if (row) {
          await pool.query(
            "UPDATE ufx_gold_chart_control SET active = FALSE, releasing = TRUE, release_from_price = $1, release_duration_sec = $2, released_at = NOW(), updated_at = NOW() WHERE id = $3",
            [fromPrice, releaseSec, row.id]
          );
        } else {
          await pool.query(
            "INSERT INTO ufx_gold_chart_control (active, releasing, release_from_price, release_duration_sec, released_at, updated_at) VALUES (FALSE, TRUE, $1, $2, NOW(), NOW())",
            [fromPrice, releaseSec]
          );
        }
      } else if (row) {
        await pool.query(
          "UPDATE ufx_gold_chart_control SET active = FALSE, releasing = FALSE, updated_at = NOW() WHERE id = $1",
          [row.id]
        );
      }
      return NextResponse.json({
        ok: true,
        message: "Normal Mode active: smoothly returning to real market price over " + releaseSec + "s.",
      });
    }

    const rawDirection = String(body?.direction || body?.signalSide || "BUY").toUpperCase();
    const direction: "BUY" | "SELL" = rawDirection === "SELL" ? "SELL" : "BUY";
    const startPrice = Number(body?.startPrice || 0);
    const hasTarget = body?.targetPrice !== undefined && body?.targetPrice !== null && String(body?.targetPrice).trim() !== "" && Number(body?.targetPrice) > 0;
    const durationSec = Math.max(2, Math.min(3600, Number(body?.durationSec || 30)));
    const stepPerSec = Math.max(0.05, Math.min(25, Number(body?.stepPerSec || 0.6)));
    const returnMode = body?.returnMode === "hold" ? "hold" : "return_smooth";

    const requireExplicitTarget = Boolean(body?.requireExplicitTarget);
    if (requireExplicitTarget && !hasTarget) {
      return NextResponse.json({ error: "Please enter a valid Target Price first." }, { status: 400 });
    }
    let computedTarget = Number(body?.targetPrice || 0);
    const base = startPrice > 0 ? startPrice : 3600;
    if (!hasTarget) {
      const continuousSpan = Number((Math.min(0.14, Math.max(0.04, Number(body?.pace || 0.10))) * durationSec).toFixed(2));
      computedTarget = direction === "BUY" ? Number((base + continuousSpan).toFixed(2)) : Number(Math.max(1, base - continuousSpan).toFixed(2));
    } else if (direction === "BUY" && startPrice > 0 && computedTarget <= startPrice) {
      return NextResponse.json({ error: "BUY target must be above current price ($" + startPrice.toFixed(2) + "). Use Hit Target SELL for lower target." }, { status: 400 });
    } else if (direction === "SELL" && startPrice > 0 && computedTarget >= startPrice) {
      return NextResponse.json({ error: "SELL target must be below current price ($" + startPrice.toFixed(2) + "). Use Hit Target BUY for higher target." }, { status: 400 });
    }

    const existing = await pool.query("SELECT id FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1");
    if (existing.rowCount && existing.rowCount > 0) {
      await pool.query(
        "UPDATE ufx_gold_chart_control SET active = TRUE, releasing = FALSE, released_at = NULL, target_price = $1, start_price = $2, duration_sec = $3, return_mode = $4, direction = $5, signal_side = $5, started_at = NOW(), updated_at = NOW() WHERE id = $6",
        [computedTarget, base, durationSec, hasTarget ? returnMode : "hold", direction, existing.rows[0].id]
      );
    } else {
      await pool.query(
        "INSERT INTO ufx_gold_chart_control (active, releasing, target_price, start_price, duration_sec, return_mode, direction, signal_side, started_at, updated_at) VALUES (TRUE, FALSE, $1, $2, $3, $4, $5, $5, NOW(), NOW())",
        [computedTarget, base, durationSec, hasTarget ? returnMode : "hold", direction]
      );
    }

    return NextResponse.json({
      ok: true,
      direction,
      targetPrice: computedTarget,
      message: hasTarget
        ? `${direction} trajectory started to $${computedTarget.toFixed(2)} in ${durationSec}s.`
        : `${direction} trend started smoothly ($0.01 lot = $1/$1 move). Click Normal Mode anytime to return smoothly to market.`,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to update chart controller" }, { status: 500 });
  }
}
