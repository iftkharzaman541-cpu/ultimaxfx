"use client";

import React from "react";
import Link from "next/link";
import { Radio, Zap, Users } from "lucide-react";

export function AuthBrandingLeft() {
  return (
    <div
      className="relative hidden lg:flex lg:w-[44%] flex-col justify-between p-10 xl:p-14 border-r border-[#151E30] overflow-hidden"
      style={{
        background:
          "radial-gradient(circle at 12% 14%, rgba(245, 166, 35, 0.22), transparent 46%), radial-gradient(circle at 80% 85%, rgba(20, 42, 92, 0.28), transparent 55%), #060911",
      }}
    >
      {/* Top Brand Logo */}
      <div>
        <Link href="/" className="inline-flex items-center gap-3 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#F5A623]/50 bg-[#F5A623]/12 shadow-[0_0_20px_rgba(245,166,35,0.2)] group-hover:scale-105 transition overflow-hidden p-1">
              <img src="/brand-logo.png" alt="UltimaxFX" className="w-full h-full object-contain" />
            </div>
            <span className="text-xl font-black tracking-tight text-white">
            Ultimax<span className="text-[#F5A623]">FX</span>
          </span>
        </Link>
      </div>

      {/* Center Value Proposition & Features */}
      <div className="my-auto space-y-7 max-w-md">
        <div className="space-y-3">
          <h1 className="text-4xl xl:text-[42px] font-black tracking-tight leading-[1.12] text-white">
            Trade global markets{" "}
            <span className="block text-[#F5A623]">one tap at a time.</span>
          </h1>
          <p className="text-sm xl:text-base text-slate-400 leading-relaxed">
            Professional trading signals in USDT — fund your pool, tap to trade,
            earn with no cap.
          </p>
        </div>

        <div className="space-y-5 pt-1">
          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/25 text-[#F5A623]">
              <Radio className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                Guaranteed daily signals
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Pro signals across Forex, stocks, indices, commodities &amp;
                crypto.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/25 text-[#F5A623]">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">One-tap trading</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Tap a live signal to trade — profit goes straight to your
                wallet.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/25 text-[#F5A623]">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Referral bonus</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Earn a pool bonus for every trader you introduce.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright */}
      <div className="text-xs text-slate-500">
        © 2026 UltimaxFX. All rights reserved.
      </div>
    </div>
  );
}
