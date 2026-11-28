"use client";

import React, { useEffect, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";

interface GatewayForm {
  deposit_enabled: boolean;
  withdrawal_enabled: boolean;
  min_deposit: string;
  min_withdrawal: string;
  deposit_off_message: string;
  withdrawal_off_message: string;
  manual_address_bep20: string;
  manual_address_trc20: string;
}

export default function AdminGatewaySettingsPage() {
  const [form, setForm] = useState<GatewayForm>({
    deposit_enabled: true,
    withdrawal_enabled: true,
    min_deposit: "20",
    min_withdrawal: "20",
    deposit_off_message: "Temporarily deposit off",
    withdrawal_off_message: "Temporarily withdrawal off",
    manual_address_bep20: "0x8A9F4c7129E0B3e5C4a9F881D740E392C7B5A120",
    manual_address_trc20: "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE",
  });
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const syncFromSettings = (s: any) => {
    if (!s) return;
    setForm({
      deposit_enabled: Boolean(s.deposit_enabled),
      withdrawal_enabled: Boolean(s.withdrawal_enabled),
      min_deposit: String(Number(s.min_deposit ?? 20)),
      min_withdrawal: String(Number(s.min_withdrawal ?? 20)),
      deposit_off_message: String(s.deposit_off_message || "Temporarily deposit off"),
      withdrawal_off_message: String(s.withdrawal_off_message || "Temporarily withdrawal off"),
      manual_address_bep20: String(s.manual_address_bep20 || "0x8A9F4c7129E0B3e5C4a9F881D740E392C7B5A120"),
      manual_address_trc20: String(s.manual_address_trc20 || "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE"),
    });
  };

  useEffect(() => {
    let active = true;
    fetch("/api/admin/gateway", { cache: "no-store", credentials: "include" })
      .then((r) => r.json())
      .then((j) => {
        if (!active || !j?.settings) return;
        syncFromSettings(j.settings);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const saveAddressesOnly = async (notify: (t: "ok" | "err", m: string) => void) => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/gateway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        credentials: "include",
        body: JSON.stringify({
          deposit_enabled: form.deposit_enabled,
          withdrawal_enabled: form.withdrawal_enabled,
          min_deposit: Number(form.min_deposit) || 20,
          min_withdrawal: Number(form.min_withdrawal) || 20,
          deposit_off_message: form.deposit_off_message,
          withdrawal_off_message: form.withdrawal_off_message,
          manual_address_bep20: form.manual_address_bep20.trim(),
          manual_address_trc20: form.manual_address_trc20.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify("err", json?.error || "Failed to save payment addresses.");
        return;
      }
      if (json?.settings) {
        syncFromSettings(json.settings);
      }
      notify("ok", "Manual payment addresses saved & live on user deposit.");
    } catch {
      notify("err", "Network error while saving payment addresses.");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent, notify: (t: "ok" | "err", m: string) => void) => {
    e.preventDefault();
    const minDepNum = Number(form.min_deposit);
    const minWdNum = Number(form.min_withdrawal);
    if (!Number.isFinite(minDepNum) || minDepNum < 0) {
      notify("err", "Enter a valid minimum deposit amount.");
      return;
    }
    if (!Number.isFinite(minWdNum) || minWdNum < 0) {
      notify("err", "Enter a valid minimum withdrawal amount.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/admin/gateway", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        credentials: "include",
        body: JSON.stringify({
          deposit_enabled: form.deposit_enabled,
          withdrawal_enabled: form.withdrawal_enabled,
          min_deposit: minDepNum,
          min_withdrawal: minWdNum,
          deposit_off_message: form.deposit_off_message,
          withdrawal_off_message: form.withdrawal_off_message,
          manual_address_bep20: form.manual_address_bep20.trim(),
          manual_address_trc20: form.manual_address_trc20.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify("err", json?.error || "Failed to save gateway settings.");
        return;
      }
      if (json?.settings) {
        syncFromSettings(json.settings);
      }
      notify("ok", json?.message || "Gateway settings updated.");
    } catch {
      notify("err", "Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminShell activeId={"gateway" as any}>
      {({ notify }) => (
        <form onSubmit={(e) => void handleSave(e, notify)} className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-white">Deposit & Withdrawal Controls</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Set minimum deposit/withdrawal limits and toggle user deposit or withdrawal ON/OFF immediately.
              </p>
            </div>
            <button
              type="submit"
              disabled={saving || !loaded}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#D9820B] text-[#07090F] font-extrabold text-xs hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : "Save Gateway Settings"}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/25 p-5 space-y-4">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
                <div>
                  <h3 className="text-base font-extrabold text-white">Deposit Control</h3>
                  <p className="text-xs text-slate-400">
                    Status:{" "}
                    <span className={form.deposit_enabled ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>
                      {form.deposit_enabled ? "ON (Active)" : "OFF (Temporarily deposit off)"}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, deposit_enabled: !p.deposit_enabled }))}
                  className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors cursor-pointer ${
                    form.deposit_enabled ? "bg-emerald-500" : "bg-rose-600"
                  }`}
                  aria-label="Toggle Deposit ON/OFF"
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      form.deposit_enabled ? "translate-x-8" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Minimum Deposit Amount (USD)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={form.min_deposit}
                  onChange={(e) => setForm((p) => ({ ...p, min_deposit: e.target.value }))}
                  className="w-full rounded-xl bg-[#07090F] border border-white/15 px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-[#F5A623]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Message Shown to User When Deposit is OFF
                </label>
                <input
                  type="text"
                  required
                  value={form.deposit_off_message}
                  onChange={(e) => setForm((p) => ({ ...p, deposit_off_message: e.target.value }))}
                  className="w-full rounded-xl bg-[#07090F] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#F5A623]"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/25 p-5 space-y-4">
              <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
                <div>
                  <h3 className="text-base font-extrabold text-white">Withdrawal Control</h3>
                  <p className="text-xs text-slate-400">
                    Status:{" "}
                    <span className={form.withdrawal_enabled ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>
                      {form.withdrawal_enabled ? "ON (Active)" : "OFF (Temporarily withdrawal off)"}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, withdrawal_enabled: !p.withdrawal_enabled }))}
                  className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors cursor-pointer ${
                    form.withdrawal_enabled ? "bg-emerald-500" : "bg-rose-600"
                  }`}
                  aria-label="Toggle Withdrawal ON/OFF"
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      form.withdrawal_enabled ? "translate-x-8" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Minimum Withdrawal Amount (USD)
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={form.min_withdrawal}
                  onChange={(e) => setForm((p) => ({ ...p, min_withdrawal: e.target.value }))}
                  className="w-full rounded-xl bg-[#07090F] border border-white/15 px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-[#F5A623]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  Message Shown to User When Withdrawal is OFF
                </label>
                <input
                  type="text"
                  required
                  value={form.withdrawal_off_message}
                  onChange={(e) => setForm((p) => ({ ...p, withdrawal_off_message: e.target.value }))}
                  className="w-full rounded-xl bg-[#07090F] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#F5A623]"
                />
              </div>
            </div>
          </div>

          {/* Manual Payment Method Addresses */}
          <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/25 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <h3 className="text-base font-extrabold text-white">Manual Payment Method Addresses</h3>
                <p className="text-xs text-slate-400">
                  Update the USDT deposit wallet addresses shown to users on the manual deposit screen.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-bold text-emerald-300">
                  Live on User Deposit
                </span>
                <button
                  type="button"
                  disabled={saving || !loaded}
                  onClick={() => void saveAddressesOnly(notify)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#D9820B] text-[#07090F] font-extrabold text-xs hover:opacity-95 disabled:opacity-50 cursor-pointer transition-all"
                >
                  {saving ? "Saving..." : "Save Addresses"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  USDT (BEP20 - BNB Smart Chain) Address
                </label>
                <input
                  type="text"
                  required
                  value={form.manual_address_bep20}
                  onChange={(e) => setForm((p) => ({ ...p, manual_address_bep20: e.target.value }))}
                  placeholder="0x..."
                  className="w-full rounded-xl bg-[#07090F] border border-white/15 px-3.5 py-2.5 text-xs md:text-sm font-mono text-[#F5A623] focus:outline-none focus:border-[#F5A623]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">
                  USDT (TRC20 - Tron Network) Address
                </label>
                <input
                  type="text"
                  required
                  value={form.manual_address_trc20}
                  onChange={(e) => setForm((p) => ({ ...p, manual_address_trc20: e.target.value }))}
                  placeholder="T..."
                  className="w-full rounded-xl bg-[#07090F] border border-white/15 px-3.5 py-2.5 text-xs md:text-sm font-mono text-[#F5A623] focus:outline-none focus:border-[#F5A623]"
                />
              </div>
            </div>

            <div className="rounded-xl bg-[#07090F] border border-white/10 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2 text-[11px]">
              <div className="space-y-1 min-w-0">
                <p className="text-slate-400">
                  Active BEP20: <span className="font-mono text-emerald-300 break-all">{form.manual_address_bep20}</span>
                </p>
                <p className="text-slate-400">
                  Active TRC20: <span className="font-mono text-emerald-300 break-all">{form.manual_address_trc20}</span>
                </p>
              </div>
              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                Synced with User Deposit
              </span>
            </div>
          </div>
        </form>
      )}
    </AdminShell>
  );
}
