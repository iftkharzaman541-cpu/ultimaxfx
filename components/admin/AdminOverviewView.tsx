"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminPayload } from "./types";

export default function AdminOverviewView({ data }: { data: AdminPayload }) {
  const router = useRouter();
  const quickModules = [
    {
      title: "Users Data",
      desc: "View users, edit trading pool / withdrawable / bonus balances, block or unblock accounts.",
      href: "/admin/users",
      badge: `${data.users.length} Users`,
    },
    {
      title: "Deposit Verification",
      desc: "Check submitted TX hashes, BEP20/TRC20 networks, approve to credit pool + referrals, or reject.",
      href: "/admin/deposits",
      badge: `${data.stats.pendingDeposits} Pending`,
    },
    {
      title: "Verifications & KYC",
      desc: "Review email verification and identity/KYC documents and approve or reject.",
      href: "/admin/verifications",
      badge: `${data.stats.pendingKyc} Pending KYC`,
    },
    {
      title: "Referrals",
      desc: "Inspect referral codes, inviter chain, direct referrals, and earned bonuses.",
      href: "/admin/referrals",
      badge: `${data.stats.referredUsersCount} Referred`,
    },
    {
      title: "Withdrawals",
      desc: "Approve payout requests or reject and automatically refund withdrawable balance.",
      href: "/admin/withdrawals",
      badge: `${data.transactions.filter((t) => String(t.type).toLowerCase().includes("withdraw")).length} Requests`,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-white">Admin Modules</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Each section has its own dedicated page and component file so future edits stay isolated.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {quickModules.map((mod) => (
          <Link
            key={mod.href}
            href={mod.href}
            className="rounded-2xl bg-[#0D121E] hover:bg-[#121929] border border-[#F5A623]/20 hover:border-[#F5A623]/50 p-5 flex flex-col justify-between gap-4 transition-all"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-white">{mod.title}</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F5A623]/15 text-[#F5A623] text-[10px] font-bold">
                  {mod.badge}
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">{mod.desc}</p>
            </div>
            <span className="text-xs font-bold text-[#F5A623]">Open Page →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
