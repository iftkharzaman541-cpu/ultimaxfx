"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type TabId =
  | "dashboard" | "signals" | "builder" | "earnings" | "transactions"
  | "referrals" | "offers" | "wallet" | "verification" | "profile"
  | "support" | "settings" | "app";

interface UserProfile {
  id: number; full_name: string; username: string; email: string; phone: string;
  country: string; created_at: string; trading_pool: number; withdrawable_balance: number;
  total_earnings: number; profit_earnings: number; bonuses: number; builder_salary: number;
  total_deposited: number; total_withdrawn: number; email_verified: boolean;
  kyc_status: string; withdrawal_wallet: string; withdrawal_wallet_label: string;
  has_pin: boolean; two_fa_enabled: boolean; telegram_connected: boolean;
  ultimax_ai_enabled: boolean; referral_code: string; notify_email: boolean;
  notify_payout: boolean; notify_referral: boolean;
}

const BUILDER_RANKS = [
  { rank: 1, name: "Builder", bonus: "+1 signal/day", req: "5 direct referrals who each funded at least $500 in one go", target: 5, salary: 50 },
  { rank: 2, name: "Pro Builder", bonus: "+1 signal/day", req: "3 direct referrals who are Builders", target: 3, salary: 100 },
  { rank: 3, name: "Elite Builder", bonus: "+1 signal/day", req: "5 direct referrals who are Builders", target: 5, salary: 150 },
  { rank: 4, name: "Master Builder", bonus: "", req: "7 direct referrals who are Builders", target: 7, salary: 200 },
  { rank: 5, name: "Director", bonus: "", req: "5 direct referrals who are Pro Builders", target: 5, salary: 300 },
  { rank: 6, name: "Ambassador", bonus: "", req: "5 direct referrals who are Elite Builders", target: 5, salary: 500 },
  { rank: 7, name: "Legend", bonus: "+2 signals/day", req: "5 direct referrals who are Directors", target: 5, salary: 1000 },
  { rank: 8, name: "Crown Titan", bonus: "+3 signals/day", req: "5 direct referrals who are Ambassadors", target: 5, salary: 2500 },
];

const FAQ_ITEMS = [
  { q: "How do the trading signals work?", a: "You get guaranteed signals every day at set times across Forex, stocks, indices, commodities and crypto, with more unlocked as your team grows. Tap a live signal to open a position from your pool — it settles automatically, profit goes to your wallet and your capital returns to the pool to trade again." },
  { q: "Is there an earnings cap?", a: "Yes — you can earn up to 300% of your trading capital. Your progress is shown on the dashboard, and funding more capital raises the cap." },
  { q: "Can I fund my pool more than once?", a: "Yes. You can top up your Signals trading pool anytime — it simply adds to your trading capital. Each funding has its own 28-day unlock window." },
  { q: "How much is the referral bonus?", a: "Earn 7% / 2% / 1% across your first 3 levels of referrals when they fund their Signals trading pool — paid straight into your withdrawable balance." },
  { q: "How do deposits and withdrawals work?", a: "Both use USDT on the BEP20 (BNB Smart Chain) network. Deposits fund your Signals pool automatically on-chain. Withdrawals require completed KYC, a withdrawal PIN and a saved address. Signal profit is withdrawable anytime; your pool capital unlocks after 28 days and more than 56 trades, and a 20% bot fee applies to capital withdrawals." },
  { q: "What is the bot fee?", a: "A 20% fee applies only when you withdraw your pool capital (you receive 80%) — it covers running the trading engine. Signal profit has no bot fee." },
];

const MARKET_DATA: Record<string, Array<{ pair: string; name: string; price: string; change: string; up: boolean }>> = {
  Forex: [
    { pair: "EURUSD", name: "Euro / U.S. Dollar", price: "1.08903", change: "-0.67%", up: false },
    { pair: "GBPUSD", name: "British Pound / U.S. Dollar", price: "1.30241", change: "-0.44%", up: false },
    { pair: "USDJPY", name: "U.S. Dollar / Japanese Yen", price: "159.108", change: "+0.36%", up: true },
    { pair: "XAUUSD", name: "Gold Spot / U.S. Dollar", price: "3,651.82", change: "+3.21%", up: true },
  ],
  Indices: [
    { pair: "US500", name: "S&P 500 Index", price: "7,234.10", change: "+1.18%", up: true },
    { pair: "NAS100", name: "US Tech 100", price: "24,890.50", change: "+1.64%", up: true },
    { pair: "GER40", name: "DAX Performance", price: "21,412.80", change: "-0.22%", up: false },
  ],
  Stocks: [
    { pair: "NVDA", name: "NVIDIA Corporation", price: "184.60", change: "+2.85%", up: true },
    { pair: "AAPL", name: "Apple Inc.", price: "248.15", change: "+0.74%", up: true },
    { pair: "TSLA", name: "Tesla Inc.", price: "342.90", change: "-1.12%", up: false },
  ],
  Crypto: [
    { pair: "BTCUSDT", name: "Bitcoin / Tether", price: "61,428.76", change: "+1.00%", up: true },
    { pair: "ETHUSDT", name: "Ethereum / Tether", price: "3,412.40", change: "+2.15%", up: true },
    { pair: "BNBUSDT", name: "BNB / Tether", price: "648.90", change: "+0.92%", up: true },
  ],
};

const DEPOSIT_WALLET_BEP20 = "0x8A9F4c7129E0B3e5C4a9F881D740E392C7B5A120";
const DEPOSIT_WALLET_TRC20 = "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE";

