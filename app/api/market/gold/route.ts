import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "@/app/api/admin/_db";

type ChartControlRow = {
  id: number;
  active: boolean;
  target_price: number;
  start_price: number;
  duration_sec: number;
  return_mode: string;
  started_at: string;
  releasing?: boolean;
  release_from_price?: number;
  release_duration_sec?: number;
  released_at?: string | null;
  direction?: string;
};

type CandlePoint = {
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  t: string;
  openTime: number;
};

const TF_INTERVAL: Record<string, string> = {
  "1m": "1m",
  "15m": "15m",
  "1H": "1h",
  "4H": "4h",
  "1D": "1d",
  "1W": "1w",
};

let cachedTicker = {
  price: 3612.43,
  open24h: 3625.0,
  high24h: 3638.0,
  low24h: 3598.0,
  changePct: -0.35,
  volume24h: "148.60M",
  ts: 0,
};

let cachedKlines: Record<string, { items: CandlePoint[]; ts: number }> = {};

async function ensureControlSchema(pool: any) {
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
      direction VARCHAR(10) DEFAULT 'BUY'
    )
  `);
  await pool.query(`
    ALTER TABLE ufx_gold_chart_control
      ADD COLUMN IF NOT EXISTS releasing BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS release_from_price NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS release_duration_sec INTEGER DEFAULT 25,
      ADD COLUMN IF NOT EXISTS released_at TIMESTAMP,
      ADD COLUMN IF NOT EXISTS direction VARCHAR(10) DEFAULT 'BUY',
      ADD COLUMN IF NOT EXISTS live_signal_active BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS live_signal_side VARCHAR(10) DEFAULT 'BUY',
      ADD COLUMN IF NOT EXISTS live_signal_price NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS live_signal_tp NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS live_signal_sl NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS live_schedule_time VARCHAR(20) DEFAULT '',
      ADD COLUMN IF NOT EXISTS waiting_mode BOOLEAN DEFAULT FALSE
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ufx_gold_custom_candles (
      tf VARCHAR(16) NOT NULL,
      bucket_time BIGINT NOT NULL,
      o DOUBLE PRECISION NOT NULL,
      h DOUBLE PRECISION NOT NULL,
      l DOUBLE PRECISION NOT NULL,
      c DOUBLE PRECISION NOT NULL,
      updated_at TIMESTAMP DEFAULT NOW(),
      PRIMARY KEY (tf, bucket_time)
    )
  `);
}

async function fetchBinanceGold(tf: string) {
  const interval = TF_INTERVAL[tf] || "1m";
  const now = Date.now();

  if (!cachedTicker.ts || now - cachedTicker.ts >= 1200) {
    try {
      const r = await fetch("https://api.binance.com/api/v3/ticker/24hr?symbol=PAXGUSDT", {
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      });
      if (r.ok) {
        const j = await r.json();
        const last = Number(j?.lastPrice || 0);
        if (last > 500) {
          const openP = Number(j?.openPrice || last);
          const highP = Number(j?.highPrice || last);
          const lowP = Number(j?.lowPrice || last);
          const chg = Number(j?.priceChangePercent || 0);
          const qVol = Number(j?.quoteVolume || 0);
          cachedTicker = {
            price: Number(last.toFixed(2)),
            open24h: Number(openP.toFixed(2)),
            high24h: Number(highP.toFixed(2)),
            low24h: Number(lowP.toFixed(2)),
            changePct: Number(chg.toFixed(2)),
            volume24h: qVol > 1e6 ? (qVol / 1e6).toFixed(2) + "M" : "148.60M",
            ts: now,
          };
        }
      }
    } catch {}
  }

  if (!cachedKlines[tf] || now - cachedKlines[tf].ts >= 2500) {
    try {
      const r = await fetch(
        `https://api.binance.com/api/v3/klines?symbol=PAXGUSDT&interval=${interval}&limit=40`,
        { cache: "no-store", signal: AbortSignal.timeout(3000) }
      );
      if (r.ok) {
        const raw = await r.json();
        if (Array.isArray(raw) && raw.length > 0) {
          const items: CandlePoint[] = raw.map((row: any[]) => {
            const openTime = Number(row[0] || now);
            return {
              o: Number(Number(row[1]).toFixed(2)),
              h: Number(Number(row[2]).toFixed(2)),
              l: Number(Number(row[3]).toFixed(2)),
              c: Number(Number(row[4]).toFixed(2)),
              v: Math.max(8, Math.min(60, Math.round(Number(row[5] || 18)))),
              t: "",
              openTime,
            };
          });
          cachedKlines[tf] = { items, ts: now };
        }
      }
    } catch {}
  }

  return {
    ticker: cachedTicker,
    candles: cachedKlines[tf]?.items || [],
  };
}

