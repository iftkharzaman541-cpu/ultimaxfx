"use client";
import React, { useEffect, useState } from "react";
import { AdminPayload } from "./types";
export default function AdminChartControllerView({
  notify,
}: {
  data: AdminPayload;
  refresh: () => Promise<void>;
  notify: (type: "ok" | "err", msg: string) => void;
}) {
  const [ufxSide, setUfxSide] = useState<"BUY" | "SELL">("BUY");
  useEffect(() => {
    fetch("/api/admin/chart-controller", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.control?.signal_side === "SELL" || d?.control?.signal_side === "BUY") {
          setUfxSide(d.control.signal_side);
        }
      })
      .catch(() => {});
  }, []);
  const [liveSpot, setLiveSpot] = useState(2748.5);
  const [chartPrice, setChartPrice] = useState(2748.5);
  const [targetPrice, setTargetPrice] = useState("2765.00");
  const [durationSec, setDurationSec] = useState("30");
  const [returnMode, setReturnMode] = useState<"return_smooth" | "hold">("return_smooth");
  const [ctrlState, setCtrlState] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const poll = async () => {
    try {
      const r = await fetch("/api/market/gold", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setLiveSpot(Number(j.liveSpotPrice || j.price || 2748.5));
      setChartPrice(Number(j.price || 2748.5));
      setCtrlState(j.control || null);
    } catch {}
  };
  useEffect(() => {
    poll();
    const id = setInterval(poll, 1000);
    return () => clearInterval(id);
  }, []);
  const startMove = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/chart-controller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          targetPrice: Number(targetPrice),
          startPrice: chartPrice,
          durationSec: Number(durationSec),
                        returnMode,
            signalSide: ufxSide,
          }),
        });
      const j = await r.json();
      if (!r.ok) notify("err", j.error || "Failed");
      else {
        notify("ok", j.message || "Started");
        await poll();
      }
    } finally {
      setBusy(false);
    }
  };
  const stopMove = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/chart-controller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop", currentPrice: chartPrice, releaseSec: 45 , signalSide: ufxSide}),
      });
      const j = await r.json();
      if (!r.ok) notify("err", j.error || "Failed");
      else {
        notify("ok", j.message || "Stopped");
        await poll();
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/25 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img src="/images/gold-spot.svg" alt="Gold Spot" className="w-11 h-11 rounded-xl border border-[#F5A623]/40" />
          <div>
            <h2 className="text-base font-extrabold text-white">Chart Controller — Gold Spot / U.S. Dollar (XAU/USD)</h2>
            <p className="text-xs text-slate-400">Smooth real-market candle movement to target in exact seconds &amp; smooth return with zero fake spikes.</p>
          </div>
        </div>
        <div className="flex items-center gap-6 font-mono text-xs">
          <div>
            <p className="text-[10px] uppercase text-slate-400">Live Market Spot</p>
            <p className="text-sm font-extrabold text-slate-200">${liveSpot.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-slate-400">Signals Chart Price</p>
            <p className="text-lg font-extrabold text-[#F5A623]">${chartPrice.toFixed(2)}</p>
          </div>
        </div>
      </div>
      <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Target Price (XAU/USD)</label>
            <input
              type="number"
              step="0.01"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              placeholder="2765.00"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 focus:border-[#F5A623] outline-none font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Time to Hit Target (Seconds)</label>
            <input
              type="number"
              min="2"
              max="3600"
              value={durationSec}
              onChange={(e) => setDurationSec(e.target.value)}
              placeholder="30"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 focus:border-[#F5A623] outline-none font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">After Target Reached</label>
            <select
              value={returnMode}
              onChange={(e) => setReturnMode(e.target.value as "return_smooth" | "hold")}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 focus:border-[#F5A623] outline-none text-white"
            >
              <option value="return_smooth">Smooth Return to Live Market (Same Seconds)</option>
              <option value="hold">Hold Smoothly at Target</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
          <div className="text-xs font-mono text-slate-300">
            {ctrlState?.active ? (
              <span>
                Status: <strong className="text-[#F5A623] uppercase">{ctrlState.phase}</strong> • Target: <strong className="text-emerald-400">${Number(ctrlState.targetPrice || 0).toFixed(2)}</strong> • Progress: <strong>{ctrlState.progressPct}%</strong> • ETA: <strong>{ctrlState.remainingSec}s</strong>
              </span>
            ) : (
              <span className="text-slate-400">Idle — Chart is synced 1:1 with live Gold Spot market.</span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={stopMove}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/15 text-xs font-bold text-slate-200 hover:text-rose-300 cursor-pointer"
            >
              Stop &amp; Sync Live
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={startMove}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#D9820B] text-[#07090F] font-extrabold text-xs cursor-pointer"
            >
              {busy ? "Starting..." : "Start Smooth Target Move"}
          </button>
      <div id="ufx_target_signal_side" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#090D16] border border-white/10 px-4 py-3 mb-3">
        <span className="text-xs font-semibold text-slate-300">
          Signal Trade Direction (Pushes to eligible users & triggers notification on Start):
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUfxSide("BUY")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${ufxSide === "BUY" ? "bg-emerald-500 text-[#07090F]" : "bg-[#121827] text-slate-300 border border-white/10"}`}
          >
            BUY
          </button>
          <button
            type="button"
            onClick={() => setUfxSide("SELL")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${ufxSide === "SELL" ? "bg-rose-500 text-white" : "bg-[#121827] text-slate-300 border border-white/10"}`}
          >
            SELL
          </button>
        </div>
      </div>
          </div>
        </div>
      </div>
    </div>
  );
}