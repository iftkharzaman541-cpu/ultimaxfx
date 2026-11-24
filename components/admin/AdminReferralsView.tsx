"use client";

import React from "react";
import { AdminPayload, AdminUser } from "./types";

export default function AdminReferralsView({ data }: { data: AdminPayload }) {
  const byInviter = new Map<string, AdminUser[]>();
  data.users.forEach((u) => {
    if (u.referred_by) {
      const k = String(u.referred_by).trim();
      const arr = byInviter.get(k) || [];
      arr.push(u);
      byInviter.set(k, arr);
    }
  });

  return (
    <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 p-5 space-y-4 overflow-x-auto">
      <div>
        <h2 className="text-base font-extrabold text-white">Referrals</h2>
        <p className="text-xs text-slate-400">
          Referral codes, inviter links, downline counts, and bonuses.
        </p>
      </div>

      <table className="w-full text-xs text-left">
        <thead className="text-slate-400 border-b border-white/10">
          <tr>
            <th className="py-3 pr-3">User</th>
            <th className="py-3 pr-3">Referral Code</th>
            <th className="py-3 pr-3">Referred By</th>
            <th className="py-3 pr-3">Direct Referrals</th>
            <th className="py-3 pr-3">Bonuses</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {data.users.map((u) => {
            const count =
              (u.referral_code && byInviter.get(u.referral_code)?.length) ||
              byInviter.get(u.username)?.length ||
              0;
            return (
              <tr key={u.id}>
                <td className="py-3.5 pr-3">
                  <p className="font-bold text-white">{u.username}</p>
                  <p className="text-[11px] text-slate-400">{u.email}</p>
                </td>
                <td className="py-3.5 pr-3 font-mono font-bold text-[#F5A623]">
                  {u.referral_code || "—"}
                </td>
                <td className="py-3.5 pr-3 font-mono text-slate-300">
                  {u.referred_by || "None"}
                </td>
                <td className="py-3.5 pr-3 font-mono font-extrabold text-white">{count}</td>
                <td className="py-3.5 pr-3 font-mono font-bold text-emerald-400">
                  ${Number(u.bonuses || 0).toFixed(2)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
