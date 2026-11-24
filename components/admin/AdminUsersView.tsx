"use client";

import React, { useState } from "react";
import { AdminPayload, AdminUser } from "./types";

export default function AdminUsersView({
  data,
  refresh,
  notify,
}: {
  data: AdminPayload;
  refresh: () => Promise<void>;
  notify: (type: "ok" | "err", msg: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [poolVal, setPoolVal] = useState("0");
  const [wdVal, setWdVal] = useState("0");
  const [bonusVal, setBonusVal] = useState("0");

  const q = search.trim().toLowerCase();
  const filtered = data.users.filter(
    (u) =>
      !q ||
      String(u.username || "").toLowerCase().includes(q) ||
      String(u.email || "").toLowerCase().includes(q) ||
      String(u.referral_code || "").toLowerCase().includes(q)
  );

  const openEdit = (u: AdminUser) => {
    setEditing(u);
    setPoolVal(String(u.trading_pool ?? 0));
    setWdVal(String(u.withdrawable_balance ?? 0));
    setBonusVal(String(u.bonuses ?? 0));
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusyId(`save-${editing.id}`);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editing.id,
          tradingPool: Number(poolVal),
          withdrawableBalance: Number(wdVal),
          bonuses: Number(bonusVal),
        }),
      });
      const json = await res.json();
      if (!res.ok) notify("err", json.error || "Update failed");
      else {
        notify("ok", "User balances updated.");
        setEditing(null);
        await refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  const toggleBlock = async (u: AdminUser) => {
    setBusyId(`blk-${u.id}`);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id, isBlocked: !u.is_blocked }),
      });
      const json = await res.json();
      if (!res.ok) notify("err", json.error || "Failed");
      else {
        notify("ok", !u.is_blocked ? "User blocked." : "User unblocked.");
        await refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 p-5 space-y-4 overflow-x-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-white">Users Data</h2>
          <p className="text-xs text-slate-400">Manage user profiles, balances, and account status.</p>
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search username, email, code..."
          className="w-full sm:w-64 px-3.5 py-2 rounded-xl bg-[#07090F] border border-white/15 text-xs text-white"
        />
      </div>

      <table className="w-full text-xs text-left">
        <thead className="text-slate-400 border-b border-white/10">
          <tr>
            <th className="py-3 pr-3">ID</th>
            <th className="py-3 pr-3">User</th>
            <th className="py-3 pr-3">Trading Pool</th>
            <th className="py-3 pr-3">Withdrawable</th>
            <th className="py-3 pr-3">Bonuses</th>
            <th className="py-3 pr-3">Status</th>
            <th className="py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {filtered.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-10 text-center text-slate-500">
                No users found.
              </td>
            </tr>
          ) : (
            filtered.map((u) => (
              <tr key={u.id}>
                <td className="py-3.5 pr-3 font-mono text-slate-400">#{u.id}</td>
                <td className="py-3.5 pr-3">
                  <p className="font-bold text-white">{u.username}</p>
                  <p className="text-[11px] text-slate-400">{u.email}</p>
                </td>
                <td className="py-3.5 pr-3 font-mono font-bold text-white">
                  ${Number(u.trading_pool || 0).toFixed(2)}
                </td>
                <td className="py-3.5 pr-3 font-mono font-bold text-emerald-400">
                  ${Number(u.withdrawable_balance || 0).toFixed(2)}
                </td>
                <td className="py-3.5 pr-3 font-mono text-amber-300">
                  ${Number(u.bonuses || 0).toFixed(2)}
                </td>
                <td className="py-3.5 pr-3">
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                      u.is_blocked
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-emerald-500/15 text-emerald-300"
                    }`}
                  >
                    {u.is_blocked ? "Blocked" : "Active"}
                  </span>
                </td>
                <td className="py-3.5 text-right space-x-2 whitespace-nowrap">
                  <button
                    onClick={() => openEdit(u)}
                    className="px-3 py-1.5 rounded-lg bg-[#F5A623]/15 border border-[#F5A623]/40 text-[#F5A623] font-bold text-[11px]"
                  >
                    Edit
                  </button>
                  <button
                    disabled={busyId === `blk-${u.id}`}
                    onClick={() => toggleBlock(u)}
                    className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/15 text-slate-200 font-semibold text-[11px]"
                  >
                    {u.is_blocked ? "Unblock" : "Block"}
                  </button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/40 max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between">
              <h3 className="text-base font-extrabold text-white">Edit — {editing.username}</h3>
              <button onClick={() => setEditing(null)}>✕</button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Trading Pool ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={poolVal}
                  onChange={(e) => setPoolVal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Withdrawable ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={wdVal}
                  onChange={(e) => setWdVal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Bonuses ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={bonusVal}
                  onChange={(e) => setBonusVal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 font-mono text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl bg-white/5 text-xs">
                Cancel
              </button>
              <button
                disabled={busyId === `save-${editing.id}`}
                onClick={saveEdit}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#D9820B] text-[#07090F] font-extrabold text-xs"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
