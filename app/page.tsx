"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Wallet,
  TrendingUp,
  BarChart3,
  Gem,
  Bitcoin,
  Cpu,
  ShieldCheck,
  Radio,
  Infinity as InfinityIcon,
  Clock,
  Users,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
  Globe,
  Star,
  Smartphone,
  Download,
} from "lucide-react";
import {
  HeroTradingViewChart,
  LiveMarketMainChart,
  MiniSymbolCard,
} from "@/components/TradingViewWidgets";
import { MobileAutoApkPopup, MobileBottomNav } from "@/components/MobileApkShell";

const TICKER_ITEMS = [
  { pair: "ETH/USDT", price: "1,794.74", change: "-1.42%", up: false },
  { pair: "XAU/USD", price: "3,856.86", change: "+0.03%", up: true },
  { pair: "EUR/USD", price: "1.1005", change: "+0.03%", up: true },
  { pair: "GBP/USD", price: "1.3215", change: "-0.01%", up: false },
  { pair: "USD/JPY", price: "159.05", change: "-0.26%", up: false },
  { pair: "S&P 500", price: "5,391.20", change: "-0.22%", up: false },
  { pair: "Apple", price: "352.75", change: "+0.11%", up: true },
  { pair: "BTC/USDT", price: "64,239.82", change: "-0.99%", up: false },
];

const MARKET_CARDS = [
  {
    title: "Forex",
    desc: "60+ major, minor & exotic currency pairs with deep liquidity.",
    icon: Wallet,
  },
  {
    title: "Stocks",
    desc: "Trade the world's biggest names — Apple, Tesla, Nvidia & more.",
    icon: TrendingUp,
  },
  {
    title: "Indices",
    desc: "S&P 500, Nasdaq 100, Dow & global index benchmarks.",
    icon: BarChart3,
  },
  {
    title: "Commodities",
    desc: "Gold, silver and oil — hedge and diversify with hard assets.",
    icon: Gem,
  },
  {
    title: "Crypto",
    desc: "Bitcoin, Ethereum and leading digital assets, 24/7.",
    icon: Bitcoin,
  },
  {
    title: "Signal engine",
    desc: "Our analysts scan these markets and send you timed, ready-to-trade signals.",
    icon: Cpu,
  },
];

const LIVE_TABS = [
  {
    id: "forex",
    label: "Forex",
    symbol: "FX:EURUSD",
    rows: [
      { name: "EUR/USD", value: "1.09948", change: "0.00", pct: "0.28%", open: "1.09754", high: "1.09979", low: "1.09635", up: true },
      { name: "GBP/USD", value: "1.31221", change: "0.00", pct: "0.31%", open: "1.30896", high: "1.31255", low: "1.30792", up: true },
      { name: "USD/JPY", value: "158.928", change: "-0.41", pct: "-0.26%", open: "158.497", high: "159.058", low: "158.481", up: false },
    ],
  },
  {
    id: "indices",
    label: "Indices",
    symbol: "FOREXCOM:SPX500",
    rows: [
      { name: "S&P 500", value: "5,391.20", change: "-11.80", pct: "-0.22%", open: "5,402.10", high: "5,410.50", low: "5,380.00", up: false },
      { name: "NASDAQ 100", value: "18,942.50", change: "+64.20", pct: "+0.34%", open: "18,880.00", high: "18,975.10", low: "18,850.40", up: true },
      { name: "US30 DOW", value: "39,812.40", change: "+45.10", pct: "+0.11%", open: "39,760.00", high: "39,890.00", low: "39,710.20", up: true },
    ],
  },
  {
    id: "stocks",
    label: "Stocks",
    symbol: "NASDAQ:AAPL",
    rows: [
      { name: "Apple (AAPL)", value: "352.75", change: "+0.39", pct: "+0.11%", open: "351.90", high: "354.10", low: "350.80", up: true },
      { name: "Tesla (TSLA)", value: "248.40", change: "+4.15", pct: "+1.70%", open: "244.10", high: "250.00", low: "243.50", up: true },
      { name: "Nvidia (NVDA)", value: "134.80", change: "+2.60", pct: "+1.96%", open: "132.10", high: "135.40", low: "131.90", up: true },
    ],
  },
  {
    id: "crypto",
    label: "Crypto",
    symbol: "BINANCE:BTCUSDT",
    rows: [
      { name: "BTC/USDT", value: "64,239.82", change: "-642.10", pct: "-0.99%", open: "64,881.92", high: "65,120.00", low: "63,950.00", up: false },
      { name: "ETH/USDT", value: "1,794.74", change: "-25.80", pct: "-1.42%", open: "1,820.54", high: "1,835.00", low: "1,780.10", up: false },
      { name: "BNB/USDT", value: "588.40", change: "+6.20", pct: "+1.06%", open: "582.20", high: "591.00", low: "580.50", up: true },
    ],
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    num: "01",
    title: "Open & fund",
    desc: "Create an account and fund your Signals pool with USDT (BEP20) from $500. Credited automatically.",
    icon: Wallet,
  },
  {
    num: "02",
    title: "Get live signals",
    desc: "Receive guaranteed daily signals across Forex, stocks, indices, commodities and crypto — at set times, every day.",
    icon: Cpu,
  },
  {
    num: "03",
    title: "Trade in one tap",
    desc: "Tap a live signal to open a position from your pool. It settles automatically — profit goes to your wallet, capital returns to your pool.",
    icon: TrendingUp,
  },
  {
    num: "04",
    title: "Earn with no cap",
    desc: "Signal profit is paid to your wallet with no ceiling. Withdraw profit anytime; capital unlocks after the pool lock.",
    icon: InfinityIcon,
  },
];

