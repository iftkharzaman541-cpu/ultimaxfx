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

  const [resetPasswordDrafts, setResetPasswordDrafts] = useState<Record<number, string>>({});
  const [resettingUserId, setResettingUserId] = useState<number | null>(null);
  const handleResetPassword = async (targetUserId: number) => {
    const nextPassword = String(resetPasswordDrafts[targetUserId] || "");
    if (nextPassword.length < 6) {
      notify?.("err", "New password must be at least 6 characters.");
      return;
    }
    setResettingUserId(targetUserId);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: targetUserId,
          action: "reset_password",
          newPassword: nextPassword,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify?.("err", json?.error || "Failed to reset password.");
      } else {
        setResetPasswordDrafts((prev) => ({ ...prev, [targetUserId]: "" }));
        notify?.("ok", json?.message || "Password reset successfully.");
        await refresh?.();
      }
    } catch {
      notify?.("err", "Network error while resetting password.");
    } finally {
      setResettingUserId(null);
    }
  };
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleEarlyUnlock = async (targetUserId: number, lockId?: number) => {
    setBusyId(`unlock-${targetUserId}-${lockId || "all"}`);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: targetUserId,
          action: "unlock_compound",
          lockId,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify("err", json.error || "Failed to unlock compounding balance.");
      } else {
        notify("ok", json.message || "Compounding balance unlocked.");
        await refresh();
      }
    } catch {
      notify("err", "Network error unlocking compounding balance.");
    } finally {
      setBusyId(null);
    }
  };
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [viewing, setViewing] = useState<any | null>(null);
  const [aiModalUser, setAiModalUser] = useState<any | null>(null);
  const [historyUser, setHistoryUser] = useState<any>(null);
  const [adminWalletInput, setAdminWalletInput] = useState("");
  const [adminWalletLabelInput, setAdminWalletLabelInput] = useState("");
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

  const getUserTotalAssets = (u: any) =>
    Math.round((Number(u?.trading_pool ?? 0) + Number(u?.withdrawable_balance ?? 0)) * 100) / 100;

  const openView = (u: any) => {
    setViewing(u);
    setAdminWalletInput(String(u.withdrawal_wallet || ""));
    setAdminWalletLabelInput(String(u.withdrawal_wallet_label || ""));
    // Total Assets available via getUserTotalAssets(u)
  };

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

  const handleAdminWallet = async (walletAction: "set_wallet" | "reset_wallet") => {
    if (!viewing) return;
    setBusyId(`wallet-${viewing.id}`);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: viewing.id,
          walletAction,
          withdrawalWallet: adminWalletInput.trim(),
          withdrawalWalletLabel: adminWalletLabelInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) notify("err", json.error || "Wallet update failed");
      else {
        notify("ok", json.message || "Wallet updated.");
        if (walletAction === "reset_wallet") {
          setAdminWalletInput("");
          setAdminWalletLabelInput("");
          setViewing({ ...viewing, withdrawal_wallet: "", withdrawal_wallet_label: "" });
        } else {
          setViewing({
            ...viewing,
            withdrawal_wallet: adminWalletInput.trim(),
            withdrawal_wallet_label: adminWalletLabelInput.trim() || "BEP20 Wallet",
          });
        }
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

  const formatDateTime = (dt: any) => {
    if (!dt) return "—";
    try {
      return new Date(dt).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });
    } catch {
      return String(dt);
    }
  };

  const getRowTotalAssets = (u: any) => (Number(u?.trading_pool ?? 0) + Number(u?.withdrawable_balance ?? 0)).toFixed(2);
  const activeViewedUser = viewing
    ? data.users.find((u: any) => u.id === viewing.id) || viewing
    : null;

  const viewedLogs = activeViewedUser
    ? [
        ...((data as any).userLogs || [])
          .filter((l: any) => Number(l.user_id) === Number(activeViewedUser.id))
          .map((l: any) => ({
            id: `log-${l.id}`,
            title: l.action_type,
            details: l.details,
            actor: l.actor || "User",
            created_at: l.created_at,
          })),
        ...(data.transactions || [])
          .filter((t: any) => Number(t.user_id) === Number(activeViewedUser.id))
          .map((t: any) => ({
            id: `tx-${t.id}`,
            title: `${t.type} (${t.status})`,
            details: `$${Math.abs(Number(t.amount || 0)).toFixed(2)} — ${t.description || t.tx_hash || ""}`,
            actor: "Transaction",
            created_at: t.created_at,
          })),
      ].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    : [];

  return (
    <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 p-5 space-y-4 overflow-x-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-white">Users Data</h2>
          <p className="text-xs text-slate-400">View full user profile, wallet history with date/time, and manage user wallets.</p>
        </div>
        <input autoComplete="off"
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
            <th className="py-3 pr-3">Total Assets</th>
            <th className="py-3 pr-3">Wallet Status</th>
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
            filtered.map((u: any) => (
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
                <td className="py-3.5 pr-3 font-mono text-xs">
                  {Number(u.locked_balance || 0) > 0 ? (
                    <div className="space-y-0.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-300 font-bold">
                        🔒 ${Number(u.locked_balance || 0).toFixed(2)}
                      </span>
                      <p className="text-[10px] text-amber-200/80">
                        {(u.active_locks || []).map((l: any) => `${l.term_days}d`).join(", ")}
                      </p>
                    </div>
                  ) : (
                    <span className="text-slate-500">None</span>
                  )}
                </td>
                <td className="py-3.5 pr-3 font-mono text-[11px]">
                  {u.withdrawal_wallet ? (
                    <span className="text-emerald-300" title={u.withdrawal_wallet}>
                      🔒 {String(u.withdrawal_wallet).slice(0, 8)}...{String(u.withdrawal_wallet).slice(-6)}
                    </span>
                  ) : (
                    <span className="text-slate-500">Not set</span>
                  )}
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
                  <button type="button" onClick={() => { setHistoryUser(u); void refresh?.(); }} className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-bold text-[11px] cursor-pointer">Trading History</button>
                  <button
                    onClick={() => openView(u)}
                    className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 font-bold text-[11px] cursor-pointer"
                  >
                    View
                  </button>
                    <button
                      type="button"
                      onClick={() => setAiModalUser(u)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition ${u.ultimax_ai_enabled || Number(u.ultimax_ai_locked || 0) > 0 ? "bg-[#F5A623]/20 text-[#F5A623] border-[#F5A623]/50 hover:bg-[#F5A623]/30" : "bg-slate-800/80 text-slate-300 border-white/10 hover:bg-slate-700"}`}
                    >
                      UltimaxAI
                    </button>
                  <button
                    onClick={() => openEdit(u)}
                    className="px-3 py-1.5 rounded-lg bg-[#F5A623]/15 border border-[#F5A623]/40 text-[#F5A623] font-bold text-[11px] cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    disabled={busyId === `blk-${u.id}`}
                    onClick={() => toggleBlock(u)}
                    className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/15 text-slate-200 font-semibold text-[11px] cursor-pointer"
                  >
                    {u.is_blocked ? "Unblock" : "Block"}
                  </button>
                </td>
              <td className="py-3.5 pr-3"><div className="flex items-center gap-2"><input type="password" autoComplete="new-password" name={`admin-reset-${u.id}`} placeholder="New Password" value={resetPasswordDrafts[u.id] ?? ""} onChange={(e) => setResetPasswordDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))} className="px-2.5 py-1.5 rounded-lg bg-[#0B101B] border border-white/15 text-xs text-white w-36" /><button type="button" disabled={resettingUserId === u.id} onClick={() => handleResetPassword(u.id)} className="px-3 py-1.5 rounded-lg bg-[#F5A623] text-black text-xs font-bold cursor-pointer disabled:opacity-50">{resettingUserId === u.id ? "Resetting..." : "Reset Password"}</button></div></td></tr>
            ))
          )}
        </tbody>
      </table>

      
      {historyUser && (() => {
        const liveUser = ((data as any).users || []).find((x: any) => Number(x.id) === Number(historyUser.id)) || historyUser;
        const uid = Number(liveUser.id);
        const uTrades = ((data as any).trades || []).filter((t: any) => Number(t.user_id) === uid);
        const latestTrade = uTrades[0];
        const livePool = latestTrade && latestTrade.trading_pool_after !== undefined
          ? Number(latestTrade.trading_pool_after)
          : Number(liveUser.trading_pool ?? 0);
        const liveAvail = latestTrade && latestTrade.available_balance_after !== undefined
          ? Number(latestTrade.available_balance_after)
          : Number(liveUser.withdrawable_balance ?? 0);
        const curAssets = livePool + liveAvail;
        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setHistoryUser(null)}>
            <div className="rounded-2xl bg-[#0D121E] border border-emerald-400/40 max-w-5xl w-full max-h-[88vh] overflow-y-auto p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Trading History — #{historyUser.id} ({historyUser.username})
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Trading Pool: ${livePool.toFixed(2)} • Available: ${liveAvail.toFixed(2)} • <span className="text-[#F5A623] font-bold">Total Assets: ${curAssets.toFixed(2)}</span>
                  </p>
                </div>
                <button type="button" onClick={() => setHistoryUser(null)} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs">✕</button>
              </div>
              {uTrades.length === 0 ? (
                <p className="text-sm text-slate-400 py-4">No trades found for this user.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-2 pr-3">Ticket</th>
                        <th className="py-2 pr-3">Side</th>
                        <th className="py-2 pr-3">Pair</th>
                        <th className="py-2 pr-3">Lot Size</th>
                        <th className="py-2 pr-3">Entry</th>
                        <th className="py-2 pr-3">Close</th>
                        <th className="py-2 pr-3">Profit / Loss</th>
                        <th className="py-2 pr-3">Balance (Assets)</th>
                        <th className="py-2 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {uTrades.map((tr: any, i: number) => {
                        const pnlVal = Number(tr.pnl ?? 0);
                        const balAfter =
                          Number(tr.trading_pool_after ?? tr.tradingPoolAfter ?? historyUser.trading_pool ?? 0) +
                          Number(tr.available_balance_after ?? tr.availableBalanceAfter ?? historyUser.withdrawable_balance ?? 0);
                        const ticketId = tr.ticket_code || tr.ticket || `UFX-TKT-${String(tr.id ?? i + 1).padStart(6, "0")}`;
                        return (
                          <tr key={tr.id ?? i}>
                            <td className="py-2 pr-3 font-mono font-bold text-[#F5A623]">#{ticketId}</td>
                            <td className="py-2 pr-3 font-bold text-white">{tr.side || "BUY"}</td>
                            <td className="py-2 pr-3 text-slate-300">{tr.symbol || "XAUUSD"}</td>
                            <td className="py-2 pr-3 text-slate-300">{Number(tr.lot_size ?? tr.lotSize ?? 0.01).toFixed(2)}</td>
                            <td className="py-2 pr-3 text-slate-300">${Number(tr.entry_price ?? tr.entryPrice ?? 0).toFixed(2)}</td>
                            <td className="py-2 pr-3 text-slate-300">${Number(tr.exit_price ?? tr.exitPrice ?? 0).toFixed(2)}</td>
                            <td className={`py-2 pr-3 font-bold ${pnlVal >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                              {pnlVal >= 0 ? "+" : ""}${pnlVal.toFixed(2)}
                            </td>
                            <td className="py-2 pr-3 font-bold text-white">${balAfter.toFixed(2)}</td>
                            <td className="py-2 text-right text-slate-400">{formatDateTime(tr.closed_at || tr.created_at)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {activeViewedUser && (() => {
        const userTrades = ((data as any).trades || []).filter(
          (tr: any) => Number(tr.user_id) === Number(activeViewedUser.id)
        );
        return (
          <div className="fixed inset-0 z-40 pointer-events-none flex items-end justify-end p-6">
            <div className="pointer-events-auto rounded-xl bg-[#0B101B] border border-white/15 p-4 max-w-md w-full max-h-60 overflow-y-auto shadow-xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2">
                <span className="text-xs font-bold text-[#F5A623] uppercase">
                  Trading History (#{activeViewedUser.id}) — Total Assets: ${(Number(activeViewedUser.trading_pool ?? 0) + Number(activeViewedUser.withdrawable_balance ?? 0)).toFixed(2)}
                </span>
                <span className="text-[11px] text-slate-400">{userTrades.length} trades</span>
              </div>
              {userTrades.length === 0 ? (
                <p className="text-xs text-slate-400">No closed/open trades recorded for this user.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {userTrades.slice(0, 15).map((tr: any, idx: number) => {
                    const totAfter = Number(tr.trading_pool_after ?? tr.tradingPoolAfter ?? activeViewedUser.trading_pool ?? 0) +
                      Number(tr.available_balance_after ?? tr.availableBalanceAfter ?? activeViewedUser.withdrawable_balance ?? 0);
                    return (
                      <div key={tr.id ?? idx} className="flex items-center justify-between border-b border-white/5 pb-1">
                        <span className="text-slate-200 font-semibold">{tr.symbol || "XAUUSD"} {tr.side || ""}</span>
                        <span className={Number(tr.pnl ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"}>
                          {Number(tr.pnl ?? 0) >= 0 ? "+" : ""}${Number(tr.pnl ?? 0).toFixed(2)}
                        </span>
                        <span className="text-[#F5A623] font-semibold">Assets: ${totAfter.toFixed(2)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {activeViewedUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setViewing(null)}>
          <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/40 max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3.5">
              <div>
                <h3 className="text-base font-extrabold text-white">User Complete Profile &amp; History — #{activeViewedUser.id} ({activeViewedUser.username})</h3>
                <p className="text-xs text-slate-400 mt-0.5">Joined: {formatDateTime(activeViewedUser.created_at)}</p>
              </div>
              <button onClick={() => setViewing(null)} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs">✕</button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl bg-[#07090F] border border-white/10 p-3">
                <p className="text-[10px] uppercase text-slate-400">Full Name / Username</p>
                <p className="font-bold text-white mt-0.5">{activeViewedUser.full_name || "—"} (@{activeViewedUser.username})</p>
              </div>
              <div className="rounded-xl bg-[#07090F] border border-white/10 p-3">
                <p className="text-[10px] uppercase text-slate-400">Email &amp; Phone</p>
                <p className="font-bold text-white mt-0.5 break-all">{activeViewedUser.email}</p>
                <p className="text-[11px] text-slate-400">{activeViewedUser.phone || "No phone"} • {activeViewedUser.country || "—"}</p>
              </div>
              <div className="rounded-xl bg-[#07090F] border border-white/10 p-3">
                <p className="text-[10px] uppercase text-slate-400">Verification &amp; Referral</p>
                <p className="font-bold text-white mt-0.5">KYC: <span className="text-[#F5A623]">{activeViewedUser.kyc_status}</span> • Email: {activeViewedUser.email_verified ? "Verified" : "Unverified"}</p>
                <p className="text-[11px] text-slate-400">Ref Code: {activeViewedUser.referral_code || "—"} • By: {activeViewedUser.referred_by || "Direct"}</p>
              </div>
              <div className="rounded-xl bg-[#07090F] border border-white/10 p-3">
                <p className="text-[10px] uppercase text-slate-400">Trading Pool / Deposited</p>
                <p className="font-mono font-bold text-white mt-0.5">${Number(activeViewedUser.trading_pool || 0).toFixed(2)} / ${Number(activeViewedUser.total_deposited || 0).toFixed(2)}</p>
              </div>
              <div className="rounded-xl bg-[#07090F] border border-white/10 p-3">
                <p className="text-[10px] uppercase text-slate-400">Withdrawable / Withdrawn</p>
                <p className="font-mono font-bold text-emerald-400 mt-0.5">${Number(activeViewedUser.withdrawable_balance || 0).toFixed(2)} / ${Number(activeViewedUser.total_withdrawn || 0).toFixed(2)}</p>
              </div>
              <div className="rounded-xl bg-[#07090F] border border-white/10 p-3">
                <p className="text-[10px] uppercase text-slate-400">Total Earnings / Bonuses</p>
                <p className="font-mono font-bold text-[#F5A623] mt-0.5">${Number(activeViewedUser.total_earnings || 0).toFixed(2)} / ${Number(activeViewedUser.bonuses || 0).toFixed(2)}</p>
              </div>
              <div className="rounded-xl bg-[#07090F] border border-amber-400/25 p-3">
                <p className="text-[10px] uppercase text-slate-400">Locked Compounding Balance</p>
                <p className="font-mono font-bold text-amber-300 mt-0.5">
                  ${Number(activeViewedUser.locked_balance || 0).toFixed(2)}{" "}
                  <span className="text-[11px] font-normal text-slate-400">
                    ({(activeViewedUser.active_locks || []).length} active lock{(activeViewedUser.active_locks || []).length === 1 ? "" : "s"})
                  </span>
                </p>
              </div>
            </div>

            {/* User Referral Data (Admin Profile View) */}
            {(() => {
              const uCode = String(activeViewedUser.referral_code || "").trim();
              const uName = String(activeViewedUser.username || "").trim().toLowerCase();
              const directRefs = (data.users || []).filter((item: any) => {
                const by = String(item.referred_by || "").trim().toLowerCase();
                if (!by) return false;
                return (uCode && by === uCode.toLowerCase()) || (uName && by === uName);
              });
              const refLink = uCode ? `https://ultimaxfx.com/register?ref=${encodeURIComponent(uCode)}` : "—";
              return (
                <div className="rounded-xl bg-[#07090F] border border-white/10 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">
                      👥 Referral Data
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/30">
                      {directRefs.length} Direct Referral{directRefs.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div className="rounded-lg bg-[#0D121E] border border-white/[0.07] p-3">
                      <p className="text-[10px] uppercase text-slate-400">Own Referral Code</p>
                      <p className="font-mono font-bold text-[#F5A623] mt-0.5 break-all">
                        {uCode || "—"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#0D121E] border border-white/[0.07] p-3">
                      <p className="text-[10px] uppercase text-slate-400">Referred By (Sponsor)</p>
                      <p className="font-semibold text-white mt-0.5 break-all">
                        {activeViewedUser.referred_by || "Direct / None"}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#0D121E] border border-white/[0.07] p-3">
                      <p className="text-[10px] uppercase text-slate-400">Referral Share Link</p>
                      <p className="font-mono text-[11px] text-slate-200 mt-0.5 break-all">
                        {refLink}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                      Users Referred By This Account ({directRefs.length})
                    </p>
                    {directRefs.length === 0 ? (
                      <p className="text-xs text-slate-500">No referred users under this account yet.</p>
                    ) : (
                      <div className="max-h-40 overflow-y-auto divide-y divide-white/[0.06] rounded-lg bg-[#0D121E] border border-white/[0.07]">
                        {directRefs.map((r: any) => (
                          <div key={r.id || r.username} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                            <div>
                              <span className="font-bold text-white">{r.full_name || r.username}</span>{" "}
                              <span className="text-slate-400 font-mono">@{r.username}</span>
                            </div>
                            <span className="font-mono text-emerald-400">
                              Pool: ${Number(r.trading_pool || 0).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="rounded-xl bg-[#07090F] border border-amber-400/30 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-amber-300">🔒 Compounding Lock History</h4>
                <span className="text-[11px] text-slate-400">
                  {((activeViewedUser as any).all_locks || []).length} record{((activeViewedUser as any).all_locks || []).length === 1 ? "" : "s"}
                </span>
              </div>
              {((activeViewedUser as any).all_locks || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-2 text-center">No compounding lock records for this user yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                      <tr>
                        <th className="py-2 pr-3">Amount</th>
                        <th className="py-2 pr-3">Term</th>
                        <th className="py-2 pr-3">Locked Date</th>
                        <th className="py-2 pr-3">Unlock Date</th>
                        <th className="py-2 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {((activeViewedUser as any).all_locks || []).map((lk: any) => (
                        <tr key={lk.id}>
                          <td className="py-2 pr-3 font-mono font-bold text-amber-300">${Number(lk.amount || 0).toFixed(2)}</td>
                          <td className="py-2 pr-3 font-bold text-white">{lk.term_days} Days</td>
                          <td className="py-2 pr-3 font-mono text-[11px] text-slate-300">{formatDateTime(lk.created_at)}</td>
                          <td className="py-2 pr-3 font-mono text-[11px] text-slate-300">{formatDateTime(lk.unlock_at)}</td>
                          <td className="py-2 text-right">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                              {lk.status || "Active"}
                            </span>
                            {String(lk.status || "Active").toLowerCase() === "active" && (
                              <button
                                type="button"
                                disabled={busyId === `unlock-${activeViewedUser.id}-${lk.id}`}
                                onClick={() => handleEarlyUnlock(activeViewedUser.id, lk.id)}
                                className="ml-2 px-2.5 py-1 rounded-lg bg-[#F5A623]/15 hover:bg-[#F5A623]/25 border border-[#F5A623]/40 text-[#F5A623] text-[10px] font-extrabold cursor-pointer disabled:opacity-50"
                              >
                                {busyId === `unlock-${activeViewedUser.id}-${lk.id}` ? "Unlocking..." : "Unlock Now"}
                              </button>
                            )}
                          </td>
                        <td></td>
</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#07090F] border border-[#F5A623]/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">💳 User Withdrawal Wallet (Admin Control)</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Current Locked Wallet:{" "}
                    <strong className="font-mono text-emerald-400 break-all">
                      {activeViewedUser.withdrawal_wallet || "Not set yet"}
                    </strong>
                    {activeViewedUser.withdrawal_wallet_label ? ` (${activeViewedUser.withdrawal_wallet_label})` : ""}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <input autoComplete="off"
                  value={adminWalletLabelInput}
                  onChange={(e) => setAdminWalletLabelInput(e.target.value)}
                  placeholder="Wallet Label (e.g. Binance)"
                  className="px-3.5 py-2.5 rounded-xl bg-[#0D121E] border border-white/15 text-white"
                />
                <input autoComplete="off"
                  value={adminWalletInput}
                  onChange={(e) => setAdminWalletInput(e.target.value)}
                  placeholder="New BEP20 Address (0x...)"
                  className="md:col-span-2 px-3.5 py-2.5 rounded-xl bg-[#0D121E] border border-white/15 font-mono text-white"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={busyId === `wallet-${activeViewedUser.id}`}
                  onClick={() => handleAdminWallet("reset_wallet")}
                  className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-bold text-xs cursor-pointer"
                >
                  Reset Wallet (Let User Add New)
                </button>
                <button
                  type="button"
                  disabled={busyId === `wallet-${activeViewedUser.id}` || !adminWalletInput.trim()}
                  onClick={() => handleAdminWallet("set_wallet")}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#D9820B] text-[#07090F] font-extrabold text-xs cursor-pointer disabled:opacity-45"
                >
                  Save / Change Wallet Address
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#07090F] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">🕒 Complete Activity &amp; Wallet History (Date + Time)</h4>
                <span className="text-[11px] text-slate-400">{viewedLogs.length} events</span>
              </div>

              {viewedLogs.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No wallet or account change history recorded yet.</p>
              ) : (
                <div className="divide-y divide-white/[0.06] max-h-60 overflow-y-auto text-xs">
                  {viewedLogs.map((item) => (
                    <div key={item.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                      <div>
                        <p className="font-bold text-white">
                          <span className="text-[#F5A623] mr-1.5">[{item.actor}]</span>
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-300 break-all">{item.details}</p>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                        {formatDateTime(item.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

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
                <input autoComplete="off"
                  type="number"
                  step="0.01"
                  value={poolVal}
                  onChange={(e) => setPoolVal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Withdrawable ($)</label>
                <input autoComplete="off"
                  type="number"
                  step="0.01"
                  value={wdVal}
                  onChange={(e) => setWdVal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#07090F] border border-white/15 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Bonuses ($)</label>
                <input autoComplete="off"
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

      {aiModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-[#F5A623]/35 bg-[#0D1117] p-6 text-white shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">UltimaxAI — {aiModalUser.username || aiModalUser.email}</h3>
                <p className="text-xs text-slate-400">User ID #{aiModalUser.id} · 30-Day Lock · Mon–Fri Accrual (0.5%–0.7% actual / up to 1% display)</p>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${aiModalUser.ultimax_ai_enabled || Number(aiModalUser.ultimax_ai_locked || 0) > 0 ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-slate-800 text-slate-400 border border-white/10"}`}>
                {aiModalUser.ultimax_ai_enabled || Number(aiModalUser.ultimax_ai_locked || 0) > 0 ? "ON / ACTIVE" : "OFF"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5">
                <p className="text-[11px] text-slate-400">UltimaxAI On Date &amp; Time</p>
                <p className="text-sm font-bold text-white mt-1">
                  {aiModalUser.ultimax_ai_started_at ? new Date(aiModalUser.ultimax_ai_started_at).toLocaleString() : "Not Activated Yet"}
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5">
                <p className="text-[11px] text-slate-400">30 Days Complete Date</p>
                <p className="text-sm font-bold text-[#F5A623] mt-1">
                  {aiModalUser.ultimax_ai_unlock_at ? new Date(aiModalUser.ultimax_ai_unlock_at).toLocaleString() : "—"}
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5">
                <p className="text-[11px] text-slate-400">Locked Amount (Hidden from Trading Pool)</p>
                <p className="text-sm font-bold text-white mt-1">
                  ${Number(aiModalUser.ultimax_ai_locked || 0).toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Current Trading Pool: ${Number(aiModalUser.trading_pool || 0).toFixed(2)}
                </p>
              </div>

              <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5">
                <p className="text-[11px] text-slate-400">2x Target &amp; Completion</p>
                <p className="text-sm font-bold text-emerald-400 mt-1">
                  2x Total: ${Number(aiModalUser.ultimax_ai_target || Number(aiModalUser.ultimax_ai_locked || 0) * 2).toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Earned Profit: ${Number(aiModalUser.ultimax_ai_profit || 0).toFixed(2)}
                  {aiModalUser.ultimax_ai_doubled_at ? ` · 2x Done on ${new Date(aiModalUser.ultimax_ai_doubled_at).toLocaleDateString()}` : " · Pending 2x"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {(aiModalUser.ultimax_ai_enabled || Number(aiModalUser.ultimax_ai_locked || 0) > 0) ? (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch("/api/admin/users", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "turn_off_ultimax_ai", userId: aiModalUser.id }),
                    });
                    const d = await res.json();
                    if (d.ok) {
                      setAiModalUser(null);
                      window.location.reload();
                    } else {
                      alert(d.error || "Failed to turn OFF UltimaxAI");
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-bold text-rose-300 cursor-pointer"
                >
                  Turn OFF UltimaxAI &amp; Return Pool
                </button>
              ) : <span />}
              <button
                type="button"
                onClick={() => setAiModalUser(null)}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
