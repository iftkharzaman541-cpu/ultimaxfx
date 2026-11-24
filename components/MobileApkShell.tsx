"use client";

import React, { useState, useEffect } from "react";
import {
  Home,
  BarChart2,
  Activity,
  Layers,
  UserCheck,
  Smartphone,
  Download,
  ShieldCheck,
  X,
  CheckCircle2,
} from "lucide-react";

export function MobileAutoApkPopup() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const isMobile = window.innerWidth < 768;
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    const dismissed = sessionStorage.getItem("ultimaxfx_apk_dismissed") === "1";

    if (isMobile && !isStandalone && !dismissed) {
      const timer = setTimeout(() => setOpen(true), 600);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleClose = () => {
    sessionStorage.setItem("ultimaxfx_apk_dismissed", "1");
    setOpen(false);
  };

  if (!open) return null;

  return (
    <div className="md:hidden fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="card-gold-frame relative w-full max-w-sm rounded-2xl p-5 text-slate-100 shadow-2xl">
        <button
          onClick={handleClose}
          aria-label="Close popup"
          className="absolute right-3.5 top-3.5 rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="badge-gold mb-2.5">
          <Smartphone className="h-3.5 w-3.5" /> UltimaxFX Mobile App
        </div>

        <h3 className="text-xl font-extrabold text-white">
          Download <span className="text-[#F5A623]">UltimaxFX APK</span>
        </h3>
        <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
          Install the official UltimaxFX Android app for one-tap live signal execution and instant wallet alerts.
        </p>

        <div className="mt-3.5 space-y-2 rounded-xl bg-[#07090F]/85 border border-[#1A2234] p-3.5 text-xs text-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Version</span>
            <span className="font-semibold text-white">v2.4.0 (Android 8.0+)</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Status</span>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" /> Official Verified APK
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <a
            href="/downloads/ultimaxfx.apk"
            download="UltimaxFX.apk"
            onClick={handleClose}
            className="btn-gold-glow flex items-center justify-center gap-2 rounded-xl py-3 px-4 text-sm"
          >
            <Download className="h-4 w-4" /> Download UltimaxFX APK
          </a>
          <p className="text-center text-[11px] text-slate-500 flex items-center justify-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-[#F5A623]" /> Tap ✕ anytime to continue in browser
          </p>
        </div>
      </div>
    </div>
  );
}

export function MobileBottomNav() {
  const [active, setActive] = useState("home");

  const navItems = [
    { id: "home", label: "Home", href: "#top", icon: Home },
    { id: "markets", label: "Markets", href: "#markets", icon: BarChart2 },
    { id: "live", label: "Live", href: "#live-prices", icon: Activity },
    { id: "tiers", label: "Tiers", href: "#accounts", icon: Layers },
    { id: "account", label: "Account", href: "#signals-pool", icon: UserCheck },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#080B13]/95 backdrop-blur-md border-t border-[#1C2438] px-2 py-1.5">
      <div className="grid grid-cols-5 items-center gap-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <a
              key={item.id}
              href={item.href}
              onClick={() => setActive(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-semibold transition-all ${
                isActive
                  ? "text-[#F5A623] bg-[#F5A623]/10"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 mb-0.5" />
              {item.label}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
