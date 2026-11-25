"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRouter } from "next/navigation";
import {
  AdminPageId,
  AdminPayload,
  EMPTY_ADMIN_PAYLOAD,
} from "./types";

const SIDEBAR_LINKS: Array<{
  id: AdminPageId;
  label: string;
  href: string;
  icon: string;
}> = [
  { id: "overview", label: "Overview", href: "/admin", icon: "⊞" },
  { id: "users", label: "Users Data", href: "/admin/users", icon: "👥" },
  { id: "deposits", label: "Deposit Verification", href: "/admin/deposits", icon: "💳" },
  { id: "verifications", label: "Verifications & KYC", href: "/admin/verifications", icon: "🛡" },
  { id: "referrals", label: "Referrals", href: "/admin/referrals", icon: "🔗" },
  { id: "withdrawals", label: "Withdrawals", href: "/admin/withdrawals", icon: "↑" },
  { id: "chart-controller", label: "Chart Controller", href: "/admin/chart-controller", icon: "📈" },
  { id: "builder" as any, label: "Builder Incentive", href: "/admin/builder", icon: "🏆" },
  { id: "support" as any, label: "Support Messages", href: "/admin/support", icon: "💬" },
];

export default function AdminShell({
  activeId,
  children,
}: {
  activeId: AdminPageId;
  children: (ctx: {
    data: AdminPayload;
    loading: boolean;
    refresh: () => Promise<void>;
    notify: (type: "ok" | "err", msg: string) => void;
  }) => React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [data, setData] = useState<AdminPayload>(EMPTY_ADMIN_PAYLOAD);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const refresh = useCallback(async (opts: { silent?: boolean } = {}) => {
    const silent = Boolean(opts.silent);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        if (!silent) notify("err", json.error || "Failed to load admin data.");
        return;
      }
      setData({
        stats: json.stats || EMPTY_ADMIN_PAYLOAD.stats,
        users: json.users || [],
        transactions: json.transactions || [],
        userLogs: json.userLogs || [],
      } as any);
    } catch {
      if (!silent) notify("err", "Network error loading admin data.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [notify]);

  const [authChecked, setAuthChecked] = useState(false);
  const [isAdminAuthed, setIsAdminAuthed] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");

  const checkAdminAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/admin-session", { cache: "no-store" });
      if (res.ok) {
        setIsAdminAuthed(true);
      } else {
        setIsAdminAuthed(false);
      }
    } catch {
      setIsAdminAuthed(false);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    checkAdminAuth();
  }, [checkAdminAuth]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const res = await fetch("/api/auth/admin-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setLoginError(json?.error || "Invalid admin credentials.");
        return;
      }
      setIsAdminAuthed(true);
      setAdminPassword("");
      setLoading(true);
      await refresh();
    } catch {
      setLoginError("Network error while signing in.");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAdminLogout = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    try {
      await fetch("/api/auth/admin-logout", {
        method: "POST",
        cache: "no-store",
        credentials: "include",
      });
    } catch {}
    setIsAdminAuthed(false);
    setAuthChecked(true);
    setLoading(false);
    setData(EMPTY_ADMIN_PAYLOAD);
    if (typeof window !== "undefined") {
      window.location.replace("/admin");
    } else {
      router.replace("/admin");
    }
  };

  useEffect(() => {
    if (!isAdminAuthed) return;
    refresh();
    const interval = setInterval(() => {
      if (isAdminAuthed && (typeof document === "undefined" || document.visibilityState === "visible")) {
        refresh({ silent: true });
      }
    }, 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refresh({ silent: true });
      }
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  return (
    <div className="min-h-screen bg-[#07090F] text-slate-100 flex font-sans">
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-xl border text-xs font-bold shadow-2xl ${
            toast.type === "ok"
              ? "bg-[#0C1B14] border-emerald-500/50 text-emerald-300"
              : "bg-[#220D12] border-rose-500/50 text-rose-300"
          }`}
        >
          {toast.type === "ok" ? "✓ " : "⚠ "}
          {toast.msg}
        </div>
      )}

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/75 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Persistent Admin Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#090D16] border-r border-[#F5A623]/20 flex flex-col justify-between transition-transform duration-200 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="p-5 border-b border-white/[0.06] flex items-center justify-between">
          <Link href="/admin" className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F5A623] to-[#B86E05] flex items-center justify-center text-[#07090F] font-black text-lg shadow-[0_0_20px_rgba(245,166,35,0.4)]">
              A
            </div>
            <div>
              <span className="font-extrabold text-base tracking-wide text-white">
                ULTIMAX<span className="text-[#F5A623]">FX</span>
              </span>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400">
                Admin Menu
              </p>
            </div>
          </Link>
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white px-2"
          >
            ✕
          </button>
        </div>

        <nav className="flex-1 p-3.5 space-y-1.5 overflow-y-auto">
          {SIDEBAR_LINKS.map((item) => {
            const isActive = activeId === item.id || pathname === item.href;
            return (
              <Link
                key={item.id}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? "bg-gradient-to-r from-[#F5A623] to-[#D9820B] text-[#07090F] font-bold shadow-[0_4px_18px_rgba(245,166,35,0.35)]"
                    : "text-slate-300 hover:text-white hover:bg-white/[0.04] border border-transparent hover:border-[#F5A623]/20"
                }`}
              >
                <span className="w-5 text-center">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-white/[0.07]">
          <Link
            href="/dashboard"
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-[#111726] hover:bg-[#182238] border border-white/10 text-slate-200"
          >
            <span>← Back to User App</span>
          </Link>
        </div>
        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={(e) => {
              void handleAdminLogout(e);
            }}
            className="w-full px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-bold text-rose-300 transition-colors cursor-pointer"
          >
            Sign Out Admin
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-[#07090F]/95 backdrop-blur-md border-b border-[#F5A623]/20 px-4 md:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-[#101522] border border-[#F5A623]/30 text-[#F5A623]"
            >
              ☰
            </button>
            <div>
              <h1 className="text-base md:text-lg font-extrabold text-white tracking-tight">
                Admin Panel
              </h1>
              <p className="text-[11px] text-slate-400">
                Modular routes for easy editing
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setLoading(true);
              refresh();
            }}
            className="px-3.5 py-2 rounded-xl bg-[#111726] hover:bg-[#182238] border border-white/15 text-xs font-semibold text-white"
          >
            ↻ Sync Data
          </button>
        </header>

        <main className="flex-1 px-4 md:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-6">
          {/* Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
            {[
              { label: "USERS", val: data.stats.totalUsers, usd: false, cls: "text-white" },
              { label: "POOL", val: data.stats.totalPool, usd: true, cls: "text-[#F5A623]" },
              { label: "DEPOSITED", val: data.stats.totalDeposited, usd: true, cls: "text-emerald-400" },
              { label: "PEND. DEPOSITS", val: data.stats.pendingDeposits, usd: false, cls: "text-amber-300" },
              { label: "PEND. KYC", val: data.stats.pendingKyc, usd: false, cls: "text-sky-400" },
              { label: "REFERRED", val: data.stats.referredUsersCount, usd: false, cls: "text-purple-300" },
              { label: "BONUSES", val: data.stats.totalBonuses, usd: true, cls: "text-emerald-400" },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/18 p-3.5"
              >
                <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  {m.label}
                </p>
                <p className={`text-lg md:text-xl font-black font-mono mt-0.5 ${m.cls}`}>
                  {m.usd ? `$${Number(m.val || 0).toFixed(2)}` : Number(m.val || 0)}
                </p>
              </div>
            ))}
          </div>

          {loading ? (
            <div className="rounded-2xl bg-[#0D121E] border border-white/10 p-10 text-center text-xs text-slate-400">
              Loading records...
            </div>
          ) : (
            children({ data, loading, refresh, notify })
          )}
        </main>
      </div>
    </div>
  );
}
