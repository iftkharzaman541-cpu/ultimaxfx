import { NextResponse } from "next/server";

type MarketRow = {
  pair: string;
  name: string;
  price: string;
  change: string;
  up: boolean;
  source?: string;
};

const BASE_DATA: Record<string, MarketRow[]> = {
  Forex: [
    { pair: "EURUSD", name: "Euro / U.S. Dollar", price: "1.08903", change: "-0.67%", up: false, source: "fallback" },
    { pair: "GBPUSD", name: "British Pound / U.S. Dollar", price: "1.30241", change: "-0.44%", up: false, source: "fallback" },
    { pair: "USDJPY", name: "U.S. Dollar / Japanese Yen", price: "159.108", change: "+0.36%", up: true, source: "fallback" },
    { pair: "XAUUSD", name: "Gold Spot / U.S. Dollar", price: "3,651.82", change: "+3.21%", up: true, source: "fallback" },
  ],
  Indices: [
    { pair: "US500", name: "S&P 500 Index", price: "7,234.10", change: "+1.18%", up: true, source: "fallback" },
    { pair: "NAS100", name: "US Tech 100", price: "24,890.50", change: "+1.64%", up: true, source: "fallback" },
    { pair: "GER40", name: "DAX Performance", price: "21,412.80", change: "-0.22%", up: false, source: "fallback" },
  ],
  Stocks: [
    { pair: "NVDA", name: "NVIDIA Corporation", price: "184.60", change: "+2.85%", up: true, source: "fallback" },
    { pair: "AAPL", name: "Apple Inc.", price: "248.15", change: "+0.74%", up: true, source: "fallback" },
    { pair: "TSLA", name: "Tesla Inc.", price: "342.90", change: "-1.12%", up: false, source: "fallback" },
  ],
  Crypto: [
    { pair: "BTCUSDT", name: "Bitcoin / Tether", price: "61,428.76", change: "+1.00%", up: true, source: "fallback" },
    { pair: "ETHUSDT", name: "Ethereum / Tether", price: "3,412.50", change: "+1.45%", up: true, source: "fallback" },
    { pair: "SOLUSDT", name: "Solana / Tether", price: "178.40", change: "-0.55%", up: false, source: "fallback" },
  ],
};

function fmtPrice(val: number, decimals = 2): string {
  return val.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtChange(pct: number): { change: string; up: boolean } {
  const up = pct >= 0;
  return {
    change: `${up ? "+" : ""}${pct.toFixed(2)}%`,
    up,
  };
}

export async function GET() {
  const out: Record<string, MarketRow[]> = JSON.parse(JSON.stringify(BASE_DATA));

  // 1) TradingView Scanner
  try {
    const tvRes = await fetch("https://scanner.tradingview.com/global/scan", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0",
        "Origin": "https://www.tradingview.com",
        "Referer": "https://www.tradingview.com/",
      },
      cache: "no-store",
      body: JSON.stringify({
        symbols: {
          tickers: [
            "FX:EURUSD",
            "FX:GBPUSD",
            "FX:USDJPY",
            "OANDA:XAUUSD",
            "TVC:SPX",
            "TVC:NDX",
            "XETR:DAX",
            "NASDAQ:NVDA",
            "NASDAQ:AAPL",
            "NASDAQ:TSLA",
            "BINANCE:BTCUSDT",
            "BINANCE:ETHUSDT",
            "BINANCE:SOLUSDT",
          ],
          query: { types: [] },
        },
        columns: ["close", "change"],
      }),
    });

    if (tvRes.ok) {
      const tvJson = await tvRes.json();
      const map = new Map<string, { close: number; change: number }>();
      for (const row of tvJson?.data || []) {
        const sym = String(row?.s || "");
        const close = Number(row?.d?.[0] || 0);
        const change = Number(row?.d?.[1] || 0);
        if (sym && close > 0) map.set(sym, { close, change });
      }

      const apply = (cat: string, pair: string, ticker: string, decimals: number) => {
        const hit = map.get(ticker);
        if (!hit) return;
        const idx = out[cat]?.findIndex((x) => x.pair === pair);
        if (idx >= 0) {
          const ch = fmtChange(hit.change);
          out[cat][idx] = {
            ...out[cat][idx],
            price: fmtPrice(hit.close, decimals),
            change: ch.change,
            up: ch.up,
            source: "tradingview",
          };
        }
      };

      apply("Forex", "EURUSD", "FX:EURUSD", 5);
      apply("Forex", "GBPUSD", "FX:GBPUSD", 5);
      apply("Forex", "USDJPY", "FX:USDJPY", 3);
      apply("Forex", "XAUUSD", "OANDA:XAUUSD", 2);
      apply("Indices", "US500", "TVC:SPX", 2);
      apply("Indices", "NAS100", "TVC:NDX", 2);
      apply("Indices", "GER40", "XETR:DAX", 2);
      apply("Stocks", "NVDA", "NASDAQ:NVDA", 2);
      apply("Stocks", "AAPL", "NASDAQ:AAPL", 2);
      apply("Stocks", "TSLA", "NASDAQ:TSLA", 2);
      apply("Crypto", "BTCUSDT", "BINANCE:BTCUSDT", 2);
      apply("Crypto", "ETHUSDT", "BINANCE:ETHUSDT", 2);
      apply("Crypto", "SOLUSDT", "BINANCE:SOLUSDT", 2);
    }
  } catch {}

  // 2) Live Crypto fallback via Binance 24hr ticker if needed
  try {
    const bRes = await fetch("https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22,%22SOLUSDT%22%5D", {
      cache: "no-store",
    });
    if (bRes.ok) {
      const bArr = await bRes.json();
      for (const item of Array.isArray(bArr) ? bArr : []) {
        const sym = String(item?.symbol || "");
        const lastP = Number(item?.lastPrice || 0);
        const pct = Number(item?.priceChangePercent || 0);
        const idx = out.Crypto.findIndex((x) => x.pair === sym);
        if (idx >= 0 && lastP > 0 && out.Crypto[idx].source === "fallback") {
          const ch = fmtChange(pct);
          out.Crypto[idx] = {
            ...out.Crypto[idx],
            price: fmtPrice(lastP, 2),
            change: ch.change,
            up: ch.up,
            source: "binance",
          };
        }
      }
    }
  } catch {}

  // 3) Live Forex spot via open.er-api.com if Forex rows still fallback
  try {
    const fxRes = await fetch("https://open.er-api.com/v6/latest/USD", { cache: "no-store" });
    if (fxRes.ok) {
      const fxJson = await fxRes.json();
      const rates = fxJson?.rates || {};
      const eurUsd = rates.EUR ? 1 / Number(rates.EUR) : 0;
      const gbpUsd = rates.GBP ? 1 / Number(rates.GBP) : 0;
      const usdJpy = Number(rates.JPY || 0);

      if (eurUsd > 0 && out.Forex[0]?.source === "fallback") {
        out.Forex[0] = { ...out.Forex[0], price: fmtPrice(eurUsd, 5), source: "er-api" };
      }
      if (gbpUsd > 0 && out.Forex[1]?.source === "fallback") {
        out.Forex[1] = { ...out.Forex[1], price: fmtPrice(gbpUsd, 5), source: "er-api" };
      }
      if (usdJpy > 0 && out.Forex[2]?.source === "fallback") {
        out.Forex[2] = { ...out.Forex[2], price: fmtPrice(usdJpy, 3), source: "er-api" };
      }
    }
  } catch {}

  return NextResponse.json({ ok: true, markets: out, ts: Date.now() });
}