const WHY_ULTIMAX_CARDS = [
  {
    title: "Transparent & secure",
    desc: "KYC-verified accounts and on-chain USDT settlement you can audit.",
    icon: ShieldCheck,
  },
  {
    title: "Pro trading signals",
    desc: "Expert-generated signals across five markets — no charts to watch, just tap to trade.",
    icon: Cpu,
  },
  {
    title: "Guaranteed daily signals",
    desc: "Every account gets guaranteed signals daily, with more unlocked as your team grows.",
    icon: Radio,
  },
  {
    title: "No earnings cap",
    desc: "Signals earn without a ceiling — your profit is withdrawable anytime, tracked live on your dashboard.",
    icon: InfinityIcon,
  },
  {
    title: "Fast payouts",
    desc: "Withdraw USDT to your own wallet — settled on the blockchain 24/7.",
    icon: Clock,
  },
  {
    title: "Referral bonus",
    desc: "Earn a bonus into your trading pool for every trader you introduce.",
    icon: Users,
  },
];

const FAQ_ITEMS = [
  {
    q: "What can I trade with UltimaxFX?",
    a: "You receive professional trading signals across five markets — Forex, stocks, indices, commodities and crypto. You execute each live signal in one tap; profit is paid to your wallet.",
  },
  {
    q: "How do the signals work?",
    a: "You get guaranteed signals every day at set times, plus extra signals as your team grows. Tap a live signal to open a position from your pool; it settles automatically, pays profit to your wallet, and your capital returns to the pool.",
  },
  {
    q: "Is there an earnings cap?",
    a: "No — signals earn without a ceiling. Signal profit is withdrawable anytime. Your capital unlocks after 28 days and more than 56 trades, and a 20% bot fee applies when you withdraw capital.",
  },
  {
    q: "How do deposits and withdrawals work?",
    a: "Both use USDT on the BEP20 (BNB Smart Chain) network. Deposits are confirmed automatically on-chain and withdrawals are paid to your own wallet address. Signal profit is withdrawable anytime; pool capital unlocks 28 days after funding once you have placed 56+ trades.",
  },
  {
    q: "What is the minimum to start?",
    a: "You can open an account and start from as little as $500 in USDT. There is no upper limit.",
  },
  {
    q: "Is my account secure?",
    a: "Yes. Basic KYC verification secures your account and enables withdrawals, and all settlement happens transparently on-chain.",
  },
];