export default function DashboardShell({ initialTab = "dashboard" }: { initialTab?: TabId }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  useEffect(() => { setActiveTab(initialTab); }, [initialTab]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [locks, setLocks] = useState<any[]>([]);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [showTelegramBanner, setShowTelegramBanner] = useState(true);
  const [show2FABanner, setShow2FABanner] = useState(true);
  const [marketCategory, setMarketCategory] = useState<"Forex" | "Indices" | "Stocks" | "Crypto">("Forex");
  const [marketTimeframe, setMarketTimeframe] = useState("1Y");
  const [signalTimeframe, setSignalTimeframe] = useState("1H");
  const [signalBottomTab, setSignalBottomTab] = useState<"open" | "history">("open");
  const [referralSubTab, setReferralSubTab] = useState<"direct" | "team">("direct");
  const [txTypeFilter, setTxTypeFilter] = useState("All Types");
  const [txStatusFilter, setTxStatusFilter] = useState("All Statuses");
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [appPlatform, setAppPlatform] = useState<"android" | "iphone">("android");

  const [fundModal, setFundModal] = useState<{ open: boolean; boostTier: string }>({ open: false, boostTier: "Standard Pool" });
  const [withdrawModal, setWithdrawModal] = useState(false);
  const [compoundModal, setCompoundModal] = useState(false);
  const [ticketModal, setTicketModal] = useState(false);

  const [depositNetwork, setDepositNetwork] = useState<"BEP20" | "TRC20">("BEP20");
  const [depositAmount, setDepositAmount] = useState("500");
  const [depositHash, setDepositHash] = useState("");
  const [withdrawSource, setWithdrawSource] = useState<"profit" | "capital">("profit");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawPin, setWithdrawPin] = useState("");
  const [compoundAmount, setCompoundAmount] = useState("");
  const [compoundTerm, setCompoundTerm] = useState(30);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");

  const [emailCodeSent, setEmailCodeSent] = useState(false);
  const [emailOtp, setEmailOtp] = useState("");
  const [kycDocType, setKycDocType] = useState("Passport");
  const [kycDocNumber, setKycDocNumber] = useState("");
  const [kycFrontName, setKycFrontName] = useState("");
  const [kycBackName, setKycBackName] = useState("");
  const [kycFrontData, setKycFrontData] = useState("");
  const [kycBackData, setKycBackData] = useState("");

  const handleKycImagePick = (file: File | undefined, side: "front" | "back") => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1100;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          if (side === "front") { setKycFrontName(file.name); setKycFrontData(dataUrl); }
          else { setKycBackName(file.name); setKycBackData(dataUrl); }
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  };
  const [profileFullName, setProfileFullName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileCountry, setProfileCountry] = useState("");
  const [walletLabel, setWalletLabel] = useState("");
  const [walletAddress, setWalletAddress] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwCodeSent, setPwCodeSent] = useState(false);
  const [pwCode, setPwCode] = useState("");
  const [newEmailInput, setNewEmailInput] = useState("");
  const [emailChangeCodeSent, setEmailChangeCodeSent] = useState(false);
  const [emailChangeCode, setEmailChangeCode] = useState("");
  const [prefLang, setPrefLang] = useState("English");
  const [notifyEmailState, setNotifyEmailState] = useState(true);
  const [notifyPayoutState, setNotifyPayoutState] = useState(true);
  const [notifyRefState, setNotifyRefState] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const notify = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const loadDashboard = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store", signal: controller.signal });
      const data = await res.json();
      if (data.user) {
        setUser(data.user);
        setProfileFullName(data.user.full_name || "");
        setProfilePhone(data.user.phone || "");
        setProfileCountry(data.user.country || "Pakistan");
      }
      setTransactions(data.transactions || []);
      setReferrals(data.referrals || []);
      setTickets(data.tickets || []);
      setLocks(data.locks || []);
    } catch {
      setUser((prev) => prev || {
        id: 0, full_name: "Ultimax Trader", username: "UltimaxFX_Pro", email: "trader@ultimaxfx.com",
        phone: "", country: "Pakistan", created_at: new Date().toISOString(), trading_pool: 0,
        withdrawable_balance: 0, total_earnings: 0, profit_earnings: 0, bonuses: 0,
        builder_salary: 0, total_deposited: 0, total_withdrawn: 0, email_verified: false,
        kyc_status: "Unverified", withdrawal_wallet: "", withdrawal_wallet_label: "",
        has_pin: false, two_fa_enabled: false, telegram_connected: false,
        ultimax_ai_enabled: false, referral_code: "UFX8842X", notify_email: true,
        notify_payout: true, notify_referral: true
      });
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  };

  useEffect(() => { loadDashboard(); }, []);

  const runAction = async (action: string, payload: Record<string, any> = {}, onSuccess?: () => void) => {
    if (!user) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/dashboard/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, userId: user.id, payload }),
      });
      const data = await res.json();
      if (!res.ok) notify("error", data.error || "Request failed.");
      else {
        notify("success", data.message || "Updated successfully.");
        await loadDashboard();
        if (onSuccess) onSuccess();
      }
    } catch {
      notify("error", "Network error while processing action.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/signin");
  };

  const copyText = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt);
    notify("success", `${label} copied to clipboard!`);
  };

  const openFundWithPreset = (amount: string, boostTier: string) => {
    setDepositAmount(amount);
    setFundModal({ open: true, boostTier });
  };

  const navItems: Array<{ id: TabId; label: string; icon: string }> = [
    { id: "dashboard", label: "Dashboard", icon: "⊞" },
    { id: "signals", label: "Signals", icon: "◉" },
    { id: "builder", label: "Builder Incentive", icon: "🏆" },
    { id: "earnings", label: "Earnings", icon: "📈" },
    { id: "transactions", label: "Transactions", icon: "⇄" },
    { id: "referrals", label: "Referrals", icon: "👥" },
    { id: "offers", label: "Offers", icon: "🎁" },
    { id: "wallet", label: "Wallet", icon: "💳" },
    { id: "verification", label: "Verification", icon: "🛡" },
    { id: "profile", label: "Profile", icon: "👤" },
    { id: "support", label: "Support", icon: "🎧" },
    { id: "settings", label: "Settings", icon: "⚙" },
    { id: "app", label: "Get the App", icon: "⬇" },
  ];

  const totalAssets = (user?.trading_pool || 0) + (user?.withdrawable_balance || 0);
  const kycStepsDone = (user?.email_verified ? 1 : 0) + (user?.kyc_status === "Verified" ? 1 : 0);
  const capPercent = user && user.trading_pool > 0 ? Math.min(300, Math.round((user.total_earnings / user.trading_pool) * 100)) : 0;
  const referralUrl = `https://ultimaxfx.com/register?ref=${user?.referral_code || "UFX8842X"}`;
  const initials = (user?.username || "UF").slice(0, 2).toUpperCase();

  const filteredTransactions = transactions.filter((t) => {
    const typeMatch = txTypeFilter === "All Types" || t.type === txTypeFilter;
    const statusMatch = txStatusFilter === "All Statuses" || t.status === txStatusFilter;
    return typeMatch && statusMatch;
  });

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-[#07090F] flex flex-col items-center justify-center text-white">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#F5A623] to-[#C87D0A] flex items-center justify-center shadow-[0_0_35px_rgba(245,166,35,0.45)] animate-pulse mb-4">
          <span className="text-2xl font-black text-[#07090F]">U</span>
        </div>
        <p className="text-sm tracking-widest uppercase text-[#F5A623] font-semibold">Loading UltimaxFX Terminal...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07090F] text-slate-100 flex font-sans selection:bg-[#F5A623] selection:text-[#07090F]">
      <style jsx global>{`
        @keyframes pulseGold {
          0%, 100% { box-shadow: 0 0 18px rgba(245, 166, 35, 0.28); }
          50% { box-shadow: 0 0 32px rgba(245, 166, 35, 0.55); }
        }
        @keyframes floatSlow {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }
        .ufx-card {
          background: linear-gradient(180deg, rgba(16, 21, 34, 0.95) 0%, rgba(11, 15, 25, 0.99) 100%);
          border: 1px solid rgba(245, 166, 35, 0.16);
          transition: border-color 0.25s ease, transform 0.25s ease, box-shadow 0.25s ease;
        }
        .ufx-card:hover {
          border-color: rgba(245, 166, 35, 0.38);
          box-shadow: 0 12px 32px -12px rgba(0, 0, 0, 0.8);
        }
        .ufx-gold-btn {
          background: linear-gradient(135deg, #F5A623 0%, #D9820B 100%);
          color: #07090F;
          font-weight: 700;
          box-shadow: 0 6px 22px rgba(245, 166, 35, 0.34);
          transition: all 0.2s ease;
        }
        .ufx-gold-btn:hover {
          filter: brightness(1.08);
          transform: translateY(-1px);
          box-shadow: 0 10px 28px rgba(245, 166, 35, 0.52);
        }
        .ufx-float { animation: floatSlow 3.5s infinite ease-in-out; }
        .ufx-nav-scroll {
          overflow-y: auto;
          scroll-behavior: smooth;
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .ufx-nav-scroll::-webkit-scrollbar {
          display: none;
        }
      `}</style>

      {toast && (
        <div className={`fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 px-5 py-3.5 rounded-xl border text-sm font-medium shadow-2xl backdrop-blur-md ${toast.type === "success" ? "bg-[#0D1A14]/95 border-emerald-500/50 text-emerald-300" : "bg-[#1F0E12]/95 border-rose-500/50 text-rose-300"}`}>
          {toast.type === "success" ? "✓ " : "⚠ "}{toast.text}
        </div>
      )}

      {mobileMenuOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-40 lg:hidden" onClick={() => setMobileMenuOpen(false)} />
      )}

      <aside className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#090D16] border-r border-[#F5A623]/18 flex flex-col justify-between overflow-hidden transition-transform duration-300 ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/[0.06] shrink-0">
          <div onClick={() => setActiveTab("dashboard")} className="flex items-center gap-3 cursor-pointer group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#F5A623] to-[#B86E05] flex items-center justify-center shadow-[0_0_20px_rgba(245,166,35,0.45)] group-hover:scale-105 transition-transform">
              <span className="text-[#07090F] font-black text-lg">U</span>
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-wide text-white">ULTIMAX<span className="text-[#F5A623]">FX</span></span>
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-400 -mt-1">Pro Terminal</p>
            </div>
          </div>
          <button onClick={() => setMobileMenuOpen(false)} className="lg:hidden text-slate-400 hover:text-white p-1">✕</button>
        </div>

        <div className="flex-1 min-h-0 px-3.5 py-3 flex flex-col">
          <nav className="ufx-nav-scroll flex-1 space-y-1 pr-0.5">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveTab(item.id); setMobileMenuOpen(false); if (typeof window !== "undefined") window.history.pushState(null, "", item.id === "dashboard" ? "/dashboard" : `/dashboard/${item.id}`); }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${isActive ? "bg-gradient-to-r from-[#F5A623] to-[#D9820B] text-[#07090F] font-bold shadow-[0_4px_20px_rgba(245,166,35,0.38)]" : "text-slate-300 hover:text-white hover:bg-white/[0.04] border border-transparent hover:border-[#F5A623]/20"}`}
                >
                  <span className="text-base w-5 text-center">{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3.5 border-t border-white/[0.07] shrink-0">
          <button onClick={handleLogout} className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/30 transition-all">
            <span className="w-5 text-center">↪</span>
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-8">
        <header className="sticky top-0 z-30 bg-[#07090F]/92 backdrop-blur-md border-b border-[#F5A623]/18 px-4 md:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 rounded-xl bg-[#101522] border border-[#F5A623]/30 text-[#F5A623]">☰</button>
            <div>
              <p className="text-xs text-slate-400">Welcome Back,</p>
              <h1 className="text-base md:text-lg font-bold text-white tracking-tight">{user.username}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 md:gap-3">
            <button onClick={() => setActiveTab("wallet")} className="px-3.5 py-2 rounded-xl bg-[#111726] hover:bg-[#172035] border border-[#F5A623]/30 text-xs md:text-sm font-semibold text-white transition-all flex items-center gap-1.5">
              <span className="text-[#F5A623]">↓</span>
              <span>Start Trading</span>
            </button>
            <button onClick={() => setWithdrawModal(true)} className="ufx-gold-btn px-3.5 md:px-4 py-2 rounded-xl text-xs md:text-sm flex items-center gap-1.5">
              <span>↑</span>
              <span>Withdraw</span>
            </button>
            <button onClick={() => setActiveTab("support")} className="relative p-2.5 rounded-xl bg-[#111726] border border-white/10 hover:border-[#F5A623]/35 text-slate-300 hover:text-white transition-all">
              <span>🔔</span>
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#F5A623] text-[#07090F] text-[10px] font-extrabold flex items-center justify-center">2</span>
            </button>
            <button onClick={() => setActiveTab("profile")} className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-xl bg-[#111726] border border-[#F5A623]/25 hover:border-[#F5A623]/55 transition-all">
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#F5A623] to-[#C87D0A] text-[#07090F] font-extrabold text-xs flex items-center justify-center">{initials}</span>
              <span className="hidden sm:inline text-xs font-semibold text-slate-200 max-w-[110px] truncate">{user.username}</span>
              <span className="text-[10px] text-slate-400">▾</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 md:px-8 py-6 max-w-[1440px] w-full mx-auto space-y-6">
          {activeTab === "dashboard" && (
            <>
              {kycStepsDone < 2 && (
                <div className="rounded-2xl bg-gradient-to-r from-[#261A0B] via-[#171419] to-[#101522] border border-[#F5A623]/45 p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/40 flex items-center justify-center text-[#F5A623] shrink-0">🛡</div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Complete your account verification</h3>
                      <p className="text-xs text-slate-300 mt-0.5">Verify your email and identity to unlock withdrawals. ({kycStepsDone}/2 done)</p>
                    </div>
                  </div>
                  <button onClick={() => setActiveTab("verification")} className="ufx-gold-btn px-4 py-2 rounded-xl text-xs whitespace-nowrap">Verify &gt;</button>
                </div>
              )}

              {showTelegramBanner && (
                <div className="rounded-2xl bg-gradient-to-r from-[#0B1E2D] via-[#0F1826] to-[#101522] border border-sky-500/35 p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-400 shrink-0">✈</div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Trade signals on the go 🚀</h3>
                      <p className="text-xs text-slate-300 mt-0.5">⚡ Never miss a signal &nbsp;•&nbsp; 📈 Trade in one tap &nbsp;•&nbsp; 🔔 Instant deposit &amp; payout alerts</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a href="https://t.me/ultimaxfx_signals" target="_blank" rel="noreferrer" className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs">✈ Connect Telegram</a>
                    <button onClick={() => setShowTelegramBanner(false)} className="text-slate-400 hover:text-white px-2 py-1 text-xs">✕</button>
                  </div>
                </div>
              )}

              {show2FABanner && !user.two_fa_enabled && (
                <div className="rounded-2xl bg-gradient-to-r from-[#1D1810] to-[#101522] border border-[#F5A623]/30 p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/35 flex items-center justify-center text-[#F5A623] shrink-0">🔐</div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Secure your account with 2FA</h3>
                      <p className="text-xs text-slate-400 mt-0.5">Add an authenticator code to protect withdrawals &amp; PIN changes.</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setActiveTab("settings")} className="ufx-gold-btn px-4 py-2 rounded-xl text-xs">Enable</button>
                    <button onClick={() => setShow2FABanner(false)} className="text-slate-400 hover:text-white px-2 py-1 text-xs">✕</button>
                  </div>
                </div>
              )}

              <div className="ufx-card rounded-2xl px-4 py-3 flex items-center justify-between gap-4 overflow-x-auto text-xs whitespace-nowrap">
                <div className="flex items-center gap-6">
                  <span><strong className="text-slate-200">GBP/USD</strong> <span className="text-white font-mono">1.30262</span> <span className="text-rose-400">-0.01 (-0.42%)</span></span>
                  <span className="text-slate-700">|</span>
                  <span><strong className="text-slate-200">USD/JPY</strong> <span className="text-white font-mono">159.091</span> <span className="text-emerald-400">+0.57 (+0.36%)</span></span>
                  <span className="text-slate-700">|</span>
                  <span><strong className="text-[#F5A623]">Gold (XAU)</strong> <span className="text-white font-mono">3,651.820</span> <span className="text-emerald-400">+113.64 (+3.21%)</span></span>
                  <span className="text-slate-700">|</span>
                  <span><strong className="text-slate-200">S&amp;P 500</strong> <span className="text-white font-mono">7,234.1</span> <span className="text-emerald-400">+84.20 (+1.18%)</span></span>
                </div>
                <span className="px-2 py-0.5 rounded bg-[#F5A623]/15 text-[#F5A623] font-bold text-[10px]">LIVE FEED</span>
              </div>

              <div className="ufx-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white uppercase tracking-wider"><span className="text-[#F5A623] mr-2">◉</span>Signals</h2>
                  <button onClick={() => setActiveTab("signals")} className="text-xs font-semibold text-[#F5A623] hover:underline">Open &gt;</button>
                </div>
                <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-4 flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-full bg-[#F5A623]/10 border border-[#F5A623]/25 flex items-center justify-center text-[#F5A623]">📡</div>
                  <div>
                    <p className="text-sm font-semibold text-white">No signals available right now</p>
                    <p className="text-xs text-slate-400">New signals are published throughout the day — check back soon.</p>
                  </div>
                </div>
              </div>

              <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-5">
                <div>
                  <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold">TOTAL ASSETS</p>
                  <p className="text-3xl md:text-4xl font-extrabold text-white mt-1">${totalAssets.toFixed(2)}</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-4">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">TRADING POOL</p>
                    <p className="text-xl font-bold text-white mt-1">${user.trading_pool.toFixed(2)}</p>
                  </div>
                  <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-4">
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">WITHDRAWABLE</p>
                    <p className="text-xl font-bold text-emerald-400 mt-1">${user.withdrawable_balance.toFixed(2)}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button onClick={() => openFundWithPreset("500", "Standard Pool")} className="ufx-gold-btn py-3 rounded-xl text-sm">↓ Fund</button>
                  <button onClick={() => setWithdrawModal(true)} className="py-3 rounded-xl bg-[#111726] hover:bg-[#172035] border border-white/15 text-sm font-semibold text-white">↑ Withdraw</button>
                  <button onClick={() => setCompoundModal(true)} className="py-3 rounded-xl bg-[#17130C] hover:bg-[#231B0E] border border-[#F5A623]/40 text-sm font-semibold text-[#F5A623]">⇄ Compound</button>
                </div>
                <p className="text-xs text-slate-400">Compound locks your profit back into the pool for a term you choose.</p>
              </div>

              <div className="ufx-card rounded-2xl p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-3 max-w-xl">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/40 flex items-center justify-center text-[#F5A623] text-lg">🤖</div>
                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-base font-bold text-white">UltimaxAI</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${user.ultimax_ai_enabled ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-slate-800 text-slate-400 border border-white/10"}`}>
                          {user.ultimax_ai_enabled ? "ON" : "OFF"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">Autonomous signal trading</p>
                    </div>
                  </div>
                  <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
                    Takes every signal you qualify for the moment it goes live — running on our servers, so it trades while you sleep.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {user.trading_pool > 0 ? (
                      <button onClick={() => runAction("toggle_ai")} disabled={submitting} className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs">
                        {user.ultimax_ai_enabled ? "Pause UltimaxAI" : "Activate UltimaxAI"}
                      </button>
                    ) : (
                      <button onClick={() => openFundWithPreset("500", "Standard Pool")} className="px-4 py-2.5 rounded-xl bg-[#2A1D0D] border border-[#F5A623]/40 text-[#F5A623] font-bold text-xs">
                        Fund your pool first
                      </button>
                    )}
                    <span className="text-xs text-slate-400">one-off · 10% of capital</span>
                  </div>
                </div>
                <div className="hidden md:flex items-center justify-center pr-6 ufx-float">
                  <svg width="160" height="110" viewBox="0 0 160 110" fill="none">
                    <line x1="25" y1="85" x2="75" y2="55" stroke="#F5A623" strokeWidth="1.5" strokeOpacity="0.6" />
                    <line x1="75" y1="55" x2="130" y2="25" stroke="#38BDF8" strokeWidth="1.5" strokeOpacity="0.5" />
                    <line x1="75" y1="55" x2="140" y2="85" stroke="#F5A623" strokeWidth="1.5" strokeOpacity="0.6" />
                    <circle cx="25" cy="85" r="4" fill="#F5A623" />
                    <circle cx="75" cy="55" r="7" fill="#F5A623" />
                    <circle cx="130" cy="25" r="4" stroke="#38BDF8" strokeWidth="2" fill="#07090F" />
                    <circle cx="140" cy="85" r="4" stroke="#38BDF8" strokeWidth="2" fill="#07090F" />
                  </svg>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="ufx-card rounded-2xl p-5 flex items-center gap-4">
                  <div className="w-11 h-11 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/30 flex items-center justify-center text-[#F5A623] font-bold">↗</div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">TOTAL EARNINGS</p>
                    <p className="text-2xl font-extrabold text-white">${user.total_earnings.toFixed(2)}</p>
                    <p className="text-xs text-emerald-400">All Time Earnings</p>
                  </div>
                </div>
                <div className="ufx-card rounded-2xl p-5 flex items-center gap-4">
                  <div className="w-11 h-11 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/30 flex items-center justify-center text-[#F5A623] font-bold">$</div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">AVAILABLE BALANCE</p>
                    <p className="text-2xl font-extrabold text-white">${user.withdrawable_balance.toFixed(2)}</p>
                    <p className="text-xs text-emerald-400">Available to Withdraw</p>
                  </div>
                </div>
                <div className="ufx-card rounded-2xl p-5 flex items-center gap-4">
                  <div className="w-11 h-11 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/30 flex items-center justify-center text-[#F5A623] font-bold">👥</div>
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">BONUSES</p>
                    <p className="text-2xl font-extrabold text-white">${user.bonuses.toFixed(2)}</p>
                    <p className="text-xs text-emerald-400">Referral &amp; rank bonuses</p>
                  </div>
                </div>
              </div>

              <div onClick={() => setActiveTab("builder")} className="ufx-card rounded-2xl p-5 cursor-pointer space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/35 flex items-center justify-center text-[#F5A623]">🏆</div>
                    <div>
                      <p className="text-xs text-slate-400">RANK <strong className="text-[#F5A623] text-sm ml-1">Starter</strong></p>
                      <p className="text-xs text-slate-400">Next: <strong className="text-slate-200">Builder</strong> — {Math.max(0, 5 - referrals.length)} to go</p>
                    </div>
                  </div>
                  <span className="text-slate-400 text-sm">&gt;</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-[#F5A623] to-amber-300" style={{ width: `${Math.min(100, (referrals.length / 5) * 100)}%` }} />
                  </div>
                  <span className="text-xs font-bold text-[#F5A623]">{Math.min(100, Math.round((referrals.length / 5) * 100))}%</span>
                </div>
              </div>

              <div className="ufx-card rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center gap-6">
                <div className="w-32 h-32 rounded-full border-[10px] border-slate-800 flex flex-col items-center justify-center shrink-0 mx-auto lg:mx-0">
                  <span className="text-2xl font-extrabold text-[#F5A623]">{capPercent}%</span>
                  <span className="text-[11px] text-slate-400">of capital</span>
                </div>
                <div className="flex-1 space-y-4">
                  <div>
                    <h3 className="text-base font-bold text-white">Capital Gained Back</h3>
                    <p className="text-xs text-slate-400">All earnings — signals &amp; bonuses — vs your capital, up to 300% cap.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-3.5 text-center">
                      <p className="text-[10px] uppercase text-slate-400">TOTAL EARNED</p>
                      <p className="text-base font-bold text-emerald-400 mt-0.5">${user.total_earnings.toFixed(2)}</p>
                    </div>
                    <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-3.5 text-center">
                      <p className="text-[10px] uppercase text-slate-400">YOUR CAPITAL</p>
                      <p className="text-base font-bold text-white mt-0.5">${user.trading_pool.toFixed(2)}</p>
                    </div>
                    <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-3.5 text-center">
                      <p className="text-[10px] uppercase text-slate-400">GAINED BACK</p>
                      <p className="text-base font-bold text-[#F5A623] mt-0.5">{capPercent}%</p>
                    </div>
                  </div>
                  <button onClick={() => openFundWithPreset("500", "Standard Pool")} className="ufx-gold-btn px-5 py-2.5 rounded-xl text-xs">
                    ↓ Fund your pool to start earning
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="ufx-card rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white">📈 LIVE MARKETS</h3>
                    <span className="text-xs text-emerald-400 flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" /> Real-time</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {(["Forex", "Indices", "Stocks", "Crypto"] as const).map((cat) => (
                      <button key={cat} onClick={() => setMarketCategory(cat)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${marketCategory === cat ? "bg-[#F5A623]/20 text-[#F5A623] border border-[#F5A623]/40" : "text-slate-400 hover:text-white"}`}>
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    {MARKET_DATA[marketCategory].map((item) => (
                      <div key={item.pair} className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/[0.05]">
                        <div>
                          <p className="text-xs font-bold text-white">{item.pair}</p>
                          <p className="text-[11px] text-slate-400">{item.name}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-mono font-bold text-white">{item.price}</p>
                          <p className={`text-[11px] font-semibold ${item.up ? "text-emerald-400" : "text-rose-400"}`}>{item.change}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ufx-card rounded-2xl p-5 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">🔗 REFERRAL PROGRAM</h3>
                  <div>
                    <p className="text-xs text-slate-400 mb-1.5">Your Referral Link</p>
                    <div className="flex items-center gap-2">
                      <input readOnly value={referralUrl} className="w-full px-3 py-2 rounded-xl bg-[#090D16] border border-white/10 text-xs text-slate-300 truncate" />
                      <button onClick={() => copyText(referralUrl, "Referral link")} className="p-2.5 rounded-xl bg-[#161E31] hover:bg-[#F5A623] hover:text-[#07090F] border border-[#F5A623]/30 text-xs">📋</button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-3">
                      <p className="text-[11px] text-slate-400">Total Referrals</p>
                      <p className="text-lg font-extrabold text-white mt-0.5">{referrals.length}</p>
                    </div>
                    <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-3">
                      <p className="text-[11px] text-slate-400">Active Referrals</p>
                      <p className="text-lg font-extrabold text-white mt-0.5">{referrals.filter((r) => Number(r.trading_pool) > 0).length}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Referral Commission</p>
                    <p className="text-2xl font-extrabold text-[#F5A623]">${user.bonuses.toFixed(2)}</p>
                  </div>
                  <button onClick={() => setActiveTab("referrals")} className="w-full py-2.5 rounded-xl bg-[#111726] hover:bg-[#192238] border border-[#F5A623]/25 text-xs font-semibold text-white">
                    Manage Referrals
                  </button>
                </div>
              </div>

              <div className="ufx-card rounded-2xl p-5 space-y-4 overflow-x-auto">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">RECENT TRANSACTIONS</h3>
                  <button onClick={() => setActiveTab("transactions")} className="text-xs font-semibold text-[#F5A623] hover:underline">View All &gt;</button>
                </div>
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-white/10">
                    <tr><th className="py-2.5">Type</th><th className="py-2.5">Description</th><th className="py-2.5">Amount</th><th className="py-2.5">Date</th><th className="py-2.5">Status</th></tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {transactions.length === 0 ? (
                      <tr><td colSpan={5} className="py-6 text-center text-slate-500">No recent activity yet.</td></tr>
                    ) : (
                      transactions.slice(0, 5).map((tx) => (
                        <tr key={tx.id}>
                          <td className="py-3 font-semibold text-[#F5A623]">{tx.type}</td>
                          <td className="py-3 text-slate-300">{tx.description}</td>
                          <td className={`py-3 font-mono font-bold ${Number(tx.amount) >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                            {Number(tx.amount) >= 0 ? `+$${Number(tx.amount).toFixed(2)}` : `-$${Math.abs(Number(tx.amount)).toFixed(2)}`}
                          </td>
                          <td className="py-3 text-slate-400">{new Date(tx.created_at).toLocaleDateString()}</td>
                          <td className="py-3"><span className="px-2 py-0.5 rounded bg-white/5 text-slate-200">{tx.status}</span></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === "signals" && (
            <div className="space-y-4">
              <div className="ufx-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F5A623]/20 border border-[#F5A623]/40 flex items-center justify-center text-[#F5A623] font-black">₿</div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-extrabold text-white">BTC/USDT</h2>
                      <span className="text-[11px] text-slate-400">No live signal</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-bold">● Live</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-6 text-xs">
                  <div><span className="text-xl font-mono font-extrabold text-emerald-400">61,428.76</span><span className="text-emerald-400 ml-2 font-semibold">+1.00%</span></div>
                  <div><p className="text-slate-400">24h High</p><p className="font-mono font-bold text-white">64,603.12</p></div>
                  <div><p className="text-slate-400">24h Low</p><p className="font-mono font-bold text-white">60,386.00</p></div>
                  <div><p className="text-slate-400">24h Turnover</p><p className="font-mono font-bold text-white">1.69B</p></div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-3 ufx-card rounded-2xl p-4 space-y-2 text-xs font-mono">
                  <h3 className="font-sans font-bold text-white text-sm mb-2">Order Book</h3>
                  <div className="flex justify-between text-[10px] text-slate-400 pb-1 border-b border-white/10"><span>PRICE</span><span>AMOUNT</span></div>
                  {[["61,430.74", "0.0222"], ["61,430.20", "0.0407"], ["61,429.76", "0.0185"], ["61,429.12", "0.0320"], ["61,428.77", "3.9103"]].map(([p, a]) => (
                    <div key={p} className="flex justify-between text-rose-400"><span>{p}</span><span className="text-slate-300">{a}</span></div>
                  ))}
                  <div className="py-2 my-1 border-y border-white/10 flex justify-between items-center">
                    <span className="text-sm font-extrabold text-emerald-400">61,428.76</span>
                    <span className="text-[10px] font-sans text-slate-400">Last</span>
                  </div>
                  {[["61,428.75", "0.7906"], ["61,428.48", "0.0001"], ["61,427.72", "0.0001"], ["61,426.98", "0.0085"], ["61,426.00", "0.0002"]].map(([p, a]) => (
                    <div key={p} className="flex justify-between text-emerald-400"><span>{p}</span><span className="text-slate-300">{a}</span></div>
                  ))}
                </div>

                <div className="xl:col-span-6 space-y-4">
                  <div className="ufx-card rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-1.5">
                        {["1m", "15m", "1H", "4H", "1D", "1W"].map((tf) => (
                          <button key={tf} onClick={() => setSignalTimeframe(tf)} className={`px-2.5 py-1 rounded-lg text-xs font-bold ${signalTimeframe === tf ? "bg-[#F5A623] text-[#07090F]" : "text-slate-400 hover:text-white"}`}>{tf}</button>
                        ))}
                      </div>
                      <span className="text-[11px] font-mono text-slate-400">O 61,674.17 · C 61,428.76</span>
                    </div>
                    <div className="h-64 rounded-xl bg-[#090D16] border border-white/[0.06] p-4 flex items-end justify-between gap-1.5">
                      {[42, 48, 38, 55, 62, 58, 70, 66, 74, 68, 79, 85, 76, 88, 92, 81, 95, 89].map((h, idx) => (
                        <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full">
                          <div className={`w-full max-w-[12px] rounded-xs ${idx % 3 !== 1 ? "bg-emerald-500" : "bg-rose-500"}`} style={{ height: `${h}%` }} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="ufx-card rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-5 border-b border-white/10 pb-2 text-xs font-bold">
                      <button onClick={() => setSignalBottomTab("open")} className={signalBottomTab === "open" ? "text-[#F5A623] border-b-2 border-[#F5A623] pb-2 -mb-2.5" : "text-slate-400"}>Open Position</button>
                      <button onClick={() => setSignalBottomTab("history")} className={signalBottomTab === "history" ? "text-[#F5A623] border-b-2 border-[#F5A623] pb-2 -mb-2.5" : "text-slate-400"}>History</button>
                    </div>
                    <div className="py-8 text-center text-xs text-slate-400">
                      {signalBottomTab === "open" ? "No open position right now." : "No settled signal history yet."}
                    </div>
                  </div>
                </div>

                <div className="xl:col-span-3 ufx-card rounded-2xl p-4 space-y-4 flex flex-col justify-between">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 rounded-lg bg-[#090D16] border border-white/10 text-xs font-semibold">Cross</span>
                      <span className="px-3 py-1 rounded-lg bg-[#F5A623]/15 border border-[#F5A623]/35 text-[#F5A623] text-xs font-bold">Signals trading pool</span>
                    </div>
                    <div className="rounded-xl bg-[#090D16] border border-[#F5A623]/20 p-3.5 space-y-1">
                      <p className="text-xs font-bold text-white">👥 Unlock the referral signal</p>
                      <p className="text-[11px] text-slate-400 leading-relaxed">When someone you refer funds their Signals pool, you get an extra signal a day at 18:00 UTC for 3 days.</p>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-2.5"><p className="text-[9px] text-slate-400">POOL</p><p className="text-xs font-extrabold text-[#F5A623] mt-0.5">${user.trading_pool.toFixed(2)}</p></div>
                      <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-2.5"><p className="text-[9px] text-slate-400">FUNDED</p><p className="text-xs font-extrabold text-white mt-0.5">${user.total_deposited.toFixed(2)}</p></div>
                      <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-2.5"><p className="text-[9px] text-slate-400">PROFIT</p><p className="text-xs font-extrabold text-emerald-400 mt-0.5">${user.profit_earnings.toFixed(2)}</p></div>
                    </div>
                    <div className="rounded-xl bg-[#090D16] border border-white/[0.06] p-5 text-center space-y-2">
                      <p className="text-lg">📡</p>
                      <p className="text-xs font-bold text-white">No signals available at this time</p>
                      <p className="text-[11px] text-slate-400">Live signals appear here when published — check back shortly.</p>
                    </div>
                  </div>
                  <button onClick={() => openFundWithPreset("500", "Signals Trading Pool")} className="ufx-gold-btn w-full py-3 rounded-xl text-xs">↓ Fund Signals trading pool</button>
                </div>
              </div>
            </div>
          )}

          {activeTab === "builder" && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-gradient-to-r from-[#2D210E] via-[#1C1712] to-[#111624] border border-[#F5A623]/40 p-6 md:p-8 flex flex-col lg:flex-row lg:items-center gap-6">
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#F5A623] to-[#9A5B04] flex items-center justify-center text-4xl shadow-[0_0_30px_rgba(245,166,35,0.45)] shrink-0">🏆</div>
                <div className="flex-1 space-y-4">
                  <span className="inline-block px-3 py-1 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/35 text-[#F5A623] text-[10px] font-bold uppercase">🏆 BUILDER INCENTIVE</span>
                  <div>
                    <h2 className="text-2xl md:text-3xl font-black text-white">Unranked</h2>
                    <p className="text-xs md:text-sm text-slate-300 mt-1">Grow a team of active traders to unlock 8 ranks, weekly salaries and extra daily signals.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl bg-black/35 border border-white/10 p-3.5"><p className="text-[10px] uppercase text-slate-400">BUILDERS</p><p className="text-xl font-extrabold text-[#F5A623]">{referrals.length} <span className="text-xs font-normal text-slate-400">/ {referrals.length} refs</span></p></div>
                    <div className="rounded-xl bg-black/35 border border-white/10 p-3.5"><p className="text-[10px] uppercase text-slate-400">SIGNALS / DAY</p><p className="text-xl font-extrabold text-[#F5A623]">2 <span className="text-xs font-normal text-slate-400">of 5</span></p></div>
                    <div className="rounded-xl bg-black/35 border border-white/10 p-3.5"><p className="text-[10px] uppercase text-slate-400">WEEKLY SALARY</p><p className="text-xl font-extrabold text-emerald-400">${user.builder_salary.toFixed(0)} <span className="text-xs font-normal text-slate-400">/week</span></p></div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-bold text-white">The rank ladder <span className="text-xs font-normal text-slate-400 ml-2">8 ranks · weekly salary</span></h3>
                {BUILDER_RANKS.map((r) => (
                  <div key={r.rank} className="ufx-card rounded-2xl p-4 md:px-6 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 rounded-full bg-slate-800/90 border border-white/10 flex items-center justify-center text-slate-400 text-xs font-bold">🔒</div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-white">{r.rank}. {r.name}</h4>
                          {r.bonus && <span className="px-2 py-0.5 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/35 text-[#F5A623] text-[10px] font-bold">⚡ {r.bonus}</span>}
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">{r.req}</p>
                        <p className="text-[11px] text-slate-500 mt-1">0 / {r.target}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-base md:text-lg font-extrabold text-white">${r.salary.toLocaleString()}</p>
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">/WEEK</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "earnings" && (
            <div className="space-y-6">
              <div><h2 className="text-2xl font-extrabold text-white">Earnings</h2><p className="text-xs text-slate-400 mt-0.5">Track your profit, bonuses and Builder salary.</p></div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: "TOTAL EARNINGS", val: user.total_earnings, sub: "32.5% Monthly ROI", color: "text-[#F5A623]" },
                  { label: "PROFIT EARNINGS", val: user.profit_earnings, sub: "From investments", color: "text-emerald-400" },
                  { label: "BONUSES", val: user.bonuses, sub: "7% / 2% / 1% referral", color: "text-emerald-400" },
                  { label: "BUILDER SALARY", val: user.builder_salary, sub: "Weekly rank salary", color: "text-emerald-400" },
                  { label: "THIS MONTH", val: user.total_earnings, sub: "Last month: $0.00", color: "text-slate-400" },
                ].map((c) => (
                  <div key={c.label} className="ufx-card rounded-2xl p-4 space-y-1.5">
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">{c.label}</p>
                    <p className="text-2xl font-extrabold text-white">${c.val.toFixed(2)}</p>
                    <p className={`text-[11px] ${c.color}`}>{c.sub}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "transactions" && (
            <div className="space-y-6">
              <div><h2 className="text-2xl font-extrabold text-white">Transactions</h2><p className="text-xs text-slate-400 mt-0.5">Every credit and debit across your account.</p></div>
              <div className="ufx-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex gap-3">
                    <select value={txTypeFilter} onChange={(e) => setTxTypeFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white">
                      <option>All Types</option><option>Deposit</option><option>Withdrawal</option><option>Compound</option>
                    </select>
                    <select value={txStatusFilter} onChange={(e) => setTxStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white">
                      <option>All Statuses</option><option>Completed</option><option>Pending Confirmation</option><option>Processing</option>
                    </select>
                  </div>
                  <span className="text-xs text-slate-400">{filteredTransactions.length} transactions</span>
                </div>
                {filteredTransactions.length === 0 ? (
                  <div className="py-16 text-center space-y-2"><p className="text-sm font-bold text-white">No transactions found</p><p className="text-xs text-slate-400">Try adjusting your filters.</p></div>
                ) : (
                  <div className="divide-y divide-white/5 text-xs">
                    {filteredTransactions.map((tx) => (
                      <div key={tx.id} className="py-3 flex justify-between items-center">
                        <div><p className="font-bold text-[#F5A623]">{tx.type}</p><p className="text-slate-300">{tx.description}</p></div>
                        <span className={`font-mono font-bold ${Number(tx.amount) >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{Number(tx.amount) >= 0 ? `+$${Number(tx.amount).toFixed(2)}` : `-$${Math.abs(Number(tx.amount)).toFixed(2)}`}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "referrals" && (
            <div className="space-y-6">
              <div><h2 className="text-2xl font-extrabold text-white">Referrals</h2><p className="text-xs text-slate-400 mt-0.5">Earn 7% / 2% / 1% across your first 3 levels — paid straight to withdrawable balance.</p></div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[{ lvl: "LEVEL 1", pct: "7%", sub: "$35.00 per $500" }, { lvl: "LEVEL 2", pct: "2%", sub: "$10.00 per $500" }, { lvl: "LEVEL 3", pct: "1%", sub: "$5.00 per $500" }].map((l) => (
                  <div key={l.lvl} className="ufx-card rounded-2xl p-5 text-center space-y-1">
                    <p className="text-[11px] uppercase text-slate-400">{l.lvl}</p>
                    <p className="text-3xl font-black text-[#F5A623]">{l.pct}</p>
                    <p className="text-xs text-slate-400">{l.sub}</p>
                  </div>
                ))}
              </div>
              <div className="ufx-card rounded-2xl p-5 space-y-3">
                <p className="text-xs text-slate-400">Your Referral Link</p>
                <div className="flex gap-2">
                  <input readOnly value={referralUrl} className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/10 text-xs text-slate-200" />
                  <button onClick={() => copyText(referralUrl, "Referral link")} className="ufx-gold-btn px-4 rounded-xl text-xs">📋</button>
                </div>
              </div>
            </div>
          )}

          {activeTab === "offers" && (
            <div className="space-y-6">
              <div className="rounded-2xl bg-gradient-to-r from-[#2B1D0C] via-[#171419] to-[#101522] border border-[#F5A623]/40 p-6 space-y-2">
                <span className="inline-block px-3 py-1 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/35 text-[#F5A623] text-[10px] font-bold">✦ Limited offer</span>
                <h2 className="text-2xl md:text-3xl font-black text-white">Limited Offer</h2>
                <p className="text-xs md:text-sm text-slate-300">Fund your Signals pool and unlock 3 signals a day.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {[
                  { tier: "STARTER", amount: "500", price: "$500.00", days: "For 3 days", trades: "Up to 9 trades in total", featured: false },
                  { tier: "PRO", amount: "1000", price: "$1,000.00", days: "For 4 days", trades: "Up to 12 trades in total", featured: false },
                  { tier: "ELITE", amount: "2000", price: "$2,000.00 +", days: "For 5 days", trades: "Up to 15 trades in total", featured: true },
                ].map((b) => (
                  <div key={b.tier} className={`ufx-card rounded-2xl p-6 flex flex-col justify-between space-y-6 relative ${b.featured ? "border-[#F5A623]" : ""}`}>
                    {b.featured && <span className="absolute -top-3 right-5 px-3 py-0.5 rounded-full bg-[#F5A623] text-[#07090F] text-[10px] font-extrabold">Best value</span>}
                    <div className="space-y-3">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400">{b.tier}</p>
                      <p className="text-2xl md:text-3xl font-black text-white">{b.price}</p>
                      <ul className="space-y-2 text-xs text-slate-300">
                        <li>✓ <strong>3 signals</strong> a day</li>
                        <li>✓ <strong>{b.days}</strong></li>
                        <li>✓ <strong>{b.trades}</strong></li>
                      </ul>
                    </div>
                    <button onClick={() => openFundWithPreset(b.amount, `${b.tier} Boost`)} className={`w-full py-3 rounded-xl text-xs font-bold ${b.featured ? "ufx-gold-btn" : "bg-[#111726] border border-white/15 text-white"}`}>
                      Fund ${Number(b.amount).toLocaleString()}.00 →
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "wallet" && (() => {
            const walletHistory = transactions.filter((t) => {
              const tp = String(t.type || "").toLowerCase();
              return tp.includes("deposit") || tp.includes("withdraw");
            });
            const badgeStyle = (st: string) => {
              const s = String(st || "").toLowerCase();
              if (s.includes("approve") || s.includes("complet")) {
                return "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35";
              }
              if (s.includes("reject") || s.includes("fail")) {
                return "bg-rose-500/15 text-rose-300 border border-rose-500/35";
              }
              return "bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/35";
            };
            const displayStatus = (st: string) => {
              const s = String(st || "").toLowerCase();
              if (s.includes("approve") || s.includes("complet")) return "Approved";
              if (s.includes("reject")) return "Rejected";
              return "Pending";
            };
            return (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-extrabold text-white">Wallet</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Fund your account with USDT (BEP20 / TRC20) and withdraw your earnings.</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 ufx-card rounded-2xl p-6 space-y-4">
                    <p className="text-xs text-slate-400">💳 Available Balance</p>
                    <p className="text-4xl font-black text-white">${user.withdrawable_balance.toFixed(2)}</p>
                    <p className="text-xs text-slate-400">Trading Pool: <strong className="text-[#F5A623]">${user.trading_pool.toFixed(2)}</strong></p>
                    <div className="flex gap-3 pt-2">
                      <button onClick={() => { setDepositNetwork("BEP20"); openFundWithPreset("500", "Manual USDT Deposit"); }} className="ufx-gold-btn px-5 py-2.5 rounded-xl text-xs cursor-pointer">↓ Start Trading</button>
                      <button onClick={() => setWithdrawModal(true)} className="px-5 py-2.5 rounded-xl bg-[#111726] border border-white/15 text-xs font-semibold text-white cursor-pointer">↑ Withdraw</button>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="ufx-card rounded-2xl p-5"><p className="text-[11px] uppercase text-slate-400">TOTAL DEPOSITED</p><p className="text-xl font-extrabold text-white">${user.total_deposited.toFixed(2)}</p></div>
                    <div className="ufx-card rounded-2xl p-5"><p className="text-[11px] uppercase text-slate-400">TOTAL WITHDRAWN</p><p className="text-xl font-extrabold text-white">${user.total_withdrawn.toFixed(2)}</p></div>
                  </div>
                </div>

                <div className="ufx-card rounded-2xl p-6 space-y-4">
                  <h3 className="text-base font-bold text-white">Lock in compounding</h3>
                  <p className="text-xs text-slate-400">Choose a term of 30 / 90 / 120 / 180 / 365 days. During it your trade profit is added to your trading pool and staked again.</p>
                  <button onClick={() => setCompoundModal(true)} className="ufx-gold-btn w-full py-3 rounded-xl text-xs cursor-pointer">🔒 Choose a term</button>
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-4 overflow-x-auto">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wider text-white">Deposit &amp; Withdraw History</h3>
                      <p className="text-xs text-slate-400 mt-0.5">Live status of your deposit and withdrawal requests (Pending, Approved, Rejected).</p>
                    </div>
                    <span className="text-xs text-slate-400">{walletHistory.length} records</span>
                  </div>

                  <table className="w-full text-xs text-left">
                    <thead className="text-slate-400 border-b border-white/10">
                      <tr>
                        <th className="py-2.5 pr-3">Type</th>
                        <th className="py-2.5 pr-3">Details</th>
                        <th className="py-2.5 pr-3">Amount</th>
                        <th className="py-2.5 pr-3">Date</th>
                        <th className="py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {walletHistory.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">No deposit or withdrawal history yet.</td>
                        </tr>
                      ) : (
                        walletHistory.map((item: any) => {
                          const isDep = String(item.type || "").toLowerCase().includes("deposit");
                          const amt = Math.abs(Number(item.amount || 0));
                          const stLabel = displayStatus(item.status);
                          return (
                            <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                              <td className="py-3 pr-3 font-bold">
                                <span className={isDep ? "text-emerald-400" : "text-[#F5A623]"}>
                                  {isDep ? "↓ Deposit" : "↑ Withdraw"}
                                </span>
                              </td>
                              <td className="py-3 pr-3 text-slate-300 max-w-[280px] truncate">{String(item.description || item.type || "").replace(/\bManual\s+/gi, "")}</td>
                              <td className={`py-3 pr-3 font-mono font-bold ${isDep ? "text-emerald-400" : "text-rose-400"}`}>
                                {isDep ? `+$${amt.toFixed(2)}` : `-$${amt.toFixed(2)}`}
                              </td>
                              <td className="py-3 pr-3 text-slate-400 whitespace-nowrap">
                                {item.created_at ? new Date(item.created_at).toLocaleDateString() : "—"}
                              </td>
                              <td className="py-3 text-right whitespace-nowrap">
                                <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${badgeStyle(item.status)}`}>
                                  {stLabel}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {activeTab === "verification" && (() => {
            const kycNorm = String(user.kyc_status || "Unverified");
            const isVerified = kycNorm.toLowerCase() === "verified";
            const isPending = kycNorm.toLowerCase() === "pending";
            const isLocked = isVerified || isPending;
            return (
              <div className="space-y-6 transition-all duration-300">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">Account Verification</h2>
                    <p className="text-xs md:text-sm text-slate-400 mt-1">Verify your email and unique government ID to unlock full withdrawals.</p>
                  </div>
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#101522] border border-[#F5A623]/30 text-xs font-semibold text-slate-200 self-start sm:self-auto">
                    <span className={`w-2 h-2 rounded-full ${isVerified ? "bg-emerald-400" : isPending ? "bg-amber-400 animate-ping" : "bg-slate-400"}`} />
                    <span>KYC Status: <strong className={isVerified ? "text-emerald-400" : isPending ? "text-[#F5A623]" : "text-slate-300"}>{kycNorm}</strong></span>
                  </div>
                </div>

                {isPending && (
                  <div className="rounded-2xl bg-gradient-to-r from-[#281C0B] via-[#17141A] to-[#101522] border border-[#F5A623]/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_10px_30px_rgba(245,166,35,0.12)] transition-all duration-300">
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/40 flex items-center justify-center text-[#F5A623] text-lg shrink-0 animate-pulse">⏳</div>
                      <div>
                        <h3 className="text-sm md:text-base font-bold text-[#F5A623]">Verification Pending Admin Approval</h3>
                        <p className="text-xs text-slate-300 mt-0.5">Your ID verification is under review. Re-submission is locked until admin updates your status.</p>
                      </div>
                    </div>
                    <span className="px-3.5 py-1.5 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/40 text-[#F5A623] text-xs font-extrabold uppercase tracking-wider shrink-0">Pending</span>
                  </div>
                )}

                {isVerified && (
                  <div className="rounded-2xl bg-gradient-to-r from-[#0B2219] via-[#0F1A18] to-[#101522] border border-emerald-500/45 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_10px_30px_rgba(16,185,129,0.14)] transition-all duration-300">
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-emerald-400 text-lg shrink-0">✓</div>
                      <div>
                        <h3 className="text-sm md:text-base font-bold text-emerald-300">Account Identity Verified</h3>
                        <p className="text-xs text-slate-300 mt-0.5">Your KYC is approved and permanently locked to this account. You cannot submit verification again.</p>
                      </div>
                    </div>
                    <span className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold uppercase tracking-wider shrink-0">Verified</span>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
                  <div className="ufx-card rounded-2xl p-6 md:p-7 min-h-[380px] flex flex-col justify-between space-y-5 transition-all duration-300">
                    <div className="space-y-4">
                      <div className="flex justify-between items-center pb-3 border-b border-white/[0.07]">
                        <div className="flex items-center gap-2.5">
                          <span className="w-9 h-9 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/30 flex items-center justify-center text-[#F5A623]">✉</span>
                          <h3 className="text-sm md:text-base font-bold text-white">Email Verification</h3>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${user.email_verified ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35" : "bg-slate-800/90 text-slate-300 border border-white/10"}`}>
                          {user.email_verified ? "Verified" : "Unverified"}
                        </span>
                      </div>
                      <p className="text-xs md:text-sm text-slate-300">Registered Email: <strong className="text-white font-mono">{user.email}</strong></p>
                      <p className="text-xs text-slate-400 leading-relaxed">Confirm your email address with a one-time 6-digit security code for account alerts and withdrawal protection.</p>
                    </div>

                    <div className="pt-2">
                      {!emailCodeSent ? (
                        <button
                          type="button"
                          onClick={() => { setEmailCodeSent(true); notify("success", "6-digit verification code sent to your email."); }}
                          className="ufx-gold-btn w-full sm:w-auto px-6 py-3 rounded-xl text-xs md:text-sm hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer"
                        >
                          Send Code →
                        </button>
                      ) : (
                        <div className="flex flex-wrap gap-2.5">
                          <input
                            maxLength={6}
                            value={emailOtp}
                            onChange={(e) => setEmailOtp(e.target.value)}
                            placeholder="6-digit code"
                            className="px-4 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs md:text-sm font-mono text-white w-44 transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => runAction("verify_email", { code: emailOtp })}
                            className="ufx-gold-btn px-5 py-2.5 rounded-xl text-xs md:text-sm hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer"
                          >
                            Confirm Code
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="ufx-card rounded-2xl p-6 md:p-7 min-h-[380px] flex flex-col justify-between space-y-5 transition-all duration-300">
                    <div className="space-y-4">
                      <div className="flex justify-between items-center pb-3 border-b border-white/[0.07]">
                        <div className="flex items-center gap-2.5">
                          <span className="w-9 h-9 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/30 flex items-center justify-center text-[#F5A623]">🪪</span>
                          <h3 className="text-sm md:text-base font-bold text-white">Identity Verification</h3>
                        </div>
                        <span className={`px-3 py-1 rounded-full text-xs font-bold ${isVerified ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35" : isPending ? "bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/40 animate-pulse" : "bg-slate-800/90 text-slate-300 border border-white/10"}`}>
                          {kycNorm}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 leading-relaxed">
                        1 ID card can verify only <strong className="text-slate-200">1 account</strong>. Submitting an ID card already used on another account will be rejected.
                      </p>

                      <div className="space-y-3.5">
                        <select
                          disabled={isLocked}
                          value={kycDocType}
                          onChange={(e) => setKycDocType(e.target.value)}
                          className="w-full px-4 py-3 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs md:text-sm text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          <option>Passport</option>
                          <option>National ID Card (CNIC)</option>
                          <option>Driver&apos;s License</option>
                        </select>

                        <input
                          disabled={isLocked}
                          value={kycDocNumber}
                          onChange={(e) => setKycDocNumber(e.target.value)}
                          placeholder="Unique ID / Document Number (e.g. 35202-1234567-1 or A1234567)"
                          className="w-full px-4 py-3 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs md:text-sm font-mono text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <label className={`block rounded-xl bg-[#090D16] border border-dashed p-4 text-center transition-all duration-200 ${isLocked ? "border-white/10 opacity-50 cursor-not-allowed" : kycFrontName ? "border-emerald-400/60 bg-emerald-500/[0.06] cursor-pointer" : "border-[#F5A623]/40 hover:border-[#F5A623] hover:bg-[#0D1322] cursor-pointer"}`}>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={isLocked}
                              className="hidden"
                              onChange={(e) => handleKycImagePick(e.target.files?.[0], "front")}
                            />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5A623] block mb-1">1. Front Side *</span>
                            <span className="text-xs text-slate-200 font-medium block truncate">
                              {kycFrontName ? `✓ ${kycFrontName}` : "Upload Front Photo (JPG, PNG, HEIC)"}
                            </span>
                          </label>

                          <label className={`block rounded-xl bg-[#090D16] border border-dashed p-4 text-center transition-all duration-200 ${isLocked ? "border-white/10 opacity-50 cursor-not-allowed" : kycBackName ? "border-emerald-400/60 bg-emerald-500/[0.06] cursor-pointer" : "border-[#F5A623]/40 hover:border-[#F5A623] hover:bg-[#0D1322] cursor-pointer"}`}>
                            <input
                              type="file"
                              accept="image/*"
                              disabled={isLocked}
                              className="hidden"
                              onChange={(e) => handleKycImagePick(e.target.files?.[0], "back")}
                            />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5A623] block mb-1">2. Back Side *</span>
                            <span className="text-xs text-slate-200 font-medium block truncate">
                              {kycBackName ? `✓ ${kycBackName}` : "Upload Back Photo (JPG, PNG, HEIC)"}
                            </span>
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {isLocked ? (
                        <div className="w-full px-4 py-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-semibold text-slate-300 flex items-center justify-between">
                          <span>{isVerified ? "✓ KYC Verified — Re-submission disabled" : "⏳ KYC Pending — Awaiting admin approval"}</span>
                          <span className={isVerified ? "text-emerald-400 font-bold" : "text-[#F5A623] font-bold"}>{kycNorm}</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={submitting || !kycDocNumber.trim() || !kycFrontData || !kycBackData}
                          onClick={() => {
                            if (!kycFrontData || !kycBackData) {
                              return notify("error", "Please upload both Front and Back images of your document.");
                            }
                            runAction("submit_kyc", {
                              docType: kycDocType,
                              docNumber: kycDocNumber.trim(),
                              frontImage: kycFrontData,
                              backImage: kycBackData,
                            });
                          }}
                          className={`ufx-gold-btn w-full sm:w-auto px-6 py-3 rounded-xl text-xs md:text-sm hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer ${(submitting || !kycDocNumber.trim() || !kycFrontName || !kycBackName) ? "opacity-45 cursor-not-allowed pointer-events-none" : ""}`}
                        >
                          {submitting ? "Submitting..." : "Submit for Review →"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === "profile" && (
            <div className="space-y-6">
              <div><h2 className="text-2xl font-extrabold text-white">Profile</h2><p className="text-xs text-slate-400 mt-0.5">Manage your personal information and security.</p></div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="ufx-card rounded-2xl p-6 flex flex-col items-center text-center space-y-3">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#F5A623] to-[#C87D0A] text-[#07090F] font-black text-3xl flex items-center justify-center">{initials}</div>
                  <h3 className="text-lg font-extrabold text-white">{user.full_name}</h3>
                  <p className="text-xs text-slate-400">@{user.username}</p>
                  <p className="text-xs text-slate-300">✉ {user.email}</p>
                  <p className="text-xs text-slate-300">🛡 Referral code: <strong className="text-[#F5A623]">{user.referral_code}</strong></p>
                </div>
                <div className="lg:col-span-2 ufx-card rounded-2xl p-6 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">👤 PERSONAL INFORMATION</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input value={profileFullName} onChange={(e) => setProfileFullName(e.target.value)} placeholder="Full Name" className="px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white" />
                    <input value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} placeholder="Phone Number" className="px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white" />
                    <input value={profileCountry} onChange={(e) => setProfileCountry(e.target.value)} placeholder="Country" className="px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white" />
                    <input readOnly value={user.email} className="px-3.5 py-2.5 rounded-xl bg-[#090D16]/60 border border-white/10 text-xs text-slate-400" />
                  </div>
                  <button onClick={() => runAction("update_profile", { fullName: profileFullName, phone: profilePhone, country: profileCountry })} className="ufx-gold-btn px-5 py-2.5 rounded-xl text-xs">💾 Save Changes</button>
                </div>
              </div>
            </div>
          )}

          {activeTab === "support" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div><h2 className="text-2xl font-extrabold text-white">Support</h2><p className="text-xs text-slate-400 mt-0.5">Chat with our team or browse the FAQ.</p></div>
                <button onClick={() => setTicketModal(true)} className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs">+ New message</button>
              </div>
              <div className="ufx-card rounded-2xl p-6 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">❓ FREQUENTLY ASKED QUESTIONS</h3>
                {FAQ_ITEMS.map((item, idx) => (
                  <div key={item.q} className="rounded-xl bg-[#090D16] border border-white/[0.07] overflow-hidden">
                    <button onClick={() => setOpenFaqIdx(openFaqIdx === idx ? null : idx)} className="w-full px-4 py-3.5 text-left text-xs md:text-sm font-semibold text-white flex justify-between">
                      <span>{item.q}</span><span className="text-[#F5A623]">{openFaqIdx === idx ? "▴" : "▾"}</span>
                    </button>
                    {openFaqIdx === idx && <div className="px-4 pb-4 text-xs text-slate-300 border-t border-white/5 pt-3">{item.a}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "settings" && (() => {
            const lockedWallet = String(user.withdrawal_wallet || "").trim();
            const isWalletLocked = Boolean(lockedWallet);
            const twoFaOn = Boolean(user.two_fa_enabled);
            return (
              <div className="space-y-5">
                <div>
                  <h2 className="text-2xl font-extrabold text-white">Settings</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Manage your account security, withdrawals and preferences.</p>
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sky-400">✈</span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">TELEGRAM</h3>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Connect Telegram to receive instant <strong className="text-white">signal &amp; trade alerts</strong>, check your balance, and open positions right inside the bot (@ultimaxfx_signals).
                    </p>
                  </div>
                  <a
                    href="https://t.me/ultimaxfx_signals"
                    target="_blank"
                    rel="noreferrer"
                    className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  >
                    <span>✈</span>
                    <span>Connect Telegram</span>
                  </a>
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[#F5A623]">🔑</span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">CHANGE PASSWORD</h3>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">A verification code will be emailed to you to confirm this change.</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1.5">Current Password</label>
                      <input type="password" value={curPassword} onChange={(e) => setCurPassword(e.target.value)} placeholder="••••••••" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs text-white" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1.5">New Password</label>
                      <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="••••••••" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs text-white" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1.5">Confirm New</label>
                      <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs text-white" />
                    </div>
                  </div>
                  {!pwCodeSent ? (
                    <button
                      type="button"
                      onClick={() => { setPwCodeSent(true); notify("success", "6-digit password change code sent to your email."); }}
                      className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>✉</span>
                      <span>Send code</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input maxLength={6} value={pwCode} onChange={(e) => setPwCode(e.target.value)} placeholder="6-digit code" className="px-3.5 py-2 rounded-xl bg-[#090D16] border border-white/15 text-xs font-mono text-white w-36" />
                      <button
                        type="button"
                        onClick={() => {
                          if (newPassword !== confirmPassword) return notify("error", "New passwords do not match.");
                          runAction("change_password", { currentPassword: curPassword, newPassword, code: pwCode }, () => {
                            setCurPassword(""); setNewPassword(""); setConfirmPassword(""); setPwCode(""); setPwCodeSent(false);
                          });
                        }}
                        className="ufx-gold-btn px-4 py-2 rounded-xl text-xs cursor-pointer"
                      >
                        Update Password
                      </button>
                    </div>
                  )}
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[#F5A623]">✉</span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">CHANGE EMAIL</h3>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      Current email: <strong className="text-slate-200">{user.email}</strong>. A verification code will be sent to your <strong className="text-slate-200">current</strong> email to authorize the change. You&apos;ll re-verify the new address afterwards.
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-200 mb-1.5">New Email Address</label>
                    <input value={newEmailInput} onChange={(e) => setNewEmailInput(e.target.value)} placeholder="you@example.com" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs text-white" />
                  </div>
                  {!emailChangeCodeSent ? (
                    <button
                      type="button"
                      onClick={() => { setEmailChangeCodeSent(true); notify("success", "6-digit authorization code sent to current email."); }}
                      className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>✉</span>
                      <span>Send code</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input maxLength={6} value={emailChangeCode} onChange={(e) => setEmailChangeCode(e.target.value)} placeholder="6-digit code" className="px-3.5 py-2 rounded-xl bg-[#090D16] border border-white/15 text-xs font-mono text-white w-36" />
                      <button
                        type="button"
                        onClick={() => runAction("change_email", { newEmail: newEmailInput, code: emailChangeCode }, () => { setNewEmailInput(""); setEmailChangeCode(""); setEmailChangeCodeSent(false); })}
                        className="ufx-gold-btn px-4 py-2 rounded-xl text-xs cursor-pointer"
                      >
                        Confirm Email Change
                      </button>
                    </div>
                  )}
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[#F5A623]">💳</span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">WITHDRAWAL WALLET</h3>
                    </div>
                    <span className={isWalletLocked ? "px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35" : "px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#19150E] text-[#F5A623] border border-[#F5A623]/35"}>
                      {isWalletLocked ? "🔒 Locked" : "🛡 Not set"}
                    </span>
                  </div>

                  {isWalletLocked ? (
                    <div className="space-y-2.5">
                      <p className="text-xs text-slate-400">Your USDT (BEP20) payout address is locked. Only Admin can reset or change it.</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/10">
                          <p className="text-[10px] uppercase text-slate-400">Label</p>
                          <p className="text-xs font-bold text-white mt-0.5">{user.withdrawal_wallet_label || "BEP20 Wallet"}</p>
                        </div>
                        <div className="px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-emerald-500/30">
                          <p className="text-[10px] uppercase text-slate-400">Locked USDT BEP20 Address</p>
                          <p className="text-xs font-mono font-bold text-emerald-400 mt-0.5 break-all">{lockedWallet}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-slate-400">
                        Set your <strong className="text-slate-200">one</strong> USDT (BEP20) payout address. For your security this is <strong className="text-slate-200">set once</strong> — afterwards only support/admin can change it, so enter it carefully.
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-200 mb-1.5">Label (optional)</label>
                          <input value={walletLabel} onChange={(e) => setWalletLabel(e.target.value)} placeholder="Binance, Trust Wallet..." className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs text-white" />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-200 mb-1.5">USDT BEP20 Address</label>
                          <input value={walletAddress} onChange={(e) => setWalletAddress(e.target.value)} placeholder="0x..." className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs font-mono text-white" />
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={submitting || !walletAddress.trim()}
                        onClick={() => runAction("set_wallet", { wallet: walletAddress.trim(), label: walletLabel.trim() }, () => { setWalletAddress(""); setWalletLabel(""); })}
                        className={submitting || !walletAddress.trim() ? "ufx-gold-btn px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer opacity-45 cursor-not-allowed pointer-events-none" : "ufx-gold-btn px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"}
                      >
                        <span>✉</span>
                        <span>Save &amp; Lock Wallet</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[#F5A623]">🔒</span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">WITHDRAWAL PIN</h3>
                    </div>
                    <span className={user.has_pin ? "px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35" : "px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#19150E] text-[#F5A623] border border-[#F5A623]/35"}>
                      {user.has_pin ? "✓ Set" : "🛡 Not set"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Set a 4–6 digit PIN. It&apos;s required on every withdrawal and is <strong className="text-slate-200">set once</strong> — only support can reset it later.
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1.5">New PIN</label>
                      <input type="password" maxLength={6} value={newPin} onChange={(e) => setNewPin(e.target.value)} placeholder="4–6 digits" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs text-white" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1.5">Confirm PIN</label>
                      <input type="password" maxLength={6} value={confirmPin} onChange={(e) => setConfirmPin(e.target.value)} placeholder="••••••" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs text-white" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (newPin !== confirmPin) return notify("error", "PIN and Confirm PIN do not match.");
                      runAction("set_pin", { pin: newPin }, () => { setNewPin(""); setConfirmPin(""); });
                    }}
                    className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>✉</span>
                    <span>Send code to set PIN</span>
                  </button>
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[#F5A623]">📱</span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">TWO-FACTOR AUTHENTICATION</h3>
                      <span className={twoFaOn ? "px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35" : "px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-800 text-slate-300 border border-white/10"}>
                        {twoFaOn ? "On" : "Off"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Add an extra layer with an authenticator app. When on, a 6-digit code is required to <strong className="text-slate-200">withdraw</strong> and to <strong className="text-slate-200">change your PIN</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => runAction("toggle_2fa")}
                    className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>📱</span>
                    <span>{twoFaOn ? "Disable 2FA" : "Enable 2FA"}</span>
                  </button>
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="text-[#F5A623]">🔔</span>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">NOTIFICATIONS</h3>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {[
                      { label: "Email Notifications", sub: "Receive account updates by email", val: notifyEmailState, toggle: () => { const nv = !notifyEmailState; setNotifyEmailState(nv); runAction("update_prefs", { notify_email: nv }); } },
                      { label: "Payout Alerts", sub: "Notify me when daily payouts are credited", val: notifyPayoutState, toggle: () => { const nv = !notifyPayoutState; setNotifyPayoutState(nv); runAction("update_prefs", { notify_payout: nv }); } },
                      { label: "Referral Alerts", sub: "Notify me when a referral invests", val: notifyRefState, toggle: () => { const nv = !notifyRefState; setNotifyRefState(nv); runAction("update_prefs", { notify_referral: nv }); } },
                    ].map((row) => (
                      <div key={row.label} className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-lg bg-[#090D16] border border-white/10 flex items-center justify-center text-xs text-slate-300">🔔</span>
                          <div>
                            <p className="text-xs md:text-sm font-bold text-white">{row.label}</p>
                            <p className="text-xs text-slate-400">{row.sub}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={row.toggle}
                          className={row.val ? "w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer bg-[#F5A623]" : "w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer bg-slate-700"}
                        >
                          <span className={row.val ? "block w-5 h-5 rounded-full bg-white transition-transform translate-x-5" : "block w-5 h-5 rounded-full bg-white transition-transform translate-x-0"} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="text-[#F5A623]">🌙</span>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">PREFERENCES</h3>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1.5">Language</label>
                      <select value={prefLang} onChange={(e) => { setPrefLang(e.target.value); notify("success", "Language set to " + e.target.value); }} className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white">
                        <option>English</option>
                        <option>Urdu</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-200 mb-1.5">Theme</label>
                      <div className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/10 text-xs text-slate-200 flex items-center gap-2">
                        <span>🌙</span>
                        <span>Dark (default)</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-400">🛡</span>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">ACCOUNT</h3>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="px-4 py-2 rounded-xl bg-[#111726] hover:bg-rose-500/15 border border-white/15 hover:border-rose-500/40 text-xs font-semibold text-slate-200 hover:text-rose-300 inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>↪</span>
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === "app" && (
            <div className="space-y-6">
              <div><h2 className="text-2xl font-extrabold text-white">Get the App</h2><p className="text-xs text-slate-400 mt-0.5">Install UltimaxFX on your device for a faster, full-screen, app-like experience.</p></div>
              <div className="ufx-card rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-3">
                  <h3 className="text-xl font-black text-white">UltimaxFX <span className="text-xs font-normal text-[#F5A623] ml-2">★★★★★ PWA</span></h3>
                  <p className="text-xs text-slate-400">Free Install · Secure · ~1 MB · No app store</p>
                  <button onClick={() => notify("success", "Tap browser menu 'Add to Home Screen' / 'Install App'!")} className="ufx-gold-btn px-6 py-2.5 rounded-xl text-xs">↓ Install app</button>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setAppPlatform("android")} className={`px-4 py-2 rounded-xl text-xs font-bold ${appPlatform === "android" ? "ufx-gold-btn" : "bg-[#090D16] text-slate-400"}`}>Android</button>
                  <button onClick={() => setAppPlatform("iphone")} className={`px-4 py-2 rounded-xl text-xs font-bold ${appPlatform === "iphone" ? "ufx-gold-btn" : "bg-[#090D16] text-slate-400"}`}>iPhone</button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <nav className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-[#090D16]/95 backdrop-blur-md border-t border-[#F5A623]/20 px-2 py-1.5 flex items-center justify-around">
        {[
          { id: "dashboard" as TabId, label: "Home", icon: "⊞" },
          { id: "signals" as TabId, label: "Signals", icon: "◉" },
          { id: "wallet" as TabId, label: "Wallet", icon: "💳" },
          { id: "referrals" as TabId, label: "Team", icon: "👥" },
          { id: "profile" as TabId, label: "Profile", icon: "👤" },
        ].map((m) => (
          <button key={m.id} onClick={() => setActiveTab(m.id)} className={`flex flex-col items-center py-1 px-3 rounded-xl text-[10px] font-bold ${activeTab === m.id ? "text-[#F5A623]" : "text-slate-400"}`}>
            <span className="text-base">{m.icon}</span><span>{m.label}</span>
          </button>
        ))}
      </nav>

      {fundModal.open && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="ufx-card rounded-2xl max-w-md w-full p-6 space-y-4 border-[#F5A623]/45">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">Manual USDT Deposit</h3>
                <p className="text-[11px] text-slate-400">Select BEP20 or TRC20 network and submit payment details</p>
              </div>
              <button onClick={() => setFundModal({ ...fundModal, open: false })} className="text-slate-400 hover:text-white px-2 py-1">✕</button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDepositNetwork("BEP20")}
                className={`p-3 rounded-xl border text-left transition-all ${depositNetwork === "BEP20" ? "border-[#F5A623] bg-[#F5A623]/15 text-white" : "border-white/10 bg-[#090D16] text-slate-400 hover:text-white"}`}
              >
                <p className="text-xs font-extrabold">USDT (BEP20)</p>
                <p className="text-[10px] text-[#F5A623] mt-0.5">BNB Smart Chain</p>
              </button>
              <button
                type="button"
                onClick={() => setDepositNetwork("TRC20")}
                className={`p-3 rounded-xl border text-left transition-all ${depositNetwork === "TRC20" ? "border-[#F5A623] bg-[#F5A623]/15 text-white" : "border-white/10 bg-[#090D16] text-slate-400 hover:text-white"}`}
              >
                <p className="text-xs font-extrabold">USDT (TRC20)</p>
                <p className="text-[10px] text-emerald-400 mt-0.5">Tron Network</p>
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Deposit Address ({depositNetwork})</span>
                <button
                  type="button"
                  onClick={() => copyText(depositNetwork === "BEP20" ? DEPOSIT_WALLET_BEP20 : DEPOSIT_WALLET_TRC20, `USDT (${depositNetwork}) address`)}
                  className="text-[#F5A623] font-bold hover:underline"
                >
                  Copy Address
                </button>
              </div>
              <div className="p-3 rounded-xl bg-[#090D16] border border-[#F5A623]/30 text-xs font-mono text-[#F5A623] break-all select-all">
                {depositNetwork === "BEP20" ? DEPOSIT_WALLET_BEP20 : DEPOSIT_WALLET_TRC20}
              </div>
              <p className="text-[11px] text-amber-300/90">
                ⚠ Send only <strong>USDT</strong> via <strong>{depositNetwork === "BEP20" ? "BNB Smart Chain (BEP20)" : "Tron (TRC20)"}</strong>. Minimum deposit: $50.00.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Amount (USDT)</label>
                <input
                  type="number"
                  min={50}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-sm font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Transaction Hash / TXID</label>
                <input
                  value={depositHash}
                  onChange={(e) => setDepositHash(e.target.value)}
                  required
                  placeholder={`Enter ${depositNetwork} transaction hash (required)`}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs font-mono text-white"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={submitting || Number(depositAmount) < 50 || !depositHash.trim()}
              onClick={() => {
                if (Number(depositAmount) < 50 || !depositHash.trim()) {
                  return notify("error", "Please enter a valid amount (min $50) and Transaction Hash.");
                }
                runAction(
                  "deposit_request",
                  { amount: depositAmount, txHash: depositHash.trim(), boostTier: fundModal.boostTier, network: depositNetwork },
                  () => {
                    setDepositHash("");
                    setFundModal({ ...fundModal, open: false });
                  }
                );
              }}
              className={`ufx-gold-btn w-full py-3 rounded-xl text-xs ${(submitting || Number(depositAmount) < 50 || !depositHash.trim()) ? "opacity-45 cursor-not-allowed pointer-events-none" : ""}`}
            >
              {submitting ? "Depositing..." : "Deposit"}
            </button>
          </div>
        </div>
      )}

            {withdrawModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="ufx-card rounded-2xl max-w-md w-full p-6 space-y-4 border-[#F5A623]/45">
            <div className="flex justify-between"><h3 className="text-base font-extrabold text-white">Withdraw USDT (BEP20)</h3><button onClick={() => setWithdrawModal(false)}>✕</button></div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button onClick={() => setWithdrawSource("profit")} className={`p-3 rounded-xl border text-left ${withdrawSource === "profit" ? "border-[#F5A623] bg-[#F5A623]/15" : "border-white/10"}`}>Profit (0% fee)</button>
              <button onClick={() => setWithdrawSource("capital")} className={`p-3 rounded-xl border text-left ${withdrawSource === "capital" ? "border-[#F5A623] bg-[#F5A623]/15" : "border-white/10"}`}>Capital (20% bot fee)</button>
            </div>
            <input type="number" value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)} placeholder="Amount (Min $20)" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs font-mono text-white" />
            <input type="password" maxLength={6} value={withdrawPin} onChange={(e) => setWithdrawPin(e.target.value)} placeholder="Withdrawal PIN" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white" />
            <button onClick={() => runAction("withdraw_request", { amount: withdrawAmount, source: withdrawSource, pin: withdrawPin }, () => setWithdrawModal(false))} className="ufx-gold-btn w-full py-3 rounded-xl text-xs">Submit Withdrawal</button>
          </div>
        </div>
      )}

      {compoundModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="ufx-card rounded-2xl max-w-md w-full p-6 space-y-4 border-[#F5A623]/45">
            <div className="flex justify-between"><h3 className="text-base font-extrabold text-white">Lock in Compounding</h3><button onClick={() => setCompoundModal(false)}>✕</button></div>
            <div className="flex flex-wrap gap-2">
              {[30, 90, 120, 180, 365].map((d) => (
                <button key={d} onClick={() => setCompoundTerm(d)} className={`px-3 py-1.5 rounded-xl text-xs font-bold ${compoundTerm === d ? "ufx-gold-btn" : "bg-[#090D16] border border-white/10"}`}>{d}d</button>
              ))}
            </div>
            <input type="number" value={compoundAmount} onChange={(e) => setCompoundAmount(e.target.value)} placeholder="Amount ($)" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs font-mono text-white" />
            <button onClick={() => runAction("compound_lock", { amount: compoundAmount, termDays: compoundTerm }, () => setCompoundModal(false))} className="ufx-gold-btn w-full py-3 rounded-xl text-xs">Confirm Lock</button>
          </div>
        </div>
      )}

      {ticketModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="ufx-card rounded-2xl max-w-md w-full p-6 space-y-4 border-[#F5A623]/45">
            <div className="flex justify-between"><h3 className="text-base font-extrabold text-white">New Support Message</h3><button onClick={() => setTicketModal(false)}>✕</button></div>
            <input value={ticketSubject} onChange={(e) => setTicketSubject(e.target.value)} placeholder="Subject" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white" />
            <textarea rows={4} value={ticketMessage} onChange={(e) => setTicketMessage(e.target.value)} placeholder="Message..." className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white" />
            <button onClick={() => runAction("create_ticket", { subject: ticketSubject, message: ticketMessage }, () => setTicketModal(false))} className="ufx-gold-btn w-full py-3 rounded-xl text-xs">Send Message</button>
          </div>
        </div>
      )}
    </div>
  );
}
