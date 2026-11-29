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
  const [previewUser, setPreviewUser] = useState<any | null>(null);
  const [loadingDocs, setLoadingDocs] = useState(false);

  const openPreview = async (u: any) => {
    setPreviewUser(u);
    if (u.kyc_front_image && u.kyc_back_image) return;
    setLoadingDocs(true);
    try {
      const res = await fetch(`/api/admin/kyc?userId=${u.id}`);
      const json = await res.json();
      if (res.ok && json?.user) {
        setPreviewUser((prev: any) => (prev && prev.id === u.id ? { ...prev, ...json.user } : prev));
      }
    } finally {
      setLoadingDocs(false);
    }
  };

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
        setPreviewUser(null);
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
        <p className="text-xs text-slate-400">Inspect submitted Front/Back ID documents and approve or reject KYC.</p>
      </div>

      <table className="w-full text-xs text-left">
        <thead className="text-slate-400 border-b border-white/10">
          <tr>
            <th className="py-3 pr-3">User</th>
            <th className="py-3 pr-3">Email</th>
            <th className="py-3 pr-3">Document Details</th>
            <th className="py-3 pr-3">Uploaded Photos</th>
            <th className="py-3 pr-3">KYC Status</th>
            <th className="py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {(() => {
            const kycUsers = (data.users || []).filter((u: any) =>
              Boolean(
                u.kyc_front_image ||
                  u.kyc_back_image ||
                  u.has_kyc_front ||
                  u.has_kyc_back ||
                  u.kyc_doc_number ||
                  u.kyc_doc_type ||
                  u.kyc_status === "Pending"
              )
            );
            if (kycUsers.length === 0) {
              return (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No KYC verification requests submitted yet.
                  </td>
                </tr>
              );
            }
            return kycUsers.map((u: any) => {
              const hasDocs = Boolean(u.kyc_front_image || u.kyc_back_image || u.has_kyc_front || u.has_kyc_back || u.kyc_doc_number);
            return (
              <tr key={u.id}>
                <td className="py-3.5 pr-3">
                  <p className="font-bold text-white">{u.username}</p>
                  <p className="text-[11px] text-slate-400">{u.email}</p>
                </td>
                <td className="py-3.5 pr-3 font-bold">
                  <span className={u.email_verified ? "text-emerald-400" : "text-slate-400"}>
                    {u.email_verified ? "Verified" : "Unverified"}
                  </span>
                </td>
                <td className="py-3.5 pr-3 font-mono text-[11px]">
                  {u.kyc_doc_type || "—"} {u.kyc_doc_number ? `(${u.kyc_doc_number})` : ""}
                </td>
                <td className="py-3.5 pr-3">
                  {hasDocs ? (
                    <button
                      type="button"
                      onClick={() => openPreview(u)}
                      className="px-3 py-1.5 rounded-lg bg-[#F5A623]/15 hover:bg-[#F5A623]/25 border border-[#F5A623]/40 text-[#F5A623] font-bold text-[11px] transition-all cursor-pointer"
                    >
                      View Front &amp; Back
                    </button>
                  ) : (
                    <span className="text-slate-500 text-[11px]">No files</span>
                  )}
                </td>
                <td className="py-3.5 pr-3 font-bold">
                  <span className={u.kyc_status === "Verified" ? "text-emerald-400" : u.kyc_status === "Pending" ? "text-[#F5A623]" : "text-slate-400"}>
                    {u.kyc_status}
                  </span>
                </td>
                <td className="py-3.5 text-right space-x-2 whitespace-nowrap">
                  <button
                    disabled={busyId === u.id}
                    onClick={() => updateKyc(u.id, "Verified", true)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-[11px] cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    disabled={busyId === u.id}
                    onClick={() => updateKyc(u.id, "Rejected")}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-bold text-[11px] cursor-pointer"
                  >
                    Reject
                  </button>
                </td>
              </tr>
            );
            });
          })()}
        </tbody>
      </table>

      {previewUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setPreviewUser(null)}>
          <div className="w-full max-w-3xl rounded-2xl bg-[#0D121E] border border-[#F5A623]/40 p-6 space-y-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3.5">
              <div>
                <h3 className="text-base font-extrabold text-white">KYC Document Inspection — {previewUser.username}</h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Type: <strong className="text-[#F5A623]">{previewUser.kyc_doc_type || "N/A"}</strong> &nbsp;•&nbsp; Number: <strong className="font-mono text-white">{previewUser.kyc_doc_number || "N/A"}</strong>
                </p>
              </div>
              <button type="button" onClick={() => setPreviewUser(null)} className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs">✕</button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#080B13] border border-white/10 p-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5A623]">1. Front Side</p>
                {previewUser.kyc_front_image && String(previewUser.kyc_front_image).startsWith("data:image") ? (
                  <img src={previewUser.kyc_front_image} alt="ID Front" className="w-full h-60 object-contain rounded-lg bg-black/50 border border-white/5" />
                ) : (
                  <div className="h-60 rounded-lg bg-black/40 border border-dashed border-white/10 flex items-center justify-center text-xs text-slate-400 px-4 text-center">
                    {previewUser.kyc_front_image ? `Legacy filename only: ${previewUser.kyc_front_image} (Re-submit to load image)` : loadingDocs ? "Loading front image..." : "Front image not uploaded"}
                  </div>
                )}
              </div>

              <div className="rounded-xl bg-[#080B13] border border-white/10 p-3 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F5A623]">2. Back Side</p>
                {previewUser.kyc_back_image && String(previewUser.kyc_back_image).startsWith("data:image") ? (
                  <img src={previewUser.kyc_back_image} alt="ID Back" className="w-full h-60 object-contain rounded-lg bg-black/50 border border-white/5" />
                ) : (
                  <div className="h-60 rounded-lg bg-black/40 border border-dashed border-white/10 flex items-center justify-center text-xs text-slate-400 px-4 text-center">
                    {previewUser.kyc_back_image ? `Legacy filename only: ${previewUser.kyc_back_image} (Re-submit to load image)` : loadingDocs ? "Loading back image..." : "Back image not uploaded"}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
              <button
                disabled={busyId === previewUser.id}
                onClick={() => updateKyc(previewUser.id, "Rejected")}
                className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-bold text-xs cursor-pointer"
              >
                Reject KYC
              </button>
              <button
                disabled={busyId === previewUser.id}
                onClick={() => updateKyc(previewUser.id, "Verified", true)}
                className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs cursor-pointer"
              >
                Approve &amp; Verify User
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