export default function HomePage() {
  const [activeMarketTab, setActiveMarketTab] = useState("forex");
  const [poolAmount, setPoolAmount] = useState<number>(1000);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  const currentTab =
    LIVE_TABS.find((t) => t.id === activeMarketTab) || LIVE_TABS[0];

  const capitalBackAfterLock = (poolAmount * 0.8).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <div id="top" className="min-h-screen bg-[#07090F] text-slate-100 pb-20 md:pb-0">
      {/* 1. TOP LIVE MARKET TICKER BAR */}
      <div className="w-full bg-[#05070C] border-b border-[#141B2B] py-2 overflow-hidden">
        <div className="animate-marquee flex items-center gap-3 px-3">
          {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 rounded-lg bg-[#0C111D] border border-[#192236] px-3 py-1 text-xs whitespace-nowrap"
            >
              <span className="font-bold text-slate-200">{item.pair}</span>
              <span className="font-semibold text-white">{item.price}</span>
              <span
                className={`font-semibold ${
                  item.up ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {item.change} {item.up ? "▲" : "▼"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 2. STICKY NAVBAR (Desktop Web + Mobile APK App Header) */}
      <header className="sticky top-0 z-40 bg-[#07090F]/90 backdrop-blur-md border-b border-[#141B2B]">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between px-4 sm:px-8 lg:px-12 h-16 sm:h-20">
          <div className="flex items-center gap-8 lg:gap-10">
            <a href="#top" className="flex items-center gap-2 group">
              <img src="/brand-logo.png" alt="UltimaxFX" className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-contain shrink-0 group-hover:scale-105 transition-transform" />
                <span className="text-xl sm:text-2xl font-black tracking-tight text-white">
                Ultimax<span className="text-[#F5A623]">FX</span>
              </span>
            </a>

            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
              <a href="#markets" className="hover:text-[#F5A623] transition">
                Markets
              </a>
              <a href="#live-prices" className="hover:text-[#F5A623] transition">
                Live prices
              </a>
              <a href="#how-it-works" className="hover:text-[#F5A623] transition">
                How it works
              </a>
              <a href="#accounts" className="hover:text-[#F5A623] transition">
                Accounts
              </a>
              <a href="#faq" className="hover:text-[#F5A623] transition">
                FAQ
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4">

            <Link
              href="/signin"
              className="text-xs sm:text-sm font-semibold text-slate-200 hover:text-[#F5A623] px-2 py-1.5 transition"
            >
              Sign in
            </Link>

            <Link
              href="/register"
              className="btn-gold-glow inline-flex items-center gap-1 rounded-xl px-4 py-2 sm:px-5 sm:py-2.5 text-xs sm:text-sm"
            >
              Open Account <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* 3. HERO SECTION (1st Picture Exact Layout & Glow) */}
      <section className="relative overflow-hidden py-8 sm:py-12 lg:py-14">
        {/* Subtle Ambient Gold Glow Behind Hero */}
        <div className="pointer-events-none absolute -top-24 right-1/4 h-96 w-96 rounded-full bg-[#F5A623]/10 blur-[130px]" />

        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column */}
            <div className="lg:col-span-6 space-y-6">
              <div className="badge-gold">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Pro trading signals · One-tap execution
              </div>

              <h1 className="text-4xl sm:text-3xl lg:text-[46px] font-black tracking-tight leading-[1.08] text-white">
                Trade global markets,{" "}
                <span className="block text-[#F5A623]">
                  one tap at a time
                </span>
              </h1>

              <p className="text-sm sm:text-base lg:text-lg text-slate-400 leading-relaxed max-w-xl">
                UltimaxFX delivers professional trading signals across Forex,
                Stocks, Indices, Commodities &amp; Crypto. Fund your Signals
                pool, tap to trade each live signal, and profit is paid straight
                to your wallet — with no earnings cap.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <a
                  href="/register"
                  className="btn-gold-glow inline-flex items-center gap-1.5 rounded-xl px-6 py-3.5 text-sm sm:text-base"
                >
                  Open Account <ChevronRight className="h-4 w-4" />
                </a>

                <a
                  href="#live-prices"
                  className="btn-dark-gold inline-flex items-center gap-1.5 rounded-xl px-6 py-3.5 text-sm sm:text-base"
                >
                  View live prices <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
            </div>

            {/* Right Column: Golden-Framed Live TradingView Chart */}
            <div className="lg:col-span-6">
              <div className="card-gold-frame rounded-2xl p-2 sm:p-2.5">
                <HeroTradingViewChart />
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
        <div className="h-px w-full bg-[#141B2B]" />
      </div>

      {/* 4. MARKETS SECTION */}
      <section id="markets" className="py-10 sm:py-12">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
          <div className="badge-gold mb-4">MARKETS</div>
          <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white">
            One account, every major market
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-400 max-w-2xl">
            Gain exposure to the world&apos;s most-traded instruments through a
            single, transparent platform.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {MARKET_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="card-obsidian rounded-2xl p-6">
                  <div className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/25 text-[#F5A623]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-lg font-bold text-white">{card.title}</h3>
                  <p className="mt-2 text-sm text-slate-400 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. LIVE PRICES SECTION */}
      <section id="live-prices" className="py-10 sm:py-12">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
          <div className="badge-gold mb-4">LIVE MARKET DATA</div>
          <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white">
            Real-time prices, streamed live
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-400 max-w-2xl">
            The same market data our desk trades on — updated in real time,
            right here.
          </p>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Main Chart & Watchlist Card */}
            <div className="lg:col-span-7 card-gold-frame rounded-2xl p-4 sm:p-5">
              {/* Category Tabs */}
              <div className="flex items-center gap-6 border-b border-[#1B2438] pb-3 mb-4 overflow-x-auto no-scrollbar">
                {LIVE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveMarketTab(tab.id)}
                    className={`relative pb-2 text-sm font-bold whitespace-nowrap transition ${
                      activeMarketTab === tab.id
                        ? "text-[#F5A623]"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {tab.label}
                    {activeMarketTab === tab.id && (
                      <span className="absolute bottom-[-13px] left-0 right-0 h-0.5 bg-[#F5A623] rounded-full" />
                    )}
                  </button>
                ))}
              </div>

              <LiveMarketMainChart symbol={currentTab.symbol} />

              {/* Watchlist Table */}
              <div className="mt-4 overflow-x-auto rounded-xl border border-[#182032] bg-[#080C14]">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#182032] text-slate-400">
                      <th className="py-1.5 px-2.5 font-semibold">Name</th>
                      <th className="py-1.5 px-2.5 font-semibold text-right">Value</th>
                      <th className="py-1.5 px-2.5 font-semibold text-right">Change</th>
                      <th className="py-1.5 px-2.5 font-semibold text-right">Chg%</th>
                      <th className="py-1.5 px-2.5 font-semibold text-right hidden sm:table-cell">Open</th>
                      <th className="py-1.5 px-2.5 font-semibold text-right hidden sm:table-cell">High</th>
                      <th className="py-1.5 px-2.5 font-semibold text-right hidden sm:table-cell">Low</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#141B2B]">
                    {currentTab.rows.map((row) => (
                      <tr key={row.name} className="hover:bg-white/[0.02]">
                        <td className="py-1.5 px-2.5 font-bold text-white">
                          {row.name}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-semibold text-slate-200">
                          {row.value}
                        </td>
                        <td
                          className={`py-1.5 px-2.5 text-right font-semibold ${
                            row.up ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {row.change}
                        </td>
                        <td
                          className={`py-1.5 px-2.5 text-right font-semibold ${
                            row.up ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          {row.pct}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-slate-400 hidden sm:table-cell">
                          {row.open}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-slate-400 hidden sm:table-cell">
                          {row.high}
                        </td>
                        <td className="py-1.5 px-2.5 text-right text-slate-400 hidden sm:table-cell">
                          {row.low}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right 3 Stacked Mini Cards */}
            <div className="lg:col-span-5 space-y-2.5">
              <MiniSymbolCard title="EUR/USD" tag="FX" symbol="FX:EURUSD" />
              <MiniSymbolCard title="Gold" tag="COMMODITY" symbol="OANDA:XAUUSD" />
              <MiniSymbolCard title="Apple" tag="STOCK" symbol="NASDAQ:AAPL" />
            </div>
          </div>
        </div>
      </section>

      {/* 6. HOW IT WORKS SECTION */}
      <section id="how-it-works" className="py-10 sm:py-12">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
          <div className="badge-gold mb-4">HOW IT WORKS</div>
          <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white max-w-xl leading-tight">
            Start earning from the markets in{" "}
            <span className="text-[#F5A623]">four steps</span>
          </h2>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {HOW_IT_WORKS_STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="card-obsidian rounded-2xl p-6">
                  <div className="flex items-center justify-between mb-6">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/25 text-[#F5A623]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-2xl font-black text-slate-700/80">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-white">{step.title}</h3>
                  <p className="mt-2.5 text-sm text-slate-400 leading-relaxed">
                    {step.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. WHY UltimaxFX SECTION */}
      <section className="py-10 sm:py-12">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
          <div className="badge-gold mb-4">WHY UltimaxFX</div>
          <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white">
            A trading partner built on trust
          </h2>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {WHY_ULTIMAX_CARDS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="card-obsidian rounded-2xl p-6 flex items-start gap-4"
                >
                  <div className="shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/25 text-[#F5A623]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. ACCOUNT TYPES SECTION */}
      <section id="accounts" className="py-12 sm:py-16">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12 text-center">
          <div className="badge-gold mb-3">ACCOUNT TYPES</div>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            Choose your starting tier
          </h2>
          <p className="mt-2 text-sm sm:text-base text-slate-400 max-w-2xl mx-auto">
            Every account trades the same live signals with no earnings cap —
            pick your entry point.
          </p>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-6 max-w-5xl mx-auto">
            {/* Standard Tier */}
            <div className="card-obsidian rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-between text-center">
              <div className="flex flex-col items-center w-full">
                <div className="h-36 w-36 rounded-full border border-[#F5A623]/35 bg-[#080C14] flex flex-col items-center justify-center shadow-[0_0_25px_rgba(245,166,35,0.1)] mb-6">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Standard
                  </span>
                  <span className="mt-1 text-base font-extrabold text-white">
                    $50 – $999
                  </span>
                  <span className="mt-1 text-2xl font-black text-[#F5A623]">
                    2+
                  </span>
                  <span className="text-[11px] text-slate-400">signals / day</span>
                </div>

                <ul className="space-y-2.5 text-sm text-slate-300 inline-block text-left">
                  {[
                    "Guaranteed daily trading signals",
                    "All 5 asset classes",
                    "Uncapped signals earnings",
                    "1% referral pool bonus",
                    "USDT (BEP20) deposits & withdrawals",
                  ].map((feat) => (
                    <li key={feat} className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href="/register"
                className="btn-dark-gold mt-7 inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-3 text-sm"
              >
                Open account <ChevronRight className="h-4 w-4" />
              </a>
            </div>

            {/* Prime Tier (Most Popular + Golden Glow + Circle) */}
            <div className="card-gold-frame rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-between text-center">
              <div className="flex flex-col items-center w-full">
                <span className="inline-block rounded-full bg-[#F5A623] px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#07090F] mb-4">
                  Most popular
                </span>

                <div className="h-36 w-36 rounded-full border-2 border-[#F5A623]/70 bg-[#090D17] flex flex-col items-center justify-center shadow-[0_0_32px_rgba(245,166,35,0.24)] mb-6">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#F5A623]">
                    Prime
                  </span>
                  <span className="mt-1 text-sm font-extrabold text-white">
                    $1,000 and above
                  </span>
                  <span className="mt-1 text-2xl font-black text-[#F5A623]">
                    2+
                  </span>
                  <span className="text-[11px] text-slate-400">signals / day</span>
                </div>

                <ul className="space-y-2.5 text-sm text-slate-200 inline-block text-left">
                  {[
                    "Guaranteed daily trading signals",
                    "Higher earning potential",
                    "Priority withdrawals & support",
                    "Dedicated account guidance",
                    "Independent 28-day lock per pool top-up",
                  ].map((feat) => (
                    <li key={feat} className="flex items-center gap-2.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <a
                href="/register"
                className="btn-gold-glow mt-7 inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-3 text-sm"
              >
                Open account <ChevronRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 9. SIGNALS POOL CALCULATOR SECTION */}
      <section id="signals-pool" className="py-10 sm:py-12">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
          <div className="badge-gold mb-4">SIGNALS POOL</div>
          <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white">
            See how your Signals pool can grow
          </h2>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Calculator Controls */}
            <div className="lg:col-span-6 card-obsidian rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <label className="block text-sm font-medium text-slate-300">
                  Signals pool amount (USDT)
                </label>

                <div className="mt-3 flex items-center rounded-xl border border-[#242F47] bg-[#080C14] px-4 py-3.5 focus-within:border-[#F5A623]">
                  <span className="text-lg font-bold text-slate-400 mr-2">$</span>
                  <input
                    type="number"
                    min={500}
                    max={50000}
                    value={poolAmount}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setPoolAmount(isNaN(val) ? 500 : Math.max(0, val));
                    }}
                    className="w-full bg-transparent text-2xl font-black text-white outline-none"
                  />
                </div>

                <div className="mt-6">
                  <input
                    type="range"
                    min={500}
                    max={50000}
                    step={100}
                    value={Math.min(Math.max(poolAmount, 500), 50000)}
                    onChange={(e) => setPoolAmount(Number(e.target.value))}
                    className="gold-slider w-full"
                  />
                  <div className="mt-2 flex justify-between text-xs text-slate-400">
                    <span>$500</span>
                    <span>$50,000</span>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap gap-2.5">
                  {[500, 1000, 5000, 10000].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => setPoolAmount(preset)}
                      className={`rounded-xl px-4 py-2 text-xs font-bold border transition ${
                        poolAmount === preset
                          ? "border-[#F5A623] bg-[#F5A623]/15 text-[#F5A623]"
                          : "border-[#1F283D] bg-[#0B101B] text-slate-300 hover:border-slate-600"
                      }`}
                    >
                      ${preset.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Results Card */}
            <div className="lg:col-span-6 card-obsidian rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#1B2438] bg-[#090D16] p-4">
                  <p className="text-xs text-slate-400">
                    Guaranteed signals / day
                  </p>
                  <p className="mt-1.5 text-2xl font-black text-emerald-400">2</p>
                </div>
                <div className="rounded-xl border border-[#1B2438] bg-[#090D16] p-4">
                  <p className="text-xs text-slate-400">Earnings cap</p>
                  <p className="mt-1.5 text-2xl font-black text-emerald-400">
                    None
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-[#1B2438] bg-[#090D16] p-5">
                <p className="text-xs text-slate-400">
                  Capital back after lock (–20% bot fee)
                </p>
                <p className="mt-1.5 text-3xl font-black text-[#F5A623]">
                  ${capitalBackAfterLock}
                </p>
              </div>

              <p className="mt-4 text-xs text-slate-400 leading-relaxed">
                Signals earn with <strong className="text-white">no cap</strong>;
                profit is withdrawable anytime with no fee. Capital unlocks
                after 28 days + more than 56 trades and a 20% bot fee applies to
                capital. Signal returns vary — this is an illustration, not a
                guarantee.
              </p>

              <a
                href="/register"
                className="btn-gold-glow mt-6 inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-3.5 text-sm"
              >
                Open Account <ChevronRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 10. REFERRAL PROGRAM SECTION */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
          <div className="card-gold-frame rounded-3xl p-6 sm:p-10 lg:p-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="badge-gold">REFERRAL PROGRAM</div>
                <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white">
                  Invite traders, grow your pool
                </h2>
                <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
                  Introduce others to UltimaxFX and earn a bonus straight into
                  your Signals trading pool every time someone you invited funds
                  theirs.
                </p>

                <div className="rounded-2xl border border-[#1E273C] bg-[#090D16] p-5 text-center">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    DIRECT REFERRAL BONUS
                  </p>
                  <p className="mt-1 text-4xl font-black text-[#F5A623]">1%</p>
                  <p className="mt-1 text-xs text-slate-400">
                    of each referred signals deposit — into your pool
                  </p>
                </div>

                <div>
                  <a
                    href="#accounts"
                    className="btn-gold-glow inline-flex items-center gap-1.5 rounded-xl px-6 py-3 text-sm"
                  >
                    Start referring <ChevronRight className="h-4 w-4" />
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-2xl border border-[#1E273C] bg-[#090D16] p-6 sm:p-8">
                  <p className="text-xs sm:text-sm text-slate-400">
                    A trader you invited funds their pool with
                  </p>
                  <p className="mt-2 text-3xl sm:text-3xl font-black text-white">
                    $1,000
                  </p>

                  <div className="mt-5 flex items-center justify-between rounded-xl border border-[#1A2336] bg-[#0E1422] px-4 py-3.5">
                    <span className="text-xs sm:text-sm text-slate-300">
                      Bonus to your Signals pool
                    </span>
                    <span className="text-sm sm:text-base font-black text-emerald-400">
                      +$10
                    </span>
                  </div>

                  <p className="mt-4 text-xs text-slate-500">
                    Illustrative. The bonus tops up your trading pool on each
                    referred signals deposit.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 11. TRADERS TESTIMONIALS SECTION */}
      <section className="py-10 sm:py-12">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
          <div className="badge-gold mb-4">TRADERS</div>
          <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white">
            Trusted by traders worldwide
          </h2>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                initial: "D",
                name: "Daniel M.",
                role: "Forex trader, UK",
                quote:
                  "The signals come in daily and I trade them in one tap — profit lands straight in my wallet. Effortless.",
              },
              {
                initial: "A",
                name: "Amara O.",
                role: "Investor, Nigeria",
                quote:
                  "I wanted market exposure without staring at charts all day. UltimaxFX sends the signals — I just tap to trade.",
              },
              {
                initial: "W",
                name: "Wei L.",
                role: "Prime member, Singapore",
                quote:
                  "USDT deposits and withdrawals are instant, my profit is withdrawable anytime, and there's no cap on what I can earn.",
              },
            ].map((t) => (
              <div
                key={t.name}
                className="card-obsidian rounded-2xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center gap-1 text-[#F5A623] mb-4">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-[#F5A623]" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    &ldquo;{t.quote}&rdquo;
                  </p>
                </div>

                <div className="mt-6 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F5A623] text-sm font-black text-[#07090F]">
                    {t.initial}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">{t.name}</p>
                    <p className="text-xs text-slate-400">{t.role}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 12. GLOBAL MARKETS BORDERLESS BANNER */}
      <section className="relative py-12 sm:py-16 overflow-hidden border-y border-[#141B2B]">
        <div
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(245, 166, 35, 0.16) 0%, rgba(12, 18, 32, 0.4) 45%, #07090F 80%)",
          }}
        />
        <div className="relative mx-auto max-w-3xl px-4 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#242F47] bg-[#0D1320]/90 px-4 py-1.5 text-xs font-semibold text-slate-200 mb-5">
            <Globe className="h-3.5 w-3.5 text-[#F5A623]" />
            Global markets, borderless access
          </div>

          <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white leading-tight">
            Trade the world&apos;s markets from anywhere
          </h2>

          <p className="mt-4 text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
            All you need is USDT and a wallet. Deposits and withdrawals settle
            on-chain, 24/7, wherever you are.
          </p>

          <div className="mt-8">
            <a
              href="#accounts"
              className="btn-gold-glow inline-flex items-center gap-1.5 rounded-xl px-7 py-3.5 text-sm sm:text-base"
            >
              Open Account <ChevronRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </section>

      {/* 13. FAQ SECTION */}
      <section id="faq" className="py-10 sm:py-14">
        <div className="mx-auto max-w-3xl px-4 sm:px-8 lg:px-12">
          <div className="text-center">
            <div className="badge-gold mb-4">FAQ</div>
            <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white">
              Questions, answered
            </h2>
          </div>

          <div className="mt-10 space-y-3.5">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={item.q}
                  className={`rounded-2xl border transition-all ${
                    isOpen
                      ? "border-[#F5A623]/45 bg-[#0D121E]"
                      : "border-[#1A2234] bg-[#0B0F19] hover:border-[#28344E]"
                  }`}
                >
                  <button
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between px-5 sm:px-6 py-4.5 text-left"
                  >
                    <span className="text-sm sm:text-base font-bold text-white pr-4">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[#F5A623] transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-5 text-sm text-slate-400 leading-relaxed border-t border-[#161E30] pt-3.5">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 14. PRE-FOOTER CTA BANNER */}
      <section className="pb-16 sm:pb-24">
        <div className="mx-auto max-w-5xl px-4 sm:px-8 lg:px-12">
          <div
            className="rounded-3xl border border-[#1E273C] p-8 sm:p-14 text-center"
            style={{
              background:
                "radial-gradient(circle at 15% 20%, rgba(245, 166, 35, 0.16), transparent 45%), radial-gradient(circle at 85% 80%, rgba(30, 58, 138, 0.22), transparent 50%), #0B0F1A",
            }}
          >
            <h2 className="text-3xl sm:text-3xl font-black tracking-tight text-white">
              Start trading the markets today
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-400 max-w-lg mx-auto">
              Fund your pool, trade live signals in one tap, and earn with no
              cap.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
              <a
                href="/register"
                className="btn-gold-glow inline-flex items-center gap-1.5 rounded-xl px-6 py-3 text-sm"
              >
                Open Account <ChevronRight className="h-4 w-4" />
              </a>
              <Link
                href="/signin"
                className="rounded-xl border border-[#263149] bg-[#111726] px-6 py-3 text-sm font-semibold text-white hover:border-[#F5A623]/50 transition"
              >
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 15. FOOTER */}
      <footer className="border-t border-[#141B2B] bg-[#06080E] pt-14 pb-10">
        <div className="mx-auto max-w-[1380px] px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12">
            {/* Brand Column */}
            <div className="md:col-span-5 space-y-2.5">
              <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5A623]/40 bg-[#F5A623]/10 overflow-hidden p-1 shrink-0">
                    <img src="/brand-logo.png" alt="UltimaxFX" className="w-full h-full object-contain" />
                  </div>
                <span className="text-xl font-black tracking-tight text-white">
                  Ultimax<span className="text-[#F5A623]">FX</span>
                </span>
              </div>

              <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
                Professional trading signals across global markets — one-tap
                execution and transparent on-chain payouts.
              </p>
            </div>

            {/* Links Columns */}
            <div className="md:col-span-7 grid grid-cols-3 gap-6 text-sm">
              <div>
                <h4 className="font-bold text-white mb-3.5">Platform</h4>
                <ul className="space-y-2.5 text-slate-400">
                  <li>
                    <a href="#markets" className="hover:text-[#F5A623]">
                      Markets
                    </a>
                  </li>
                  <li>
                    <a href="#live-prices" className="hover:text-[#F5A623]">
                      Live prices
                    </a>
                  </li>
                  <li>
                    <a href="#how-it-works" className="hover:text-[#F5A623]">
                      How it works
                    </a>
                  </li>
                  <li>
                    <a href="#accounts" className="hover:text-[#F5A623]">
                      Accounts
                    </a>
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-white mb-3.5">Account</h4>
                <ul className="space-y-2.5 text-slate-400">
                  <li>
                    <a href="#accounts" className="hover:text-[#F5A623]">
                      Sign in
                    </a>
                  </li>
                  <li>
                    <a href="#accounts" className="hover:text-[#F5A623]">
                      Open account
                    </a>
                  </li>
                  <li>
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-white mb-3.5">Support</h4>
                <ul className="space-y-2.5 text-slate-400">
                  <li>
                    <a href="#faq" className="hover:text-[#F5A623]">
                      FAQ
                    </a>
                  </li>
                  <li>
                    <a href="#top" className="hover:text-[#F5A623]">
                      Contact
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="border-t border-[#141B2B] pt-6 space-y-2 text-xs text-slate-500">
            <p>© 2026 UltimaxFX. All rights reserved.</p>
            <p>
              Trading involves risk. Returns are subject to the company&apos;s
              terms and conditions. Live market data is shown for illustration
              only. Please invest responsibly.
            </p>
          </div>
        </div>
      </footer>

      {/* Mobile Native APK Bottom Bar & APK Download Modal */}
      <MobileBottomNav />
      <MobileAutoApkPopup />
    </div>
  );
}
