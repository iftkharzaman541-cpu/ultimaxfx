"use client";

import React, { useCallback, useEffect, useState } from "react";
import AdminShell from "../../../components/admin/AdminShell";

type TradeRecord = {
  id: number;
  user_id: number;
  client_trade_id?: string;
  symbol: string;
  side: "BUY" | "SELL" | string;
  lot_size: number;
  entry_price: number;
  exit_price: number;
  tp: number | null;
  sl: number | null;
  margin: number;
  leverage: number;
  status: "OPEN" | "CLOSED" | string;
  close_reason?: string;
  pnl: number;
  live_pnl: number;
  ticket_code?: string;
  created_at: string;
  updated_at: string;
  closed_at?: string | null;
  full_name?: string;
  username?: string;
  email?: string;
};

export default function AdminTradesPage() {
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState<"all" | "open" | "closed">("all");
  const [openTrades, setOpenTrades] = useState<TradeRecord[]>([]);
  const [closedTrades, setClosedTrades] = useState<TradeRecord[]>([]);
  const [marketPrice, setMarketPrice] = useState<number>(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [lastSync, setLastSync] = useState<string>("");

  const loadTrades = useCallback(async (qVal: string, statusVal: string) => {
    try {
      const params = new URLSearchParams();
      if (qVal.trim()) params.set("q", qVal.trim());
      if (statusVal) params.set("status", statusVal);
      const res = await fetch(`/api/admin/trades?${params.toString()}`, {
        cache: "no-store",
        credentials: "include",
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json?.ok) {
        setOpenTrades(Array.isArray(json.openTrades) ? json.openTrades : []);
        setClosedTrades(Array.isArray(json.closedTrades) ? json.closedTrades : []);
        setMarketPrice((prev) => (prev > 100 ? prev : Number(json.marketPrice || 0)));
        setLastSync(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      }
    } catch {}
  }, []);

  useEffect(() => {
    let alive = true;
    const syncLiveGold = async () => {
      try {
        const res = await fetch("/api/market/gold?tf=1m", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const px = Number(data?.price ?? data?.liveSpotPrice ?? 0);
        if (alive && Number.isFinite(px) && px > 100) {
          setMarketPrice(px);
        }
      } catch {}
    };
    void syncLiveGold();
    const timer = setInterval(syncLiveGold, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    loadTrades(search, statusTab);
    const id = setInterval(() => {
      loadTrades(search, statusTab);
    }, 1500);
    return () => clearInterval(id);
  }, [loadTrades, search, statusTab]);

  const handleAdminClose = async (trade: TradeRecord, notify: (t: "ok" | "err", m: string) => void) => {
    if (busyId) return;
    setBusyId(trade.id);
    const prevOpen = openTrades;
    const prevClosed = closedTrades;
    const isCloseSell = String(trade.side || "BUY").toUpperCase() === "SELL";
    const exitPx = marketPrice > 0
      ? Number((isCloseSell ? marketPrice + 0.25 : marketPrice - 0.25).toFixed(2))
      : Number(trade.entry_price || 0);
    const diff = String(trade.side || "BUY").toUpperCase() === "SELL"
      ? Number(trade.entry_price || exitPx) - exitPx
      : exitPx - Number(trade.entry_price || exitPx);
    const estPnl = Number((diff * (Math.max(0.01, Number(trade.lot_size || 0.01)) / 0.01)).toFixed(2));

    // Optimistic instant move from Open to Closed
    setOpenTrades((curr) => curr.filter((x) => x.id !== trade.id));
    setClosedTrades((curr) => [
      {
        ...trade,
        status: "CLOSED",
        close_reason: "Admin Closed",
        exit_price: exitPx,
        pnl: estPnl,
        live_pnl: estPnl,
        closed_at: new Date().toISOString(),
      },
      ...curr,
    ]);

    try {
      const res = await fetch("/api/admin/trades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "admin_close",
          tradeId: trade.id,
          exitPrice: marketPrice > 0 ? marketPrice : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setOpenTrades(prevOpen);
        setClosedTrades(prevClosed);
        notify("err", data?.error || "Failed to close trade.");
      } else {
        const pnlNum = Number(data.realizedPnl ?? estPnl);
        notify(
          "ok",
          `Closed #${trade.id} (${trade.symbol} ${trade.side}) at ${Number(data.exitPrice || exitPx).toFixed(2)} | P&L: ${pnlNum >= 0 ? "+" : ""}${pnlNum.toFixed(2)} USD`
        );
        void loadTrades(search, statusTab);
      }
    } catch {
      setOpenTrades(prevOpen);
      setClosedTrades(prevClosed);
      notify("err", "Network error while closing trade.");
    } finally {
      setBusyId(null);
    }
  };

  const renderTradeRow = (t: TradeRecord, isOpen: boolean, notify: (ty: "ok" | "err", m: string) => void) => {
    const sideUpper = String(t.side || "BUY").toUpperCase();
    const isSell = sideUpper === "SELL";
    const lotVal = Math.max(0.01, Number(t.lot_size || 0.01));
    const entryPx = Number(t.entry_price || 0);
    const sideMark = marketPrice > 100
      ? Number((isSell ? marketPrice + 0.25 : marketPrice - 0.25).toFixed(2))
      : 0;
    const computedLivePnl = isOpen && sideMark > 100 && entryPx > 0
      ? Number(((isSell ? entryPx - sideMark : sideMark - entryPx) * (lotVal / 0.01)).toFixed(2))
      : Number(t.live_pnl ?? 0);
    const pnlVal = isOpen ? computedLivePnl : Number(t.pnl ?? 0);
    const pnlPositive = pnlVal >= 0;
    const singleTicketId = String(t.ticket_code || t.client_trade_id || t.id).trim();

    return (
      <tr key={singleTicketId || t.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
        <td className="py-3 px-3 text-xs">
          <div className="font-mono font-bold text-[#F5A623]">{singleTicketId}</div>
          <div className="font-semibold text-white">{t.email || t.username || `User #${t.user_id}`}</div>
          <div className="text-[11px] text-slate-400">
            User #{t.user_id}{t.full_name ? ` · ${t.full_name}` : ""}
          </div>
        </td>
        <td className="py-3 px-3 text-xs">
          <span className="font-semibold text-white">{t.symbol || "XAUUSD"}</span>{" "}
          <span
            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
              isSell ? "bg-rose-500/20 text-rose-300 border border-rose-500/30" : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
            }`}
          >
            {sideUpper}
          </span>
        </td>
        <td className="py-3 px-3 text-xs font-mono text-slate-200">{Number(t.lot_size || 0).toFixed(2)}</td>
        <td className="py-3 px-3 text-xs font-mono text-slate-200">{Number(t.entry_price || 0).toFixed(2)}</td>
        <td className="py-3 px-3 text-xs font-mono text-emerald-300">
          {t.tp !== null && t.tp !== undefined && Number(t.tp) > 0 ? Number(t.tp).toFixed(2) : "—"}
        </td>
        <td className="py-3 px-3 text-xs font-mono text-rose-300">
          {t.sl !== null && t.sl !== undefined && Number(t.sl) > 0 ? Number(t.sl).toFixed(2) : "—"}
        </td>
        <td className="py-3 px-3 text-xs font-mono text-slate-200">
          {isOpen
            ? (sideMark > 0 ? sideMark.toFixed(2) : "—")
            : Number(t.exit_price || 0).toFixed(2)}
        </td>
        <td className={`py-3 px-3 text-xs font-mono font-bold ${pnlPositive ? "text-emerald-400" : "text-rose-400"}`}>
          {pnlPositive ? "+" : ""}{pnlVal.toFixed(2)} USD
        </td>
        <td className="py-3 px-3 text-xs">
          <span
            className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
              isOpen ? "bg-amber-500/20 text-amber-300 border border-amber-500/30" : "bg-slate-700/60 text-slate-300 border border-white/10"
            }`}
          >
            {isOpen ? "OPEN" : "CLOSED"}
          </span>
          {!isOpen && t.close_reason ? (
            <div className="text-[10px] text-slate-400 mt-0.5">{t.close_reason}</div>
          ) : null}
        </td>
        <td className="py-3 px-3 text-[11px] text-slate-400 whitespace-nowrap">
          {isOpen
            ? (t.created_at ? new Date(t.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—")
            : (t.closed_at ? new Date(t.closed_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "—")}
        </td>
        <td className="py-3 px-3 text-xs text-right">
          {isOpen ? (
            <button
              type="button"
              disabled={busyId === t.id}
              onClick={() => handleAdminClose(t, notify)}
              className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {busyId === t.id ? "Closing..." : "Close"}
            </button>
          ) : (
            <span className="text-[11px] text-slate-500">Settled</span>
          )}
        </td>
      </tr>
    );
  };

  return (
    <AdminShell activeId={"trades" as any}>
      {({ notify }) => (
        <div className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-white">Live Trades Management</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Real-time user trades, TP/SL updates, and manual close execution · Live XAU/USD:{" "}
                <span className="text-[#F5A623] font-mono font-semibold">
                  {marketPrice > 0 ? marketPrice.toFixed(2) : "—"}
                </span>
                {lastSync ? ` · Synced ${lastSync}` : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search user, email, ID, symbol..."
                className="px-3 py-2 rounded-xl bg-[#111827] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#F5A623]/60 w-56 sm:w-64"
              />
              {(["all", "open", "closed"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusTab(tab)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize border transition-colors cursor-pointer ${
                    statusTab === tab
                      ? "bg-[#F5A623] text-black border-[#F5A623]"
                      : "bg-[#111827] text-slate-300 border-white/10 hover:bg-white/[0.05]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            let buyCount = 0;
            let buyLots = 0;
            let buyPnl = 0;
            let sellCount = 0;
            let sellLots = 0;
            let sellPnl = 0;

            for (const t of openTrades) {
              const sideUpper = String(t.side || "BUY").toUpperCase();
              const isSell = sideUpper === "SELL";
              const lotVal = Math.max(0.01, Number(t.lot_size || 0.01));
              const entryPx = Number(t.entry_price || 0);
              const sideMark = marketPrice > 100
                ? Number((isSell ? marketPrice + 0.25 : marketPrice - 0.25).toFixed(2))
                : 0;
              const liveVal = sideMark > 100 && entryPx > 0
                ? Number(((isSell ? entryPx - sideMark : sideMark - entryPx) * (lotVal / 0.01)).toFixed(2))
                : Number(t.live_pnl ?? 0);

              if (isSell) {
                sellCount += 1;
                sellLots += lotVal;
                sellPnl += liveVal;
              } else {
                buyCount += 1;
                buyLots += lotVal;
                buyPnl += liveVal;
              }
            }

            const netLots = buyLots - sellLots;
            const totalLivePnl = buyPnl + sellPnl;

            return (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl bg-[#0D121D] border border-emerald-500/25 p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      LIVE BUY VOLUME &amp; P&amp;L
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      {buyCount} {buyCount === 1 ? "Trade" : "Trades"}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-1">
                    <div>
                      <div className="text-[11px] text-slate-400">Total BUY Volume</div>
                      <div className="text-xl font-extrabold font-mono text-white">{buyLots.toFixed(2)} <span className="text-xs font-semibold text-slate-400">Lots</span></div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">BUY Live P&amp;L</div>
                      <div className={`text-xl font-extrabold font-mono ${buyPnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                        {buyPnl >= 0 ? "+" : ""}{buyPnl.toFixed(2)} <span className="text-xs">USD</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#0D121D] border border-rose-500/25 p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
                      LIVE SELL VOLUME &amp; P&amp;L
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                      {sellCount} {sellCount === 1 ? "Trade" : "Trades"}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-1">
                    <div>
                      <div className="text-[11px] text-slate-400">Total SELL Volume</div>
                      <div className="text-xl font-extrabold font-mono text-white">{sellLots.toFixed(2)} <span className="text-xs font-semibold text-slate-400">Lots</span></div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">SELL Live P&amp;L</div>
                      <div className={`text-xl font-extrabold font-mono ${sellPnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                        {sellPnl >= 0 ? "+" : ""}{sellPnl.toFixed(2)} <span className="text-xs">USD</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#0D121D] border border-[#F5A623]/25 p-4 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5A623] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#F5A623]" />
                      NET EXPOSURE &amp; TOTAL LIVE P&amp;L
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/30">
                      {(buyLots + sellLots).toFixed(2)} Total Lots
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-1">
                    <div>
                      <div className="text-[11px] text-slate-400">Net Exposure</div>
                      <div className="text-xl font-extrabold font-mono text-white">
                        {Math.abs(netLots).toFixed(2)}{" "}
                        <span className={`text-xs font-bold ${netLots > 0 ? "text-emerald-400" : netLots < 0 ? "text-rose-400" : "text-slate-400"}`}>
                          {netLots > 0 ? "BUY" : netLots < 0 ? "SELL" : "BALANCED"}
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-400">Combined Live P&amp;L</div>
                      <div className={`text-xl font-extrabold font-mono ${totalLivePnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                        {totalLivePnl >= 0 ? "+" : ""}{totalLivePnl.toFixed(2)} <span className="text-xs">USD</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {(statusTab === "all" || statusTab === "open") && (
            <div className="rounded-2xl bg-[#0D121D] border border-white/10 overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  Open Trades ({openTrades.length})
                </div>
                <span className="text-[11px] text-slate-400">Latest open trade at top</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] uppercase text-slate-400 bg-white/[0.02]">
                      <th className="py-2.5 px-3">User</th>
                      <th className="py-2.5 px-3">Pair / Side</th>
                      <th className="py-2.5 px-3">Lot</th>
                      <th className="py-2.5 px-3">Entry</th>
                      <th className="py-2.5 px-3">TP</th>
                      <th className="py-2.5 px-3">SL</th>
                      <th className="py-2.5 px-3">Current</th>
                      <th className="py-2.5 px-3">Live P&amp;L</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Opened</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openTrades.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-6 px-3 text-center text-xs text-slate-400">
                          No open trades right now.
                        </td>
                      </tr>
                    ) : (
                      openTrades.map((t) => renderTradeRow(t, true, notify))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(statusTab === "all" || statusTab === "closed") && (
            <div className="rounded-2xl bg-[#0D121D] border border-white/10 overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-slate-400" />
                  Closed Trades ({closedTrades.length})
                </div>
                <span className="text-[11px] text-slate-400">Recently closed appear here below</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] uppercase text-slate-400 bg-white/[0.02]">
                      <th className="py-2.5 px-3">User</th>
                      <th className="py-2.5 px-3">Pair / Side</th>
                      <th className="py-2.5 px-3">Lot</th>
                      <th className="py-2.5 px-3">Entry</th>
                      <th className="py-2.5 px-3">TP</th>
                      <th className="py-2.5 px-3">SL</th>
                      <th className="py-2.5 px-3">Exit</th>
                      <th className="py-2.5 px-3">Realized P&amp;L</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Closed</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {closedTrades.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-6 px-3 text-center text-xs text-slate-400">
                          No closed trades matching current filter.
                        </td>
                      </tr>
                    ) : (
                      closedTrades.map((t) => renderTradeRow(t, false, notify))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
