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

function formatLabel(ms: number, tf: string) {
  const d = new Date(ms);
  if (tf === "1D" || tf === "1W") {
    return d.toLocaleDateString("en-US", { month: "short", day: "2-digit" });
  }
  return d.toTimeString().slice(0, 5);
}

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
      release_duration_sec INTEGER DEFAULT 12,
      released_at TIMESTAMP
    )
  `);
  await pool.query(`
    ALTER TABLE ufx_gold_chart_control
      ADD COLUMN IF NOT EXISTS releasing BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS release_from_price NUMERIC DEFAULT 0,
      ADD COLUMN IF NOT EXISTS release_duration_sec INTEGER DEFAULT 12,
      ADD COLUMN IF NOT EXISTS released_at TIMESTAMP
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
    return { price: livePrice, phase: "live" as const, progressPct: 0, remainingSec: 0 };
  }

  // Smoothly glide from the last controlled price back to live market spot after Stop & Sync Live
  if (!ctrl.active && ctrl.releasing && Number(ctrl.release_from_price || 0) > 0 && ctrl.released_at) {
    const fromP = Number(ctrl.release_from_price);
    const relDur = Math.max(25, Number(ctrl.release_duration_sec || 45));
    const relElapsed = Math.max(0, (Date.now() - new Date(ctrl.released_at).getTime()) / 1000);
    if (relElapsed < relDur) {
      const t = relElapsed / relDur;
      const val = fromP + (livePrice - fromP) * easeCosine(t);
      return {
        price: Number(val.toFixed(2)),
        phase: "syncing_live" as const,
        progressPct: Math.min(100, Math.round(t * 100)),
        remainingSec: Math.max(0, Math.ceil(relDur - relElapsed)),
      };
    }
    return { price: livePrice, phase: "live" as const, progressPct: 100, remainingSec: 0 };
  }

  if (!ctrl.active || Number(ctrl.target_price) <= 0) {
    return { price: livePrice, phase: "live" as const, progressPct: 0, remainingSec: 0 };
  }

  const startPrice = Number(ctrl.start_price || livePrice);
  const targetPrice = Number(ctrl.target_price);
  const durationSec = Math.max(2, Number(ctrl.duration_sec || 30));
  const startedMs = new Date(ctrl.started_at).getTime() || Date.now();
  const elapsedSec = Math.max(0, (Date.now() - startedMs) / 1000);
  const returnMode = String(ctrl.return_mode || "return_smooth");

  if (elapsedSec <= durationSec) {
    const t = elapsedSec / durationSec;
    const span = targetPrice - startPrice;
    const val = startPrice + span * easeCosine(t);
    return {
      price: Number(val.toFixed(2)),
      phase: "moving_to_target" as const,
      progressPct: Math.min(100, Math.round(t * 100)),
      remainingSec: Math.max(0, Math.ceil(durationSec - elapsedSec)),
    };
  }

  if (returnMode === "return_smooth") {
    const retElapsed = elapsedSec - durationSec;
    if (retElapsed <= durationSec) {
      const t = retElapsed / durationSec;
      const span = livePrice - targetPrice;
      const val = targetPrice + span * easeCosine(t);
      return {
        price: Number(val.toFixed(2)),
        phase: "returning" as const,
        progressPct: 100,
        remainingSec: Math.max(0, Math.ceil(durationSec - retElapsed)),
      };
    }
    return { price: livePrice, phase: "live" as const, progressPct: 100, remainingSec: 0 };
  }

  return { price: Number(targetPrice.toFixed(2)), phase: "holding" as const, progressPct: 100, remainingSec: 0 };
}

export async function GET(req: NextRequest) {
  try {
    const tf = String(req.nextUrl.searchParams.get("tf") || "1m");
    const pool = getPool();
    await ensureControlSchema(pool);

    const { ticker, candles } = await fetchBinanceGold(tf);
    const ctrlRes = await pool.query(
      "SELECT id, active, target_price::float AS target_price, start_price::float AS start_price, duration_sec, return_mode, started_at, releasing, release_from_price::float AS release_from_price, release_duration_sec, released_at FROM ufx_gold_chart_control ORDER BY id DESC LIMIT 1"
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
      if (relElapsed > Math.max(25, Number(ctrl.release_duration_sec || 45)) + 2) {
        await pool.query("UPDATE ufx_gold_chart_control SET releasing = FALSE, updated_at = NOW() WHERE id = $1", [ctrl.id]);
      }
    }

    const syncedCandles = candles.map((c, idx) =>
      idx === candles.length - 1
        ? {
            ...c,
            c: calc.price,
            h: Number(Math.max(c.h, calc.price).toFixed(2)),
            l: Number(Math.min(c.l, calc.price).toFixed(2)),
          }
        : c
    );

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
      candles: syncedCandles,
      control: {
        active: Boolean((ctrl?.active || ctrl?.releasing) && calc.phase !== "live"),
        targetPrice: Number(ctrl?.target_price || 0),
        startPrice: Number(ctrl?.start_price || ticker.price),
        durationSec: Number(ctrl?.duration_sec || 30),
        returnMode: String(ctrl?.return_mode || "return_smooth"),
        phase: calc.phase,
        progressPct: calc.progressPct,
        remainingSec: calc.remainingSec,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to load Gold feed" }, { status: 500 });
  }
}
