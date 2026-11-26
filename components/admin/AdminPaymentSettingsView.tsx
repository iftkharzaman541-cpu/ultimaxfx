"use client";

import React, { useEffect, useState } from "react";

interface PaymentSettings {
  min_deposit: number;
  min_withdrawal: number;
  deposits_enabled: boolean;
  withdrawals_enabled: boolean;
  updated_at?: string | null;
}

export default function AdminPaymentSettingsView() {
  const [minDeposit, setMinDeposit] = useState("20");
  const [minWithdrawal, setMinWithdrawal] = useState("20");
  const [depositsEnabled, setDepositsEnabled] = useState(true);
  const [withdrawalsEnabled, setWithdrawalsEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [togglingKey, setTogglingKey] = useState<"deposits_enabled" | "withdrawals_enabled" | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const applySettings = (s: PaymentSettings) => {
    setMinDeposit(String(s.min_deposit ?? 20));
    setMinWithdrawal(String(s.min_withdrawal ?? 20));
    setDepositsEnabled(s.deposits_enabled !== false);
    setWithdrawalsEnabled(s.withdrawals_enabled !== false);
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/admin/payment-settings", { cache: "no-store" });
        const data = await res.json();
        if (res.ok && data?.settings) applySettings(data.settings);
      } catch {
        setNotice({ type: "err", text: "Could not load payment settings." });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleOneClickToggle = async (field: "deposits_enabled" | "withdrawals_enabled") => {
    const nextVal = field === "deposits_enabled" ? !depositsEnabled : !withdrawalsEnabled;
    setTogglingKey(field);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/payment-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [field]: nextVal }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setNotice({ type: "err", text: data?.error || "Failed to toggle setting." });
      } else {
        applySettings(data.settings);
        setNotice({
          type: "ok",
          text:
            field === "deposits_enabled"
              ? `User Deposits ${nextVal ? "ENABLED (ON)" : "DISABLED (OFF)"}.`
              : `User Withdrawals ${nextVal ? "ENABLED (ON)" : "DISABLED (OFF)"}.`,
        });
      }
    } catch {
      setNotice({ type: "err", text: "Network error while toggling setting." });
    } finally {
      setTogglingKey(null);
    }
  };

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    const dep = Number(minDeposit);
    const wd = Number(minWithdrawal);
    if (!Number.isFinite(dep) || dep < 1 || !Number.isFinite(wd) || wd < 1) {
      return setNotice({ type: "err", text: "Minimum deposit and withdrawal must be at least $1." });
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/payment-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          min_deposit: dep,
          min_withdrawal: wd,
          deposits_enabled: depositsEnabled,
          withdrawals_enabled: withdrawalsEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setNotice({ type: "err", text: data?.error || "Failed to save limits." });
      } else {
        applySettings(data.settings);
        setNotice({ type: "ok", text: "Minimum Deposit & Minimum Withdrawal limits updated!" });
      }
    } catch {
      setNotice({ type: "err", text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold text-white">Deposit / Withdraw Settings</h1>
          <p className="text-xs md:text-sm text-slate-400 mt-1">
            Set minimum limits and control user deposit &amp; withdrawal access with a single click.
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl text-xs md:text-sm font-medium border ${
            notice.type === "ok"
              ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/35 text-rose-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* 1-Click ON / OFF Buttons */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#0D1322] border border-white/10 p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-bold text-white">User Deposits</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                  depositsEnabled
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
                    : "bg-rose-500/15 text-rose-300 border border-rose-500/35"
                }`}
              >
                {depositsEnabled ? "ON" : "OFF"}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {depositsEnabled
                ? "Users can submit new USDT deposit requests."
                : "Deposits are currently turned OFF for all users."}
            </p>
          </div>
          <button
            type="button"
            disabled={loading || togglingKey === "deposits_enabled"}
            onClick={() => handleOneClickToggle("deposits_enabled")}
            className={`px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all shrink-0 ${
              depositsEnabled
                ? "bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40"
                : "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40"
            }`}
          >
            {togglingKey === "deposits_enabled"
              ? "Updating..."
              : depositsEnabled
              ? "Turn OFF"
              : "Turn ON"}
          </button>
        </div>

        <div className="rounded-2xl bg-[#0D1322] border border-white/10 p-5 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="text-sm font-bold text-white">User Withdrawals</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                  withdrawalsEnabled
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
                    : "bg-rose-500/15 text-rose-300 border border-rose-500/35"
                }`}
              >
                {withdrawalsEnabled ? "ON" : "OFF"}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {withdrawalsEnabled
                ? "Users can submit new withdrawal requests."
                : "Withdrawals are currently turned OFF for all users."}
            </p>
          </div>
          <button
            type="button"
            disabled={loading || togglingKey === "withdrawals_enabled"}
            onClick={() => handleOneClickToggle("withdrawals_enabled")}
            className={`px-5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer transition-all shrink-0 ${
              withdrawalsEnabled
                ? "bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40"
                : "bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/40"
            }`}
          >
            {togglingKey === "withdrawals_enabled"
              ? "Updating..."
              : withdrawalsEnabled
              ? "Turn OFF"
              : "Turn ON"}
          </button>
        </div>
      </div>

      {/* Minimum Deposit & Minimum Withdrawal Form */}
      <form
        onSubmit={handleSaveLimits}
        className="rounded-2xl bg-[#0D1322] border border-white/10 p-5 md:p-6 space-y-5"
      >
        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">
            Minimum Limits (USDT)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Configure the minimum deposit and minimum withdrawal amount enforced on user requests.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              Minimum Deposit ($)
            </label>
            <input
              type="number"
              step="any"
              min="1"
              value={minDeposit}
              onChange={(e) => setMinDeposit(e.target.value)}
              disabled={loading}
              className="w-full px-4 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-sm font-mono text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-200 mb-1.5">
              Minimum Withdrawal ($)
            </label>
            <input
              type="number"
              step="any"
              min="1"
              value={minWithdrawal}
              onChange={(e) => setMinWithdrawal(e.target.value)}
              disabled={loading}
              className="w-full px-4 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-sm font-mono text-white"
            />
          </div>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={loading || saving}
            style={{ backgroundColor: "#F5A623", color: "#090D16" }}
            className="px-6 py-2.5 rounded-xl text-xs md:text-sm font-extrabold hover:brightness-110 disabled:opacity-50 cursor-pointer transition-all"
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
