"use client";

import React, { useState } from "react";
import { AdminPayload } from "./types";

export default function AdminWithdrawalsView({
  data,
  refresh,
  notify,
}: {
  data: AdminPayload;
  refresh: () => Promise<void>;
  notify: (type: "ok" | "err", msg: string) => void;
}) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const withdrawals = data.transactions.filter((t) =>
    String(t.type || "").toLowerCase().includes("withdraw")
  );

  const decide = async (txId: number, decision: "approve" | "reject") => {
    setBusyId(txId);
    try {
      const res = await fetch("/api/admin/withdrawals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ txId, decision }),
      });
      const json = await res.json();
      if (!res.ok) notify("err", json.error || "Action failed");
      else {
        notify("ok", json.message || "Processed!");
        await refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 p-5 space-y-4 overflow-x-auto">
      <div>
        <h2 className="text-base font-extrabold text-white">Withdrawals</h2>
        <p className="text-xs text-slate-400">
          Approve payouts or reject to refund user balance.
        </p>
      </div>

      <table className="w-full text-xs text-left">
        <thead className="text-slate-400 border-b border-white/10">
          <tr>
            <th className="py-3 pr-3">ID</th>
            <th className="py-3 pr-3">User</th>
            <th className="py-3 pr-3">Amount</th>
            <th className="py-3 pr-3">Details</th>
            <th className="py-3 pr-3">Status</th>
            <th className="py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {withdrawals.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-10 text-center text-slate-500">
                No withdrawal requests found.
              </td>
            </tr>
          ) : (
            withdrawals.map((tx) => {
              const isPending = String(tx.status || "").toLowerCase().includes("pending");
              return (
                <tr key={tx.id}>
                  <td className="py-3.5 pr-3 font-mono text-slate-400">#{tx.id}</td>
                  <td className="py-3.5 pr-3">
                    <p className="font-bold text-white">{tx.username || `User #${tx.user_id}`}</p>
                    <p className="text-[11px] text-slate-400">{tx.email || ""}</p>
                  </td>
                  <td className="py-3.5 pr-3 font-mono font-extrabold text-amber-300">
                    ${Math.abs(Number(tx.amount || 0)).toFixed(2)}
                  </td>
                  <td className="py-3.5 pr-3 text-slate-300">{tx.description || "—"}</td>
                  <td className="py-3.5 pr-3 font-bold">{tx.status}</td>
                  <td className="py-3.5 text-right space-x-2 whitespace-nowrap">
                    {isPending ? (
                      <>
                        <button
                          disabled={busyId === tx.id}
                          onClick={() => decide(tx.id, "approve")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-[11px]"
                        >
                          Approve
                        </button>
                        <button
                          disabled={busyId === tx.id}
                          onClick={() => decide(tx.id, "reject")}
                          className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold text-[11px]"
                        >
                          Reject &amp; Refund
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-500">Done</span>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