function easeCosine(t: number) {
  const c = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

function computeSmoothController(livePrice: number, ctrl: ChartControlRow | null) {
  if (!ctrl) {
    return { price: livePrice, phase: "live" as const, progressPct: 0, remainingSec: 0, targetHit: false };
  }

  // Normal Mode: smoothly glide from controlled price back to real market price with natural micro-waves
  if (!ctrl.active && ctrl.releasing && Number(ctrl.release_from_price || 0) > 0 && ctrl.released_at) {
    const fromP = Number(ctrl.release_from_price);
    const relDur = Math.max(25, Number(ctrl.release_duration_sec || 45));
    const relElapsed = Math.max(0, (Date.now() - new Date(ctrl.released_at).getTime()) / 1000);
    if (relElapsed < relDur) {
      const t = relElapsed / relDur;
      const baseGlide = fromP + (livePrice - fromP) * easeCosine(t);
      const waveEnvelope = Math.sin(Math.PI * t);
      const microWave = (Math.sin(relElapsed * 1.35) * 0.28 + Math.cos(relElapsed * 0.55) * 0.18) * waveEnvelope;
      const val = baseGlide + microWave;
      return {
        price: Number(val.toFixed(2)),
        phase: "normal_mode" as const,
        progressPct: Math.min(100, Math.round(t * 100)),
        remainingSec: Math.max(0, Math.ceil(relDur - relElapsed)),
        targetHit: false,
      };
    }
    return { price: livePrice, phase: "live" as const, progressPct: 100, remainingSec: 0, targetHit: false };
  }

  if (!ctrl.active || Number(ctrl.target_price) <= 0) {
    return { price: livePrice, phase: "live" as const, progressPct: 0, remainingSec: 0, targetHit: false };
  }

  const startPrice = Number(ctrl.start_price || livePrice);
  const targetPrice = Number(ctrl.target_price);
  const durationSec = Math.max(2, Number(ctrl.duration_sec || 30));
  const startedMs = new Date(ctrl.started_at).getTime() || Date.now();
  const elapsedSec = Math.max(0, (Date.now() - startedMs) / 1000);
  const returnMode = String(ctrl.return_mode || "return_smooth");

  if (elapsedSec < durationSec) {
    const t = elapsedSec / durationSec;
    const span = targetPrice - startPrice;
    const dirSign = span >= 0 ? 1 : -1;
    const totalAbsSpan = Math.abs(span);

    // Each 3.2s cycle: 2.0s move +0.100 in direction, then 1.2s pullback -0.020 (net +0.080/cycle)
    const cycleSec = 3.2;
    const completedCycles = Math.floor(elapsedSec / cycleSec);
    const remSec = elapsedSec - completedCycles * cycleSec;

    // Scale cycle step smoothly if a specific distant target was set, otherwise exact 0.100 / 0.020
    const expectedCycles = Math.max(1, durationSec / cycleSec);
    const scale = totalAbsSpan > expectedCycles * 0.16 ? totalAbsSpan / (expectedCycles * 0.08) : 1;
    const forwardStep = 0.10 * scale;
    const pullbackStep = 0.02 * scale;
    const netPerCycle = forwardStep - pullbackStep;

    let legOffset = 0;
    if (remSec <= 2.0) {
      const u = remSec / 2.0;
      legOffset = forwardStep * Math.sin(Math.PI * 0.5 * u);
    } else {
      const u = (remSec - 2.0) / 1.2;
      legOffset = forwardStep - pullbackStep * Math.sin(Math.PI * 0.5 * u);
    }

    const rawOffset = completedCycles * netPerCycle + legOffset;
    const clampedOffset = Math.min(totalAbsSpan, rawOffset);
    const val = startPrice + dirSign * clampedOffset;

    return {
      price: Number(val.toFixed(3)),
      phase: "moving_to_target" as const,
      progressPct: Math.min(100, Math.round(t * 100)),
      remainingSec: Math.max(0, Math.ceil(durationSec - elapsedSec)),
      targetHit: false,
    };
  }

    if (returnMode === "return_smooth") {
    const retElapsed = elapsedSec - durationSec;
    if (retElapsed < durationSec) {
      const t = retElapsed / durationSec;
      const span = livePrice - targetPrice;
      const val = targetPrice + span * easeCosine(t);
      return {
        price: Number(val.toFixed(2)),
        phase: "returning" as const,
        progressPct: 100,
        remainingSec: Math.max(0, Math.ceil(durationSec - retElapsed)),
        targetHit: true,
      };
    }
    return { price: livePrice, phase: "live" as const, progressPct: 100, remainingSec: 0, targetHit: true };
  }

  return { price: Number(targetPrice.toFixed(2)), phase: "target_hit" as const, progressPct: 100, remainingSec: 0, targetHit: true };
}

export async function GET(req: NextRequest) {
  try {
    const tf = String(req.nextUrl.searchParams.get("tf") || "1m");
    const pool = getPool();
    await ensureControlSchema(pool);

    const { ticker, candles } = await fetchBinanceGold(tf);
    const ctrlRes = await pool.query(
      "SELECT id, active, target_price::float AS target_price, start_price::float AS start_price, duration_sec, return_mode, started_at, releasing, release_from_price::float AS release_from_price, release_duration_sec, released_at, direction, live_signal_active, live_signal_side, live_signal_price::float AS live_signal_price, live_signal_tp::float AS live_signal_tp, live_signal_sl::float AS live_signal_sl, live_schedule_time, waiting_mode, signal_times_json FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1"
    );
    const ctrl = (ctrlRes.rows[0] as ChartControlRow | undefined) || null;
    const calc = computeSmoothController(ticker.price, ctrl);

    if (ctrl && ctrl.active && String(ctrl.return_mode) === "return_smooth") {
      const startedMs = new Date(ctrl.started_at).getTime() || Date.now();
      const elapsedSec = (Date.now() - startedMs) / 1000;
      if (elapsedSec > Math.max(2, Number(ctrl.duration_sec || 30)) * 2) {
        await pool.query("UPDATE ufx_gold_chart_control SET active = FALSE, releasing = FALSE, updated_at = NOW() WHERE id = $1", [ctrl.id]);
      }
    } else if (ctrl && !ctrl.active && ctrl.releasing && ctrl.released_at) {
      const relElapsed = (Date.now() - new Date(ctrl.released_at).getTime()) / 1000;
      if (relElapsed > Math.max(15, Number(ctrl.release_duration_sec || 25)) + 2) {
        await pool.query("UPDATE ufx_gold_chart_control SET releasing = FALSE, updated_at = NOW() WHERE id = $1", [ctrl.id]);
      }
    }

    // Load previously saved controlled candles so refreshes never wipe chart-controller candles
    const savedMap = new Map<number, { o: number; h: number; l: number; c: number }>();
    try {
      const minBucket = candles.length > 0 ? Number((candles[0] as any).openTime || (candles[0] as any).time || (candles[0] as any).t || 0) : 0;
      const savedRes = await pool.query(
        "SELECT bucket_time::bigint AS bucket_time, o, h, l, c FROM ufx_gold_custom_candles WHERE tf = $1 AND bucket_time >= $2 ORDER BY bucket_time ASC",
        [tf, minBucket]
      );
      for (const row of savedRes.rows || []) {
        const bt = Number(row.bucket_time || 0);
        if (bt > 0) {
          savedMap.set(bt, {
            o: Number(row.o),
            h: Number(row.h),
            l: Number(row.l),
            c: Number(row.c),
          });
        }
      }
    } catch {}

    // Overlay saved historical controlled candles first
    const mergedBase = candles.map((candle) => {
      const bt = Number((candle as any).openTime || (candle as any).time || (candle as any).t || 0);
      const saved = bt > 0 ? savedMap.get(bt) : undefined;
      if (!saved) return candle;
      return {
        ...candle,
        o: Number(saved.o.toFixed(2)),
        h: Number(saved.h.toFixed(2)),
        l: Number(saved.l.toFixed(2)),
        c: Number(saved.c.toFixed(2)),
      };
    });

    const syncedCandles = mergedBase.map((c, idx) => {
      if (idx !== mergedBase.length - 1) return c;
      const bt = Number((c as any).openTime || (c as any).time || (c as any).t || 0);
      const prevClose = idx > 0 ? Number(mergedBase[idx - 1].c) : Number(c.o);
      const existingSaved = bt > 0 ? savedMap.get(bt) : undefined;

      if (calc.phase === "live") {
        // If this current bucket already had controlled ticks, preserve its continuity instead of snapping back
        if (existingSaved) {
          const curClose = Number(calc.price.toFixed(2));
          const nextH = Number(Math.max(existingSaved.h, curClose).toFixed(2));
          const nextL = Number(Math.min(existingSaved.l, curClose).toFixed(2));
          return {
            ...c,
            o: Number(existingSaved.o.toFixed(2)),
            h: nextH,
            l: nextL,
            c: curClose,
          };
        }
        return c;
      }

      const anchorOpen = existingSaved
        ? Number(existingSaved.o.toFixed(2))
        : (Number.isFinite(prevClose) && prevClose > 0 ? Number(prevClose.toFixed(2)) : Number(c.o));

      const maxExcursion = 2.4;
      const boundedPrice = Math.max(
        anchorOpen - maxExcursion,
        Math.min(anchorOpen + maxExcursion, calc.price)
      );
      const curClose = Number(boundedPrice.toFixed(2));
      const minWickSpan = 0.45;
      const baseH = existingSaved ? Math.max(existingSaved.h, anchorOpen, curClose) : Math.max(anchorOpen, curClose);
      const baseL = existingSaved ? Math.min(existingSaved.l, anchorOpen, curClose) : Math.min(anchorOpen, curClose);
      const pad = baseH - baseL < minWickSpan ? 0.22 : 0.02;
      const finalH = Number((baseH + pad).toFixed(2));
      const finalL = Number(Math.max(0.01, baseL - pad).toFixed(2));

      return {
        ...c,
        o: anchorOpen,
        c: curClose,
        h: finalH,
        l: finalL,
      };
    });

    // Persist active controlled candle into PostgreSQL so it stays permanently across refreshes
    if (syncedCandles.length > 0 && calc.phase !== "live") {
      const lastC = syncedCandles[syncedCandles.length - 1] as any;
      const bt = Number(lastC?.openTime || lastC?.time || lastC?.t || 0);
      if (bt > 0) {
        pool.query(
          `INSERT INTO ufx_gold_custom_candles (tf, bucket_time, o, h, l, c, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW())
           ON CONFLICT (tf, bucket_time)
           DO UPDATE SET
             h = GREATEST(ufx_gold_custom_candles.h, EXCLUDED.h),
             l = LEAST(ufx_gold_custom_candles.l, EXCLUDED.l),
             c = EXCLUDED.c,
             updated_at = NOW()`,
          [tf, bt, Number(lastC.o), Number(lastC.h), Number(lastC.l), Number(lastC.c)]
        ).catch(() => {});
      }
    }

    const changePct = ticker.open24h > 0
      ? Number((((calc.price - ticker.open24h) / ticker.open24h) * 100).toFixed(2))
      : ticker.changePct;

    return NextResponse.json({
      symbol: "XAU/USD",
      name: "Gold Spot / U.S. Dollar",
      icon: "/images/gold-spot.svg",
      timeframe: tf,
      liveSpotPrice: ticker.price,
      price: calc.price,
      open24h: ticker.open24h,
      changePct,
      high24h: Math.max(ticker.high24h, calc.price),
      low24h: Math.min(ticker.low24h, calc.price),
      turnover24h: ticker.volume24h,
      signalTimes: (() => {
        try {
          const raw = (ctrl as any)?.signal_times_json;
          const arr = typeof raw === "string" ? JSON.parse(raw) : raw;
          return Array.isArray(arr) ? arr.filter(Boolean) : [];
        } catch {
          return [];
        }
      })(),
      liveSignal: {
        active: Boolean((ctrl as any)?.live_signal_active),
        side: (ctrl as any)?.live_signal_side === "SELL" ? "SELL" : "BUY",
        price: Number((ctrl as any)?.live_signal_price || 0),
        tp: Number((ctrl as any)?.live_signal_tp || 0),
        sl: Number((ctrl as any)?.live_signal_sl || 0),
        scheduleTime: String((ctrl as any)?.live_schedule_time || ""),
        waitingMode: Boolean((ctrl as any)?.waiting_mode),
        updatedAt: (ctrl as any)?.updated_at || null,
      },
      candles: syncedCandles,
      control: {
        active: Boolean((ctrl?.active || ctrl?.releasing) && calc.phase !== "live"),
        direction: ctrl?.direction === "SELL" ? "SELL" : "BUY",
        targetPrice: Number(ctrl?.target_price || 0),
        startPrice: Number(ctrl?.start_price || ticker.price),
        durationSec: Number(ctrl?.duration_sec || 30),
        returnMode: String(ctrl?.return_mode || "return_smooth"),
        phase: calc.phase,
        progressPct: calc.progressPct,
        remainingSec: calc.remainingSec,
        targetHit: calc.targetHit,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to load Gold feed" }, { status: 500 });
  }
}
