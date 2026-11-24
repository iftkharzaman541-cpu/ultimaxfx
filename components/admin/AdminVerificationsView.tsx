"use client";

import React, { useState } from "react";
import { AdminPayload } from "./types";

export default function AdminVerificationsView({
  data,
  refresh,
  notify,
}: {
  data: AdminPayload;
  refresh: () => Promise<void>;
  notify: (type: "ok" | "err", msg: string) => void;
}) {
  const [busyId, setBusyId] = useState<number | null>(null);

  const updateKyc = async (userId: number, kycStatus: string, emailVerified?: boolean) => {
    setBusyId(userId);
    try {
      const res = await fetch("/api/admin/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, kycStatus, emailVerified }),
      });
      const json = await res.json();
      if (!res.ok) notify("err", json.error || "Failed");
      else {
        notify("ok", json.message || "Verification updated.");
        await refresh();
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 p-5 space-y-4 overflow-x-auto">
      <div>
        <h2 className="text-base font-extrabold text-white">Verifications &amp; KYC</h2>
        <p className="text-xs text-slate-400">Approve or reject email &amp; identity verification.</p>
      </div>

      <table className="w-full text-xs text-left">
        <thead className="text-slate-400 border-b border-white/10">
          <tr>
            <th className="py-3 pr-3">User</th>
            <th className="py-3 pr-3">Email</th>
            <th className="py-3 pr-3">Document</th>
            <th className="py-3 pr-3">KYC Status</th>
            <th className="py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {data.users.map((u) => (
            <tr key={u.id}>
              <td className="py-3.5 pr-3">
                <p className="font-bold text-white">{u.username}</p>
                <p className="text-[11px] text-slate-400">{u.email}</p>
              </td>
              <td className="py-3.5 pr-3 font-bold">
                {u.email_verified ? "Verified" : "Unverified"}
              </td>
              <td className="py-3.5 pr-3 font-mono text-[11px]">
                {u.kyc_doc_type || "—"} {u.kyc_doc_number ? `(${u.kyc_doc_number})` : ""}
              </td>
              <td className="py-3.5 pr-3 font-bold text-[#F5A623]">{u.kyc_status}</td>
              <td className="py-3.5 text-right space-x-2 whitespace-nowrap">
                <button
                  disabled={busyId === u.id}
                  onClick={() => updateKyc(u.id, "Verified", true)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-extrabold text-[11px]"
                >
                  Approve
                </button>
                <button
                  disabled={busyId === u.id}
                  onClick={() => updateKyc(u.id, "Rejected")}
                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 font-bold text-[11px]"
                >
                  Reject
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
