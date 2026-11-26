"use client";

import React from "react";

export interface ClosedTradeHistoryItem {
  id: number | string;
  symbol?: string;
  side?: "BUY" | "SELL" | string;
  pnl: number;
  trading_pool_after: number;
  available_balance_after?: number;
  closed_at?: string;
}

export function TradeHistoryWithPool({ items }: { items: ClosedTradeHistoryItem[] }) {
  if (!items || items.length === 0) {
    return (
      <div className="rounded-xl bg-[#121827]/70 border border-white/[0.06] px-4 py-3 text-xs text-slate-400">
        No closed trades yet.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {items.map((t) => {
        const pnlNum = Number(t.pnl || 0);
        const isProfit = pnlNum >= 0;
        const poolAfter = Number(t.trading_pool_after || 0);
        const availAfter = Number(t.available_balance_after || 0);

        return (
          <div
            key={t.id}
            className="rounded-xl bg-[#121827] border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
          >
            <div className="flex items-center gap-2">
              <span className="font-bold text-white">{t.symbol || "XAUUSD"}</span>
              {t.side && (
                <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] text-slate-300">
                  {t.side}
                </span>
              )}
              <span className={`font-bold ${isProfit ? "text-emerald-400" : "text-rose-400"}`}>
                {isProfit ? `+$${pnlNum.toFixed(2)}` : `-$${Math.abs(pnlNum).toFixed(2)}`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#0B101B] border border-[#F5A623]/30 text-[#F5A623] font-bold">
                Trading Pool: ${poolAfter.toFixed(2)}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-[#0B101B] border border-emerald-500/25 text-emerald-300 font-semibold">
                Available: ${availAfter.toFixed(2)}
              </span>
              {t.closed_at && <span className="text-[11px] text-slate-400">{t.closed_at}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
