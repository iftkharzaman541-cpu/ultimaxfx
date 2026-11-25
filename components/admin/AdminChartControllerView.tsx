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
  const [liveSpot, setLiveSpot] = useState(3612.43);
  const [chartPrice, setChartPrice] = useState(3612.43);
  const [targetPrice, setTargetPrice] = useState("");
  const [durationSec, setDurationSec] = useState("30");
  const [stepPerSec, setStepPerSec] = useState("0.60");
  const [returnMode, setReturnMode] = useState<"return_smooth" | "hold">("hold");
  const [sigPrice, setSigPrice] = useState("");
  const [sigTp, setSigTp] = useState("");
  const [sigSl, setSigSl] = useState("");
  const [sigBusy, setSigBusy] = useState(false);
  const [ctrlState, setCtrlState] = useState<any>(null);
  const [busy, setBusy] = useState(false);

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

  const poll = async () => {
    try {
      const r = await fetch("/api/market/gold", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setLiveSpot(Number(j.liveSpotPrice || j.price || 3612.43));
      setChartPrice(Number(j.price || 3612.43));
      setCtrlState(j.control || null);
    } catch {}
  };

  useEffect(() => {
    poll();
    const id = setInterval(poll, 1000);
    return () => clearInterval(id);
  }, []);

  const handleShowBroadcast = async () => {
    setSigBusy(true);
    try {
      const r = await fetch("/api/admin/chart-controller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "broadcast_signal",
          showSignal: true,
          signalSide: ufxSide,
          signalPrice: Number(sigPrice || chartPrice || 0),
          signalTp: Number(sigTp || 0),
          signalSl: Number(sigSl || 0),
        }),
      });
      const j = await r.json();
      if (!r.ok) notify("err", j.error || "Failed to show signal");
      else {
        notify("ok", j.message || "Broadcast shown to users");
        await poll();
      }
    } finally {
      setSigBusy(false);
    }
  };

  const handleSetWaiting = async () => {
    setSigBusy(true);
    try {
      const r = await fetch("/api/admin/chart-controller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "broadcast_signal",
          showSignal: false,
          waitingMode: true,
        }),
      });
      const j = await r.json();
      if (!r.ok) notify("err", j.error || "Failed");
      else {
        notify("ok", j.message || "Users set to Wait");
        await poll();
      }
    } finally {
      setSigBusy(false);
    }
  };

  const triggerDirection = async (dir: "BUY" | "SELL", forceTarget = false) => {
    setBusy(true);
    setUfxSide(dir);
    try {
      const parsedTarget = Number(targetPrice);
      const hasTarget = targetPrice.trim() !== "" && Number.isFinite(parsedTarget) && parsedTarget > 0;
      if (forceTarget && !hasTarget) {
        notify("err", "Enter a Target Price first, then click Hit Target BUY or Hit Target SELL.");
        return;
      }
      const r = await fetch("/api/admin/chart-controller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          direction: dir,
          signalSide: dir,
          requireExplicitTarget: forceTarget,
          targetPrice: hasTarget ? parsedTarget : undefined,
          startPrice: chartPrice,
          durationSec: Number(durationSec) || 30,
          stepPerSec: Number(stepPerSec) || 0.6,
          returnMode,
        }),
      });
      const j = await r.json();
      if (!r.ok) notify("err", j.error || "Failed");
      else {
        notify("ok", j.message || `${dir} movement started`);
        await poll();
      }
    } finally {
      setBusy(false);
    }
  };

  const activateNormalMode = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/chart-controller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "normal_mode",
          currentPrice: chartPrice,
          releaseSec: 25,
          signalSide: ufxSide,
        }),
      });
      const j = await r.json();
      if (!r.ok) notify("err", j.error || "Failed");
      else {
        notify("ok", j.message || "Normal Mode enabled — smoothly returning to real market price");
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
            <p className="text-xs text-slate-400">
              Forex Rule: 0.01 lot = $1/$1 price move • Smooth BUY/SELL flow, optional Target Price, and spike-free Normal Mode return.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-6 font-mono text-xs">
          <div>
            <p className="text-[10px] uppercase text-slate-400">Real Market Spot</p>
            <p className="text-sm font-extrabold text-slate-200">${liveSpot.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-slate-400">Controlled Chart Price</p>
            <p className="text-lg font-extrabold text-[#F5A623]">${chartPrice.toFixed(2)}</p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Target Price (Optional XAU/USD)</label>
            <input
              type="number"
              step="0.01"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
              placeholder={`e.g. ${(chartPrice + (ufxSide === "BUY" ? 10 : -10)).toFixed(2)}`}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 focus:border-[#F5A623] outline-none font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Move Duration (Seconds)</label>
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
            <label className="block text-slate-300 font-semibold mb-1.5">Smooth Pace ($/sec)</label>
            <input
              type="number"
              step="0.05"
              min="0.05"
              max="25"
              value={stepPerSec}
              onChange={(e) => setStepPerSec(e.target.value)}
              placeholder="0.60"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 focus:border-[#F5A623] outline-none font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">At Target Price</label>
            <select
              value={returnMode}
              onChange={(e) => setReturnMode(e.target.value as "return_smooth" | "hold")}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 focus:border-[#F5A623] outline-none text-white"
            >
              <option value="hold">Hold at Target Until Normal Mode</option>
              <option value="return_smooth">Smooth Return to Real Market</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
          <div className="text-xs font-mono text-slate-300">
            {ctrlState?.active ? (
              <span>
                Mode: <strong className="text-[#F5A623] uppercase">{ctrlState.direction || ufxSide} ({ctrlState.phase})</strong>
                {" • "}Target: <strong className="text-emerald-400">${Number(ctrlState.targetPrice || 0).toFixed(2)}</strong>
                {ctrlState.targetHit ? <strong className="text-emerald-300"> [TARGET HIT]</strong> : null}
                {" • "}Progress: <strong>{ctrlState.progressPct}%</strong>
                {" • "}ETA: <strong>{ctrlState.remainingSec}s</strong>
              </span>
            ) : (
              <span className="text-slate-400">Normal Market Sync — Following real Gold Spot price smoothly.</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void triggerDirection("BUY", false)}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#07090F] font-extrabold text-xs transition-colors cursor-pointer"
            >
              {busy && ufxSide === "BUY" ? "Starting BUY..." : "BUY"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void triggerDirection("SELL", false)}
              className="px-3.5 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-extrabold text-xs transition-colors cursor-pointer"
            >
              {busy && ufxSide === "SELL" ? "Starting SELL..." : "SELL"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void triggerDirection("BUY", true)}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-emerald-300 font-extrabold text-xs transition-colors cursor-pointer"
            >
              Hit Target BUY
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void triggerDirection("SELL", true)}
              className="px-3.5 py-2.5 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 border border-rose-400/50 text-rose-300 font-extrabold text-xs transition-colors cursor-pointer"
            >
              Hit Target SELL
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void activateNormalMode()}
              className="px-3.5 py-2.5 rounded-xl bg-[#141C2E] hover:bg-[#1E2942] border border-[#F5A623]/40 text-xs font-extrabold text-[#F5A623] transition-colors cursor-pointer"
            >
              Normal Mode
            </button>
          </div>
        </div>
      </div>
    
      <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white">Live Signal Broadcast (Users Signals View)</h3>
            <p className="text-xs text-slate-400">
              Enter Price, TP, and SL — click Show to display signal to eligible users (Standard: 2 signals, Prime: 3 signals).
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {(["BUY", "SELL"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setUfxSide(s)}
                className={`px-3 py-1 rounded-lg text-xs font-extrabold cursor-pointer ${
                  ufxSide === s
                    ? s === "BUY"
                      ? "bg-emerald-500 text-[#07090F]"
                      : "bg-rose-500 text-white"
                    : "bg-[#121827] text-slate-300 border border-white/10"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Price</label>
            <input
              type="number"
              step="0.01"
              value={sigPrice}
              onChange={(e) => setSigPrice(e.target.value)}
              placeholder={chartPrice.toFixed(2)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 focus:border-[#F5A623] outline-none font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">TP (Take Profit)</label>
            <input
              type="number"
              step="0.01"
              value={sigTp}
              onChange={(e) => setSigTp(e.target.value)}
              placeholder="e.g. 3585.00"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 focus:border-[#F5A623] outline-none font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">SL (Stop Loss)</label>
            <input
              type="number"
              step="0.01"
              value={sigSl}
              onChange={(e) => setSigSl(e.target.value)}
              placeholder="e.g. 3565.00"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 focus:border-[#F5A623] outline-none font-mono text-white"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-white/10">
          <button
            type="button"
            disabled={sigBusy}
            onClick={() => void handleShowBroadcast()}
            className="px-5 py-2 rounded-xl bg-[#F5A623] hover:bg-[#fbbf24] text-[#07090F] font-extrabold text-xs cursor-pointer"
          >
            {sigBusy ? "Showing..." : "Show"}
          </button>
        </div>
      </div>

    </div>
  );
}