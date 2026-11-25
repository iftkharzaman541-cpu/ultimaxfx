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
      release_duration_sec INTEGER DEFAULT 12,
      released_at TIMESTAMP,
      signal_times_json TEXT DEFAULT '["12:00","15:00","19:15"]',
      signal_side VARCHAR(10) DEFAULT 'BUY'
    )
  `);
  await pool.query(`
    ALTER TABLE ufx_gold_chart_control
      ADD COLUMN IF NOT EXISTS releasing BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS release_from_price NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS release_duration_sec INTEGER DEFAULT 12,
      ADD COLUMN IF NOT EXISTS released_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS signal_times_json TEXT DEFAULT '["12:00","15:00","19:15"]',
      ADD COLUMN IF NOT EXISTS signal_side VARCHAR(10) DEFAULT 'BUY'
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
      "SELECT id, active, target_price::float AS target_price, start_price::float AS start_price, duration_sec, return_mode, started_at, releasing, release_from_price::float AS release_from_price, release_duration_sec, released_at, signal_times_json, signal_side FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1"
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

    if (action === "update_schedule") {
      const cleanTimes = normalizeTimes(body?.signalTimes);
      const side = body?.signalSide === "SELL" ? "SELL" : "BUY";
      const existing = await pool.query("SELECT id FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1");
      if (existing.rowCount && existing.rowCount > 0) {
        await pool.query(
          "UPDATE ufx_gold_chart_control SET signal_times_json = $1, signal_side = $2, updated_at = NOW() WHERE id = $3",
          [JSON.stringify(cleanTimes), side, existing.rows[0].id]
        );
      } else {
        await pool.query(
          "INSERT INTO ufx_gold_chart_control (active, signal_times_json, signal_side, updated_at) VALUES (FALSE, $1, $2, NOW())",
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

    if (action === "stop") {
      const currentPrice = Number(body?.currentPrice || 0);
      const releaseSec = Math.max(20, Math.min(300, Number(body?.releaseSec || 45)));
      if (currentPrice > 0) {
        await pool.query(
          "UPDATE ufx_gold_chart_control SET active = FALSE, releasing = TRUE, release_from_price = $1, release_duration_sec = $2, released_at = NOW(), updated_at = NOW()",
          [currentPrice, releaseSec]
        );
      } else {
        await pool.query("UPDATE ufx_gold_chart_control SET active = FALSE, releasing = FALSE, updated_at = NOW()");
      }
      return NextResponse.json({
        ok: true,
        message: "Smoothly gliding back to live market price over " + releaseSec + "s (no sudden jump).",
      });
    }

    const targetPrice = Number(body?.targetPrice || 0);
    const startPrice = Number(body?.startPrice || 0);
    const durationSec = Math.max(2, Math.min(3600, Number(body?.durationSec || 30)));
    const returnMode = body?.returnMode === "hold" ? "hold" : "return_smooth";
    const signalSide = body?.signalSide === "SELL" ? "SELL" : "BUY";
    const cleanTimesJson = body?.signalTimes ? JSON.stringify(normalizeTimes(body.signalTimes)) : null;

    if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
      return NextResponse.json({ error: "Enter a valid Gold target price (e.g. 3630.00)." }, { status: 400 });
    }

    const existing = await pool.query("SELECT id FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1");
    if (existing.rowCount && existing.rowCount > 0) {
      await pool.query(
        "UPDATE ufx_gold_chart_control SET active = TRUE, releasing = FALSE, released_at = NULL, target_price = $1, start_price = $2, duration_sec = $3, return_mode = $4, signal_side = $5, signal_times_json = COALESCE($6, signal_times_json), started_at = NOW(), updated_at = NOW() WHERE id = $7",
        [targetPrice, startPrice > 0 ? startPrice : targetPrice, durationSec, returnMode, signalSide, cleanTimesJson, existing.rows[0].id]
      );
    } else {
      await pool.query(
        "INSERT INTO ufx_gold_chart_control (active, releasing, target_price, start_price, duration_sec, return_mode, signal_side, signal_times_json, started_at, updated_at) VALUES (TRUE, FALSE, $1, $2, $3, $4, $5, COALESCE($6, $7), NOW(), NOW())",
        [targetPrice, startPrice > 0 ? startPrice : targetPrice, durationSec, returnMode, signalSide, cleanTimesJson, JSON.stringify(["12:00", "15:00", "19:15"])]
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Smooth target trajectory started -> $" + targetPrice.toFixed(2) + " in " + durationSec + "s.",
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to update chart controller" }, { status: 500 });
  }
}
