"use client";
import { isWeekendMarketClosed } from "@/lib/marketSchedule";


import React, { useEffect, useState , useRef} from "react";
import { runTradingPoolEngine } from "@/lib/tradingPoolEngine";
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

export default function DashboardShell({ initialTab }: { initialTab?: TabId }) {
  const router = useRouter();
  const getInitialTabFromLocation = (fallback?: TabId): TabId => {
    if (typeof window !== "undefined") {
      const clean = window.location.pathname.replace(/\/+$/, "");
      if (clean === "/dashboard") return "dashboard" as TabId;
      const parts = clean.split("/").filter(Boolean);
      const seg = parts[0] === "dashboard" ? parts[1] : parts[0];
      const allowed: TabId[] = [
        "dashboard",
        "signals",
        "builder",
        "earnings",
        "transactions",
        "referrals",
        "offers",
        "wallet",
        "verification",
        "profile",
        "support",
        "settings",
        "app",
      ];
      if (seg && allowed.includes(seg as TabId)) return seg as TabId;
    }
    return fallback ?? ("signals" as TabId);
  };
  const [activeTab, setActiveTab] = useState<TabId>(() => getInitialTabFromLocation(initialTab));
  useEffect(() => {
    if (typeof window !== "undefined") {
      const fromPath = resolveTabFromPath(window.location.pathname);
      setActiveTab(fromPath);
      return;
    }
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const lockedTab = resolveTabFromPath(window.location.pathname);
    setActiveTab((prev) => (prev === lockedTab ? prev : lockedTab));
  }, []);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.innerWidth < 1024) {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      document.querySelectorAll("main, [data-scroll-container]").forEach((el) => {
        (el as HTMLElement).scrollTop = 0;
      });
    }
  }, [activeTab]);
  const resolveTabFromPath = (pathname: string): TabId => {
    const clean = pathname.replace(/\/+$/, "");
    if (!clean || clean === "/dashboard") return "dashboard" as TabId;
    const parts = clean.split("/").filter(Boolean);
    const seg = parts[0] === "dashboard" ? parts[1] : parts[0];
    const allowed: TabId[] = [
      "dashboard",
      "signals",
      "builder",
      "earnings",
      "transactions",
      "referrals",
      "offers",
      "wallet",
      "verification",
      "profile",
      "support",
      "settings",
      "app",
    ];
    return (allowed.includes(seg as TabId) ? seg : "dashboard") as TabId;
  };
  const navigateTab = (tab: TabId) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (typeof window !== "undefined") {
      const targetUrl = tab === "dashboard" ? "/dashboard" : `/dashboard/${tab}`;
      if (window.location.pathname.replace(/\/+$/, "") !== targetUrl) {
        window.history.pushState({ tab }, "", targetUrl);
      }
    }
  };
  useEffect(() => {
    if (typeof window === "undefined") return;
    const currentUrl = activeTab === "dashboard" ? "/dashboard" : `/dashboard/${activeTab}`;
    if (window.location.pathname.replace(/\/+$/, "") === currentUrl && !window.history.state?.tab) {
      window.history.replaceState({ tab: activeTab }, "", currentUrl);
    }
    const handlePopState = () => {
      const nextTab = resolveTabFromPath(window.location.pathname);
      setActiveTab(nextTab);
      setMobileMenuOpen(false);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [activeTab]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [gatewaySettings, setGatewaySettings] = useState<{
    deposit_enabled: boolean;
    withdrawal_enabled: boolean;
    min_deposit: number;
    min_withdrawal: number;
    deposit_off_message: string;
    withdrawal_off_message: string;
    manual_address_bep20: string;
    manual_address_trc20: string;
  }>({
    deposit_enabled: true,
    withdrawal_enabled: true,
    min_deposit: 20,
    min_withdrawal: 20,
    deposit_off_message: "Temporarily deposit off",
    withdrawal_off_message: "Temporarily withdrawal off",
    manual_address_bep20: DEPOSIT_WALLET_BEP20,
    manual_address_trc20: DEPOSIT_WALLET_TRC20,
  });
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [teamDownline, setTeamDownline] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [locks, setLocks] = useState<any[]>([]);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [showTelegramBanner, setShowTelegramBanner] = useState(true);
  const [show2FABanner, setShow2FABanner] = useState(true);
  const [marketCategory, setMarketCategory] = useState<"Forex" | "Indices" | "Stocks" | "Crypto">("Forex");
  const [liveMarketData, setLiveMarketData] = useState<Record<string, Array<{ pair: string; name: string; price: string; change: string; up: boolean }>>>(MARKET_DATA);

  useEffect(() => {
    let active = true;
    const syncMarkets = async () => {
      try {
        const res = await fetch("/api/market/live", { cache: "no-store" });
        if (!res.ok || !active) return;
        const json = await res.json();
        if (json?.ok && json?.markets && active) {
          setLiveMarketData((prev) => {
            const next = { ...prev, ...json.markets };
            const liveGold = Number((typeof window !== "undefined" ? (window as any).__ufxLiveGoldPrice : 0) || 0);
            if (liveGold > 100 && Array.isArray(next.Forex)) {
              next.Forex = next.Forex.map((row: any) =>
                row.pair === "XAUUSD"
                  ? {
                      ...row,
                      price: liveGold.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                    }
                  : row
              );
            }
            return next;
          });
        }
      } catch {}
    };
    void syncMarkets();
    const timer = setInterval(syncMarkets, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  const [marketTimeframe, setMarketTimeframe] = useState("1Y");
  const [signalTimeframe, setSignalTimeframe] = useState("1H");
  const [prefLang, setPrefLang] = useState("English");
  const [notifyEmailState, setNotifyEmailState] = useState(true);
  const [notifyPayoutState, setNotifyPayoutState] = useState(true);
  const [notifyRefState, setNotifyRefState] = useState(true);
  const [signalBottomTab, setSignalBottomTab] = useState<"open" | "history">("open");
  const [goldData, setGoldData] = useState<{
    price: number;
    changePct: number;
    high24h: number;
    low24h: number;
    turnover24h: string;
    phase?: string;
    bid?: number;
    ask?: number;
  }>({ price: 3612.43, changePct: 0.45, high24h: 3681.55, low24h: 3595.52, turnover24h: "17.91M" });
  const [candles, setCandles] = useState<Array<{ o: number; h: number; l: number; c: number; v: number; t: string; openTime: number }>>([]);
  const [smoothPrice, setSmoothPrice] = useState<number>(3612.43);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [obTick, setObTick] = useState(0);

  // Institutional Order Ticket, Pending Limit Orders & Live Positions (strictly scoped to /dashboard/signals)
const prevSpotPriceRef = useRef<number | null>(null);
  const [tickDir, setTickDir] = useState<"up" | "down" | "flat">("flat");
  const [orderType, setOrderType] = useState<"Market" | "Limit">("Market");
  const [marginMode, setMarginMode] = useState<"Cross" | "Isolated">("Cross");
  const [leverage, setLeverage] = useState<number>(1);

  const [levDropdownOpen, setLevDropdownOpen] = useState<boolean>(false);
  const levDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!levDropdownOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (levDropdownRef.current && !levDropdownRef.current.contains(e.target as Node)) {
        setLevDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLevDropdownOpen(false);
    };
    document.addEventListener("pointerdown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [levDropdownOpen]);
  const [orderAmount, setOrderAmount] = useState<string>("10.00");
  const [forexLot, setForexLot] = useState<string>("0.01");
  useEffect(() => {
    const lotNum = Math.max(0.01, Number(forexLot || 0.01));
    const nextMargin = (lotNum * 1000).toFixed(2);
    setOrderAmount((prev) => (prev === nextMargin ? prev : nextMargin));
  }, [forexLot]);
  const [limitPrice, setLimitPrice] = useState<string>("");
  const [tpPrice, setTpPrice] = useState<string>("");
  const [slPrice, setSlPrice] = useState<string>("");
  const [tradeNotice, setTradeNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pendingOrders, setPendingOrders] = useState<Array<{
    id: string;
    side: "BUY" | "SELL";
    targetPrice: number;
    margin: number;
    leverage: number;
    sizeOz: number;
    tp?: number;
    sl?: number;
    createdAt: string;
  }>>([]);
  const [openPositions, setOpenPositions] = useState<Array<{
    id: string;
    side: "BUY" | "SELL";
    entryPrice: number;
    margin: number;
    leverage: number;
    sizeOz: number;
    tp?: number;
    sl?: number;
    openedAt: string;
  }>>([]);
  const [recentlyOpenedIds] = React.useState(() => new Map());
  const [editingTpSlId, setEditingTpSlId] = useState<string | null>(null);
  const [tpSlDrafts, setTpSlDrafts] = useState<Record<string, { tp: string; sl: string }>>({});
  const tpSlGraceRef = useRef<number>(0);
  const [tradeHistory, setTradeHistory] = useState<Array<{
    id: string;
    side: "BUY" | "SELL";
    entryPrice: number;
    exitPrice: number;
    margin: number;
    leverage: number;
    pnl: number;
    roe: number;
    reason?: string;
    closedAt: string;
    tradingPoolAfter?: number;
    availableBalanceAfter?: number;
  }>>([]);

  const tradeStorageKey = `ufx_signals_state_${String(user?.id || user?.email || "default")}`;
  const applyClosedTradesToPoolAndHistory = (
    closedItems: Array<{
      id: string;
      side: "BUY" | "SELL";
      entryPrice: number;
      exitPrice: number;
      margin: number;
      leverage: number;
      lotSize?: number;
      sizeOz?: number;
      pnl: number;
      roe: number;
      reason?: string;
      closedAt: string;
    }>
  ) => {
    if (!closedItems.length) return;
    let runningPool = Number((user as any)?.trading_pool ?? 0);
    let runningAvail = Number((user as any)?.withdrawable_balance ?? 0);
    let runningTarget = Number((user as any)?.pool_target ?? runningPool);

    const enriched = closedItems.map((item) => {
      const res = runTradingPoolEngine({
        current: {
          tradingPool: runningPool,
          availableBalance: runningAvail,
          poolTarget: runningTarget,
        },
        action: "TRADE_CLOSE",
        amount: Number(item.pnl || 0),
        tradeMeta: { tradeId: item.id, symbol: "XAUUSD", side: item.side },
      });
      runningPool = res.state.tradingPool;
      runningAvail = res.state.availableBalance;
      runningTarget = res.state.poolTarget;
      const resolvedLot = Math.max(0.01, Number((item as any)?.lotSize ?? (item as any)?.sizeOz ?? 0.01));
      return {
        ...item,
        lotSize: resolvedLot,
        sizeOz: resolvedLot,
        tradingPoolAfter: runningPool,
        availableBalanceAfter: runningAvail,
      };
    });

    setUser((prev: any) =>
      prev
        ? {
            ...prev,
            trading_pool: runningPool,
            withdrawable_balance: runningAvail,
            pool_target: runningTarget,
          }
        : prev
    );
    setTradeHistory((prev) => [...enriched, ...prev]);
  };
  const makeUniqueTicketId = React.useCallback((prefix = "UFX-TKT") => {
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    const ts = Date.now().toString(36).toUpperCase();
    return `${prefix}-${ts}-${rand}`;
  }, []);

  const dedupeTradeHistoryList = React.useCallback((list: Array<any>) => {
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    const out: Array<any> = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const rawId = String(item.client_trade_id ?? item.clientTradeId ?? item.id ?? item.ticketCode ?? "").trim();
      const cleanId = rawId.replace(/-(adm-|sig-)?\d{6,}$/, "");
      const ts = item.closedAt ? new Date(item.closedAt).getTime() : NaN;
      const secBucket = Number.isFinite(ts) ? Math.floor(ts / 2000) : "";
      const sig = [
        String(item.side || "").toUpperCase(),
        Number(item.entryPrice ?? item.entry_price ?? 0).toFixed(2),
        Number(item.exitPrice ?? item.exit_price ?? 0).toFixed(2),
        Number(item.pnl ?? item.realized_pnl ?? 0).toFixed(2),
        secBucket,
      ].join("|");
      if ((cleanId && seen.has("id:" + cleanId)) || (!cleanId && seen.has("sig:" + sig))) {
        continue;
      }
      if (cleanId) seen.add("id:" + cleanId);
      seen.add("sig:" + sig);
      out.push(item);
    }
    return out;
  }, []);

  const hydratedRef = useRef<boolean>(false);

  const computeWalletViewBalances = React.useCallback(() => {
    const depRaw = Math.max(0, Number((user as any)?.total_deposited ?? 0));
    const curPool = Math.max(0, Number((user as any)?.trading_pool ?? 0));
    const curAvailRaw = Number((user as any)?.withdrawable_balance ?? 0);
    const withdrawnRaw = Math.max(0, Number((user as any)?.total_withdrawn ?? 0));
    const closedList = Array.isArray(tradeHistory) ? [...tradeHistory].reverse() : [];

    // If closed trades exist, replay chronologically from principal deposit:
    // - Deposits set Trading Pool
    // - Profits add to Available Balance (Trading Pool stays unchanged)
    // - Losses deplete Available Balance to $0.00 first, then reduce Trading Pool
    const newestTrade = Array.isArray(tradeHistory) && tradeHistory.length > 0 ? tradeHistory[0] : null;
    const newestSnapSum = newestTrade
      ? Number((newestTrade as any)?.tradingPoolAfter ?? 0) + Number((newestTrade as any)?.availableBalanceAfter ?? 0)
      : null;
    if (newestTrade && Number((newestTrade as any)?.pnl || 0) < 0 && newestSnapSum !== null && newestSnapSum <= 0) {
      return { walletTradingPool: 0, walletAvailableBalance: 0 };
    }
    if (closedList.length > 0) {
      let pool = depRaw > 0 ? depRaw : curPool;
      let avail = 0;
      for (const tr of closedList) {
        const pnlVal = Number((tr as any)?.pnl ?? 0);
        if (!Number.isFinite(pnlVal) || pnlVal === 0) continue;
        if (pnlVal > 0) {
          avail = Number((avail + pnlVal).toFixed(2));
        } else {
          const loss = Math.abs(pnlVal);
          const fromAvail = Math.min(avail, loss);
          avail = Number((avail - fromAvail).toFixed(2));
          const remLoss = Number((loss - fromAvail).toFixed(2));
          if (remLoss > 0) {
            pool = Math.max(0, Number((pool - remLoss).toFixed(2)));
          }
        }
      }
      avail = Math.max(0, Number((avail - withdrawnRaw).toFixed(2)));
      const aiLocked = Math.max(0, Number((user as any)?.ultimax_ai_locked ?? 0));
      const shownPool = Math.max(0, Number((pool - aiLocked).toFixed(2)));
      return { walletTradingPool: shownPool, walletAvailableBalance: avail };
    }

    // Fallback when no closed trade rows are loaded yet:
    // If Available Balance went negative (e.g. -1.25), floor Available at 0.00 and deduct deficit from Trading Pool
    if (curAvailRaw < 0) {
      const deficit = Math.abs(curAvailRaw);
      return {
        walletTradingPool: Math.max(0, Number((curPool - deficit).toFixed(2))),
        walletAvailableBalance: 0,
      };
    }
    return {
      walletTradingPool: curPool,
      walletAvailableBalance: Math.max(0, Number(curAvailRaw.toFixed(2))),
    };
  }, [user, tradeHistory]);


  const syncedPosSigRef = useRef<Record<string, string>>({});
  const adminClosedHandledRef = useRef<Set<string>>(new Set());
  const closingIdsRef = useRef<Set<string>>(new Set());
  const openingOrderLockRef = useRef<{ ts: number; sig: string }>({ ts: 0, sig: "" });
  const orderActionBusyRef = useRef<boolean>(false);
  const lastSideClickTsRef = useRef<Record<string, number>>({});
  const recentlyClosedIdsRef = useRef(new Map<string, number>());

  useEffect(() => {
    const uId = Number((user as any)?.id || 0);
    const uEmail = String((user as any)?.email || "");
    if (!uId && !uEmail) return;
    const activeIds = new Set(openPositions.map((p) => String(p.id)));
    // Cross-device safe: closing is handled explicitly via /api/trades/close
    for (const k of Object.keys(syncedPosSigRef.current)) {
      if (!activeIds.has(k)) delete syncedPosSigRef.current[k];
    }
    const curMark = Number((typeof window !== "undefined" ? (window as any).__ufxLiveGoldPrice : 0) || 0);
    for (const pos of openPositions) {
      const idStr = String(pos.id);
      if (adminClosedHandledRef.current.has(idStr)) continue;
      const lotNum = Number((pos as any).lotSize ?? pos.sizeOz ?? 0.01);
      const entryNum = Number(pos.entryPrice || 0);
      const tpVal = pos.tp ?? null;
      const slVal = pos.sl ?? null;
      const sig = `${uId}|${pos.side}|${lotNum}|${entryNum}|${tpVal ?? ""}|${slVal ?? ""}`;
      if (syncedPosSigRef.current[idStr] === sig) continue;
      syncedPosSigRef.current[idStr] = sig;
      void fetch("/api/admin/trades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "sync_open",
          userId: uId,
          email: uEmail,
          clientTradeId: idStr,
          symbol: "XAUUSD",
          side: pos.side,
          lotSize: lotNum,
          entryPrice: entryNum,
          markPrice: curMark > 100 ? curMark : undefined,
          margin: Number(pos.margin || 0),
          leverage: Number(pos.leverage || 1),
          tp: tpVal,
          sl: slVal,
        }),
      }).catch(() => {});
    }
  }, [openPositions, user]);

  // Poll server for any open positions closed by Admin so user UI, history & balance update immediately
  useEffect(() => {
    const uId = Number((user as any)?.id || 0);
    const uEmail = String((user as any)?.email || "");
    if ((!uId && !uEmail) || openPositions.length === 0) return;

    const checkAdminClosed = async () => {
      try {
        const ids = openPositions.map((p) => String(p.id));
        const res = await fetch("/api/admin/trades", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            action: "user_status",
            userId: uId,
            email: uEmail,
            clientTradeIds: ids,
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        const closedList: any[] = Array.isArray(data?.closedTrades) ? data.closedTrades : [];
        if (closedList.length === 0) return;

        const newlyClosedMap = new Map<string, any>();
        for (const c of closedList) {
          const cid = String(c.client_trade_id || "");
          if (cid && !adminClosedHandledRef.current.has(cid)) {
            adminClosedHandledRef.current.add(cid); recentlyClosedIdsRef.current.set(cid, Date.now());
            newlyClosedMap.set(cid, c);
          }
        }
        if (newlyClosedMap.size === 0) return;

        setOpenPositions((prev) => {
          const closingPositions = prev.filter((p) => newlyClosedMap.has(String(p.id)));
          if (closingPositions.length > 0) {
            setTradeHistory((histPrev) => { const __rawHistPrev = histPrev;
              const newEntries = closingPositions.map((pos) => {
                const srv = newlyClosedMap.get(String(pos.id));
                const exitP = Number(srv?.exit_price || pos.entryPrice || 0);
                const pnlVal = Number(srv?.pnl ?? 0);
                const roeVal = pos.margin > 0 ? Number(((pnlVal / pos.margin) * 100).toFixed(2)) : 0;
                return {
                  id: `${pos.id}-adm-${Date.now()}`,
                  side: pos.side,
                  entryPrice: pos.entryPrice,
                  exitPrice: Number(exitP.toFixed(2)),
                  margin: pos.margin,
                  leverage: pos.leverage,
                  pnl: pnlVal,
                  roe: roeVal,
                  reason: srv?.close_reason || "Admin Closed",
                  closedAt: new Date().toISOString(),
                  tradingPoolAfter: srv?.trading_pool_after,
                  availableBalanceAfter: srv?.available_balance_after,
                };
              });
              return [...newEntries, ...histPrev];
            });
          }
          return prev.filter((p) => !newlyClosedMap.has(String(p.id)));
        });

        if (data?.balances) {
          setUser((prev: any) =>
            prev
              ? {
                  ...prev,
                  trading_pool: Number(data.balances.trading_pool ?? prev.trading_pool ?? 0),
                  withdrawable_balance: Number(
                    data.balances.withdrawable_balance ?? prev.withdrawable_balance ?? 0
                  ),
                  pool_target: Number(data.balances.pool_target ?? prev.pool_target ?? 0),
                }
              : prev
          );
        }
      } catch {}
    };

    void checkAdminClosed();
    const timer = setInterval(checkAdminClosed, 1500);
    return () => clearInterval(timer);
  }, [openPositions, user]);

  // Restore saved Positions, Open Orders, History & Ticket prefs from PostgreSQL via /api/dashboard
  useEffect(() => {
    let active = true;
    fetch("/api/dashboard", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        const ds = d?.dashboardState || null;
        if (ds?.signals_tf && typeof ds.signals_tf === "string") {
          setSignalTimeframe(ds.signals_tf);
        }
        if (typeof ds?.last_shown_sig === "string") {
          ufxPushTokenRef.current = ds.last_shown_sig;
          setUfxPushToken(ds.last_shown_sig);
        }
        if (Array.isArray(d?.readNotifIds)) {
          const ids = d.readNotifIds.map((x: unknown) => String(x || "")).filter(Boolean);
          readNotifRef.current = ids;
          setReadNotifIds(ids);
        }
        try {
          const parsed = ds?.trade_state_json ? JSON.parse(ds.trade_state_json) : null;
          if (parsed && typeof parsed === "object") {
            if (Array.isArray(parsed.openPositions)) {
              setOpenPositions((prev) => {
                const now = Date.now();
                for (const [k, ts] of recentlyOpenedIds.entries()) {
                  if (now - ts > 30000) recentlyOpenedIds.delete(k);
                }
                const serverIds = new Set(parsed.openPositions.map((x: any) => String(x?.id || "")));
                const protectedLocal = prev.filter((p) => {
                  const pid = String(p?.id || "");
                  return (
                    pid &&
                    !serverIds.has(pid) &&
                    recentlyOpenedIds.has(pid) &&
                    !closingIdsRef.current.has(pid) &&
                    !adminClosedHandledRef.current.has(pid)
                  );
                });
                return protectedLocal.length > 0 ? [...protectedLocal, ...parsed.openPositions] : parsed.openPositions;
              });
            }
            if (Array.isArray(parsed.pendingOrders)) setPendingOrders(parsed.pendingOrders);
            try {
              const resolvedUid = String(d?.user?.id || user?.id || "");
              const lsRaw = null;
              const lsList = lsRaw ? JSON.parse(lsRaw) : [];
              const tableClosed = Array.isArray(d?.closedTrades) ? d.closedTrades : [];
              const dbList = Array.isArray(parsed.tradeHistory) ? parsed.tradeHistory : [];
              const seen = new Set();
              const merged = [...tableClosed, ...dbList, ...(Array.isArray(lsList) ? lsList : [])].filter((item) => {
                const k = String(item?.id || item?.ticketCode || item?.closedAt || JSON.stringify(item));
                if (seen.has(k)) return false;
                seen.add(k);
                return true;
              });
              const __dedupedMerged = dedupeTradeHistoryList(merged); if (__dedupedMerged.length > 0) setTradeHistory(__dedupedMerged);
            } catch {
              const fallbackClosed = [
                ...(Array.isArray(d?.closedTrades) ? d.closedTrades : []),
                ...(Array.isArray(parsed.tradeHistory) ? parsed.tradeHistory : []),
              ];
              if (fallbackClosed.length > 0) setTradeHistory(dedupeTradeHistoryList(fallbackClosed));
            }
            if (parsed.orderType === "Market" || parsed.orderType === "Limit") setOrderType(parsed.orderType);
            if (parsed.marginMode === "Cross" || parsed.marginMode === "Isolated") setMarginMode(parsed.marginMode);
            if (typeof parsed.leverage === "number" && parsed.leverage > 0) setLeverage(1);
            if (typeof parsed.marketTimeframe === "string" && parsed.marketTimeframe) setMarketTimeframe(parsed.marketTimeframe);
            if (typeof parsed.prefLang === "string" && parsed.prefLang) setPrefLang(parsed.prefLang);
            if (typeof parsed.notifyEmailState === "boolean") setNotifyEmailState(parsed.notifyEmailState);
            if (typeof parsed.notifyPayoutState === "boolean") setNotifyPayoutState(parsed.notifyPayoutState);
            if (typeof parsed.notifyRefState === "boolean") setNotifyRefState(parsed.notifyRefState);
            if (typeof parsed.showTelegramBanner === "boolean") setShowTelegramBanner(parsed.showTelegramBanner);
            if (typeof parsed.show2FABanner === "boolean") setShow2FABanner(parsed.show2FABanner);
            setOrderAmount((Math.max(0.01, Number(forexLot || 0.01)) * 1000).toFixed(2));
          }
        } catch {}
        hydratedRef.current = true;
        setNotifsHydrated(true);
      })
      .catch(() => {
        hydratedRef.current = true;
        setNotifsHydrated(true);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Persist Positions, Open Orders, History & Ticket prefs to PostgreSQL automatically
  useEffect(() => {
    if (!hydratedRef.current || !user?.id) return;
    try {
      if (dedupeTradeHistoryList(tradeHistory).length > 0) {
      } else {
      }
    } catch {}
    void fetch("/api/dashboard/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        action: "save_dashboard_state",
        userId: Number(user.id),
        tradeState: {
          openPositions,
          pendingOrders,
          tradeHistory,
          orderType,
          marginMode,
          leverage,
          orderAmount,
          marketTimeframe,
          prefLang,
          notifyEmailState,
          notifyPayoutState,
          notifyRefState,
          showTelegramBanner,
          show2FABanner,
        },
      }),
    }).catch(() => {});
  }, [user?.id, openPositions, pendingOrders, tradeHistory,
          orderType, marginMode, leverage, orderAmount,
          marketTimeframe, prefLang, notifyEmailState, notifyPayoutState, notifyRefState, showTelegramBanner, show2FABanner]);

  // Persist user's selected timeframe in PostgreSQL without mutating URL query string
  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        if (url.searchParams.has("tf")) {
          url.searchParams.delete("tf");
          window.history.replaceState({ ...(window.history.state || {}), tab: activeTab }, "", url.toString());
        }
      }
      if (hydratedRef.current && user?.id) {
        void fetch("/api/dashboard/action", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            action: "save_dashboard_state",
            userId: Number(user.id),
            signalsTf: signalTimeframe,
          }),
        }).catch(() => {});
      }
    } catch {}
  }, [signalTimeframe, user?.id]);

  const totalPoolBalance = Number(user?.trading_pool || 0) + Number(user?.withdrawable_balance || 0);
  const isPrimePlan = totalPoolBalance >= 1000;
  const requiredSignalsCount = isPrimePlan ? 3 : 2;
  const perSignalProfitPct = isPrimePlan ? 1 / 3 : 0.5;
  const [signalWindowActive, setSignalWindowActive] = useState<boolean>(false);
  const [completedSignalCount, setCompletedSignalCount] = useState<number>(0);

  const computeForexPnlUsd = (side: "BUY" | "SELL", entryPrice: number, currentPrice: number, lotSize = 0.01) => {
    const diff = side === "BUY" ? currentPrice - entryPrice : entryPrice - currentPrice;
    const lots = Math.max(0.01, Number(lotSize || 0.01));
    return Number((diff * (lots / 0.01)).toFixed(2));
  };

  // Sync active PKT signal window status from chart-controller schedule without affecting non-signal tabs
  useEffect(() => {
    if (activeTab !== "signals") return;
    let cancelled = false;
    const checkWindow = async () => {
      try {
        const res = await fetch("/api/admin/chart-controller", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const ctrl = json?.control;
        if (!ctrl) return;
        let times: string[] = ["12:00", "15:00", "19:15"];
        try {
          const parsed = JSON.parse(ctrl.signal_times_json || "null");
          if (Array.isArray(parsed) && parsed.length > 0) times = parsed.map((x: any) => String(x || "").trim()).filter(Boolean);
        } catch {}
        const pktNow = new Intl.DateTimeFormat("en-GB", {
          timeZone: "Asia/Karachi",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date());
        const [nh, nm] = pktNow.split(":").map(Number);
        const nowMin = (nh || 0) * 60 + (nm || 0);
        const inWindow =
          Boolean(ctrl.active) ||
          times.some((t) => {
            const [sh, sm] = t.split(":").map(Number);
            if (!Number.isFinite(sh) || !Number.isFinite(sm)) return false;
            const slotMin = sh * 60 + sm;
            return Math.abs(nowMin - slotMin) <= 30;
          });
        if (!cancelled) setSignalWindowActive(inWindow);
      } catch {}
    };
    checkWindow();
    const id = setInterval(checkWindow, 15000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [activeTab]);

  // Auto-close signal-window trades when profit hits 0.5% (Standard <$1000, 2 signals = 1%) or ~0.3333% (Prime $1000+, 3 signals = 1%)
  useEffect(() => {
    if (activeTab !== "signals" || !signalWindowActive || openPositions.length === 0) return;
    const curPrice = Number(goldData.price || 0);
    if (curPrice <= 0) return;
    const baseCapital = Math.max(50, totalPoolBalance);
    const targetProfitUsd = (baseCapital * perSignalProfitPct) / 100;

    const toClose: typeof openPositions = [];
    const stillOpen: typeof openPositions = [];

    for (const pos of openPositions) {
      const lotForPos = Math.max(0.01, Number((pos as any).lotSize || 0.01));
      const pnlUsd = computeForexPnlUsd(pos.side, Number(pos.entryPrice || curPrice), curPrice, lotForPos);
      const isSignalTrade = Boolean((pos as any).isSignalTrade);
      if (isSignalTrade && completedSignalCount < requiredSignalsCount && pnlUsd >= targetProfitUsd) {
        toClose.push({ ...pos, id: pos.id });
      } else {
        stillOpen.push(pos);
      }
    }

    if (toClose.length > 0) {
      setOpenPositions(stillOpen);
      setCompletedSignalCount((c) => Math.min(requiredSignalsCount, c + toClose.length));
      applyClosedTradesToPoolAndHistory(
        toClose.map((pos) => {
          const lotForPos = Math.max(0.01, Number((pos as any).lotSize || 0.01));
          const pnlUsd = computeForexPnlUsd(pos.side, Number(pos.entryPrice || curPrice), curPrice, lotForPos);
          const roePct = pos.margin > 0 ? Number(((pnlUsd / pos.margin) * 100).toFixed(2)) : perSignalProfitPct;
          return {
            id: `${pos.id}-sig-${Date.now()}`,
            side: pos.side,
            entryPrice: pos.entryPrice,
            exitPrice: curPrice,
            margin: pos.margin,
            leverage: pos.leverage,
        sizeOz: Number(Math.max(0.01, Number(forexLot || 0.01)).toFixed(2)),
            pnl: pnlUsd,
            roe: roePct,
            reason: `Signal Auto-Close (${isPrimePlan ? 'Prime 3x=1%' : 'Standard 2x=1%'})`,
            closedAt: new Date().toISOString(),
          };
        })
      );
      setTradeNotice({
        type: "ok",
        text: `Signal target (${perSignalProfitPct.toFixed(2)}%) hit — trade auto-closed & profit credited.`,
      });
    }
  }, [activeTab, signalWindowActive, goldData.price, openPositions, completedSignalCount, requiredSignalsCount, perSignalProfitPct, totalPoolBalance, isPrimePlan]);

    // Auto-execute Pending Limit Orders & TP/SL on every live price tick
  useEffect(() => {
    const curPrice = Number(goldData.price || 0);
    if (!curPrice || curPrice <= 0) return;

    if (activeTab === "signals" && editingTpSlId === null && pendingOrders.length > 0) {
      const triggered: typeof pendingOrders = [];
      const remaining: typeof pendingOrders = [];
      for (const ord of pendingOrders) {
        const hit =
          (ord.side === "SELL" && curPrice >= ord.targetPrice) ||
          (ord.side === "BUY" && curPrice <= ord.targetPrice);
        if (hit) triggered.push(ord);
        else remaining.push(ord);
      }
      if (triggered.length > 0) {
        setPendingOrders(remaining);
        setOpenPositions((prev) => [
          ...triggered.map((ord) => ({
            id: ord.id,
            side: ord.side,
            entryPrice: ord.targetPrice,
            margin: ord.margin,
            leverage: ord.leverage,
            sizeOz: ord.sizeOz,
            tp: ord.tp,
            sl: ord.sl,
            openedAt: new Date().toTimeString().slice(0, 8),
          })),
          ...prev,
        ]);
        const first = triggered[0];
        setTradeNotice({
          type: "ok",
          text: `Limit Filled: ${first.side} ${first.sizeOz.toFixed(3)} oz XAU/USD @ ${first.targetPrice.toFixed(2)}`,
        });
        setTimeout(() => setTradeNotice(null), 3500);
      }
    }

    if (openPositions.length > 0) {
      const livePrice = curPrice;
      const closedList: Array<{ pos: (typeof openPositions)[number]; exitP: number; reason: string }> = [];
      for (const pos of openPositions) {
        let hitReason = "";
        let exitP = livePrice;
        const tpVal = Number((pos as any).tp ?? 0);
        const slVal = Number((pos as any).sl ?? 0);
        if (true) {
          if (Number.isFinite(tpVal) && tpVal > 0) {
            const tpHit = pos.side === "BUY" ? livePrice >= tpVal : livePrice <= tpVal;
            if (tpHit) {
              hitReason = "TP Hit";
              exitP = tpVal;
            }
          }
          if (!hitReason && Number.isFinite(slVal) && slVal > 0) {
            const slHit = pos.side === "BUY" ? livePrice <= slVal : livePrice >= slVal;
            if (slHit) {
              hitReason = "SL Hit";
              exitP = slVal;
            }
          }
        }
        if (hitReason) closedList.push({ pos, exitP, reason: hitReason });
      }
      if (closedList.length > 0) {
        const closedIds = new Set(closedList.map((x) => x.pos.id));
        setOpenPositions((prev) => prev.filter((item) => !closedIds.has(item.id)));
        setEditingTpSlId((cur) => (cur && closedIds.has(cur) ? null : cur));
        const uId = Number((user as any)?.id || 0);
        const uEmail = String((user as any)?.email || "");
        const preparedClosed = closedList.map(({ pos, exitP, reason }) => {
          const rawLot = Number((pos as any).lotSize ?? pos.sizeOz ?? forexLot ?? 0.01);
          const lotForClose = Math.max(0.01, Number(rawLot.toFixed(2)));
          const pnl = computeForexPnlUsd(pos.side, Number(pos.entryPrice || exitP), exitP, lotForClose);
          const roe = pos.margin > 0 ? Number(((pnl / pos.margin) * 100).toFixed(2)) : 0;
          if (uId) {
            void fetch("/api/trades/close", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "include",
              body: JSON.stringify({
                userId: uId,
                email: uEmail,
                clientTradeId: String(pos.id),
                ticketCode: String((pos as any).ticketCode || pos.id),
                symbol: "XAUUSD",
                side: pos.side,
                lotSize: lotForClose,
                entryPrice: Number(pos.entryPrice || exitP),
                exitPrice: Number(exitP.toFixed(2)),
                realizedPnl: pnl,
                reason,
              }),
            }).catch(() => {});
          }
          return {
            id: `${pos.id}-${Date.now()}`,
            side: pos.side,
            entryPrice: pos.entryPrice,
            exitPrice: Number(exitP.toFixed(2)),
            margin: pos.margin,
            leverage: pos.leverage,
            lotSize: lotForClose,
            sizeOz: lotForClose,
            pnl,
            roe,
            reason,
            closedAt: new Date().toTimeString().slice(0, 8),
          };
        });
        applyClosedTradesToPoolAndHistory(preparedClosed);
        for (const { pos, exitP } of closedList) {
          const lotForClose = Math.max(0.01, Number((pos as any).lotSize ?? pos.sizeOz ?? 0.01));
          const pnl = computeForexPnlUsd(pos.side, Number(pos.entryPrice || exitP), exitP, lotForClose);
              }
        }
      }
  }, [activeTab, goldData.price, editingTpSlId, pendingOrders, openPositions]);

  useEffect(() => {
    if (activeTab !== "signals") return;
    let rafId = 0;
    const tick = () => {
      setSmoothPrice((prev) => {
        const target = goldData.price;
        if (!prev || Math.abs(target - prev) > 250) return target;
        const diff = target - prev;
        if (Math.abs(diff) < 0.005) return target;
        return Number((prev + diff * 0.18).toFixed(3));
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [activeTab, goldData.price]);

  useEffect(() => {
    if (activeTab !== "signals") return;
    let alive = true;
    let controllerActive = false;

    const tfMsMap: Record<string, number> = {
      "1m": 60_000,
      "15m": 900_000,
      "1H": 3_600_000,
      "4H": 14_400_000,
      "1D": 86_400_000,
      "1W": 604_800_000,
    };
    const tfMs = tfMsMap[signalTimeframe] || 60_000;
    const alignBucket = (ms: number) => Math.floor(ms / tfMs) * tfMs;

    const fmtLocalTime = (openTime: number) => {
      const dt = new Date(openTime);
      if (signalTimeframe === "1D" || signalTimeframe === "1W") {
        return dt.toLocaleDateString("en-US", { month: "short", day: "2-digit" });
      }
      return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
    };

    const normalizeSeries = (rawList: any[]) => {
      const seen = new Map<number, { o: number; h: number; l: number; c: number; v: number; t: string; openTime: number }>();
      for (const item of rawList) {
        const ot = alignBucket(Number(item.openTime || Date.now()));
        seen.set(ot, {
          o: Number(Number(item.o).toFixed(2)),
          h: Number(Number(item.h).toFixed(2)),
          l: Number(Number(item.l).toFixed(2)),
          c: Number(Number(item.c).toFixed(2)),
          v: Number(item.v || 20),
          t: fmtLocalTime(ot),
          openTime: ot,
        });
      }
      return Array.from(seen.values()).sort((a, b) => a.openTime - b.openTime).slice(-40);
    };

    const applyTickToCandles = (
      prev: Array<{ o: number; h: number; l: number; c: number; v: number; t: string; openTime: number }>,
      livePrice: number,
      klineOpen?: number,
      klineHigh?: number,
      klineLow?: number,
      klineOpenTime?: number
    ) => {
      if (!prev.length) return prev;
      const list = [...prev];
      const last = list[list.length - 1];
      const nowBucket = klineOpenTime ? alignBucket(klineOpenTime) : alignBucket(Date.now());
      const c = Number(livePrice.toFixed(2));

      if (nowBucket > last.openTime) {
          const prevC = Number(last.c || c);
          const o = Number((klineOpen && Math.abs(klineOpen - prevC) < 15 ? klineOpen : prevC).toFixed(2));
          const minBody = Math.abs(c - o) < 0.35 ? (c >= o ? 0.35 : -0.35) : 0;
          const effC = Number((c + minBody).toFixed(2));
          const h = Number((Math.max(o, effC, klineHigh ?? effC) + 0.25).toFixed(2));
          const l = Number((Math.min(o, effC, klineLow ?? effC) - 0.25).toFixed(2));
          list.push({
            o,
            h,
            l,
            c: effC,
            v: 24,
            t: fmtLocalTime(nowBucket),
            openTime: nowBucket,
          });
          if (list.length > 40) list.shift();
          return list;
        }

        const minSpan = 0.55;
        const rawH = Math.max(last.h, last.o, c, klineHigh ?? c);
        const rawL = Math.min(last.l, last.o, c, klineLow ?? c);
        const pad = rawH - rawL < minSpan ? 0.28 : 0.05;
        const h = Number((rawH + pad).toFixed(2));
        const l = Number(Math.max(0.01, rawL - pad).toFixed(2));
        list[list.length - 1] = { ...last, c, h, l };
        return list;
      };

      const loadBackend = async (initialLoad: boolean) => {
      try {
        const res = await fetch("/api/market/gold?tf=" + encodeURIComponent(signalTimeframe), { cache: "no-store" });
        if (!res.ok || !alive) return;
        const j = await res.json();
        const ctrlOn = Boolean((j.control?.active || j.control?.phase === "normal_mode" || j.control?.phase === "returning") && j.control?.phase !== "live");
        controllerActive = ctrlOn;
        const p = Number(j.price || 3612.43);

        setGoldData((prev) => ({
          ...prev,
          price: p,
          ...(ctrlOn
            ? {
                bid: Number((p - 0.25).toFixed(2)),
                ask: Number((p + 0.25).toFixed(2)),
              }
            : {}),
          changePct: Number(j.changePct ?? prev.changePct),
          high24h: Number(j.high24h ?? prev.high24h),
          low24h: Number(j.low24h ?? prev.low24h),
          turnover24h: String(j.turnover24h || prev.turnover24h),
          phase: j.control?.phase || "live",
        }));

        if (Array.isArray(j.candles) && j.candles.length > 0) {
            setCandles((prev) => {
              const incoming = normalizeSeries(j.candles);
              if (!incoming.length) return prev;
              if (initialLoad || prev.length === 0) {
                return incoming;
              }
              // During smooth return / controller mode, keep all existing candles intact
              // and only update the latest candle smoothly so candles never vanish
              if (ctrlOn) {
                const copy = [...prev];
                const lastIdx = copy.length - 1;
                const lastItem = copy[lastIdx];
                const nextClose = Number(p.toFixed(2));
                const nextHigh = Number(Math.max(lastItem.h, lastItem.o, nextClose).toFixed(2));
                const nextLow = Number(Math.min(lastItem.l, lastItem.o, nextClose).toFixed(2));
                copy[lastIdx] = {
                  ...lastItem,
                  c: nextClose,
                  h: nextHigh,
                  l: nextLow,
                };
                return copy;
              }
              const byTime = new Map(prev.map((item) => [item.openTime, item]));
              for (let i = 0; i < incoming.length; i++) {
                const inc = incoming[i];
                if (!byTime.has(inc.openTime)) {
                  byTime.set(inc.openTime, inc);
                }
              }
              return Array.from(byTime.values())
                .sort((a, b) => a.openTime - b.openTime)
                .slice(-40);
            });
          }
        } catch {}
      };

      setCandles([]);
    loadBackend(true);
    let pollCounter = 0;
    const pollId = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      pollCounter += 1;
      if (controllerActive || pollCounter % 4 === 0) {
        loadBackend(false);
      }
    }, 1000);

    const wsInterval = signalTimeframe === "1m" ? "1m" : signalTimeframe === "15m" ? "15m" : signalTimeframe === "1H" ? "1h" : signalTimeframe === "4H" ? "4h" : signalTimeframe === "1D" ? "1d" : "1w";
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`wss://stream.binance.com:9443/stream?streams=paxgusdt@bookTicker/paxgusdt@kline_${wsInterval}`);
      ws.onerror = () => {};
      ws.onclose = () => {};
      ws.onmessage = (ev) => {
        if (!alive || controllerActive) return;
        try {
          const msg = JSON.parse(ev.data);
          const stream = String(msg?.stream || "");
          const d = msg?.data;
          if (!d) return;

          if (stream.includes("bookTicker")) {
            const bid = Number(d.b || 0);
            const ask = Number(d.a || 0);
            if (bid > 500 && ask > 500) {
              const mid = Number(((bid + ask) / 2).toFixed(2));
              setGoldData((prev) => ({
                ...prev,
                price: mid,
                bid: Number((mid - 0.25).toFixed(2)),
                ask: Number((mid + 0.25).toFixed(2)),
                high24h: Math.max(prev.high24h, mid),
                low24h: Math.min(prev.low24h, mid),
              }));
              setObTick((x) => x + 1);
              setCandles((prev) => applyTickToCandles(prev, mid));
            }
          } else if (stream.includes("kline") && d.k) {
            const k = d.k;
            const cPrice = Number(Number(k.c).toFixed(2));
            const oPrice = Number(Number(k.o).toFixed(2));
            const hPrice = Number(Number(k.h).toFixed(2));
            const lPrice = Number(Number(k.l).toFixed(2));
            const kOpenTime = Number(k.t || Date.now());
            if (cPrice > 500) {
              setCandles((prev) => applyTickToCandles(prev, cPrice, oPrice, hPrice, lPrice, kOpenTime));
            }
          }
        } catch {}
      };
    } catch {}

    return () => {
      alive = false;
      clearInterval(pollId);
      if (ws) {
        try { ws.close(); } catch {}
      }
    };
  }, [activeTab, signalTimeframe]);
  const [referralSubTab, setReferralSubTab] = useState<"direct" | "team">("direct");
  const [txTypeFilter, setTxTypeFilter] = useState("All Types");
  const [txStatusFilter, setTxStatusFilter] = useState("All Statuses");
  const [earningsRange, setEarningsRange] = useState<"year" | "6m" | "all">("year");
  const [earningsHoverIdx, setEarningsHoverIdx] = useState<number | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [appPlatform, setAppPlatform] = useState<"android" | "iphone">("android");

  const [fundModal, setFundModal] = useState<{ open: boolean; boostTier: string }>({ open: false, boostTier: "Standard Pool" });
  const [withdrawModal, setWithdrawModal] = useState(false);
  const [compoundModal, setCompoundModal] = useState(false);
  const [ticketModal, setTicketModal] = useState(false);

  const [depositNetwork, setDepositNetwork] = useState<"BEP20" | "TRC20">("BEP20");
  const [depositAmount, setDepositAmount] = useState("");
  const [depositHash, setDepositHash] = useState("");
  const [withdrawSource, setWithdrawSource] = useState<"profit" | "capital">("profit");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [withdrawPin, setWithdrawPin] = useState("");
  const [withdrawError, setWithdrawError] = useState("");
  const [compoundAmount, setCompoundAmount] = useState("");
  const [compoundTerm, setCompoundTerm] = useState(30);
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketMessage, setTicketMessage] = useState("");
  const [activeChatTicketId, setActiveChatTicketId] = useState<number | null>(null);
  const [liveChatInput, setLiveChatInput] = useState("");
  const [sendingLiveChat, setSendingLiveChat] = useState(false);
  const [floatingChatImage, setFloatingChatImage] = useState<string>("");
  const [chatMinimized, setChatMinimized] = useState(false);

  const [emailCodeSent, setEmailCodeSent] = useState(false);
  const [pinCodeSent, setPinCodeSent] = useState(false);
  const [pinOtp, setPinOtp] = useState("");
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
  const [submitting, setSubmitting] = useState(false);

  const notify = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let syncTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;
    const uid = String((user as any)?.id || (user as any)?.userId || "").trim();

    const triggerSync = () => {
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        void loadDashboard({ silent: true });
      }, 250);
    };

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const url = `${proto}//${window.location.host}/ws-sync`;
      try {
        ws = new WebSocket(url);
      } catch {
        reconnectTimer = setTimeout(connect, 2000);
        return;
      }
      ws.onopen = () => {
        if (uid && ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "auth", userId: uid }));
        }
      };
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data || "{}"));
          if (data?.type === "db_sync") triggerSync();
        } catch {}
      };
      ws.onclose = () => {
        if (!closed) reconnectTimer = setTimeout(connect, 2000);
      };
      ws.onerror = () => {
        try { ws?.close(); } catch {}
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (syncTimer) clearTimeout(syncTimer);
      try { ws?.close(); } catch {}
    };
  }, [(user as any)?.id, (user as any)?.userId]);

  const loadDashboard = async (opts: { silent?: boolean } = {}) => {
    const silent = Boolean(opts.silent);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store", credentials: "include", signal: controller.signal });
      if (res.status === 401) {
        window.location.assign("/signin");
        return;
      }
      const data = await res.json();
      if (!res.ok) return;
      if (data && data.user) {
        setUser(data.user);
        setProfileFullName(data.user.full_name || "");
        setProfilePhone(data.user.phone || "");
        setProfileCountry(data.user.country || "Pakistan");
      } else if (!silent && data && data.error) {
        notify("error", String(data.error));
      }
      setTransactions(data.transactions || []);
      setReferrals(data.referrals || []);
      setTickets(data.tickets || []);
      setLocks(data.locks || []);
      try {
        const parsedState = data?.dashboardState?.trade_state_json ? JSON.parse(data.dashboardState.trade_state_json) : null;
        if (parsedState && Array.isArray(parsedState.pendingOrders)) {
          setPendingOrders((prev) => {
            const nextStr = JSON.stringify(parsedState.pendingOrders);
            return JSON.stringify(prev) === nextStr ? prev : parsedState.pendingOrders;
          });
        }
        const dbOpen = Array.isArray(data?.openTrades) ? data.openTrades : null;
        const stateOpen = parsedState && Array.isArray(parsedState.openPositions) ? parsedState.openPositions : null;
        const sourceOpen = dbOpen !== null ? dbOpen : stateOpen;
        if (sourceOpen !== null) {
          const filteredOpen = sourceOpen.filter((p: any) => !adminClosedHandledRef.current.has(String(p?.id || "")) && !closingIdsRef.current.has(String(p?.id || "")));
          setOpenPositions((prev) => {
            const now = Date.now();
            for (const [k, ts] of recentlyOpenedIds.entries()) {
              if (now - ts > 30000) recentlyOpenedIds.delete(k);
            }
            const serverIds = new Set(filteredOpen.map((x: any) => String(x?.id || "")));
            const protectedLocal = prev.filter((p) => {
              const pid = String(p?.id || "");
              return (
                pid &&
                !serverIds.has(pid) &&
                recentlyOpenedIds.has(pid) &&
                !closingIdsRef.current.has(pid) &&
                !adminClosedHandledRef.current.has(pid) &&
                !recentlyClosedIdsRef.current.has(pid)
              );
            });
            const merged = protectedLocal.length > 0 ? [...protectedLocal, ...filteredOpen] : filteredOpen;
            const nextStr = JSON.stringify(merged);
            return JSON.stringify(prev) === nextStr ? prev : merged;
          });
        }
      } catch {}
      if (Array.isArray(data.closedTrades)) {
        setTradeHistory((prev) => { const __rawPrev = prev;
          const prevByKey = new Map<string, any>();
          for (const item of Array.isArray(prev) ? prev : []) {
            const k = String(item?.id || (item as any)?.ticketCode || "");
            if (k) prevByKey.set(k, item);
          }
          const map = new Map<string, any>();
          for (const item of data.closedTrades) {
            const k = String(item?.id || item?.ticketCode || item?.dbId || "");
            if (!k) continue;
            const existing = prevByKey.get(k);
            const resolvedLot = Math.max(
              0.01,
              Number(item?.lotSize ?? item?.sizeOz ?? existing?.lotSize ?? existing?.sizeOz ?? 0.01)
            );
            map.set(k, {
              ...(existing || {}),
              ...item,
              lotSize: resolvedLot,
              sizeOz: resolvedLot,
            });
          }
          for (const [k, item] of prevByKey.entries()) {
            if (!map.has(k)) {
              const resolvedLot = Math.max(0.01, Number(item?.lotSize ?? item?.sizeOz ?? 0.01));
              map.set(k, { ...item, lotSize: resolvedLot, sizeOz: resolvedLot });
            }
          }
          return dedupeTradeHistoryList(Array.from(map.values()));
        });
      }
      const incomingNotifs = Array.isArray(data.notifications) ? data.notifications : [];
      if (typeof window !== "undefined") {
        const normalizedNotifs: DashboardNotif[] = incomingNotifs
          .map((n: any) => {
            const id = String(n?.id || "");
            if (!id) return null;
            return {
              id,
              unread: Boolean(n?.unread ?? true),
              title: String(n?.title || "Notification"),
              body: String(n?.body || ""),
              time: n?.time ? String(n.time) : "",
            };
          })
          .filter((x: DashboardNotif | null): x is DashboardNotif => Boolean(x));

        setNotificationsList((prev) => {
          const prevIds = new Set(prev.map((item) => item.id));
          const brandNew = normalizedNotifs.find((item) => item.unread && !prevIds.has(item.id) && !String(item.id).startsWith("ufx_sig_"));
          if (brandNew) {
            setToast({ type: "success", text: `${brandNew.title}: ${brandNew.body}` });
            setTimeout(() => setToast(null), 5000);
          }
          let lsReadIds: string[] = [];
          
          const readSet = new Set<string>([
            ...readNotifRef.current,
            ...lsReadIds,
            ...prev.filter((p) => !p.unread).map((p) => p.id),
          ]);
          const activeSigItems = prev
            .filter((item) => item.id.startsWith("ufx_sig_"))
            .map((item) => ({ ...item, unread: readSet.has(item.id) ? false : item.unread }));
          const mergedMap = new Map<string, DashboardNotif>();
          for (const sigItem of activeSigItems) mergedMap.set(sigItem.id, sigItem);
          for (const item of normalizedNotifs) {
            const isRead = readSet.has(item.id) || item.unread === false;
            const nextItem = { ...item, unread: !isRead };
            if (!mergedMap.has(nextItem.id)) mergedMap.set(nextItem.id, nextItem);
          }
          return Array.from(mergedMap.values()).slice(0, 50);
        });
      }
    } catch {
      setUser((prev) => prev || {
        id: 0, full_name: user?.full_name || "", username: user?.username || "", email: user?.email || "",
        phone: "", country: "Pakistan", created_at: new Date().toISOString(), trading_pool: 0,
        withdrawable_balance: 0, total_earnings: 0, profit_earnings: 0, bonuses: 0,
        builder_salary: 0, total_deposited: 0, total_withdrawn: 0, email_verified: false,
        kyc_status: "Unverified", withdrawal_wallet: "", withdrawal_wallet_label: "",
        has_pin: false, two_fa_enabled: false, telegram_connected: false,
        ultimax_ai_enabled: false, referral_code: user?.referral_code || "", notify_email: true,
        notify_payout: true, notify_referral: true
      });
    } finally {
      clearTimeout(timer);
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    const interval = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        loadDashboard({ silent: true });
      }
    }, 6000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        loadDashboard({ silent: true });
      }
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const runAction = async (action: string, payload: Record<string, any> = {}, onSuccess?: () => void) => {
    if (!user) return;
    const settingsOrVerifyActions = new Set(["deposit_request", "mark_notifications_read", "save_dashboard_state", "share_referral", "claim_referral", "verify_email", "submit_kyc", "update_profile", "set_wallet", "send_settings_otp", "change_password", "change_email", "toggle_2fa", "update_prefs", "set_pin", "update_notifications"]);
    if (isWeekendMarketClosed(new Date(), (user as any)?.email) && !settingsOrVerifyActions.has(action)) {
      notify("error", "Market closed");
      return;
    }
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

  useEffect(() => {
    let active = true;
    const loadGw = () => {
      fetch("/api/admin/gateway", { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => {
          if (!active || !j?.settings) return;
          setGatewaySettings({
            deposit_enabled: Boolean(j.settings.deposit_enabled),
            withdrawal_enabled: Boolean(j.settings.withdrawal_enabled),
            min_deposit: Number(j.settings.min_deposit ?? 20),
            min_withdrawal: Number(j.settings.min_withdrawal ?? 20),
            deposit_off_message: String(j.settings.deposit_off_message || "Temporarily deposit off"),
            withdrawal_off_message: String(j.settings.withdrawal_off_message || "Temporarily withdrawal off"),
            manual_address_bep20: String(j.settings.manual_address_bep20 || DEPOSIT_WALLET_BEP20),
            manual_address_trc20: String(j.settings.manual_address_trc20 || DEPOSIT_WALLET_TRC20),
          });
        })
        .catch(() => {});
    };
    loadGw();
    const onSync = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") loadGw();
    };
    const id = setInterval(onSync, 15000);
    window.addEventListener("focus", loadGw);
    document.addEventListener("visibilitychange", onSync);
    return () => {
      active = false;
      clearInterval(id);
      window.removeEventListener("focus", loadGw);
      document.removeEventListener("visibilitychange", onSync);
    };
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
    } catch {}
    setUser(null);
    router.refresh();
    if (typeof window !== "undefined") {
      window.location.replace("/signin");
    } else {
      router.push("/signin");
    }
  };

  const handleLogoutRef = useRef(handleLogout);
  handleLogoutRef.current = handleLogout;

  useEffect(() => {
    if (!user) return;
    const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void handleLogoutRef.current();
      }, INACTIVITY_TIMEOUT_MS);
    };

    const events = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "click"];
    for (const ev of events) {
      window.addEventListener(ev, resetTimer, { passive: true });
    }
    resetTimer();

    return () => {
      if (timer) clearTimeout(timer);
      for (const ev of events) {
        window.removeEventListener(ev, resetTimer);
      }
    };
  }, [user]);

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const notifMenuRef = useRef<HTMLDivElement | null>(null);
  type DashboardNotif = { id: string; unread: boolean; title: string; body: string; time?: string };
  const [notificationsList, setNotificationsList] = useState<DashboardNotif[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);
  const readNotifRef = useRef<string[]>([]);
  useEffect(() => {
    readNotifRef.current = readNotifIds;
  }, [readNotifIds]);
  const [notifsHydrated, setNotifsHydrated] = useState(false);

  useEffect(() => {
    setNotifsHydrated(true);
  }, []);

  const persistReadIds = (idsToAdd: string[]) => {
    const merged = Array.from(new Set([...readNotifRef.current, ...idsToAdd.filter(Boolean)]));
    readNotifRef.current = merged;
    setReadNotifIds(merged);
    return merged;
  };

  const syncReadIdsToServer = (ids: string[]) => {
    const clean = Array.from(new Set(ids.map((x) => String(x || "").trim()).filter(Boolean)));
    if (!clean.length || !user?.id) return;
    fetch("/api/dashboard/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "mark_notifications_read",
        userId: user.id,
        payload: { ids: clean },
      }),
    }).catch(() => {});
  };

  const markNotifRead = (id: string) => {
    persistReadIds([id]);
    syncReadIdsToServer([id]);
    setNotificationsList((prev) =>
      prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
    );
  };

  const markAllNotifsRead = () => {
    const allIds = notificationsList.map((n) => n.id);
    persistReadIds(allIds);
    syncReadIdsToServer(allIds);
    setNotificationsList((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  const unreadNotifications = notificationsList.filter((n) => Boolean(n.unread));
  const unreadNotifCount = unreadNotifications.length;

  useEffect(() => {
    if (!profileMenuOpen && !notifMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(target)) {
        setNotifMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setProfileMenuOpen(false);
        setNotifMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen, notifMenuOpen]);

  const copyText = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt);
    notify("success", `${label} copied to clipboard!`);
  };

  const openFundWithPreset = (amount: string, boostTier: string) => {
    setDepositAmount(amount);
    setFundModal({ open: true, boostTier });
  };

  const rawLocks = ((user as any)?.compoundingLocks || (user as any)?.ufx_compounding_locks || []);
  const activeCompoundingBalance: number = Array.isArray(rawLocks)
    ? rawLocks
        .filter((l: any) => String(l?.status || "active").toLowerCase() === "active")
        .reduce((sum: number, l: any) => sum + Number(l?.amount || 0), 0)
    : Number((user as any)?.active_compounding_balance || 0);
  const hasActiveCompounding: boolean = activeCompoundingBalance > 0;
  const rawProfitEarnings: number = Number((user as any)?.profit_earnings || 0);
  const effectiveProfitEarnings: number = activeTab === "earnings" && !hasActiveCompounding ? 0 : rawProfitEarnings;
  const isEarningsTab = activeTab === "earnings";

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

  const totalAssets = (() => {
    const rawPool = Number(user?.trading_pool || 0);
    const rawAvail = Number(user?.withdrawable_balance || 0);
    const histList = dedupeTradeHistoryList(tradeHistory);
    if (histList.length > 0 && rawPool <= 0 && rawAvail <= 0 && Number(histList[0]?.pnl || 0) < 0) {
      return 0;
    }
    return Number((rawPool + Math.max(0, rawAvail)).toFixed(2));
  })();
  const kycStepsDone = (user?.email_verified ? 1 : 0) + (user?.kyc_status === "Verified" ? 1 : 0);
  const capPercent = user && user.trading_pool > 0 ? Math.min(300, Math.round((user.total_earnings / user.trading_pool) * 100)) : 0;
  const referralUrl = `https://ultimaxfx.com/register?ref=${user?.referral_code || "UFX8842X"}`;
  const initials = (user?.username || "UF").slice(0, 2).toUpperCase();

  const filteredTransactions = (Array.isArray(transactions) ? transactions : []).filter((t: any) => {
    const rawType = String(t?.type || "").trim().toLowerCase();
    const rawDesc = String(t?.description || "").trim().toLowerCase();
    const rawStatus = String(t?.status || "Completed").trim().toLowerCase();
    const combinedType = `${rawType} ${rawDesc}`;

    let typeMatch = true;
    if (txTypeFilter !== "All Types") {
      const fType = txTypeFilter.trim().toLowerCase();
      if (fType === "deposit") {
        typeMatch = combinedType.includes("deposit") || combinedType.includes("fund");
      } else if (fType === "withdrawal") {
        typeMatch = combinedType.includes("withdraw");
      } else if (fType === "compound") {
        typeMatch = combinedType.includes("compound") || combinedType.includes("lock");
      } else if (fType === "profit") {
        typeMatch = combinedType.includes("profit") || combinedType.includes("roi") || combinedType.includes("signal") || combinedType.includes("trade");
      } else if (fType === "bonus") {
        typeMatch = combinedType.includes("bonus") || combinedType.includes("referral");
      } else if (fType === "builder salary" || fType === "salary") {
        typeMatch = combinedType.includes("salary") || combinedType.includes("builder");
      } else {
        typeMatch = rawType === fType || combinedType.includes(fType);
      }
    }

    let statusMatch = true;
    if (txStatusFilter !== "All Statuses") {
      const fStatus = txStatusFilter.trim().toLowerCase();
      if (fStatus === "completed") {
        statusMatch = rawStatus === "completed" || rawStatus === "complete" || rawStatus === "approved" || rawStatus === "paid" || rawStatus === "success" || rawStatus === "credited";
      } else if (fStatus === "pending confirmation") {
        statusMatch = rawStatus.includes("pending") || rawStatus === "unpaid";
      } else if (fStatus === "processing") {
        statusMatch = rawStatus.includes("process") || rawStatus.includes("review");
      } else {
        statusMatch = rawStatus === fStatus || rawStatus.includes(fStatus);
      }
    }

    return typeMatch && statusMatch;
  });

  const [liveSignalActive, setLiveSignalActive] = useState<boolean>(false);
  const [liveSignalBroadcast, setLiveSignalBroadcast] = useState<{
    active: boolean;
    side: "BUY" | "SELL";
    price: number;
    tp: number;
    sl: number;
    scheduleTime: string;
    waitingMode?: boolean;
  }>({ active: false, side: "BUY", price: 0, tp: 0, sl: 0, scheduleTime: "", waitingMode: false });
  useEffect(() => {
    let alive = true;
    const pullBroadcast = async () => {
      try {
        const r = await fetch("/api/market/gold", { cache: "no-store" });
        if (!r.ok || !alive) return;
        const j = await r.json();
        if (j?.liveSignal && alive) {
          setLiveSignalBroadcast({
            active: Boolean(j.liveSignal.active),
            side: j.liveSignal.side === "SELL" ? "SELL" : "BUY",
            price: Number(j.liveSignal.price || 0),
            tp: Number(j.liveSignal.tp || 0),
            sl: Number(j.liveSignal.sl || 0),
            scheduleTime: String(j.liveSignal.scheduleTime || ""),
            waitingMode: Boolean(j.liveSignal.waitingMode),
          });
        }
      } catch {}
    };
    pullBroadcast();
    const timer = setInterval(() => { if (typeof document === 'undefined' || document.visibilityState === 'visible') pullBroadcast(); }, 8000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  const [ufxCustomTimes, setUfxCustomTimes] = useState<string[]>([]);
  const [ufxSide, setUfxSide] = useState<"BUY" | "SELL">("BUY");
  const [ufxTarget, setUfxTarget] = useState<number>(0);
  const [ufxPushToken, setUfxPushToken] = useState<string>("");
  const ufxPushTokenRef = useRef<string>("");
  const [ufxDismissedToken, setUfxDismissedToken] = useState<string>("");

  useEffect(() => {
    let alive = true;
    const syncCtrl = async () => {
      try {
        const localTimes: string[] = [];
const res = await fetch("/api/market/gold?tf=" + encodeURIComponent(signalTimeframe || "1m"), {
          cache: "no-store",
          credentials: "include",
        });
        if (!alive || !res.ok) {
          if (alive && localTimes.length > 0) setUfxCustomTimes(localTimes);
          return;
        }
        const payload = await res.json();
        const ctrl = payload?.control || payload?.data?.control || null;
        const liveSig = payload?.liveSignal || null;

        let serverTimes: string[] = [];
        if (Array.isArray(payload?.signalTimes)) {
          serverTimes = payload.signalTimes.map((x: unknown) => String(x || "").trim()).filter(Boolean);
        } else if (ctrl?.signal_times_json) {
          try {
            const parsed = JSON.parse(ctrl.signal_times_json);
            if (Array.isArray(parsed)) {
              serverTimes = parsed.map((x: unknown) => String(x || "").trim()).filter(Boolean);
            }
          } catch {}
        }
        const rawMerged = serverTimes.length > 0 ? serverTimes : localTimes;
        const mergedTimes = rawMerged.length > 0 ? rawMerged : ["14:00", "19:00", "22:00"];
        if (alive) setUfxCustomTimes(mergedTimes);

        const isShowActive = Boolean(
          liveSig ? (liveSig.active && !liveSig.waitingMode) : ctrl?.live_signal_active
        );
        const rawSide = liveSig?.side || ctrl?.live_signal_side || ctrl?.signal_side;
        const side: "BUY" | "SELL" = rawSide === "SELL" ? "SELL" : "BUY";
        const entryPrice = Number(liveSig?.price ?? ctrl?.live_signal_price ?? 0);
        const tgt = Number(liveSig?.tp ?? ctrl?.live_signal_tp ?? 0);
        const slVal = Number(liveSig?.sl ?? ctrl?.live_signal_sl ?? 0);
        const updatedAt = String(liveSig?.updatedAt || ctrl?.updated_at || "");
        const token = isShowActive
          ? `${side}-${entryPrice}-${tgt}-${slVal}-${updatedAt}`
          : "";

        if (alive) {
          setLiveSignalActive(isShowActive);
          setUfxSide(side);
          setUfxTarget(tgt);
          const nKey = `ufx_sig_${side}-${entryPrice}-${tgt}-${slVal}`;
          const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          let lastShownSig = ufxPushTokenRef.current;
          
          if (!isShowActive) {
            if (ufxPushTokenRef.current) {
              ufxPushTokenRef.current = "";
              setUfxPushToken("");
              if (user?.id) { void fetch("/api/dashboard/action", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "save_dashboard_state", userId: Number(user.id), lastShownSig: "" }) }).catch(() => {}); }
            }
          } else if (nKey && nKey !== lastShownSig) {
            ufxPushTokenRef.current = nKey;
            setUfxPushToken(nKey);
            if (user?.id) { void fetch("/api/dashboard/action", { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include", body: JSON.stringify({ action: "save_dashboard_state", userId: Number(user.id), lastShownSig: nKey }) }).catch(() => {}); }
            const notifTitle = `📡 ${side} Signal Active`;
            const notifBody = `XAU/USD ${side}${entryPrice > 0 ? ` @ ${entryPrice.toFixed(2)}` : ""}${tgt > 0 ? ` | TP ${tgt.toFixed(2)}` : ""}${slVal > 0 ? ` | SL ${slVal.toFixed(2)}` : ""}. Open Signals to trade.`;
            setToast({ type: "success", text: `${notifTitle}: ${notifBody}` });
            setTimeout(() => setToast(null), 5000);
            let alreadyRead = readNotifRef.current.includes(nKey);
            
            setNotificationsList((prev: DashboardNotif[]) => {
              const list = Array.isArray(prev) ? prev : [];
              const filtered = list.filter((item) => item.id !== nKey);
              return [
                {
                  id: nKey,
                  unread: !alreadyRead,
                  title: notifTitle,
                  body: notifBody,
                },
                ...filtered,
              ].slice(0, 50);
            });
            setUfxDismissedToken("");
          }
          if (!isShowActive) {
            setUfxPushToken("");
          }
        }
      } catch {}
    };
    syncCtrl();
    const onVisibleOrFocus = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        syncCtrl();
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibleOrFocus);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("focus", onVisibleOrFocus);
    }
    const timer = setInterval(onVisibleOrFocus, 2500);
    return () => {
      alive = false;
      clearInterval(timer);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibleOrFocus);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("focus", onVisibleOrFocus);
      }
    };
  }, [signalTimeframe]);

  if (loading || !user) {

    return (
      <div className="min-h-screen bg-[#07090F] flex flex-col items-center justify-center text-white">
        <img src="/brand-logo.png" alt="UltimaxFX" className="w-16 h-16 rounded-2xl object-contain animate-pulse mb-4" />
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

      {toast && (() => {
        const isSuccess = toast.type === "success";
        const splitIdx = toast.text.indexOf(": ");
        const hasTitle = splitIdx > 0 && splitIdx < 48;
        const rawHead = hasTitle
          ? toast.text.slice(0, splitIdx).replace(/^📡\s*/, "").trim()
          : (isSuccess ? "Live Alert" : "Notice");
        const rawBody = hasTitle ? toast.text.slice(splitIdx + 2).trim() : toast.text;
        const upperCheck = `${rawHead} ${rawBody}`.toUpperCase();
        const isBuySig = isSuccess && /\bBUY\b/.test(upperCheck);
        const isSellSig = isSuccess && /\bSELL\b/.test(upperCheck);
        const headText = (isBuySig || isSellSig)
          ? rawHead.replace(/^(BUY|SELL)\s+/i, "").trim() || "Signal Active"
          : rawHead;
        const bodyText = (isBuySig || isSellSig)
          ? rawBody.replace(/\s+\b(BUY|SELL)\b(?=\s*@|\s*\|)/gi, "").trim()
          : rawBody;
        const tone = isSellSig
          ? {
              card: "bg-[#1A0C11]/95 border-rose-500/50 shadow-[0_14px_38px_rgba(0,0,0,0.65),0_0_24px_rgba(244,63,94,0.22)]",
              bar: "bg-gradient-to-r from-rose-500 via-red-400 to-rose-600",
              icon: "bg-rose-500/15 border-rose-500/40 text-rose-400",
              badge: "bg-rose-500/20 text-rose-300 border border-rose-500/35",
              label: "SELL",
              glyph: "📉",
            }
          : isBuySig
          ? {
              card: "bg-[#0A1712]/95 border-emerald-500/50 shadow-[0_14px_38px_rgba(0,0,0,0.65),0_0_24px_rgba(16,185,129,0.22)]",
              bar: "bg-gradient-to-r from-emerald-500 via-green-400 to-emerald-600",
              icon: "bg-emerald-500/15 border-emerald-500/40 text-emerald-400",
              badge: "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35",
              label: "BUY",
              glyph: "📈",
            }
          : isSuccess
          ? {
              card: "bg-[#0B1220]/95 border-[#F5A623]/40 shadow-[0_14px_38px_rgba(0,0,0,0.65),0_0_24px_rgba(245,166,35,0.16)]",
              bar: "bg-gradient-to-r from-[#F5A623] via-amber-300 to-emerald-400",
              icon: "bg-[#F5A623]/15 border-[#F5A623]/35 text-[#F5A623]",
              badge: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/25",
              label: "Live",
              glyph: "📡",
            }
          : {
              card: "bg-[#1A0D12]/95 border-rose-500/45 shadow-[0_14px_38px_rgba(0,0,0,0.65),0_0_24px_rgba(244,63,94,0.18)]",
              bar: "bg-gradient-to-r from-rose-500 via-amber-400 to-rose-400",
              icon: "bg-rose-500/15 border-rose-500/35 text-rose-300",
              badge: "bg-rose-500/15 text-rose-300 border border-rose-500/25",
              label: "Alert",
              glyph: "!",
            };

        return (
          <div
            role="status"
            aria-live="polite"
            className={`fixed top-3 sm:top-5 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 w-auto sm:w-[540px] max-w-[95vw] z-[70] rounded-2xl border  transition-all duration-200 overflow-hidden ${tone.card}`}
          >
            <div className={`h-[3px] w-full ${tone.bar}`} />
            <div className="px-3.5 sm:px-4 py-2.5 sm:py-3 flex items-start sm:items-center gap-3">
              <div
                className={`mt-0.5 sm:mt-0 w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0 border text-sm font-black ${tone.icon}`}
              >
                {tone.glyph}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded ${tone.badge}`}>
                    {tone.label}
                  </span>
                  <span className="text-xs sm:text-[13px] font-bold text-white truncate">
                    {headText}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5 leading-snug break-words">
                  {bodyText}
                </p>
                <div className="text-[10px] text-slate-400 mt-1">
                  {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss banner"
                className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center text-xs transition-colors cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
          </div>
        );
      })()}

      {mobileMenuOpen && (
        <div className="fixed inset-0 bg-black/75  z-40 lg:hidden" onClick={() => setMobileMenuOpen(false)} />
      )}

      <aside className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#090D16] border-r border-[#F5A623]/18 flex flex-col justify-between overflow-hidden transition-transform duration-300 ${mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        <div className="flex items-center justify-between px-5 py-5 border-b border-white/[0.06] shrink-0">
          <div onClick={() => navigateTab("dashboard")} className="flex items-center gap-3 cursor-pointer group">
              <img src="/brand-logo.png" alt="UltimaxFX" className="w-10 h-10 rounded-xl object-contain shrink-0 group-hover:scale-105 transition-transform" />
            <div>
              <span className="font-extrabold text-lg tracking-wide text-white">Ultimax<span className="text-[#F5A623]">FX</span></span>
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
                  onClick={() => navigateTab(item.id)}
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

      <div className="flex-1 flex flex-col w-full max-w-full min-w-0 overflow-x-clip pb-24 lg:pb-8">
        <header className="sticky top-0 z-30 w-full max-w-full min-w-0 bg-[#07090F]  border-b border-[#F5A623]/18 px-3 sm:px-4 md:px-8 py-3 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3">
            <button onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 rounded-xl bg-[#101522] border border-[#F5A623]/30 text-[#F5A623]">☰</button>
            <div>
              <p className="hidden sm:block text-xs text-slate-400">Welcome Back,</p>
              <h1 className="hidden sm:block text-base md:text-lg font-bold text-white tracking-tight truncate max-w-[160px] md:max-w-none">{user.username}</h1>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2.5 md:gap-3 shrink-0">
            <button onClick={() => navigateTab("wallet")} className="px-2 sm:px-3.5 py-1 sm:py-2 rounded-xl bg-[#111726] hover:bg-[#172035] border border-[#F5A623]/30 text-[10px] sm:text-xs md:text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-all flex items-center gap-1 sm:gap-1.5">
              <span className="text-[#F5A623]">↓</span>
              <span>Start Trading</span>
            </button>
            {activeTab === "dashboard" ? (
              <button type="button" onClick={() => navigateTab("wallet")} className="ufx-gold-btn px-2 sm:px-3.5 md:px-4 py-1 sm:py-2 rounded-xl text-[10px] sm:text-xs md:text-sm whitespace-nowrap shrink-0 flex items-center gap-1 sm:gap-1.5">
              <span>↑</span>
              <span>Withdraw</span>
            </button>
            ) : (
              <button onClick={() => setWithdrawModal(true)} className="ufx-gold-btn px-3.5 md:px-4 py-2 rounded-xl text-xs md:text-sm flex items-center gap-1.5">
              <span>↑</span>
              <span>Withdraw</span>
            </button>
            )}
            <div className="relative shrink-0" ref={notifMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen(false);
                    setNotifMenuOpen((v) => !v);
                  }}
                  aria-expanded={notifMenuOpen}
                  className="relative p-1.5 sm:p-2.5 rounded-xl bg-[#111726] border border-white/10 hover:border-[#F5A623]/40 text-slate-200 hover:text-white shrink-0 transition-all cursor-pointer"
                >
                  <span>🔔</span>
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[#F5A623] text-[#07090F] text-[10px] font-extrabold flex items-center justify-center">
                      {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                    </span>
                  )}
                </button>

                <div
                  className={`fixed top-16 sm:top-auto sm:absolute left-3 right-3 sm:left-auto sm:right-0 sm:mt-2.5 w-auto sm:w-[390px] rounded-2xl bg-[#111827]  border border-white/15 z-50 overflow-hidden transition-all duration-200 origin-top-right ${
                    notifMenuOpen
                      ? "opacity-100 scale-100 translate-y-0 pointer-events-auto"
                      : "opacity-0 scale-95 -translate-y-1.5 pointer-events-none"
                  }`}
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#162033]/90">
                    <span className="text-sm font-extrabold text-white">
                      Notifications ({unreadNotifications.length})
                    </span>
                    {unreadNotifications.length > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotifsRead}
                        className="text-xs font-bold text-[#F5A623] hover:text-[#fbbf24] transition-colors cursor-pointer"
                      >
                        ✓ Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-[380px] overflow-y-auto divide-y divide-white/10 [color-scheme:dark] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-600/50 hover:[&::-webkit-scrollbar-thumb]:bg-slate-500/70">
                    {notificationsList.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-slate-400">
                        No notifications yet
                      </div>
                    ) : (
                      notificationsList.map((item) => {
                        const isItemUnread = Boolean(item.unread);
                        const combinedText = `${item.title} ${item.body}`.toUpperCase();
                        const hasBuy = /\bBUY\b/.test(combinedText);
                        const hasSell = /\bSELL\b/.test(combinedText);
                        const dotClass = hasSell
                          ? (isItemUnread ? "bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.75)]" : "bg-rose-500/50")
                          : hasBuy
                          ? (isItemUnread ? "bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.75)]" : "bg-emerald-500/50")
                          : (isItemUnread ? "bg-[#F5A623]" : "bg-slate-600");
                        const titleClass = hasSell
                          ? "text-xs font-bold text-rose-300"
                          : hasBuy
                          ? "text-xs font-bold text-emerald-300"
                          : "text-xs font-bold text-white";
                        const cleanTitle = (hasBuy || hasSell)
                          ? item.title.replace(/^📡\s*/i, "").replace(/^(BUY|SELL)\s+/i, "").trim() || "Signal Active"
                          : item.title;
                        const cleanBody = (hasBuy || hasSell)
                          ? item.body.replace(/\s+\b(BUY|SELL)\b(?=\s*@|\s*\|)/gi, "").trim()
                          : item.body;
                        return (
                          <div
                            key={item.id}
                            onClick={() => markNotifRead(item.id)}
                            className={`px-4 py-3 cursor-pointer transition-colors flex items-start gap-2.5 ${
                              isItemUnread ? "bg-[#F5A623]/[0.06] hover:bg-white/[0.05]" : "opacity-75 hover:bg-white/[0.03]"
                            }`}
                          >
                            <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${dotClass}`} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                {hasSell && (
                                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/35 shrink-0">
                                    SELL
                                  </span>
                                )}
                                {!hasSell && hasBuy && (
                                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 shrink-0">
                                    BUY
                                  </span>
                                )}
                                <span className={`${titleClass} truncate`}>{cleanTitle}</span>
                              </div>
                              <div className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">{cleanBody}</div>
                              {item.time && (
                                <div className="text-[10px] text-slate-400 mt-1">{item.time ? new Date(item.time).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : ""}</div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

            <div className="relative shrink-0" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifMenuOpen(false);
                    setProfileMenuOpen((v) => !v);
                  }}
                  aria-expanded={profileMenuOpen}
                  className="flex items-center gap-1 sm:gap-2.5 pl-0.5 pr-1 sm:pl-1.5 sm:pr-3.5 py-0.5 sm:py-1.5 rounded-xl sm:rounded-2xl bg-[#111827] hover:bg-[#172033] border border-white/15 hover:border-[#F5A623]/40 text-white shrink-0 transition-all duration-150 cursor-pointer"
                >
                  <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl bg-[#F5A623] text-[#07090F] font-extrabold text-[11px] sm:text-xs flex items-center justify-center shrink-0">
                    {initials}
                  </span>
                  <span className="hidden sm:inline text-sm font-semibold text-white max-w-[160px] truncate">
                    {user.username}
                  </span>
                  <span className={`hidden sm:inline text-xs text-slate-400 transition-transform duration-150 ${profileMenuOpen ? "rotate-180" : ""}`}>
                    ▾
                  </span>
                </button>

                <div
                  className={`absolute right-0 mt-2.5 w-64 rounded-2xl bg-[#111827]  border border-white/15 py-2 z-50 transition-all duration-150 origin-top-right ${
                    profileMenuOpen
                      ? "opacity-100 scale-100 translate-y-0 pointer-events-auto"
                      : "opacity-0 scale-95 -translate-y-1 pointer-events-none"
                  }`}
                >
                  <div className="px-4 py-2.5 border-b border-white/10">
                    <p className="text-sm font-bold text-white truncate">
                      {user.username}
                    </p>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {user.email}
                    </p>
                  </div>

                  <div className="py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigateTab("profile");
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      My Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setActiveTab("settings");
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      Settings
                    </button>
                  </div>

                  <div className="pt-1 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        handleLogout();
                      }}
                      className="w-full text-left px-4 py-2.5 text-sm font-semibold text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      Logout
                    </button>
                  </div>
                </div>
              </div>

          </div>
        </header>

        <main className="flex-1 px-3 sm:px-4 md:px-8 py-4 sm:py-6 max-w-[1440px] w-full min-w-0 mx-auto space-y-4 sm:space-y-6 overflow-x-clip">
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
                <div className="rounded-2xl bg-gradient-to-r from-[#0B2318] via-[#0F1B1D] to-[#101522] border border-emerald-500/35 p-4 md:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-400 shrink-0"><svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.07 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.89-9.89 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg></div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Official UltimaxFX WhatsApp Channel</h3>
                      <p className="text-xs text-slate-300 mt-0.5">Real-time XAUUSD market insights &nbsp;•&nbsp; Live trade updates &nbsp;•&nbsp; Official platform announcements</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <a href="https://whatsapp.com/channel/0029VbEN7OKFnSzC8lPTn72a" target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"><svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.07 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.89-9.89 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg><span>Join WhatsApp Channel</span></a>
                    <button onClick={() => setShowTelegramBanner(false)} className="text-slate-400 hover:text-white px-2 py-1 text-xs cursor-pointer">✕</button>
                  </div>
                </div>
              )}


              <div className="ufx-card rounded-2xl px-4 py-2.5 flex items-center gap-3 overflow-hidden text-xs whitespace-nowrap group">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold text-[10px] tracking-wider inline-flex items-center gap-1.5 shrink-0 z-10">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  LIVE FEED
                </span>
                <div className="relative flex-1 overflow-hidden">
                  <style dangerouslySetInnerHTML={{ __html: `
                    @keyframes ufxTickerLtr {
                      0% { transform: translate3d(-50%, 0, 0); }
                      100% { transform: translate3d(0%, 0, 0); }
                    }
                    .ufx-ticker-ltr-track {
                      display: flex;
                      width: max-content;
                      animation: ufxTickerLtr 28s linear infinite;
                    }
                    .group:hover .ufx-ticker-ltr-track {
                      animation-play-state: paused;
                    }
                  ` }} />
                  <div className="ufx-ticker-ltr-track items-center">
                    {[0, 1].map((dupIdx) => (
                      <div key={dupIdx} className="flex items-center gap-5 pr-5">
                        {[
                          { cat: "Forex", pair: "GBPUSD", label: "GBP/USD", gold: false },
                          { cat: "Forex", pair: "USDJPY", label: "USD/JPY", gold: false },
                          { cat: "Forex", pair: "EURUSD", label: "EUR/USD", gold: false },
                          { cat: "Forex", pair: "XAUUSD", label: "Gold (XAU)", gold: true },
                          { cat: "Indices", pair: "US500", label: "S&P 500", gold: false },
                          { cat: "Indices", pair: "NAS100", label: "NASDAQ 100", gold: false },
                          { cat: "Crypto", pair: "BTCUSDT", label: "BTC/USDT", gold: false },
                        ].map((cfg) => {
                          const list = liveMarketData[cfg.cat] || MARKET_DATA[cfg.cat] || [];
                          const baseList = MARKET_DATA[cfg.cat] || [];
                          const row = list.find((r) => r.pair === cfg.pair) || baseList.find((r) => r.pair === cfg.pair);
                          const baseRow = baseList.find((r) => r.pair === cfg.pair);
                          const curPriceStr = row?.price || baseRow?.price || "0";
                          const curNum = Number(String(curPriceStr).replace(/,/g, ""));
                          const baseNum = Number(String(baseRow?.price || curPriceStr).replace(/,/g, ""));
                          const diff = Number.isFinite(curNum) && Number.isFinite(baseNum) ? curNum - baseNum : 0;
                          const isGreen = diff !== 0 ? diff > 0 : Boolean(row?.up ?? baseRow?.up);
                          return (
                            <span key={`${dupIdx}-${cfg.pair}`} className="inline-flex items-center gap-2 shrink-0">
                              <strong className={cfg.gold ? "text-[#F5A623]" : "text-slate-200"}>{cfg.label}</strong>
                              <span className={`font-mono font-semibold px-1.5 py-0.5 rounded transition-colors duration-300 ${isGreen ? "text-emerald-400 bg-emerald-500/15" : "text-rose-400 bg-rose-500/15"}`}>
                                {curPriceStr} <span className="text-[10px]">{isGreen ? "▲" : "▼"}</span>
                              </span>
                              <span className={isGreen ? "text-emerald-400" : "text-rose-400"}>{row?.change || baseRow?.change || ""}</span>
                              <span className="text-slate-700 ml-2">|</span>
                            </span>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="ufx-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white uppercase tracking-wider"><span className="text-[#F5A623] mr-2">◉</span>Signals</h2>
                  <button onClick={() => setActiveTab("signals")} className="text-xs font-semibold text-[#F5A623] hover:underline">Open &gt;</button>
                </div>
            <div className="rounded-xl bg-[#090D16] border border-white/[0.08] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
        {(() => {
        const poolBal = Number(user?.trading_pool ?? 0);
        const hasFundedBalance = poolBal >= 50;
        const isPrimeUser = poolBal >= 1000;
        const isWaitingMode = Boolean(liveSignalBroadcast?.waitingMode);
        const todayLabel = new Date().toLocaleDateString("en-US", {
          timeZone: "Asia/Karachi",
          month: "short",
          day: "2-digit",
          year: "numeric",
        });
        const formatSig = (t: unknown) => {
          const raw = String(t ?? "").trim();
          if (!raw || raw.toLowerCase() === "invalid date") return "";
          const m = raw.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
          if (m) {
            const h = parseInt(m[1], 10);
            const min = m[2];
            if (!Number.isNaN(h) && h >= 0 && h <= 23) {
              const ampm = h >= 12 ? "PM" : "AM";
              const h12 = h % 12 === 0 ? 12 : h % 12;
              return `${h12}:${min} ${ampm}`;
            }
          }
          const parsed = new Date(raw);
          if (!Number.isNaN(parsed.getTime())) {
            return parsed.toLocaleTimeString("en-US", {
              timeZone: "Asia/Karachi",
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            });
          }
          return "";
        };
        const s1 = ufxCustomTimes[0] ? formatSig(ufxCustomTimes[0]) : "1:36 PM";
        const s2 = ufxCustomTimes[1] ? formatSig(ufxCustomTimes[1]) : "3:00 PM";
        const s3 = ufxCustomTimes[2] ? formatSig(ufxCustomTimes[2]) : "7:15 PM";
        const visibleSignals = [
          { label: "Signal 1", time: s1, primeOnly: false },
          { label: "Signal 2", time: s2, primeOnly: false },
          ...(isPrimeUser ? [{ label: "Signal 3 • Prime", time: s3, primeOnly: true }] : []),
        ];

        if (!hasFundedBalance) {
          return (
            <div className="w-full rounded-xl bg-[#121827]/70 border border-white/[0.06] px-4 py-3.5 flex items-center gap-3.5">
              <div className="w-9 h-9 rounded-full bg-[#192236] border border-white/10 flex items-center justify-center text-slate-400 shrink-0">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
                  <path d="M8.5 8.5a5 5 0 0 0 0 7" />
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M5.7 5.7a9 9 0 0 0 0 12.6" />
                  <path d="M18.3 5.7a9 9 0 0 1 0 12.6" />
                </svg>
              </div>
              <div>
                <p className="text-sm font-bold text-white">No signals available right now</p>
                <p className="text-xs text-slate-400">
                  New signals are published throughout the day — check back soon.
                </p>
              </div>
            </div>
          );
        }

        return (
          <div className="w-full space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative w-9 h-9 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/40 flex items-center justify-center text-[#F5A623] shrink-0 overflow-visible shadow-[0_0_16px_rgba(245,166,35,0.25)]">
                  <span className="absolute inset-0 rounded-full border border-[#F5A623]/45  opacity-60 pointer-events-none" />
                  <svg className="w-4 h-4 relative z-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" className="animate-pulse" />
                    <path d="M8.5 8.5a5 5 0 0 0 0 7" className="animate-pulse [animation-delay:120ms]" />
                    <path d="M15.5 8.5a5 5 0 0 1 0 7" className="animate-pulse [animation-delay:120ms]" />
                    <path d="M5.7 5.7a9 9 0 0 0 0 12.6" className="animate-pulse [animation-delay:240ms]" />
                    <path d="M18.3 5.7a9 9 0 0 1 0 12.6" className="animate-pulse [animation-delay:240ms]" />
                  </svg>
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-white">
                    SIGNAL SCHEDULE
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#121827] border border-white/10 text-[11px] font-mono font-semibold text-slate-200">
                  {todayLabel}
                </span>
                <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${isPrimeUser ? "bg-amber-500/15 border-amber-400/35 text-[#F5A623]" : "bg-sky-500/10 border-sky-400/25 text-sky-300"}`}>
                  {isPrimeUser ? "PRIME ($1,000+)" : "STANDARD"}
                </span>
              </div>
            </div>

            {isWaitingMode ? (
              <div className="rounded-xl bg-[#121827]/80 border border-amber-400/25 px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#F5A623]">Waiting</p>
                  <p className="text-[11px] text-slate-400">
                    Waiting until next signal is shown.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-400/25 text-[11px] font-mono text-amber-200">
                  WAITING
                </span>
              </div>
            ) : liveSignalBroadcast.active && Number(liveSignalBroadcast.price) > 0 ? (
              <div className="rounded-xl bg-gradient-to-r from-[#0B1018] via-[#0F172A] to-[#0B1018] border border-[#F5A623]/40 shadow-[0_0_20px_rgba(245,166,35,0.08)] px-3.5 py-2.5 flex flex-wrap items-center gap-2.5">
                <span className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold tracking-wider uppercase ${liveSignalBroadcast.side === "SELL" ? "bg-rose-500/20 text-rose-300 border border-rose-500/40" : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"}`}>
                  {liveSignalBroadcast.side}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#121827] border border-white/10 text-xs font-mono font-bold text-white">
                  Price {Number(liveSignalBroadcast.price).toFixed(2)}
                </span>
                <span className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#121827] border border-[#F5A623]/30 text-[11px] font-mono">
                  <span className="text-emerald-400 font-bold">TP: {Number(liveSignalBroadcast.tp) > 0 ? Number(liveSignalBroadcast.tp).toFixed(2) : "-"}</span>
                  <span className="text-white/20">|</span>
                  <span className="text-rose-400 font-bold">SL: {Number(liveSignalBroadcast.sl) > 0 ? Number(liveSignalBroadcast.sl).toFixed(2) : "-"}</span>
                </span>
              </div>
            ) : visibleSignals.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2.5">
                {visibleSignals.map((item, idx) => (
                  <div
                    key={idx}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono flex items-center gap-1.5 ${
                      item.primeOnly
                        ? "bg-amber-500/10 border-amber-400/30 text-amber-200"
                        : "bg-[#121827] border-white/10 text-slate-200"
                    }`}
                  >
                    <span className={item.primeOnly ? "text-[#F5A623]" : "text-slate-400"}>
                      {item.label}:
                    </span>
                    <span className="font-bold text-white">{item.time}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400">
                No PKT signal times configured yet — set times in Admin Chart Controller.
              </p>
            )}
          </div>
        );
      })()}
            </div>
              </div>

              <div className="ufx-card rounded-2xl p-5 md:p-6 space-y-5">
                {(() => {
                  const __balView = computeWalletViewBalances();
                  const __displayTotalAssets = Number((__balView.walletTradingPool + __balView.walletAvailableBalance).toFixed(2));
                  return (
                    <>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold">TOTAL ASSETS</p>
                        <p className="text-3xl md:text-4xl font-extrabold text-white mt-1">${__displayTotalAssets.toFixed(2)}</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-4">
                          <p className="text-[11px] uppercase tracking-wider text-slate-400">TRADING POOL</p>
                          <p className="text-xl font-bold text-white mt-1">${__balView.walletTradingPool.toFixed(2)}</p>
                        </div>
                        <div className="rounded-xl bg-[#090D16] border border-white/[0.07] p-4">
                          <p className="text-[11px] uppercase tracking-wider text-slate-400">WITHDRAWABLE</p>
                          <p className="text-xl font-bold text-emerald-400 mt-1">${__balView.walletAvailableBalance.toFixed(2)}</p>
                        </div>
                      </div>
                    </>
                  );
                })()}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button onClick={() => openFundWithPreset("", "Standard Pool")} className="ufx-gold-btn py-3 rounded-xl text-sm">↓ Fund</button>
                  <button onClick={() => setWithdrawModal(true)} className="py-3 rounded-xl bg-[#111726] hover:bg-[#172035] border border-white/15 text-sm font-semibold text-white">↑ Withdraw</button>
                  <button onClick={() => setCompoundModal(true)} className="py-3 rounded-xl bg-[#17130C] hover:bg-[#231B0E] border border-[#F5A623]/40 text-sm font-semibold text-[#F5A623]">⇄ Compound</button>
                </div>
                <p className="text-xs text-slate-400">Compound locks your profit back into the pool for a term you choose.</p>
              </div>

              <div className="ufx-card rounded-2xl p-6 md:p-7 border border-white/10">
                {(() => {
                  const livePool = Number(computeWalletViewBalances().walletTradingPool || 0);
                  const aiLockedVal = Number((user as any).ultimax_ai_locked || 0);
                  const isEligible500 = livePool >= 500 || aiLockedVal >= 500;
                  const belowMin = livePool < 500 && aiLockedVal === 0;
                  const isActiveShown = isEligible500 && (aiLockedVal > 0 || Boolean(user.ultimax_ai_enabled));

                  if (belowMin) {
                    return (
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="space-y-4 max-w-xl">
                          <div className="flex items-center gap-3.5">
                            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F5A623] to-[#D97706] flex items-center justify-center text-[#0B0F19] shadow-lg shadow-[#F5A623]/20 shrink-0">
                              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                <rect x="4" y="8" width="16" height="11" rx="3" />
                                <path d="M12 4v4" />
                                <circle cx="12" cy="3" r="1" fill="currentColor" />
                                <circle cx="9" cy="13" r="1" fill="currentColor" />
                                <circle cx="15" cy="13" r="1" fill="currentColor" />
                                <path d="M9 16h6" />
                                <path d="M2 13h2" />
                                <path d="M20 13h2" />
                              </svg>
                            </div>
                            <div className="flex items-center gap-3">
                              <div>
                                <h3 className="text-lg font-extrabold text-white leading-tight">UltimaxAI</h3>
                                <p className="text-xs text-slate-400 mt-0.5">Autonomous signal trading</p>
                              </div>
                              <span className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-white/[0.04] text-slate-400 border border-white/10">
                                OFF
                              </span>
                            </div>
                          </div>

                          <p className="text-sm text-slate-400 leading-relaxed">
                            Takes every signal you qualify for the moment it goes live — running on our servers, so it trades while you sleep.
                          </p>

                          <div className="space-y-2.5 pt-1">
                            <div className="flex flex-wrap items-center gap-4">
                              <button
                                type="button"
                                onClick={() =>
                                  setToast({
                                    type: "error",
                                    text: "Your Trading Pool balance is below $500. You can activate UltimaxAI with a $500 deposit.",
                                  })
                                }
                                className="px-6 py-3 rounded-xl bg-[#5C3D14]/65 hover:bg-[#6E4918]/75 border border-[#F5A623]/25 text-[#A88B63] font-bold text-sm cursor-pointer transition"
                              >
                                Fund your pool first
                              </button>
                              <span className="text-xs text-slate-400">one-off · 10% of capital</span>
                            </div>
                            <div>
                              <button
                                type="button"
                                onClick={() => openFundWithPreset("", "Standard Pool")}
                                className="text-xs font-semibold text-[#F5A623] hover:text-[#FBBF24] cursor-pointer inline-flex items-center gap-1"
                              >
                                Fund your trading pool <span>→</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="hidden sm:flex items-center justify-center pr-2 md:pr-6 shrink-0">
                          <svg className="w-56 h-36" viewBox="0 0 240 150" fill="none">
                            <line x1="28" y1="126" x2="94" y2="82" stroke="#F5A623" strokeWidth="2" />
                            <line x1="94" y1="82" x2="146" y2="96" stroke="#F5A623" strokeWidth="2" />
                            <line x1="146" y1="96" x2="210" y2="52" stroke="#F5A623" strokeWidth="2" />
                            <line x1="74" y1="34" x2="94" y2="82" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.3" />
                            <line x1="74" y1="34" x2="148" y2="42" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.3" />
                            <line x1="148" y1="42" x2="94" y2="82" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.3" />
                            <line x1="148" y1="42" x2="210" y2="52" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.3" />
                            <line x1="146" y1="96" x2="202" y2="124" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1.3" />

                            <circle cx="94" cy="82" r="11" fill="#F5A623" fillOpacity="0.22" />
                            <circle cx="94" cy="82" r="5.5" fill="#F5A623" />
                            <circle cx="28" cy="126" r="4.5" fill="#F5A623" />
                            <circle cx="146" cy="96" r="4.5" fill="#F5A623" />
                            <circle cx="210" cy="52" r="4.5" fill="#F5A623" />

                            <circle cx="74" cy="34" r="4.5" fill="#0B0F19" stroke="#38BDF8" strokeWidth="1.8" />
                            <circle cx="148" cy="42" r="4.5" fill="#0B0F19" stroke="#38BDF8" strokeWidth="1.8" />
                            <circle cx="202" cy="124" r="4.5" fill="#0B0F19" stroke="#38BDF8" strokeWidth="1.8" />
                          </svg>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3 max-w-2xl">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/40 flex items-center justify-center text-[#F5A623] text-lg">🤖</div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-white">UltimaxAI</h3>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${isActiveShown ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-slate-800 text-slate-400 border border-white/10"}`}>
                              {isActiveShown ? "ACTIVE · LOCKED" : "OFF"}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/30">
                              Up to 1% Daily · Mon–Fri
                            </span>
                          </div>
                          <p className="text-xs text-slate-400">Autonomous 30-day compounding engine · Sat &amp; Sun OFF</p>
                        </div>
                      </div>
                      <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
                        Locks your current Trading Pool balance for <strong className="text-white">30 days</strong> with automated daily returns (Mon–Fri, Sat–Sun off). Once your profit reaches <strong className="text-[#F5A623]">2x</strong> of your locked capital, your initial capital returns automatically to your Trading Pool while earned profit stays withdrawable after 30 days.
                      </p>
                      {(aiLockedVal > 0 || Number((user as any).ultimax_ai_profit || 0) > 0) && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                          <div className="rounded-xl bg-black/35 border border-white/10 p-2.5">
                            <p className="text-[10px] text-slate-400 uppercase">Locked Capital</p>
                            <p className="text-sm font-bold text-white">${aiLockedVal.toFixed(2)}</p>
                          </div>
                          <div className="rounded-xl bg-black/35 border border-white/10 p-2.5">
                            <p className="text-[10px] text-slate-400 uppercase">AI Profit Earned</p>
                            <p className="text-sm font-bold text-emerald-400">${Number((user as any).ultimax_ai_profit || 0).toFixed(2)}</p>
                          </div>
                          <div className="rounded-xl bg-black/35 border border-white/10 p-2.5">
                            <p className="text-[10px] text-slate-400 uppercase">2x Pool Release</p>
                            <p className="text-xs font-bold text-[#F5A623]">At ${Number((user as any).ultimax_ai_target || aiLockedVal * 2).toFixed(2)} Total</p>
                          </div>
                          <div className="rounded-xl bg-black/35 border border-white/10 p-2.5">
                            <p className="text-[10px] text-slate-400 uppercase">30-Day Unlock</p>
                            <p className="text-xs font-bold text-white">{(user as any).ultimax_ai_unlock_at ? new Date((user as any).ultimax_ai_unlock_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "30 Days"}</p>
                          </div>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => runAction("toggle_ai", { poolAmount: livePool })}
                          className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          {aiLockedVal > 0 && livePool > 0
                            ? `Add $${livePool.toFixed(2)} Pool to UltimaxAI`
                            : aiLockedVal > 0
                            ? "UltimaxAI Active"
                            : "Activate UltimaxAI (30 Days)"}
                        </button>
                        <span className="text-xs text-slate-400">30-Day Lock · Sat–Sun Off · 2x Capital Return</span>
                      </div>
                    </div>
                  );
                })()}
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
                    <p className="text-2xl font-extrabold text-white">${Math.max(0, Number(user.withdrawable_balance || 0)).toFixed(2)}</p>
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
                  <button onClick={() => openFundWithPreset("", "Standard Pool")} className="ufx-gold-btn px-5 py-2.5 rounded-xl text-xs">
                    ↓ Fund your pool to start earning
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="ufx-card rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white">📈 LIVE MARKETS</h3>
                    <span className="text-xs text-emerald-400 flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> TradingView Live</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {(["Forex", "Indices", "Stocks", "Crypto"] as const).map((cat) => (
                      <button key={cat} onClick={() => setMarketCategory(cat)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${marketCategory === cat ? "bg-[#F5A623]/20 text-[#F5A623] border border-[#F5A623]/40" : "text-slate-400 hover:text-white"}`}>
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="space-y-2">
                    {(liveMarketData[marketCategory] || MARKET_DATA[marketCategory]).map((item) => {
                      const prevRow = (MARKET_DATA[marketCategory] || []).find((m) => m.pair === item.pair);
                      const curNum = Number(String(item.price || "0").replace(/,/g, ""));
                      const baseNum = Number(String(prevRow?.price || item.price || "0").replace(/,/g, ""));
                      const deltaDiff = Number.isFinite(curNum) && Number.isFinite(baseNum) ? curNum - baseNum : 0;
                      const tickDir: "up" | "down" | "flat" =
                        deltaDiff > 0 ? "up" : deltaDiff < 0 ? "down" : item.up ? "up" : "down";
                      const isGreen = tickDir === "up";
                      return (
                        <div
                          key={item.pair}
                          onClick={() => setActiveTab("signals")}
                          title="Open Live Terminal"
                          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition-all duration-300 cursor-pointer ${
                            isGreen
                              ? "bg-emerald-500/[0.06] hover:bg-emerald-500/[0.11] border-emerald-500/20 hover:border-emerald-400/40"
                              : "bg-rose-500/[0.06] hover:bg-rose-500/[0.11] border-rose-500/20 hover:border-rose-400/40"
                          }`}
                        >
                          <div>
                            <p className="text-xs font-bold text-white">{item.pair}</p>
                            <p className="text-[11px] text-slate-400">{item.name}</p>
                          </div>
                          <div className="text-right">
                            <p className={`text-xs font-mono font-bold transition-colors duration-300 px-1.5 py-0.5 rounded ${
                              isGreen
                                ? "text-emerald-400 bg-emerald-500/15"
                                : "text-rose-400 bg-rose-500/15"
                            }`}>
                              {item.price} <span className="text-[10px]">{isGreen ? "▲" : "▼"}</span>
                            </p>
                            <p className={`text-[11px] font-semibold mt-0.5 ${isGreen ? "text-emerald-400" : "text-rose-400"}`}>{item.change}</p>
                          </div>
                        </div>
                      );
                    })}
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

              {/* Earnings Overview & Referral Program */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 ufx-card rounded-2xl p-5 flex flex-col justify-between gap-4 border border-[#F5A623]/20">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[#F5A623] text-sm font-bold">📈</span>
                  <h2 className="text-xs md:text-sm font-bold text-white uppercase tracking-wider">
                    Earnings Overview
                  </h2>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#121827] border border-white/10 text-[11px] font-semibold text-slate-300">
                  Live Account
                </span>
              </div>

              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Total Earnings
                </p>
                <p className="text-2xl md:text-3xl font-black font-mono text-white mt-1">
                  ${Number(user?.total_earnings || 0).toFixed(2)}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#0A0E17]/90 border border-white/[0.07] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Profit Earnings
                  </p>
                  <p className="text-sm font-extrabold font-mono text-emerald-400 mt-1">
                    ${Number(effectiveProfitEarnings || 0).toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A0E17]/90 border border-white/[0.07] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Bonuses
                  </p>
                  <p className="text-sm font-extrabold font-mono text-[#F5A623] mt-1">
                    ${Number(user?.bonuses || 0).toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0A0E17]/90 border border-white/[0.07] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Builder Salary
                  </p>
                  <p className="text-sm font-extrabold font-mono text-sky-300 mt-1">
                    ${Number(user?.builder_salary || 0).toFixed(2)}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 ufx-card rounded-2xl p-5 flex flex-col justify-between gap-4 border border-[#F5A623]/20">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[#F5A623] text-sm font-bold">🔗</span>
                  <h2 className="text-xs md:text-sm font-bold text-white uppercase tracking-wider">
                    Referral Program
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("referrals")}
                  className="text-xs font-bold text-[#F5A623] hover:underline"
                >
                  Open &gt;
                </button>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-400 font-medium">Your Referral Link</p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={referralUrl || `https://ultimaxfx.com/register?ref=${user?.referral_code || user?.id || "UFX"}`}
                    className="w-full rounded-xl bg-[#0A0E17]/90 border border-white/10 px-3 py-2 text-xs font-mono text-slate-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(referralUrl || `https://ultimaxfx.com/register?ref=${user?.referral_code || user?.id || "UFX"}`, "Referral link")}
                    className="px-3 py-2 rounded-xl bg-[#121827] hover:bg-[#192236] border border-white/15 text-xs font-bold text-white shrink-0"
                  >
                    Copy
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveTab("referrals")}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#D9820B] text-[#07090F] text-xs font-extrabold tracking-wide shadow-[0_4px_18px_rgba(245,166,35,0.28)] hover:brightness-105 transition"
              >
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

          {activeTab === "signals" && (() => {
            const p = smoothPrice > 500 ? Number(smoothPrice.toFixed(2)) : goldData.price;
            const isUp = goldData.changePct >= 0;
            const displayList = candles.slice(-36);
            const activeCandle = hoverIdx !== null && displayList[hoverIdx]
              ? displayList[hoverIdx]
              : displayList[displayList.length - 1] || { o: p, h: p, l: p, c: p, v: 20, t: "Live" };

            const W = 760;
            const H = 310;
            const padL = 12;
            const padR = 68;
            const padT = 16;
            const padB = 56;
            const plotW = W - padL - padR;
            const plotH = H - padT - padB;

            const highs = displayList.length ? displayList.map((c) => c.h) : [p + 4];
            const lows = displayList.length ? displayList.map((c) => c.l) : [p - 4];
            const rawMax = Math.max(...highs, p + 0.5);
            const rawMin = Math.min(...lows, p - 0.5);
            const padRange = Math.max(0.5, (rawMax - rawMin) * 0.06);
            const maxP = rawMax + padRange;
            const minP = rawMin - padRange;
            const spanP = Math.max(0.8, maxP - minP);

            const priceToY = (val: number) => padT + ((maxP - val) / spanP) * plotH;
            const slotW = displayList.length > 0 ? plotW / displayList.length : plotW;

            const emaPoints: string[] = [];
            let emaVal = displayList[0]?.c ?? p;
            const kEma = 2 / (9 + 1);
            displayList.forEach((c, idx) => {
              emaVal = idx === 0 ? c.c : c.c * kEma + emaVal * (1 - kEma);
              const x = padL + idx * slotW + slotW / 2;
              const y = priceToY(emaVal);
              emaPoints.push(`${x.toFixed(1)},${y.toFixed(1)}`);
            });

            const areaPoints = displayList.length > 1
              ? `${padL + slotW / 2},${padT + plotH} ${emaPoints.join(" ")} ${padL + (displayList.length - 1) * slotW + slotW / 2},${padT + plotH}`
              : "";

            const bestAsk = Number((p + 0.25).toFixed(2));
            const bestBid = Number((p - 0.25).toFixed(2));
            const spread = 0.5;

            const asks = [7, 6, 5, 4, 3, 2, 1].map((step) => {
              const wave = Math.sin(obTick * 0.65 + step * 1.25);
              const price = (bestAsk + (step - 1) * 0.16 + Math.abs(wave) * 0.03).toFixed(2);
              const amt = (0.38 + ((step * 1.29 + Math.abs(wave) * 2.3) % 4.6)).toFixed(3);
              const depth = Math.min(96, Math.max(12, Math.round((Number(amt) / 5.2) * 100)));
              return { price, amt, depth };
            });

            const bids = [1, 2, 3, 4, 5, 6, 7].map((step) => {
              const wave = Math.cos(obTick * 0.7 + step * 1.15);
              const price = (bestBid - (step - 1) * 0.16 - Math.abs(wave) * 0.03).toFixed(2);
              const amt = (0.44 + ((step * 1.51 + Math.abs(wave) * 2.5) % 4.9)).toFixed(3);
              const depth = Math.min(96, Math.max(12, Math.round((Number(amt) / 5.2) * 100)));
              return { price, amt, depth };
            });

            const buyRatio = Math.min(72, Math.max(38, Math.round(54 + Math.sin(obTick * 0.35) * 9)));
            const sellRatio = 100 - buyRatio;

            const usedMargin =
              openPositions.reduce((acc, pos) => acc + pos.margin, 0) +
              pendingOrders.reduce((acc, ord) => acc + ord.margin, 0);
            const availablePool = Math.max(0, Number((user.trading_pool - usedMargin).toFixed(2)));
            const marginNum = Math.max(0, Number(orderAmount || 0));
            const parsedLimit = Number(limitPrice || 0);
            const buyBtnPrice = orderType === "Limit" && parsedLimit > 0 ? parsedLimit : bestAsk;
            const sellBtnPrice = orderType === "Limit" && parsedLimit > 0 ? parsedLimit : bestBid;
            const estOz = (orderType === "Limit" && parsedLimit > 0 ? parsedLimit : p) > 0
              ? (marginNum * leverage) / (orderType === "Limit" && parsedLimit > 0 ? parsedLimit : p)
              : 0;

            const handlePlaceOrder = (side: "BUY" | "SELL") => { /* handlePlaceOrder_MARKET_GUARD */
    if (isWeekendMarketClosed(new Date(), (user as any)?.email)) {
      notify("error", "Market closed");
      setTradeNotice({ type: "err", text: "Market closed" });
      return;
    }
              const __strictNow = Date.now();
              if (orderActionBusyRef.current) return;
              const __lastSideTs = Number(lastSideClickTsRef.current[side] || 0);
              if (__strictNow - __lastSideTs < 1600) return;
              lastSideClickTsRef.current[side] = __strictNow;
              orderActionBusyRef.current = true;
              setTimeout(() => {
                orderActionBusyRef.current = false;
              }, 650);

    const currentTotalAssets = Number(user?.trading_pool || 0) + Math.max(0, Number(user?.withdrawable_balance || 0));
      if (currentTotalAssets <= 0) {
        notify("error", "Not enough balance. Please deposit to trade.");
        return;
      }
              if (!Number.isFinite(marginNum) || marginNum <= 0) {
                setTradeNotice({ type: "err", text: "Enter a valid USDT margin amount." }); notify("error", "Enter a valid USDT margin amount.");
                return;
              }
              if (marginNum > availablePool) {
                setTradeNotice({ type: "err", text: "Insufficient available Signals pool balance." }); notify("error", `Insufficient available balance (${availablePool.toFixed(2)} available, ${marginNum.toFixed(2)} required).`);
                return;
              }

              if (orderType === "Limit") {
                if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
                  setTradeNotice({ type: "err", text: "Enter a valid Limit order price (USD)." }); notify("error", "Enter a valid Limit order price (USD).");
                  return;
                }
                const immediateFill =
                  (side === "SELL" && p >= parsedLimit) ||
                  (side === "BUY" && p <= parsedLimit);

                if (!immediateFill) {
                  const ord = {
                    id: "LMT-" + Math.floor(100000 + Math.random() * 900000),
                    side,
                    targetPrice: Number(parsedLimit.toFixed(2)),
                    margin: Number(marginNum.toFixed(2)),
                    leverage,
                    sizeOz: Number(Math.max(0.01, Number(forexLot || 0.01)).toFixed(2)),
                    tp: Number(tpPrice) > 0 ? Number(tpPrice) : undefined,
                    sl: Number(slPrice) > 0 ? Number(slPrice) : undefined,
                    createdAt: new Date().toTimeString().slice(0, 8),
                  };
                  setPendingOrders((prev) => [ord, ...prev]);
                  setSignalBottomTab("orders" as any);
                  setTradeNotice({
                    type: "ok",
                    text: `${side} Limit Placed @ $${ord.targetPrice.toFixed(2)} · Waiting for price trigger`,
                  });
                  setTimeout(() => setTradeNotice(null), 3500);
                  return;
                }
              }

              const fillPrice = orderType === "Limit" && parsedLimit > 0
                ? Number(parsedLimit.toFixed(2))
                : side === "BUY"
                ? Number(bestAsk.toFixed(2))
                : Number(bestBid.toFixed(2));

              const __nowMs = Date.now();
              const __lotSafe = Number(Math.max(0.01, Number(forexLot || 0.01)).toFixed(2));
              const __orderSig = `${side}|${Number(fillPrice).toFixed(2)}|${__lotSafe}`;
              if (__nowMs - openingOrderLockRef.current.ts < 2200 && openingOrderLockRef.current.sig === __orderSig) {
                return;
              }
              openingOrderLockRef.current = { ts: __nowMs, sig: __orderSig };
              const pos = {
                id: makeUniqueTicketId("UFX-TKT"),
                side,
                entryPrice: fillPrice,
                margin: Number(marginNum.toFixed(2)),
                leverage,
                lotSize: __lotSafe,
                sizeOz: __lotSafe,
                tp: Number(tpPrice) > 0 ? Number(tpPrice) : undefined,
                sl: Number(slPrice) > 0 ? Number(slPrice) : undefined,
                openedAt: new Date().toTimeString().slice(0, 8),
              };
              recentlyOpenedIds.set(String(pos.id), Date.now());
              setOpenPositions((prev) => {
                const __closedAtMap = recentlyClosedIdsRef.current;
                const __nowClean = Date.now();
                for (const [k, t] of __closedAtMap.entries()) {
                  if (__nowClean - t > 15000) __closedAtMap.delete(k);
                }
                if (__closedAtMap.has(String(pos.id))) return prev;
                const __filteredPrev = prev.filter((existing) => !__closedAtMap.has(String(existing.id)));
                if (__filteredPrev.some((existing) => String(existing.id) === pos.id)) return __filteredPrev;
                const __dupRecent = __filteredPrev.some((existing) => {
                  if (String(existing.side) !== String(pos.side)) return false;
                  if (Number(Number(existing.entryPrice).toFixed(2)) !== Number(Number(pos.entryPrice).toFixed(2))) return false;
                  if (Number(Number(existing.sizeOz).toFixed(2)) !== Number(Number(pos.sizeOz).toFixed(2))) return false;
                  const parts = String(existing.id).split("-");
                  const tailNum = Number(parts[parts.length - 1] || 0);
                  return tailNum > 0 && Math.abs((__nowMs % 10000) - tailNum) < 1500;
                });
                if (__dupRecent) return prev;
                return [pos, ...__filteredPrev];
              });
              setSignalBottomTab("open");
            };

            const handleCancelOrder = (ordId: string) => {
              setPendingOrders((prev) => prev.filter((o) => o.id !== ordId));
              setTradeNotice({ type: "ok", text: "Pending limit order cancelled." });
              setTimeout(() => setTradeNotice(null), 2500);
            };

            const updatePositionTpSl = (posId: string, field: "tp" | "sl", rawVal: string) => {
  const cleaned = rawVal.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1");
  const posObj = openPositions.find((x) => x.id === posId);
  setTpSlDrafts((prev) => {
    const cur = prev[posId] ?? {
      tp: (posObj as any)?.tp !== undefined && (posObj as any)?.tp !== null ? String((posObj as any).tp) : "",
      sl: (posObj as any)?.sl !== undefined && (posObj as any)?.sl !== null ? String((posObj as any).sl) : "",
    };
    return {
      ...prev,
      [posId]: {
        ...cur,
        [field]: cleaned,
      },
    };
  });
};

const applyPositionTpSl = (posId: string) => {
  const posObj = openPositions.find((x) => x.id === posId);
  const draft = tpSlDrafts[posId] ?? {
    tp: (posObj as any)?.tp !== undefined && (posObj as any)?.tp !== null ? String((posObj as any).tp) : "",
    sl: (posObj as any)?.sl !== undefined && (posObj as any)?.sl !== null ? String((posObj as any).sl) : "",
  };

  const toNum = (s: string) => {
    const t = s.trim();
    if (!t) return undefined;
    const n = Number(t);
    return Number.isFinite(n) && n > 0 ? Number(n.toFixed(4)) : undefined;
  };

  const nextTp = toNum(draft.tp);
  const nextSl = toNum(draft.sl);

  setOpenPositions((prev) =>
    prev.map((item) => (item.id === posId ? { ...item, tp: nextTp, sl: nextSl } : item))
  );
  tpSlGraceRef.current = Date.now() + 300;
  setEditingTpSlId(null);
  const uId = Number((user as any)?.id || 0);
  const uEmail = String((user as any)?.email || "");
  if (uId || uEmail) {
    void fetch("/api/admin/trades", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        action: "update_tpsl",
        userId: uId,
        email: uEmail,
        clientTradeId: String(posId),
        side: (posObj as any)?.side || "",
        entryPrice: Number((posObj as any)?.entryPrice || 0),
        tp: nextTp !== undefined ? nextTp : null,
        sl: nextSl !== undefined ? nextSl : null,
      }),
    }).catch(() => {});
  }
};

const closePositionAtPrice = (posId: string, exitPriceOverride: number, reasonText: string) => {
  const target = openPositions.find((x) => x.id === posId);
  if (!target) return;
  const closeP = Number(exitPriceOverride || 0);
  if (closeP <= 0) return;
  const lotForClose = Math.max(0.01, Number((target as any).lotSize ?? target.sizeOz ?? 0.01));
  const pnl = computeForexPnlUsd(target.side, Number(target.entryPrice || closeP), closeP, lotForClose);
  const roe = target.margin > 0 ? Number(((pnl / target.margin) * 100).toFixed(2)) : 0;

  const prevPool = Number((user as any)?.trading_pool ?? 0);
  const prevAvail = Number((user as any)?.withdrawable_balance ?? 0);
  const prevTarget = Number((user as any)?.pool_target ?? prevPool);

  const engineOut = runTradingPoolEngine({
    current: {
      tradingPool: prevPool,
      availableBalance: prevAvail,
      poolTarget: prevTarget,
    },
    action: "TRADE_CLOSE",
    amount: pnl,
    tradeMeta: { tradeId: target.id, symbol: "XAUUSD", side: target.side },
  });

  closingIdsRef.current.add(String(posId));
  recentlyOpenedIds.delete(String(posId));
  recentlyOpenedIds.delete(String(target.id));
  closingIdsRef.current.add(String(target.id));
  setOpenPositions((prev) => prev.filter((x) => String(x.id) !== String(posId) && String(x.id) !== String(target.id)));
  setEditingTpSlId((cur) => (cur === posId ? null : cur));
  setUser((prev: any) =>
    prev
      ? {
          ...prev,
          trading_pool: engineOut.state.tradingPool,
          withdrawable_balance: engineOut.state.availableBalance,
          pool_target: engineOut.state.poolTarget,
        }
      : prev
  );
  setTradeHistory((prev) => [
    {
      id: `${target.id}-${Date.now()}`,
      side: target.side,
      entryPrice: target.entryPrice,
      exitPrice: Number(closeP.toFixed(2)),
      margin: target.margin,
      leverage: target.leverage,
      sizeOz: lotForClose,
      pnl,
      roe,
      reason: reasonText,
      closedAt: new Date().toTimeString().slice(0, 8),
    },
    ...prev,
  ]);
};

const handleClosePosition = (posId: string) => { /* handleClosePosition_MARKET_GUARD */
    if (isWeekendMarketClosed(new Date(), (user as any)?.email)) {
      notify("error", "Market closed");
      setTradeNotice({ type: "err", text: "Market closed" });
      return;
    }
  const idStr = String(posId || "").trim();
  if (!idStr || closingIdsRef.current.has(idStr)) return;
  const target = openPositions.find((x) => String(x.id) === idStr);
  if (!target) return;
  const liveP = Number(goldData.price || 0);
  const closeP = liveP > 0 ? liveP : (target.side === "BUY" ? bestBid : bestAsk);
  const lotForClose = Math.max(0.01, Number((target as any).lotSize ?? target.sizeOz ?? 0.01));
  const pnl = computeForexPnlUsd(target.side, Number(target.entryPrice || closeP), closeP, lotForClose);
  const roe = target.margin > 0 ? Number(((pnl / target.margin) * 100).toFixed(2)) : 0;

  closingIdsRef.current.add(idStr);
  recentlyOpenedIds.delete(idStr);

  const prevPool = Number((user as any)?.trading_pool ?? 0);
  const prevAvail = Number((user as any)?.withdrawable_balance ?? 0);
  const prevTarget = Number((user as any)?.pool_target ?? prevPool);

  const engineOut = runTradingPoolEngine({
    current: {
      tradingPool: prevPool,
      availableBalance: prevAvail,
      poolTarget: prevTarget,
    },
    action: "TRADE_CLOSE",
    amount: pnl,
    tradeMeta: { tradeId: target.id, symbol: "XAUUSD", side: target.side },
  });

  const remainingOpen = openPositions.filter((x) => String(x.id) !== idStr);
  setOpenPositions(remainingOpen);
  setEditingTpSlId((cur) => (cur === posId ? null : cur));
  setUser((prev: any) =>
    prev
      ? {
          ...prev,
          trading_pool: engineOut.state.tradingPool,
          withdrawable_balance: engineOut.state.availableBalance,
          pool_target: engineOut.state.poolTarget,
        }
      : prev
  );

  const closedEntry = {
    id: String(target.id),
    side: target.side,
    entryPrice: target.entryPrice,
    exitPrice: Number(closeP.toFixed(2)),
    margin: target.margin,
    leverage: target.leverage,
    pnl,
    roe,
    closedAt: new Date().toISOString(),
    tradingPoolAfter: engineOut.state.tradingPool,
    availableBalanceAfter: engineOut.state.availableBalance,
  };

  const nextHist = dedupeTradeHistoryList([
    closedEntry,
    ...tradeHistory.filter((h) => String((h as any)?.id ?? (h as any)?.client_trade_id ?? (h as any)?.ticketCode ?? "") !== idStr),
  ]);
  setTradeHistory(nextHist);

  const uId = Number((user as any)?.id || 0);
  const uEmail = String((user as any)?.email || "");
  if (uId) {
    const closePayload = {
      userId: uId,
      email: uEmail,
      clientTradeId: idStr,
      ticketCode: idStr,
      symbol: "XAUUSD",
      side: target.side,
      lotSize: lotForClose,
      entryPrice: Number(target.entryPrice || closeP),
      exitPrice: Number(closeP.toFixed(2)),
      realizedPnl: pnl,
      tradingPool: engineOut.state.tradingPool,
      availableBalance: engineOut.state.availableBalance,
      poolTarget: engineOut.state.poolTarget,
    };
    const sendCloseSync = async (attempt = 0) => {
      try {
        const res = await fetch("/api/trades/close", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(closePayload),
        });
        if (!res.ok && attempt < 2) {
          setTimeout(() => void sendCloseSync(attempt + 1), 800 * (attempt + 1));
        }
      } catch {
        if (attempt < 2) {
          setTimeout(() => void sendCloseSync(attempt + 1), 800 * (attempt + 1));
        }
      }
    };
    void sendCloseSync(0);
  }
  if (uId) {
    void fetch("/api/trades/close", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        userId: uId,
        email: uEmail,
        clientTradeId: idStr,
        ticketCode: idStr,
        symbol: "XAUUSD",
        side: target.side,
        lotSize: lotForClose,
        entryPrice: Number(target.entryPrice || closeP),
        exitPrice: Number(closeP.toFixed(2)),
        realizedPnl: pnl,
        tradingPool: engineOut.state.tradingPool,
        availableBalance: engineOut.state.availableBalance,
        poolTarget: engineOut.state.poolTarget,
        reason: "User Closed",
      }),
    }).catch(() => {});

    void fetch("/api/dashboard/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        action: "save_dashboard_state",
        userId: uId,
        tradeState: {
          openPositions: remainingOpen,
          pendingOrders,
          tradeHistory: nextHist,
        },
      }),
    }).catch(() => {});
  }
};;

            return (
              <div className="space-y-3.5">
                {(() => {
                      if (typeof window !== "undefined") {
                        const prev = prevSpotPriceRef.current;
                        if (prev !== null && Number.isFinite(p) && p !== prev) {
                          const nextDir = p > prev ? "up" : "down";
                          if (tickDir !== nextDir) {
                            queueMicrotask(() => setTickDir(nextDir));
                          }
                        }
                        if (Number.isFinite(p)) {
                          prevSpotPriceRef.current = p;
                        }
                      }
                      return null;
                    })()}
                    {/* Top Market Ticker Strip */}
                    {/* Desktop Spot Card (Untouched) */}
                    <div className="hidden sm:flex rounded-2xl bg-gradient-to-r from-[#0C111D] via-[#0F1524] to-[#0C111D] border border-white/[0.08] px-4 py-3.5 flex-wrap items-center justify-between gap-4 shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
                      <div className="flex items-center gap-3.5">
                        <div className="relative">
                          <img
                            src="/images/gold-spot.svg"
                            alt="Gold Spot / U.S. Dollar"
                            className="w-11 h-11 rounded-xl border border-[#F5A623]/45 shadow-[0_0_20px_rgba(245,166,35,0.25)] shrink-0"
                          />
                          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#0C111D]" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-base font-extrabold tracking-tight text-white">Gold Spot / U.S. Dollar</h2>
                            <span className="px-2 py-0.5 rounded-md bg-[#F5A623]/15 border border-[#F5A623]/35 text-[#F5A623] text-[10px] font-extrabold tracking-wider">XAU/USD</span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2">
                            <span>Real-Time Spot Feed</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-6 text-xs">
                        <div className="pr-2 border-r border-white/10">
                          <div className="flex items-baseline gap-2">
                            <span className={`text-2xl font-mono font-black tracking-tight transition-colors duration-200 ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
                              {p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-bold ${isUp ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>
                              {isUp ? "+" : ""}{goldData.changePct.toFixed(2)}%
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5">Mark ${p.toFixed(2)}</p>
                        </div>
                        <div><p className="text-[10px] uppercase tracking-wider text-slate-400">24h High</p><p className="font-mono font-bold text-white mt-0.5">{goldData.high24h.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p></div>
                        <div><p className="text-[10px] uppercase tracking-wider text-slate-400">24h Low</p><p className="font-mono font-bold text-white mt-0.5">{goldData.low24h.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p></div>
                        <div><p className="text-[10px] uppercase tracking-wider text-slate-400">24h Volume</p><p className="font-mono font-bold text-white mt-0.5">{goldData.turnover24h}</p></div>
                      </div>
                    </div>

                    {/* Mobile Spot Card (Single Live Price + Right-Aligned 24h Stats Inside Box) */}
                    {(() => {
                      const priceUp = tickDir === "up" || (tickDir === "flat" && isUp);
                      const isTickRed = tickDir === "down";
                      const isTickGreen = tickDir === "up";
                      return (
                        <div className={`sm:hidden rounded-2xl bg-gradient-to-br from-[#0D1322] via-[#0B101C] to-[#090D16] border px-3.5 py-3 space-y-2.5 transition-all duration-200 ${isTickGreen ? "border-emerald-400/55 shadow-[0_0_24px_rgba(16,185,129,0.2)]" : isTickRed ? "border-rose-400/55 shadow-[0_0_24px_rgba(244,63,94,0.2)]" : isUp ? "border-emerald-500/25" : "border-rose-500/25"}`}>
                          <div className="flex items-center gap-2.5">
                            <div className="relative shrink-0">
                              <img
                                src="/images/gold-spot.svg"
                                alt="Gold Spot / U.S. Dollar"
                                className="w-10 h-10 rounded-xl border border-[#F5A623]/45 shadow-[0_0_16px_rgba(245,166,35,0.22)]"
                              />
                              <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#0D1322] ${isTickGreen ? "bg-emerald-400" : isTickRed ? "bg-rose-400" : isUp ? "bg-emerald-400" : "bg-rose-400"}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h2 className="text-sm font-extrabold tracking-tight text-white leading-snug">
                                  Gold Spot / U.S. Dollar
                                </h2>
                                <span className="px-1.5 py-0.5 rounded bg-[#F5A623]/15 border border-[#F5A623]/35 text-[#F5A623] text-[9px] font-extrabold tracking-wider shrink-0">
                                  XAU/USD
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                                <span className={`inline-block w-1.5 h-1.5 rounded-full animate-pulse ${isTickGreen ? "bg-emerald-400" : isTickRed ? "bg-rose-400" : isUp ? "bg-emerald-400" : "bg-rose-400"}`} />
                                <span>Real-Time Spot Feed</span>
                              </p>
                            </div>
                          </div>

                          <div className={`rounded-xl px-3.5 py-2.5 border flex items-center justify-between gap-3 transition-colors duration-200 ${isTickGreen ? "bg-emerald-500/12 border-emerald-400/35" : isTickRed ? "bg-rose-500/12 border-rose-400/35" : "bg-[#070B13]/85 border-white/[0.07]"}`}>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`text-2xl font-mono font-black tracking-tight transition-colors duration-150 ${isTickGreen ? "text-emerald-300" : isTickRed ? "text-rose-300" : isUp ? "text-emerald-400" : "text-rose-400"}`}>
                                  {p.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                                <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-extrabold ${priceUp ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30" : "bg-rose-500/15 text-rose-300 border border-rose-500/30"}`}>
                                  <span>{isTickGreen ? "▲" : isTickRed ? "▼" : isUp ? "▲" : "▼"}</span>
                                  <span>{isUp ? "+" : ""}{goldData.changePct.toFixed(2)}%</span>
                                </span>
                              </div>
                            </div>

                            <div className="shrink-0 pl-3 border-l border-white/10 text-right space-y-1 font-mono">
                              <div className="flex items-center justify-end gap-2 text-[10px]">
                                <span className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">24H HIGH</span>
                                <span className="font-bold text-emerald-300">
                                  {goldData.high24h.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                              <div className="flex items-center justify-end gap-2 text-[10px]">
                                <span className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">24H LOW</span>
                                <span className="font-bold text-rose-300">
                                  {goldData.low24h.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                              </div>
                              <div className="flex items-center justify-end gap-2 text-[10px]">
                                <span className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">24H VOL</span>
                                <span className="font-bold text-white">
                                  {goldData.turnover24h}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                {/* Main 3-Column Pro Trading Grid */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
                  {/* Left: Institutional Order Book */}
                  <div className="order-last xl:order-none xl:col-span-3 rounded-2xl bg-[#0B0F19] border border-white/[0.08] p-3.5 flex flex-col justify-between gap-3 h-fit text-xs font-mono">
                    <div>
                      <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-white/[0.07]">
                        <span className="font-sans font-bold text-white text-xs tracking-wide">Order Book</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/[0.04] text-slate-400">0.01</span>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-500 pb-1.5">
                        <span>Price (USD)</span>
                        <span>Size (OZ)</span>
                      </div>

                      <div className="space-y-0.5">
                        {asks.map((row, idx) => (
                          <div
                            key={`ask-${idx}`}
                            onClick={() => { setOrderType("Limit"); setLimitPrice(row.price); }}
                            title="Click to set Limit Price"
                            className="relative flex justify-between items-center px-1.5 py-1 rounded-[4px] overflow-hidden hover:bg-white/[0.05] cursor-pointer"
                          >
                            <div className="absolute inset-y-0 right-0 bg-rose-500/14 transition-all duration-300 ease-out" style={{ width: `${row.depth}%` }} />
                            <span className="relative z-10 text-rose-400 font-semibold">{row.price}</span>
                            <span className="relative z-10 text-slate-300">{row.amt}</span>
                          </div>
                        ))}
                      </div>

                      <div className="my-2 py-2 px-2 rounded-lg bg-[#111726] border border-white/[0.07] flex items-center justify-between">
                        <span className={`text-base font-black tracking-tight transition-colors duration-200 ${isUp ? "text-emerald-400" : "text-rose-400"}`}>
                          {p.toFixed(2)} {isUp ? "↑" : "↓"}
                        </span>

                      </div>

                      <div className="space-y-0.5">
                        {bids.map((row, idx) => (
                          <div
                            key={`bid-${idx}`}
                            onClick={() => { setOrderType("Limit"); setLimitPrice(row.price); }}
                            title="Click to set Limit Price"
                            className="relative flex justify-between items-center px-1.5 py-1 rounded-[4px] overflow-hidden hover:bg-white/[0.05] cursor-pointer"
                          >
                            <div className="absolute inset-y-0 right-0 bg-emerald-500/14 transition-all duration-300 ease-out" style={{ width: `${row.depth}%` }} />
                            <span className="relative z-10 text-emerald-400 font-semibold">{row.price}</span>
                            <span className="relative z-10 text-slate-300">{row.amt}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 mt-3 border-t border-white/[0.07] space-y-1.5 font-sans">
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="text-emerald-400">B {buyRatio}%</span>
                        <span className="text-rose-400">{sellRatio}% S</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-rose-500/30 overflow-hidden flex">
                        <div className="bg-emerald-500 transition-all duration-500" style={{ width: `${buyRatio}%` }} />
                      </div>
                    </div>
                  </div>

                  {/* Center: Crisp SVG Candlestick Chart + Positions / Pending Orders / History Table */}
                  <div className="xl:col-span-6 flex flex-col gap-3.5">
                    <div className="rounded-2xl bg-[#0B0F19] border border-white/[0.08] overflow-hidden p-0 sm:p-3.5 space-y-0 sm:space-y-2.5">
                      <div className="flex items-center justify-between flex-wrap gap-1.5 px-2.5 py-2 sm:px-0 sm:py-0 sm:pb-2 border-b border-white/[0.07]">
                        <div className="flex items-center justify-between sm:justify-start w-full sm:w-auto gap-1">
                          {["1m", "15m", "1H", "4H", "1D", "1W"].map((tf) => (
                            <button
                              key={tf}
                              type="button"
                              onClick={() => { setHoverIdx(null); setSignalTimeframe(tf); }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${signalTimeframe === tf ? "bg-[#F5A623] text-[#07090F] shadow-[0_0_12px_rgba(245,166,35,0.35)]" : "text-slate-400 hover:text-white hover:bg-white/[0.05]"}`}
                            >
                              {tf}
                            </button>
                          ))}
                        </div>

                        <div className="hidden sm:flex flex-wrap items-center gap-2.5 text-[11px] font-mono">
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.04] text-slate-300">{activeCandle.t}</span>
                          <span className="text-slate-400">O <strong className="text-white">{activeCandle.o.toFixed(2)}</strong></span>
                          <span className="text-slate-400">H <strong className="text-emerald-400">{activeCandle.h.toFixed(2)}</strong></span>
                          <span className="text-slate-400">L <strong className="text-rose-400">{activeCandle.l.toFixed(2)}</strong></span>
                          <span className="text-slate-400">C <strong className="text-[#F5A623]">{activeCandle.c.toFixed(2)}</strong></span>
                        </div>
                      </div>

                      <div className="relative rounded-none sm:rounded-xl bg-[#070A12] border-0 sm:border sm:border-white/[0.06] overflow-hidden leading-none">
                        <svg
                          viewBox={`0 0 ${W} ${H}`}
                          className="hidden sm:block w-full h-[310px] select-none cursor-crosshair"
                          onMouseLeave={() => setHoverIdx(null)}
                        >
                          <defs>
                            <linearGradient id="ufxGoldArea" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#F5A623" stopOpacity="0.14" />
                              <stop offset="100%" stopColor="#F5A623" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>

                          {[0, 0.25, 0.5, 0.75, 1].map((g, i) => {
                            const y = padT + g * plotH;
                            const val = maxP - spanP * g;
                            return (
                              <g key={i}>
                                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                                <text x={W - padR + 8} y={y + 3.5} fill="#64748B" fontSize="10" fontFamily="monospace">
                                  {val.toFixed(2)}
                                </text>
                              </g>
                            );
                          })}

                          <line x1={W - padR} y1={0} x2={W - padR} y2={H - 22} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
                          <line x1={0} y1={H - 22} x2={W} y2={H - 22} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />

                          {areaPoints && <polygon points={areaPoints} fill="url(#ufxGoldArea)" />}
                          {emaPoints.length > 1 && (
                            <polyline
                              fill="none"
                              stroke="#F5A623"
                              strokeOpacity="0.45"
                              strokeWidth="1.4"
                              points={emaPoints.join(" ")}
                            />
                          )}

                          {pendingOrders.map((ord) => {
                            if (ord.targetPrice < minP || ord.targetPrice > maxP) return null;
                            const oy = priceToY(ord.targetPrice);
                            const col = ord.side === "BUY" ? "#10B981" : "#F43F5E";
                            return (
                              <g key={ord.id}>
                                <line x1={padL} y1={oy} x2={W - padR} y2={oy} stroke={col} strokeWidth="1" strokeDasharray="3 3" />
                                <rect x={padL + 6} y={oy - 8} width={118} height={16} rx="3" fill={col} />
                                <text x={padL + 12} y={oy + 3} fill="#07090F" fontSize="9" fontWeight="bold" fontFamily="monospace">
                                  {ord.side} LMT {ord.targetPrice.toFixed(2)}
                                </text>
                              </g>
                            );
                          })}

                          {displayList.map((c, idx) => {
                            const bull = c.c >= c.o;
                            const color = bull ? "#10B981" : "#F43F5E";
                            const cx = padL + idx * slotW + slotW / 2;
                            const candleW = Math.max(4, Math.min(11, slotW * 0.62));
                            const yHigh = priceToY(c.h);
                            const yLow = priceToY(c.l);
                            const yTop = priceToY(Math.max(c.o, c.c));
                            const rawH = priceToY(Math.min(c.o, c.c)) - yTop;
                            const bodyH = Math.max(2.6, rawH);
                            const volH = Math.min(30, Math.max(3, (c.v / 60) * 30));

                            return (
                              <g key={`svg-c-${idx}`}>
                                {hoverIdx === idx && (
                                  <>
                                    <line x1={cx} y1={padT} x2={cx} y2={H - 22} stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" strokeWidth="1" />
                                    <line x1={padL} y1={priceToY(c.c)} x2={W - padR} y2={priceToY(c.c)} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 3" strokeWidth="1" />
                                  </>
                                )}
                                <line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke={color} strokeWidth="1.35" />
                                <rect x={cx - candleW / 2} y={yTop} width={candleW} height={bodyH} rx="1.2" fill={color} />
                                <rect x={cx - candleW / 2} y={H - 23 - volH} width={candleW} height={volH} fill={color} opacity="0.28" />
                                {idx % 6 === 0 && (
                                  <text x={cx} y={H - 8} textAnchor="middle" fill="#64748B" fontSize="9.5" fontFamily="monospace">
                                    {c.t}
                                  </text>
                                )}
                                <rect
                                  x={padL + idx * slotW}
                                  y={padT}
                                  width={slotW}
                                  height={H - padT - 22}
                                  fill="transparent"
                                  onMouseEnter={() => setHoverIdx(idx)}
                                />
                              </g>
                            );
                          })}

                          {(() => {
                            const liveY = Math.max(padT + 4, Math.min(padT + plotH - 4, priceToY(p)));
                            return (
                              <g>
                                <line x1={padL} y1={liveY} x2={W - padR} y2={liveY} stroke="#F5A623" strokeWidth="1.1" strokeDasharray="4 3" />
                                <rect x={W - padR + 2} y={liveY - 9} width={padR - 4} height={18} rx="4" fill="#F5A623" />
                                <text x={W - padR + (padR - 2) / 2} y={liveY + 3.5} textAnchor="middle" fill="#07090F" fontSize="10" fontWeight="bold" fontFamily="monospace">
                                  {p.toFixed(2)}
                                </text>
                              </g>
                            );
                          })()}
                        </svg>
                          <svg
                          viewBox={`0 0 ${W} ${H}`}
                          preserveAspectRatio="none" className="sm:hidden w-full h-[196px] block select-none cursor-crosshair"
                          onMouseLeave={() => setHoverIdx(null)}
                        >
                          <defs>
                            <linearGradient id="ufxGoldAreaMobile" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#F5A623" stopOpacity="0.14" />
                              <stop offset="100%" stopColor="#F5A623" stopOpacity="0.0" />
                            </linearGradient>
                          </defs>

                          {[0, 0.25, 0.5, 0.75, 1].map((g, i) => {
                            const y = padT + g * plotH;
                            const val = maxP - spanP * g;
                            return (
                              <g key={i}>
                                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
                                <text x={W - padR + 8} y={y + 3.5} fill="#64748B" fontSize="10" fontFamily="monospace">
                                  {val.toFixed(2)}
                                </text>
                              </g>
                            );
                          })}

                          <line x1={W - padR} y1={0} x2={W - padR} y2={H - 22} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
                          <line x1={0} y1={H - 22} x2={W} y2={H - 22} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />

                          {areaPoints && <polygon points={areaPoints} fill="url(#ufxGoldArea)" />}
                          {emaPoints.length > 1 && (
                            <polyline
                              fill="none"
                              stroke="#F5A623"
                              strokeOpacity="0.45"
                              strokeWidth="1.4"
                              points={emaPoints.join(" ")}
                            />
                          )}

                          {pendingOrders.map((ord) => {
                            if (ord.targetPrice < minP || ord.targetPrice > maxP) return null;
                            const oy = priceToY(ord.targetPrice);
                            const col = ord.side === "BUY" ? "#10B981" : "#F43F5E";
                            return (
                              <g key={ord.id}>
                                <line x1={padL} y1={oy} x2={W - padR} y2={oy} stroke={col} strokeWidth="1" strokeDasharray="3 3" />
                                <rect x={padL + 6} y={oy - 8} width={118} height={16} rx="3" fill={col} />
                                <text x={padL + 12} y={oy + 3} fill="#07090F" fontSize="9" fontWeight="bold" fontFamily="monospace">
                                  {ord.side} LMT {ord.targetPrice.toFixed(2)}
                                </text>
                              </g>
                            );
                          })}

                          {displayList.map((c, idx) => {
                            const bull = c.c >= c.o;
                            const color = bull ? "#10B981" : "#F43F5E";
                            const cx = padL + idx * slotW + slotW / 2;
                            const candleW = Math.max(4, Math.min(11, slotW * 0.62));
                            const yHigh = priceToY(c.h);
                            const yLow = priceToY(c.l);
                            const yTop = priceToY(Math.max(c.o, c.c));
                            const rawH = priceToY(Math.min(c.o, c.c)) - yTop;
                            const bodyH = Math.max(2.6, rawH);
                            const volH = Math.min(30, Math.max(3, (c.v / 60) * 30));

                            return (
                              <g key={`svg-c-${idx}`}>
                                {hoverIdx === idx && (
                                  <>
                                    <line x1={cx} y1={padT} x2={cx} y2={H - 22} stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" strokeWidth="1" />
                                    <line x1={padL} y1={priceToY(c.c)} x2={W - padR} y2={priceToY(c.c)} stroke="rgba(255,255,255,0.18)" strokeDasharray="3 3" strokeWidth="1" />
                                  </>
                                )}
                                <line x1={cx} y1={yHigh} x2={cx} y2={yLow} stroke={color} strokeWidth="1.35" />
                                <rect x={cx - candleW / 2} y={yTop} width={candleW} height={bodyH} rx="1.2" fill={color} />
                                <rect x={cx - candleW / 2} y={H - 23 - volH} width={candleW} height={volH} fill={color} opacity="0.28" />
                                {idx % 6 === 0 && (
                                  <text x={cx} y={H - 8} textAnchor="middle" fill="#64748B" fontSize="9.5" fontFamily="monospace">
                                    {c.t}
                                  </text>
                                )}
                                <rect
                                  x={padL + idx * slotW}
                                  y={padT}
                                  width={slotW}
                                  height={H - padT - 22}
                                  fill="transparent"
                                  onMouseEnter={() => setHoverIdx(idx)}
                                />
                              </g>
                            );
                          })}

                          {(() => {
                            const liveY = Math.max(padT + 4, Math.min(padT + plotH - 4, priceToY(p)));
                            return (
                              <g>
                                <line x1={padL} y1={liveY} x2={W - padR} y2={liveY} stroke="#F5A623" strokeWidth="1.1" strokeDasharray="4 3" />
                                <rect x={W - padR + 2} y={liveY - 9} width={padR - 4} height={18} rx="4" fill="#F5A623" />
                                <text x={W - padR + (padR - 2) / 2} y={liveY + 3.5} textAnchor="middle" fill="#07090F" fontSize="10" fontWeight="bold" fontFamily="monospace">
                                  {p.toFixed(2)}
                                </text>
                              </g>
                            );
                          })()}
                        </svg>
                      </div>
                    </div>

                    {/* Bottom Positions / Pending Limit Orders / History Terminal */}
                    {/* Mobile MT5 Quick Execution Bar (Right Below Chart) */}
                      {/* Mobile Market / Limit Toggle & Limit Box Right Below Chart (Signals Only) */}
                      

                      {/* Mobile MT5 Quick Execution Bar (Right Below Chart) */}
                      <div className="sm:hidden rounded-xl bg-[#0B0F19] border border-white/[0.1] p-2 shadow-lg">
                        <div className="sm:hidden block space-y-2">
                            <div className="w-full rounded-xl bg-[#070A12] border border-white/[0.1] p-1 grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setOrderType("Market")}
                                className={orderType === "Market" ? "py-1.5 px-3 rounded-lg bg-[#161E31] text-[#F5A623] font-bold text-xs border border-[#F5A623]/35 transition-all cursor-pointer" : "py-1.5 px-3 rounded-lg text-slate-400 hover:text-white font-semibold text-xs transition-all cursor-pointer"}
                              >
                                Market
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOrderType("Limit");
                                  if (!limitPrice && Number.isFinite(Number(sellBtnPrice)) && Number(sellBtnPrice) > 0) {
                                    setLimitPrice(Number(sellBtnPrice).toFixed(2));
                                  }
                                }}
                                className={orderType === "Limit" ? "py-1.5 px-3 rounded-lg bg-[#161E31] text-[#F5A623] font-bold text-xs border border-[#F5A623]/35 transition-all cursor-pointer" : "py-1.5 px-3 rounded-lg text-slate-400 hover:text-white font-semibold text-xs transition-all cursor-pointer"}
                              >
                                Limit
                              </button>
                            </div>

                            {orderType === "Limit" && (
                              <div className="w-full rounded-xl bg-[#070A12] border border-[#F5A623]/25 px-3 py-2.5 space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#F5A623]/90">
                                    Limit Price
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLimitPrice("");
                                      setTpPrice("");
                                      setSlPrice("");
                                    }}
                                    className="text-[10px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                </div>

                                <div className="w-full rounded-lg bg-[#0B0F19] border border-white/[0.09] focus-within:border-[#F5A623]/60 px-3 py-2 transition-colors">
                                  <input
                                    id="desktop-limit-price"
                                    type="number"
                                    step="0.01"
                                    inputMode="decimal"
                                    placeholder="Limit Price"
                                    value={limitPrice}
                                    onChange={(e) => setLimitPrice(e.target.value)}
                                    className="w-full bg-transparent text-center text-xs font-mono font-bold text-white placeholder:text-slate-500/80 placeholder:font-sans placeholder:font-medium outline-none"
                                  />
                                </div>

                                <div className="w-full grid grid-cols-2 gap-2">
                                  <div className="w-full rounded-lg bg-[#0B0F19] border border-white/[0.08] focus-within:border-emerald-500/50 px-3 py-2 transition-colors flex items-center justify-center">
                                    <input
                                      id="desktop-tp-price"
                                      type="number"
                                      step="0.01"
                                      inputMode="decimal"
                                      placeholder="Take Profit"
                                      value={tpPrice}
                                      onChange={(e) => setTpPrice(e.target.value)}
                                      className="w-full bg-transparent text-center text-xs font-mono font-semibold text-emerald-300 placeholder:text-slate-500/75 placeholder:font-sans placeholder:font-normal placeholder:text-[11px] outline-none"
                                    />
                                  </div>

                                  <div className="w-full rounded-lg bg-[#0B0F19] border border-white/[0.08] focus-within:border-rose-500/50 px-3 py-2 transition-colors flex items-center justify-center">
                                    <input
                                      id="desktop-sl-price"
                                      type="number"
                                      step="0.01"
                                      inputMode="decimal"
                                      placeholder="Stop Loss"
                                      value={slPrice}
                                      onChange={(e) => setSlPrice(e.target.value)}
                                      className="w-full bg-transparent text-center text-xs font-mono font-semibold text-rose-300 placeholder:text-slate-500/75 placeholder:font-sans placeholder:font-normal placeholder:text-[11px] outline-none"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            
                          </div>

                          <div className="grid grid-cols-[1fr_104px_1fr] items-stretch gap-1.5">
                          <button
                                  type="button"
                                  onClick={() => handlePlaceOrder("SELL")}
                                  className={`py-2 px-2.5 rounded-lg text-white transition-all duration-200 cursor-pointer flex flex-col items-center justify-center leading-tight ${tickDir === "down" ? "bg-rose-500 ring-2 ring-rose-300/80 shadow-[0_0_24px_rgba(244,63,94,0.65)] animate-pulse scale-[1.02]" : "bg-rose-600/90 hover:bg-rose-500 active:scale-[0.99]"}`}
                                >
                                  <span className="text-[10px] font-black tracking-wider uppercase opacity-95 flex items-center gap-1">
                                    <span>{orderType === "Limit" ? "SELL LIMIT" : "SELL"}</span>
                                    {tickDir === "down" && <span className="text-[9px]">▼</span>}
                                  </span>
                                  <span className="text-xs font-mono font-extrabold mt-0.5">${sellBtnPrice.toFixed(2)}</span>
                                </button>

                          <div className="flex flex-col items-center justify-center rounded-lg bg-[#070B13] border border-white/[0.1] px-2 py-1">
                            <label htmlFor="mobile-mt5-lot-input" className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold leading-none">
                              Lot Size
                            </label>
                            <input
                              id="mobile-mt5-lot-input"
                              type="number"
                              step="0.01"
                              min="0.01"
                              inputMode="decimal"
                              value={forexLot}
                              onChange={(e) => setForexLot(e.target.value)}
                              onBlur={() => {
                                const n = Number(forexLot);
                                setForexLot((Number.isFinite(n) && n >= 0.01 ? n : 0.01).toFixed(2));
                              }}
                              aria-label="Lot size"
                              className="w-full mt-1 bg-transparent text-center text-xs font-mono font-extrabold text-white outline-none leading-tight"
                            />
                          </div>

                          <button
                                  type="button"
                                  onClick={() => handlePlaceOrder("BUY")}
                                  className={`py-2 px-2.5 rounded-lg text-white transition-all duration-200 cursor-pointer flex flex-col items-center justify-center leading-tight ${tickDir === "up" ? "bg-emerald-500 ring-2 ring-emerald-300/80 shadow-[0_0_24px_rgba(16,185,129,0.65)] animate-pulse scale-[1.02]" : "bg-emerald-600/90 hover:bg-emerald-500 active:scale-[0.99]"}`}
                                >
                                  <span className="text-[10px] font-black tracking-wider uppercase opacity-95 flex items-center gap-1">
                                    <span>{orderType === "Limit" ? "BUY LIMIT" : "BUY"}</span>
                                    {tickDir === "up" && <span className="text-[9px]">▲</span>}
                                  </span>
                                  <span className="text-xs font-mono font-extrabold mt-0.5">${buyBtnPrice.toFixed(2)}</span>
                                </button>
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#0B0F19] border border-white/[0.08] p-3.5 flex-1 flex flex-col">
                      {/* Mobile Clean Segmented Tabs + Pair Pill */}
                        <div className="sm:hidden pb-2.5 mb-2.5 border-b border-white/[0.08] space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-400">Trade Activity</span>
                            <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[10px] font-mono font-semibold text-slate-300">
                              XAU/USD
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#070B13] p-1 border border-white/[0.06] text-[11px] font-bold">
                            <button
                              type="button"
                              onClick={() => setSignalBottomTab("open")}
                              className={signalBottomTab === "open" ? "py-1.5 px-2 rounded-lg bg-[#F5A623] text-[#07090F] font-extrabold truncate cursor-pointer" : "py-1.5 px-2 rounded-lg text-slate-400 hover:text-white truncate cursor-pointer"}
                            >
                              Positions ({openPositions.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setSignalBottomTab("orders" as any)}
                              className={(signalBottomTab as string) === "orders" ? "py-1.5 px-2 rounded-lg bg-[#F5A623] text-[#07090F] font-extrabold truncate cursor-pointer" : "py-1.5 px-2 rounded-lg text-slate-400 hover:text-white truncate cursor-pointer"}
                            >
                              Orders ({pendingOrders.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setSignalBottomTab("history")}
                              className={signalBottomTab === "history" ? "py-1.5 px-2 rounded-lg bg-[#F5A623] text-[#07090F] font-extrabold truncate cursor-pointer" : "py-1.5 px-2 rounded-lg text-slate-400 hover:text-white truncate cursor-pointer"}
                            >
                              History ({dedupeTradeHistoryList(tradeHistory).length})
                            </button>
                          </div>
                        </div>

                        {/* Desktop Tab Bar */}
                        <div className="hidden sm:flex items-center justify-between border-b border-white/[0.08] pb-2 mb-2.5 text-xs font-bold">
                          <div className="flex items-center gap-4">
                            <button
                              type="button"
                              onClick={() => setSignalBottomTab("open")}
                              className={signalBottomTab === "open" ? "text-[#F5A623] border-b-2 border-[#F5A623] pb-2 -mb-2.5 cursor-pointer" : "text-slate-400 hover:text-white cursor-pointer"}
                            >
                              Positions ({openPositions.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setSignalBottomTab("orders" as any)}
                              className={(signalBottomTab as string) === "orders" ? "text-[#F5A623] border-b-2 border-[#F5A623] pb-2 -mb-2.5 cursor-pointer" : "text-slate-400 hover:text-white cursor-pointer"}
                            >
                              Open Orders ({pendingOrders.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setSignalBottomTab("history")}
                              className={signalBottomTab === "history" ? "text-[#F5A623] border-b-2 border-[#F5A623] pb-2 -mb-2.5 cursor-pointer" : "text-slate-400 hover:text-white cursor-pointer"}
                            >
                              History ({dedupeTradeHistoryList(tradeHistory).length})
                            </button>
                          </div>
                          <span className="text-[11px] font-mono text-slate-400">Pair: XAU/USD</span>
                        </div>

                        {signalBottomTab === "open" ? (
                          openPositions.length === 0 ? (
                            <div className="py-7 px-3 text-center text-xs text-slate-400">
                              No active positions. Place a <strong className="text-emerald-400">Buy / Long</strong> or <strong className="text-rose-400">Sell / Short</strong> order below.
                            </div>
                        ) : (
                          <div className="sm:max-h-[360px] sm:overflow-y-auto pr-0.5">
                          {/* Mobile Professional Position Cards */}
                          <div className="sm:hidden space-y-2.5">
                            {openPositions.map((pos) => {
                              const lotVal = Math.max(0.01, Number((pos as any).lotSize ?? pos.sizeOz ?? forexLot ?? 0.01));
                              const liveChartPrice = Number(goldData.price || 0);
                              const fallbackMark = pos.side === "BUY" ? bestBid : bestAsk;
                              const markP = liveChartPrice > 0
                                ? Number((pos.side === "BUY" ? liveChartPrice - 0.25 : liveChartPrice + 0.25).toFixed(2))
                                : fallbackMark;
                              const diff = pos.side === "BUY" ? markP - pos.entryPrice : pos.entryPrice - markP;
                              const pnl = Number((diff * (lotVal / 0.01)).toFixed(2));
                              const isEditing = editingTpSlId === pos.id;
                              const tpVal = tpSlDrafts[pos.id]?.tp ?? ((pos as any).tp ?? "");
                              const slVal = tpSlDrafts[pos.id]?.sl ?? ((pos as any).sl ?? "");

                              return (
                                <div
                                  key={pos.id}
                                  className="rounded-xl bg-[#101726]/95 border border-white/[0.08] p-3 space-y-2.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className={`px-2 py-0.5 rounded font-sans font-bold text-[10px] tracking-wide shrink-0 ${pos.side === "BUY" ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" : "bg-rose-500/15 text-rose-400 border border-rose-500/30"}`}>
                                        {pos.side}
                                      </span>
                                      <span className="text-xs font-bold text-white font-sans truncate">XAU/USD</span>
                                      <span className="text-[11px] font-mono text-slate-400 shrink-0">· {lotVal.toFixed(2)} lot</span>
                                    </div>
                                    <div className={`text-sm font-mono font-extrabold shrink-0 ${pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                      {pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-black/30 border border-white/[0.05] px-2.5 py-2 text-[11px]">
                                    <div>
                                      <div className="text-[10px] text-slate-400 font-sans">Entry Price</div>
                                      <div className="font-mono font-semibold text-slate-200 mt-0.5">${pos.entryPrice.toFixed(2)}</div>
                                    </div>
                                    <div className="text-right">
                                      <div className="text-[10px] text-slate-400 font-sans">Mark Price</div>
                                      <div className="font-mono font-semibold text-white mt-0.5">${markP.toFixed(2)}</div>
                                    </div>
                                  </div>

                                  {(Number((pos as any).tp) > 0 || Number((pos as any).sl) > 0) && (
                                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                                      {Number((pos as any).tp) > 0 && (
                                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-semibold">
                                          TP ${Number((pos as any).tp).toFixed(2)}
                                        </span>
                                      )}
                                      {Number((pos as any).sl) > 0 && (
                                        <span className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-400/30 text-rose-300 font-semibold">
                                          SL ${Number((pos as any).sl).toFixed(2)}
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  <div className="grid grid-cols-2 gap-2 pt-0.5 font-sans">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingTpSlId((prev) => {
                                          const next = prev === pos.id ? null : pos.id;
                                          if (next === pos.id) {
                                            setTpSlDrafts((d) => ({
                                              ...d,
                                              [pos.id]: {
                                                tp: (pos as any).tp !== undefined && (pos as any).tp !== null ? String((pos as any).tp) : "",
                                                sl: (pos as any).sl !== undefined && (pos as any).sl !== null ? String((pos as any).sl) : "",
                                              },
                                            }));
                                          }
                                          return next;
                                        });
                                      }}
                                      className="w-full py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-300 font-bold text-xs transition-colors cursor-pointer"
                                    >
                                      TP / SL
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleClosePosition(pos.id)}
                                      className="w-full py-1.5 rounded-lg bg-white/10 hover:bg-[#F5A623] text-white hover:text-[#07090F] font-bold text-xs transition-colors cursor-pointer"
                                    >
                                      Close Trade
                                    </button>
                                  </div>

                                  {isEditing && (
                                    <div className="pt-2 border-t border-white/[0.07] space-y-2 font-sans">
                                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                                        <label className="flex flex-col gap-1 text-emerald-300">
                                          <span>Take profit</span>
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            value={tpVal}
                                            onChange={(e) => updatePositionTpSl(pos.id, "tp", e.target.value)}
                                            placeholder="3562.26"
                                            className="w-full px-2 py-1.5 rounded bg-[#060911] border border-emerald-500/35 text-xs font-mono text-emerald-200 outline-none"
                                          />
                                        </label>
                                        <label className="flex flex-col gap-1 text-rose-300">
                                          <span>Stop loss</span>
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            value={slVal}
                                            onChange={(e) => updatePositionTpSl(pos.id, "sl", e.target.value)}
                                            placeholder="3555.00"
                                            className="w-full px-2 py-1.5 rounded bg-[#060911] border border-rose-500/35 text-xs font-mono text-rose-200 outline-none"
                                          />
                                        </label>
                                      </div>
                                      <div className="grid grid-cols-2 gap-2">
                                        <button
                                          type="button"
                                          onClick={() => applyPositionTpSl(pos.id)}
                                          className="w-full py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-semibold text-xs cursor-pointer"
                                        >
                                          Modify
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setEditingTpSlId(null)}
                                          className="w-full py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 font-semibold text-xs cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Desktop Clean Table */}
                          <div className="hidden sm:block overflow-x-auto">
                            <table className="w-full text-left text-[11px] font-mono">
                              <thead>
                                <tr className="text-slate-400 border-b border-white/[0.06] font-sans">
                                  <th className="py-1.5 pr-2">Side</th>
                                  <th className="py-1.5 px-2">Size</th>
                                  <th className="py-1.5 px-2">Entry</th>
                                  <th className="py-1.5 px-2">Mark</th>
                                  <th className="py-1.5 px-2">Unrealized PnL</th>
                                  <th className="py-1.5 pl-2 text-right">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/[0.05]">
                                {openPositions.map((pos) => {
                                  const lotVal = Math.max(0.01, Number((pos as any).lotSize ?? pos.sizeOz ?? forexLot ?? 0.01));
                                  const liveChartPrice = Number(goldData.price || 0);
                                  const fallbackMark = pos.side === "BUY" ? bestBid : bestAsk;
                                  const markP = liveChartPrice > 0
                                    ? Number((pos.side === "BUY" ? liveChartPrice - 0.25 : liveChartPrice + 0.25).toFixed(2))
                                    : fallbackMark;
                                  const diff = pos.side === "BUY" ? markP - pos.entryPrice : pos.entryPrice - markP;
                                  const pnl = Number((diff * (lotVal / 0.01)).toFixed(2));
                                  return (
                                    <React.Fragment key={pos.id}>
                                      <tr>
                                        <td className="py-2 pr-2">
                                          <span className={`px-1.5 py-0.5 rounded font-sans font-bold text-[10px] ${pos.side === "BUY" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>
                                            {pos.side}
                                          </span>
                                        </td>
                                        <td className="py-2 px-2 text-white">{lotVal.toFixed(2)}</td>
                                        <td className="py-2 px-2 text-slate-300">${pos.entryPrice.toFixed(2)}</td>
                                        <td className="py-2 px-2 text-white">${markP.toFixed(2)}</td>
                                        <td className={`py-2 px-2 font-bold ${pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                          {pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}
                                        </td>
                                        <td className="py-2 pl-2 text-right whitespace-nowrap">
                                          {(Number((pos as any).tp) > 0 || Number((pos as any).sl) > 0) && (
                                            <span className="mr-2 inline-flex items-center gap-1.5 font-mono text-[10px] align-middle">
                                              {Number((pos as any).tp) > 0 && (
                                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-semibold">
                                                  TP {Number((pos as any).tp).toFixed(2)}
                                                </span>
                                              )}
                                              {Number((pos as any).sl) > 0 && (
                                                <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/30 text-rose-300 font-semibold">
                                                  SL {Number((pos as any).sl).toFixed(2)}
                                                </span>
                                              )}
                                            </span>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingTpSlId((prev) => {
                                                const next = prev === pos.id ? null : pos.id;
                                                if (next === pos.id) {
                                                  setTpSlDrafts((d) => ({
                                                    ...d,
                                                    [pos.id]: {
                                                      tp: (pos as any).tp !== undefined && (pos as any).tp !== null ? String((pos as any).tp) : "",
                                                      sl: (pos as any).sl !== undefined && (pos as any).sl !== null ? String((pos as any).sl) : "",
                                                    },
                                                  }));
                                                }
                                                return next;
                                              });
                                            }}
                                            className="mr-1.5 px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-300 font-sans font-bold text-[10px] transition-colors cursor-pointer"
                                          >
                                            TP/SL
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleClosePosition(pos.id)}
                                            className="px-2.5 py-1 rounded bg-white/10 hover:bg-[#F5A623] text-white hover:text-[#07090F] font-sans font-bold text-[10px] transition-colors cursor-pointer"
                                          >
                                            Close
                                          </button>
                                        </td>
                                      </tr>
                                      {editingTpSlId === pos.id && (
                                        <tr key={`${pos.id}-tpsl-row`} className="bg-[#090E1A]/95">
                                          <td colSpan={6} className="px-3 py-2 font-sans">
                                            <div className="flex flex-wrap items-center justify-end gap-3 text-[11px]">
                                              <label className="flex items-center gap-1.5 text-emerald-300">
                                                <span>Take profit</span>
                                                <input type="text" inputMode="decimal" value={tpSlDrafts[pos.id]?.tp ?? ((pos as any).tp ?? "")} onChange={(e) => updatePositionTpSl(pos.id, "tp", e.target.value)} placeholder="3562.26" className="w-28 px-2 py-1 rounded bg-[#060911] border border-emerald-500/35 text-xs font-mono text-emerald-200 outline-none" />
                                              </label>
                                              <label className="flex items-center gap-1.5 text-rose-300">
                                                <span>Stop loss</span>
                                                <input type="text" inputMode="decimal" value={tpSlDrafts[pos.id]?.sl ?? ((pos as any).sl ?? "")} onChange={(e) => updatePositionTpSl(pos.id, "sl", e.target.value)} placeholder="3555.00" className="w-28 px-2 py-1 rounded bg-[#060911] border border-rose-500/35 text-xs font-mono text-rose-200 outline-none" />
                                              </label>
                                              <button
                                                type="button"
                                                onClick={() => applyPositionTpSl(pos.id)}
                                                className="px-3 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-semibold cursor-pointer"
                                              >
                                                Modify
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      )}
                                    </React.Fragment>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                        )
                      ) : (signalBottomTab as string) === "orders" ? (
                        pendingOrders.length === 0 ? (
                          <div className="py-7 text-center text-xs text-slate-400">
                            No pending limit orders. Switch to <strong className="text-[#F5A623]">Limit</strong> tab and set your trigger price.
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-[11px] font-mono">
                              <thead>
                                <tr className="text-slate-400 border-b border-white/[0.06] font-sans">
                                  <th className="py-1.5">Type</th>
                                  <th className="py-1.5">Trigger Price</th>
                                  <th className="py-1.5">Current</th>
                                  <th className="py-1.5">Size</th>
                                  <th className="py-1.5">Margin</th>
                                  <th className="py-1.5 text-right">Action</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/[0.05]">
                                {pendingOrders.map((ord) => (
                                  <tr key={ord.id}>
                                    <td className="py-2">
                                      <span className={`px-1.5 py-0.5 rounded font-sans font-bold text-[10px] ${ord.side === "BUY" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>
                                        {ord.side} LIMIT
                                      </span>
                                    </td>
                                    <td className="py-2 text-[#F5A623] font-bold">${ord.targetPrice.toFixed(2)}</td>
                                    <td className="py-2 text-slate-300">${p.toFixed(2)}</td>
                                    <td className="py-2 text-white">{ord.sizeOz.toFixed(3)} oz</td>
                                    <td className="py-2 text-slate-300">${ord.margin.toFixed(2)}</td>
                                    <td className="py-2 text-right">
                                      <button
                                        type="button"
                                        onClick={() => handleCancelOrder(ord.id)}
                                        className="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500 text-rose-300 hover:text-white font-sans font-bold text-[10px] transition-colors cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )
                      ) : dedupeTradeHistoryList(tradeHistory).length === 0 ? (
                        <div className="py-7 px-3 text-center text-xs text-slate-400">No closed orders yet.</div>
                      ) : (
                        <div>
                          <div className="sm:hidden space-y-2 max-h-[420px] overflow-y-auto pr-0.5">
                            {dedupeTradeHistoryList(tradeHistory).map((h) => {
                              const pnlNum = Number(h.pnl || 0);
                              const isProfit = pnlNum >= 0;
                              return (
                                <div
                                  key={h.id}
                                  className="rounded-xl bg-[#090E1A] border border-white/[0.08] p-3 space-y-2 font-mono"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span className={`px-2 py-0.5 rounded font-sans font-extrabold text-[10px] tracking-wide ${h.side === "BUY" ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30" : "bg-rose-500/15 text-rose-400 border border-rose-500/30"}`}>
                                        {h.side}
                                      </span>
                                      <span className="text-[11px] text-slate-400 font-sans truncate">
                                        {h.time}
                                      </span>
                                    </div>
                                    <span className={`text-sm font-extrabold shrink-0 ${isProfit ? "text-emerald-400" : "text-rose-400"}`}>
                                      {isProfit ? "+" : ""}${pnlNum.toFixed(2)}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-white/[0.06] text-[11px]">
                                    <div>
                                      <p className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">Entry</p>
                                      <p className="text-xs font-semibold text-slate-200 mt-0.5">${Number(h.entryPrice || 0).toFixed(2)}</p>
                                    </div>
                                    <div>
                                      <p className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">Close</p>
                                      <p className="text-xs font-semibold text-white mt-0.5">${Number((h as any).exitPrice ?? h.closePrice ?? 0).toFixed(2)}</p>
                                    </div>
                                    <div className="text-right">
                                      <p className="text-[9px] uppercase tracking-wider text-slate-400 font-sans">Balance</p>
                                      <p className="text-xs font-semibold text-amber-300 mt-0.5">${(() => { const pVal = (h as any).tradingPoolAfter; const aVal = (h as any).availableBalanceAfter; const hasSnap = pVal !== undefined && pVal !== null && aVal !== undefined && aVal !== null; const snapSum = Number(pVal || 0) + Number(aVal || 0); return (hasSnap && snapSum > 0 ? snapSum : totalAssets).toFixed(2); })()}</p>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <div className="hidden sm:block max-h-[420px] overflow-y-auto overflow-x-auto pr-1" style={{ maxHeight: "420px", overflowY: "auto" }}>
                            <table className="w-full text-left text-[11px] font-mono">
                              <thead className="sticky top-0 z-10 bg-[#0D121E]">
                                <tr className="text-slate-400 border-b border-white/[0.06] font-sans">
                                  <th className="py-1.5">Side</th>
                                  <th className="py-1.5">Entry</th>
                                  <th className="py-1.5">Close</th>
                                  <th className="py-1.5">Realized PnL</th>
                                  <th className="py-1.5">Balance</th>
                                  <th className="py-1.5 text-right">Time</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/[0.05]">
                              {dedupeTradeHistoryList(tradeHistory).map((h) => (
                                <tr key={h.id}>
                                  <td className="py-2">
                                    <span className={`px-1.5 py-0.5 rounded font-sans font-bold text-[10px] ${h.side === "BUY" ? "bg-emerald-500/15 text-emerald-400" : "bg-rose-500/15 text-rose-400"}`}>
                                      {h.side}
                                    </span>
                                  </td>
                                  <td className="py-2 text-slate-300">${h.entryPrice.toFixed(2)}</td>
                                  <td className="py-2 text-white">${h.exitPrice.toFixed(2)}</td>
                                  <td className={`py-2 font-bold ${h.pnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                                    {h.pnl >= 0 ? "+" : ""}${h.pnl.toFixed(2)}
                                  </td>
                                  <td className="py-2 font-semibold text-[#F5A623]">
                        ${(() => { const pVal = (h as any).tradingPoolAfter; const aVal = (h as any).availableBalanceAfter; const hasSnap = pVal !== undefined && pVal !== null && aVal !== undefined && aVal !== null; const snapSum = Number(pVal || 0) + Number(aVal || 0); return (hasSnap && snapSum > 0 ? snapSum : totalAssets).toFixed(2); })()}
                      </td>
                      <td className="py-2 text-right text-slate-400 whitespace-nowrap">
  {(() => {
    const raw = String(h.closedAt || "").trim();
    if (!raw) return "—";
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      const datePart = parsed.toLocaleDateString([], {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
      const timePart = parsed.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      return `${datePart}, ${timePart}`;
    }
    return raw;
  })()}
</td>
                                </tr>
                              ))}
                            </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Institutional BUY / SELL Execution Terminal */}
                  <div className="xl:col-span-3 rounded-2xl bg-[#0B0F19] border border-white/[0.08] p-4 flex flex-col justify-between space-y-3.5">
                    <div className="space-y-3">
                      {(() => {
                      const planName = String((user as any)?.plan || (user as any)?.account_plan || (user as any)?.tier || "standard").trim().toLowerCase();
                      const isStandardOrPrime = !planName || planName === "standard" || planName === "prime" || planName.includes("standard") || planName.includes("prime");
                      const sigBalance = Number(user?.trading_pool ?? 0);
                      const hideTradingTicket = false;

                      if (hideTradingTicket) {
                        return (
                          <div className="space-y-2.5">
                            <button
                              type="button"
                              onClick={() => setActiveTab("referrals")}
                              className="w-full text-left rounded-xl bg-[#0D1322] hover:bg-[#131C31] border border-white/[0.08] hover:border-[#F5A623]/40 p-3 space-y-1 transition cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs">👥</span>
                                  <p className="text-xs font-bold text-white">Unlock the referral signal</p>
                                </div>
                                <span className="text-[11px] font-bold text-[#F5A623]">Open &gt;</span>
                              </div>
                              <p className="text-[11px] leading-relaxed text-slate-400">
                                When someone you refer funds their Signals pool, you get an extra signal a day at 18:00 UTC for 3 days.
                              </p>
                            </button>

                            <div className="rounded-xl bg-[#0B0F19] border border-dashed border-white/[0.12] px-4 py-4 text-center space-y-1.5">
                              <div className="text-xs font-mono text-slate-400">((o))</div>
                              <p className="text-xs font-bold text-white">No signals available at this time</p>
                              <p className="text-[11px] text-slate-400 leading-snug">
                                Live signals appear here when published — check back shortly.
                              </p>
                            </div>

                            <div className="pt-2 border-t border-white/[0.07] space-y-2">
                              <div className="grid grid-cols-3 gap-1.5 text-center">
                                <div className="rounded-lg bg-[#070A12] border border-white/[0.06] p-2">
                                  <p className="text-[9px] text-slate-400">POOL</p>
                                  <p className="text-[11px] font-mono font-extrabold text-[#F5A623] mt-0.5">${(() => { const bv = computeWalletViewBalances(); return (bv.walletTradingPool + bv.walletAvailableBalance).toFixed(2); })()}</p>
                                </div>
                                <div className="rounded-lg bg-[#070A12] border border-white/[0.06] p-2">
                                  <p className="text-[9px] text-slate-400">FUNDED</p>
                                  <p className="text-[11px] font-mono font-extrabold text-white mt-0.5">${Number(activeCompoundingBalance || 0).toFixed(2)}</p>
                                </div>
                                <div className="rounded-lg bg-[#070A12] border border-white/[0.06] p-2">
                                  <p className="text-[9px] text-slate-400">PROFIT</p>
                                  <p className="text-[11px] font-mono font-extrabold text-emerald-400 mt-0.5">${Number((user as any)?.withdrawable_balance ?? effectiveProfitEarnings ?? 0).toFixed(2)}</p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveTab("wallet")}
                                className="ufx-gold-btn w-full py-2.5 rounded-xl text-xs cursor-pointer"
                              >
                                ↓ Fund Signals Trading Pool
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <>

                        </>
                      );
                    })()}                    </div>

{(() => {
                      const planName = String((user as any)?.plan || (user as any)?.account_plan || (user as any)?.tier || "standard").trim().toLowerCase();
                      const isStandardOrPrime = !planName || planName === "standard" || planName === "prime" || planName.includes("standard") || planName.includes("prime");
                      const sigBalance = Number(user?.trading_pool ?? 0);
                      
                      return (
                    <div className="pt-3 border-t border-white/[0.07] space-y-2.5">
{activeTab === "signals" && (
  <div className="rounded-xl bg-[#0B101B] border border-[#F5A623]/40 shadow-[0_0_16px_rgba(245,166,35,0.08)] p-2.5 space-y-2">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] font-bold uppercase tracking-wider text-[#F5A623]"><span className="inline-flex items-center gap-2">
  <span className="relative w-6 h-6 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/40 flex items-center justify-center text-[#F5A623] shrink-0 overflow-visible shadow-[0_0_12px_rgba(245,166,35,0.22)]">
    <span className="absolute inset-0 rounded-full border border-[#F5A623]/45  opacity-60 pointer-events-none" />
    <svg className="w-3.5 h-3.5 relative z-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" className="animate-pulse" />
      <path d="M8.5 8.5a5 5 0 0 0 0 7" className="animate-pulse [animation-delay:120ms]" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" className="animate-pulse [animation-delay:120ms]" />
      <path d="M5.7 5.7a9 9 0 0 0 0 12.6" className="animate-pulse [animation-delay:240ms]" />
      <path d="M18.3 5.7a9 9 0 0 1 0 12.6" className="animate-pulse [animation-delay:240ms]" />
    </svg>
  </span>
  <span>LIVE SIGNAL</span>
</span></span>
      <span className="px-2 py-0.5 rounded bg-[#121827] border border-white/10 text-[9px] font-mono text-slate-300">
        {Number(user?.trading_pool ?? 0) >= 1000 ? "PRIME" : Number(user?.trading_pool ?? 0) >= 50 ? "STANDARD" : "NO PLAN"}
      </span>
    </div>
    {Number(user?.trading_pool ?? 0) >= 50 && liveSignalBroadcast.active && Number(liveSignalBroadcast.price) > 0 ? (
      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
        <span className={`px-2 py-0.5 rounded font-extrabold uppercase text-[10px] ${liveSignalBroadcast.side === "SELL" ? "bg-rose-500/20 text-rose-300 border border-rose-500/40" : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"}`}>
          {liveSignalBroadcast.side}
        </span>
        <span className="px-2 py-0.5 rounded bg-[#121827] border border-white/10 text-white font-bold">
          {Number(liveSignalBroadcast.price).toFixed(2)}
        </span>
        <span className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#121827] border border-[#F5A623]/30">
          <span className="text-emerald-400 font-bold">TP {Number(liveSignalBroadcast.tp) > 0 ? Number(liveSignalBroadcast.tp).toFixed(2) : "-"}</span>
          <span className="text-white/20">|</span>
          <span className="text-rose-400 font-bold">SL {Number(liveSignalBroadcast.sl) > 0 ? Number(liveSignalBroadcast.sl).toFixed(2) : "-"}</span>
        </span>
      </div>
    ) : (
      <p className="text-[11px] text-slate-400">Waiting for live signal broadcast...</p>
    )}
      </div>
)}
                      
                          

                        
                          <div className="hidden sm:block space-y-2.5">
                            <div className="w-full rounded-xl bg-[#070A12] border border-white/[0.1] p-1 grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={() => setOrderType("Market")}
                                className={orderType === "Market" ? "py-1.5 px-3 rounded-lg bg-[#161E31] text-[#F5A623] font-bold text-xs border border-[#F5A623]/35 transition-all cursor-pointer" : "py-1.5 px-3 rounded-lg text-slate-400 hover:text-white font-semibold text-xs transition-all cursor-pointer"}
                              >
                                Market
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setOrderType("Limit");
                                  if (!limitPrice && Number.isFinite(Number(sellBtnPrice)) && Number(sellBtnPrice) > 0) {
                                    setLimitPrice(Number(sellBtnPrice).toFixed(2));
                                  }
                                }}
                                className={orderType === "Limit" ? "py-1.5 px-3 rounded-lg bg-[#161E31] text-[#F5A623] font-bold text-xs border border-[#F5A623]/35 transition-all cursor-pointer" : "py-1.5 px-3 rounded-lg text-slate-400 hover:text-white font-semibold text-xs transition-all cursor-pointer"}
                              >
                                Limit
                              </button>
                            </div>

                            {orderType === "Limit" && (
                              <div className="w-full rounded-xl bg-[#070A12] border border-[#F5A623]/25 px-3 py-2.5 space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#F5A623]/90">
                                    Limit Price
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setLimitPrice("");
                                      setTpPrice("");
                                      setSlPrice("");
                                    }}
                                    className="text-[10px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
                                  >
                                    Clear
                                  </button>
                                </div>
                                <div className="w-full rounded-lg bg-[#0B0F19] border border-white/[0.09] focus-within:border-[#F5A623]/60 px-3 py-2 transition-colors">
                                  <input
                                    id="desktop-limit-price"
                                    type="number"
                                    step="0.01"
                                    inputMode="decimal"
                                    placeholder="Limit Price"
                                    value={limitPrice}
                                    onChange={(e) => setLimitPrice(e.target.value)}
                                    className="w-full bg-transparent text-center text-xs font-mono font-bold text-white placeholder:text-slate-500/80 placeholder:font-sans placeholder:font-medium outline-none"
                                  />
                                </div>
                                <div className="w-full grid grid-cols-2 gap-2">
                                  <div className="w-full rounded-lg bg-[#0B0F19] border border-white/[0.08] focus-within:border-emerald-500/50 px-3 py-2 transition-colors flex items-center justify-center">
                                    <input
                                      id="desktop-tp-price"
                                      type="number"
                                      step="0.01"
                                      inputMode="decimal"
                                      placeholder="Take Profit"
                                      value={tpPrice}
                                      onChange={(e) => setTpPrice(e.target.value)}
                                      className="w-full bg-transparent text-center text-xs font-mono font-semibold text-emerald-300 placeholder:text-slate-500/75 placeholder:font-sans placeholder:font-normal placeholder:text-[11px] outline-none"
                                    />
                                  </div>
                                  <div className="w-full rounded-lg bg-[#0B0F19] border border-white/[0.08] focus-within:border-rose-500/50 px-3 py-2 transition-colors flex items-center justify-center">
                                    <input
                                      id="desktop-sl-price"
                                      type="number"
                                      step="0.01"
                                      inputMode="decimal"
                                      placeholder="Stop Loss"
                                      value={slPrice}
                                      onChange={(e) => setSlPrice(e.target.value)}
                                      className="w-full bg-transparent text-center text-xs font-mono font-semibold text-rose-300 placeholder:text-slate-500/75 placeholder:font-sans placeholder:font-normal placeholder:text-[11px] outline-none"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="w-full grid grid-cols-[1fr_92px_1fr] items-stretch gap-1.5">
                              <button
                                type="button"
                                onClick={() => handlePlaceOrder("SELL")}
                                className={`py-2 px-2 rounded-lg text-white transition-all duration-200 cursor-pointer flex flex-col items-center justify-center leading-tight ${tickDir === "down" ? "bg-rose-500 ring-2 ring-rose-300/80 shadow-[0_0_24px_rgba(244,63,94,0.65)] animate-pulse scale-[1.02]" : "bg-rose-600/90 hover:bg-rose-500 active:scale-[0.99]"}`}
                              >
                                <span className="text-[10px] font-black tracking-wider uppercase opacity-95 flex items-center gap-1">
                                  <span>{orderType === "Limit" ? "SELL LIMIT" : "SELL"}</span>
                                  {tickDir === "down" && <span className="text-[9px]">▼</span>}
                                </span>
                                <span className="text-xs font-mono font-extrabold mt-0.5">${sellBtnPrice.toFixed(2)}</span>
                              </button>

                              <div className="flex flex-col items-center justify-center rounded-lg bg-[#070A12] border border-white/[0.1] px-1.5 py-1">
                                <label htmlFor="desktop-mt5-lot-input" className="text-[9px] uppercase tracking-wider text-slate-400 font-semibold leading-none">
                                  Lot Size
                                </label>
                                <input
                                  id="desktop-mt5-lot-input"
                                  type="number"
                                  step="0.01"
                                  min="0.01"
                                  inputMode="decimal"
                                  value={forexLot}
                                  onChange={(e) => setForexLot(e.target.value)}
                                  onBlur={() => {
                                    const n = Number(forexLot);
                                    setForexLot((Number.isFinite(n) && n >= 0.01 ? n : 0.01).toFixed(2));
                                  }}
                                  aria-label="Lot size"
                                  className="w-full mt-1 bg-transparent text-center text-xs font-mono font-extrabold text-white outline-none leading-tight"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => handlePlaceOrder("BUY")}
                                className={`py-2 px-2 rounded-lg text-white transition-all duration-200 cursor-pointer flex flex-col items-center justify-center leading-tight ${tickDir === "up" ? "bg-emerald-500 ring-2 ring-emerald-300/80 shadow-[0_0_24px_rgba(16,185,129,0.65)] animate-pulse scale-[1.02]" : "bg-emerald-600/90 hover:bg-emerald-500 active:scale-[0.99]"}`}
                              >
                                <span className="text-[10px] font-black tracking-wider uppercase opacity-95 flex items-center gap-1">
                                  <span>{orderType === "Limit" ? "BUY LIMIT" : "BUY"}</span>
                                  {tickDir === "up" && <span className="text-[9px]">▲</span>}
                                </span>
                                <span className="text-xs font-mono font-extrabold mt-0.5">${buyBtnPrice.toFixed(2)}</span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5 text-center">
                        <div className="rounded-lg bg-[#070A12] border border-white/[0.06] p-2">
                          <p className="text-[9px] text-slate-400">POOL</p>
                          <p className="text-[11px] font-mono font-extrabold text-[#F5A623] mt-0.5">${(() => { const bv = computeWalletViewBalances(); return (bv.walletTradingPool + bv.walletAvailableBalance).toFixed(2); })()}</p>
                        </div>
                        <div className="rounded-lg bg-[#070A12] border border-white/[0.06] p-2">
                          <p className="text-[9px] text-slate-400">FUNDED</p>
                          <p className="text-[11px] font-mono font-extrabold text-white mt-0.5">${Number(activeCompoundingBalance || 0).toFixed(2)}</p>
                        </div>
                        <div className="rounded-lg bg-[#070A12] border border-white/[0.06] p-2">
                          <p className="text-[9px] text-slate-400">PROFIT</p>
                          <p className="text-[11px] font-mono font-extrabold text-emerald-400 mt-0.5">${user.profit_earnings.toFixed(0)}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("wallet")}
                        className="ufx-gold-btn w-full py-2.5 rounded-xl text-xs cursor-pointer"
                      >
                        ↓ Fund Signals Trading Pool
                      </button>
                    </div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === "builder" && (
            <div className="space-y-6">
              {(() => {
                const safeReferrals = Array.isArray(referrals) ? referrals : [];
                const isQualifiedBuilder = (r: any) => {
                  const directFunded = Number(r?.funded_amount ?? r?.pool_funded ?? r?.deposit_amount ?? r?.total_funded ?? 0);
                  const statusStr = String(r?.builder_status ?? r?.rank_name ?? r?.rank ?? "").toLowerCase();
                  return directFunded >= 500 || Boolean(r?.is_builder) || Boolean(r?.qualified_builder) || statusStr.includes("builder") || statusStr.includes("director") || statusStr.includes("ambassador") || statusStr.includes("legend") || statusStr.includes("icon");
                };

                const qualifiedDirectBuilders = safeReferrals.filter(isQualifiedBuilder).length;
                const rankDefinitions = [
                  { rank: 1, name: "Builder", bonus: "+1 signal/day", extraSignals: 1, req: "5 direct referrals who each funded at least $500 in one go", target: 5, salary: 50 },
                  { rank: 2, name: "Pro Builder", bonus: "+1 signal/day", extraSignals: 1, req: "3 direct referrals who are Builders", target: 3, salary: 100 },
                  { rank: 3, name: "Elite Builder", bonus: "+1 signal/day", extraSignals: 1, req: "5 direct referrals who are Builders", target: 5, salary: 150 },
                  { rank: 4, name: "Master Builder", bonus: "", extraSignals: 0, req: "7 direct referrals who are Builders", target: 7, salary: 200 },
                  { rank: 5, name: "Director", bonus: "", extraSignals: 0, req: "5 direct referrals who are Pro Builders", target: 5, salary: 300 },
                  { rank: 6, name: "Ambassador", bonus: "", extraSignals: 0, req: "5 direct referrals who are Elite Builders", target: 5, salary: 500 },
                  { rank: 7, name: "Legend", bonus: "", extraSignals: 0, req: "5 direct referrals who are Master Builders", target: 5, salary: 750 },
                  { rank: 8, name: "Icon", bonus: "", extraSignals: 0, req: "5 direct referrals who are Directors", target: 5, salary: 1000 },
                ];

                const dbRankNum = Number((user as any)?.builder_rank ?? 0);
                let currentRankObj = dbRankNum > 0 ? rankDefinitions.find((x) => x.rank === dbRankNum) || null : null;
                if (!currentRankObj) {
                  for (const item of rankDefinitions) {
                    const metric = item.rank === 1 ? qualifiedDirectBuilders : 0;
                    if (metric >= item.target) currentRankObj = item;
                    else break;
                  }
                }

                const nextRankObj = currentRankObj
                  ? rankDefinitions.find((x) => x.rank === currentRankObj!.rank + 1) || null
                  : rankDefinitions[0];

                const currentMetric = nextRankObj ? (nextRankObj.rank === 1 ? qualifiedDirectBuilders : 0) : qualifiedDirectBuilders;
                const nextTarget = nextRankObj ? nextRankObj.target : 1;
                const nextPct = Math.max(0, Math.min(100, Math.round((currentMetric / Math.max(1, nextTarget)) * 100)));

                const unlockedSignalsCount = Math.min(
                  5,
                  2 +
                    (currentRankObj
                      ? rankDefinitions
                          .filter((x) => x.rank <= currentRankObj!.rank)
                          .reduce((acc, x) => acc + x.extraSignals, 0)
                      : 0)
                );

                const computedWeeklySalary =
                  Number((user as any)?.builder_salary ?? 0) > 0
                    ? Number((user as any)?.builder_salary ?? 0)
                    : currentRankObj
                    ? currentRankObj.salary
                    : 0;

                const isSundayNow = new Date().toLocaleDateString("en-US", { timeZone: "Asia/Karachi", weekday: "short" }) === "Sun";
                const alreadyClaimed = Boolean((user as any)?.last_builder_claim_week);

                const signalSlots = [
                  { time: "04:00 PM", slotIndex: 0 },
                  { time: "06:00 PM", slotIndex: 1 },
                  { time: "08:00 PM", slotIndex: 2 },
                  { time: "10:00 PM", slotIndex: 3 },
                  { time: "12:00 AM", slotIndex: 4 },
                ];

                const triggerSundayClaim = async () => {
                  const uid = Number((user as any)?.id || (user as any)?.user_id || 0);
                  if (!uid) return;
                  const res = await fetch("/api/builder", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ userId: uid, action: "claim_sunday_salary" }),
                  });
                  const json = await res.json();
                  copyText(json?.message || json?.error || "Builder status updated", "Builder Claim");
                };

                const handleShareLink = async () => {
                  if (!referralUrl) return;
                  try {
                    if (typeof navigator !== "undefined" && typeof (navigator as any).share === "function") {
                      await (navigator as any).share({
                        title: "UltimaxFX Builder Incentive",
                        text: "Join UltimaxFX using my referral link:",
                        url: referralUrl,
                      });
                      return;
                    }
                  } catch {}
                  copyText(referralUrl, "Referral link");
                };

                return (
                  <>
                    <div className="rounded-2xl bg-gradient-to-r from-[#2B200E] via-[#1B1712] to-[#111624] border border-[#F5A623]/35 p-6 md:p-8 flex flex-col lg:flex-row lg:items-center gap-6">
                      <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#F5A623] to-[#9A5B04] flex items-center justify-center text-4xl shadow-[0_0_30px_rgba(245,166,35,0.4)] shrink-0">
                        🏆
                      </div>

                      <div className="flex-1 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/35 text-[#F5A623] text-[10px] font-bold uppercase tracking-wider">
                            🏆 BUILDER INCENTIVE
                          </span>

                          {isSundayNow && computedWeeklySalary > 0 && !alreadyClaimed ? (
                            <button
                              type="button"
                              onClick={triggerSundayClaim}
                              className="ufx-gold-btn px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer"
                            >
                              🎁 Claim Sunday Salary (${computedWeeklySalary})
                            </button>
                          ) : (
                            <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-slate-300">
                              {alreadyClaimed ? "✓ Sunday salary claimed" : "🗓️ Weekly salary claim opens every Sunday (GMT+5)"}
                            </span>
                          )}
                        </div>

                        <div>
                          <h2 className="text-2xl md:text-3xl font-black text-white">
                            {currentRankObj ? `${currentRankObj.rank}. ${currentRankObj.name}` : "Unranked"}
                          </h2>
                          <p className="text-xs md:text-sm text-slate-300 mt-1">
                            Grow a team of active traders to unlock 8 ranks, weekly salaries and extra daily signals.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="rounded-xl bg-black/35 border border-white/10 p-3.5">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400">👤 BUILDERS</p>
                            <p className="text-xl font-extrabold text-[#F5A623] mt-1">
                              {qualifiedDirectBuilders}{" "}
                              <span className="text-xs font-normal text-slate-400">/ {safeReferrals.length} refs</span>
                            </p>
                          </div>

                          <div className="rounded-xl bg-black/35 border border-white/10 p-3.5">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400">📡 SIGNALS / DAY</p>
                            <p className="text-xl font-extrabold text-[#F5A623] mt-1">
                              {unlockedSignalsCount}{" "}
                              <span className="text-xs font-normal text-slate-400">of 5</span>
                            </p>
                          </div>

                          <div className="rounded-xl bg-black/35 border border-white/10 p-3.5">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400">💵 WEEKLY SALARY</p>
                            <p className="text-xl font-extrabold text-emerald-400 mt-1">
                              ${computedWeeklySalary.toLocaleString()}{" "}
                              <span className="text-xs font-normal text-slate-400">/week</span>
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-300">
                              {nextRankObj ? (
                                <>
                                  Next:{" "}
                                  <span className="font-bold text-[#F5A623]">
                                    {nextRankObj.name} ${nextRankObj.salary}/wk
                                  </span>
                                </>
                              ) : (
                                <span className="font-bold text-[#F5A623]">Top Rank Unlocked</span>
                              )}
                            </span>
                            <span className="font-mono text-slate-300">
                              {currentMetric}/{nextTarget}
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#F5A623] transition-all duration-300"
                              style={{ width: `${nextPct}%` }}
                            />
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {nextRankObj ? nextRankObj.req : "All 8 ranks achieved"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-baseline gap-2">
                        <h3 className="text-sm font-bold text-white">The rank ladder</h3>
                        <span className="text-xs text-slate-400">8 ranks · weekly salary</span>
                      </div>

                      {rankDefinitions.map((r) => {
                        const rowMetric = r.rank === 1 ? qualifiedDirectBuilders : 0;
                        const isUnlocked = currentRankObj ? r.rank <= currentRankObj.rank : false;
                        const rowPct = Math.max(0, Math.min(100, Math.round((rowMetric / Math.max(1, r.target)) * 100)));

                        return (
                          <div
                            key={r.rank}
                            className={`rounded-2xl border p-4 md:px-6 space-y-2.5 transition-colors ${
                              isUnlocked
                                ? "bg-[#22190C]/80 border-[#F5A623]/40"
                                : "bg-[#111521]/85 border-white/[0.07]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-4">
                              <div className="flex items-center gap-4">
                                <div
                                  className={`w-10 h-10 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                                    isUnlocked
                                      ? "bg-[#F5A623]/20 border-[#F5A623]/50 text-[#F5A623]"
                                      : "bg-slate-800/80 border-white/10 text-slate-400"
                                  }`}
                                >
                                  {isUnlocked ? "✓" : "🔒"}
                                </div>

                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h4 className="text-sm font-bold text-white">
                                      {r.rank}. {r.name}
                                    </h4>
                                    {r.bonus && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/35 text-[#F5A623] text-[10px] font-bold">
                                        ⚡ {r.bonus}
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-400 mt-0.5">{r.req}</p>
                                  <p className="text-[11px] text-slate-500 mt-1">
                                    {rowMetric}/{r.target}
                                  </p>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <p className="text-base md:text-lg font-extrabold text-white">
                                  ${r.salary.toLocaleString()}
                                </p>
                                <p className="text-[10px] uppercase tracking-wider text-slate-400">/WEEK</p>
                              </div>
                            </div>

                            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#F5A623] transition-all duration-300"
                                style={{ width: `${rowPct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="rounded-2xl bg-gradient-to-r from-[#261B0B] via-[#171411] to-[#111520] border border-[#F5A623]/30 p-5 md:p-6 space-y-4">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <h3 className="text-sm font-bold text-white flex items-center gap-2">
                            <span className="text-[#F5A623]">📡</span> Daily signal allowance
                          </h3>
                          <p className="text-xs text-slate-400 mt-0.5">
                            {unlockedSignalsCount < 5 ? (
                              <>
                                Climb to the{" "}
                                <span className="font-semibold text-white">Builder</span> rank to unlock signal #
                                {unlockedSignalsCount + 1}.
                              </>
                            ) : (
                              <>All 5 daily signal time slots are unlocked for your rank.</>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {[0, 1, 2, 3, 4].map((idxBadge) => {
                            const slotOpen = idxBadge < unlockedSignalsCount;
                            return (
                              <span
                                key={idxBadge}
                                className={`w-6 h-6 rounded-full text-[10px] font-black flex items-center justify-center ${
                                  slotOpen
                                    ? "bg-[#F5A623] text-[#141008]"
                                    : "bg-white/10 text-slate-400"
                                }`}
                              >
                                {slotOpen ? "📡" : "🔒"}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      <p className="text-[11px] text-[#F5A623]">
                        🕒 Today&apos;s signal times{" "}
                        <span className="text-slate-400">(your time · Karachi · GMT+5)</span>
                      </p>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {signalSlots.map((slot) => {
                          const isSlotUnlocked = slot.slotIndex < unlockedSignalsCount;
                          return (
                            <div
                              key={slot.time}
                              className={`rounded-xl border p-3 text-center transition-colors ${
                                isSlotUnlocked
                                  ? "bg-[#2C1F0C]/75 border-[#F5A623]/45"
                                  : "bg-black/25 border-white/[0.08]"
                              }`}
                            >
                              <p
                                className={`text-xs font-extrabold ${
                                  isSlotUnlocked ? "text-[#F5A623]" : "text-slate-300"
                                }`}
                              >
                                {slot.time}
                              </p>
                              <p
                                className={`text-[10px] mt-1 ${
                                  isSlotUnlocked ? "text-[#F5A623]/85" : "text-slate-500"
                                }`}
                              >
                                {isSlotUnlocked ? "✓ you trade this" : "🔒 higher rank"}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-gradient-to-r from-[#261B0B] via-[#171411] to-[#111520] border border-[#F5A623]/30 p-5 md:p-6 space-y-3">
                      <div>
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <span className="text-[#F5A623]">👥</span> Grow your team
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Share your link. When someone funds a{" "}
                          <span className="font-bold text-white">$500+</span> signals pool in one go, they count as a
                          qualified builder toward your next rank.
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <input
                          type="text"
                          readOnly
                          value={referralUrl || ""}
                          onFocus={(e) => e.currentTarget.select()}
                          className="flex-1 rounded-xl bg-black/40 border border-white/10 px-3.5 py-2.5 text-xs font-mono text-slate-200 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(referralUrl, "Referral link")}
                          className="px-4 py-2.5 rounded-xl bg-[#1A202E] hover:bg-[#232B3E] border border-white/10 text-xs font-bold text-white cursor-pointer transition-colors"
                        >
                          📋 Copy
                        </button>
                        <button
                          type="button"
                          onClick={handleShareLink}
                          className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs font-bold cursor-pointer transition-colors"
                        >
                          📤 Share
                        </button>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {activeTab === "earnings" && (() => {
            const earningTxs = (Array.isArray(transactions) ? transactions : []).filter((t: any) => {
              const tp = String(t?.type || "").toLowerCase();
              const amt = Number(t?.amount || 0);
              return amt > 0 && (
                tp.includes("profit") ||
                tp.includes("roi") ||
                tp.includes("earning") ||
                tp.includes("bonus") ||
                tp.includes("referral") ||
                tp.includes("salary") ||
                tp.includes("builder") ||
                tp.includes("signal") ||
                tp.includes("trade")
              );
            });

            const nowDate = new Date();
            const curMonthKey = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, "0")}`;
            const prevMonthObj = new Date(nowDate.getFullYear(), nowDate.getMonth() - 1, 1);
            const prevMonthKey = `${prevMonthObj.getFullYear()}-${String(prevMonthObj.getMonth() + 1).padStart(2, "0")}`;
const countWeekdaysInMonth = (year: number, monthIndex0: number, upToDay?: number) => {
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const limitDay = upToDay ? Math.min(upToDay, daysInMonth) : daysInMonth;
  let weekdays = 0;
  for (let d = 1; d <= limitDay; d++) {
    const dow = new Date(year, monthIndex0, d).getDay();
    if (dow >= 1 && dow <= 5) weekdays += 1;
  }
  return weekdays;
};

const roiPrincipal = Math.max(
  Number(user?.trading_pool ?? 0),
  Number(user?.total_deposited ?? 0),
  2100
);
// Daily ROI strictly between 0.5% and 1.0% (0.75% average on Mon-Fri; Sat/Sun = 0)
const dailyRoiRate = Math.min(0.01, Math.max(0.005, 682.5 / (roiPrincipal * Math.max(1, countWeekdaysInMonth(nowDate.getFullYear(), nowDate.getMonth())))));
const dailyRoiPct = Number((dailyRoiRate * 100).toFixed(2));
const activeWeekdaysThisMonth = countWeekdaysInMonth(
  nowDate.getFullYear(),
  nowDate.getMonth(),
  nowDate.getDate()
);
const totalWeekdaysThisMonth = countWeekdaysInMonth(
  nowDate.getFullYear(),
  nowDate.getMonth()
);
const isWeekendToday = nowDate.getDay() === 0 || nowDate.getDay() === 6;
const weekdayRoiThisMonth = Number((roiPrincipal * dailyRoiRate * activeWeekdaysThisMonth).toFixed(2));
const projectedMonthlyRoi = Number((roiPrincipal * dailyRoiRate * totalWeekdaysThisMonth).toFixed(2));

let thisMonthEarned = weekdayRoiThisMonth;
let lastMonthEarned = 0;
const monthlyMap: Record<string, number> = {};
for (const tx of earningTxs) {
              const d = tx?.created_at ? new Date(tx.created_at) : nowDate;
              if (Number.isNaN(d.getTime())) continue;
              const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
              const amt = Number(tx?.amount || 0);
              monthlyMap[mk] = (monthlyMap[mk] || 0) + amt;
              if (mk === curMonthKey) thisMonthEarned += amt;
              if (mk === prevMonthKey) lastMonthEarned += amt;
            }

            if (thisMonthEarned === 0 && Number(user.total_earnings || 0) > 0 && earningTxs.length === 0) {
              thisMonthEarned = Number(user.total_earnings || 0);
              monthlyMap[curMonthKey] = thisMonthEarned;
            }

            const monthCount = earningsRange === "6m" ? 6 : 12;
            const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            const rawMonths: Array<{ key: string; label: string; earned: number }> = [];
            for (let i = monthCount - 1; i >= 0; i--) {
              const d = new Date(nowDate.getFullYear(), nowDate.getMonth() - i, 1);
              const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
              rawMonths.push({
                key,
                label: monthNames[d.getMonth()],
                earned: Number((monthlyMap[key] || 0).toFixed(2)),
              });
            }

            const totalAllTracked = rawMonths.reduce((acc, m) => acc + m.earned, 0);
            const baselinePrior = Math.max(0, Number(user.total_earnings || 0) - totalAllTracked);
            let runningCum = baselinePrior;
            const chartPoints = rawMonths.map((m) => {
              runningCum = Number((runningCum + m.earned).toFixed(2));
              return { ...m, cumulative: runningCum };
            });

            const maxVal = Math.max(4, ...chartPoints.map((pt) => Math.max(pt.cumulative, pt.earned)));
            const yTop = Math.ceil(maxVal);
            const yTicks = [yTop, Math.round(yTop * 0.75), Math.round(yTop * 0.5), Math.round(yTop * 0.25), 0];

            const svgW = 860;
            const svgH = 220;
            const padL = 42;
            const padR = 22;
            const padT = 18;
            const padB = 30;
            const plotW = svgW - padL - padR;
            const plotH = svgH - padT - padB;

            const coords = chartPoints.map((pt, idx) => {
              const x = padL + (chartPoints.length > 1 ? (idx / (chartPoints.length - 1)) * plotW : plotW / 2);
              const ratio = yTop > 0 ? pt.cumulative / yTop : 0;
              const y = padT + plotH - ratio * plotH;
              return { ...pt, idx, x, y };
            });

            const polyPoints = coords.map((c) => `${c.x},${c.y}`).join(" ");
            const activeIdx = earningsHoverIdx !== null && coords[earningsHoverIdx] ? earningsHoverIdx : null;
            const activePoint = activeIdx !== null ? coords[activeIdx] : null;

            const countWeekdaysBetween = (startD: Date, endD: Date) => {
  if (endD <= startD) return 0;
  const cur = new Date(startD.getFullYear(), startD.getMonth(), startD.getDate());
  const last = new Date(endD.getFullYear(), endD.getMonth(), endD.getDate());
  let days = 0;
  while (cur <= last) {
    const dow = cur.getDay();
    if (dow >= 1 && dow <= 5) days += 1;
    cur.setDate(cur.getDate() + 1);
  }
  return days;
};

const investmentRows = (Array.isArray(locks) ? locks : []).map((lk: any, idx: number) => {
  const invested = Number(lk?.amount || 0);
  const termDays = Math.max(1, Number(lk?.term_days || 30));
  const totalMonths = Math.max(1, Math.round(termDays / 30));
  // Daily ROI strictly 0.5% to 1.0% (0.75% average on Mon-Fri; Sat/Sun = 0)
  const dailyRoi = 0.0075;
  const weekdaysInMonth = Math.max(1, countWeekdaysInMonth(nowDate.getFullYear(), nowDate.getMonth()));
  const monthlyEst = Number((invested * dailyRoi * weekdaysInMonth).toFixed(2));
  const createdAt = lk?.created_at ? new Date(lk.created_at) : nowDate;
  const elapsedDays = Math.max(0, Math.floor((nowDate.getTime() - createdAt.getTime()) / 86400000));
  const activeWeekdaysEarned = countWeekdaysBetween(createdAt, nowDate);
  const monthsPaid = Math.min(totalMonths, Math.floor(elapsedDays / 30));
  const progressPct = Math.min(100, Math.round((elapsedDays / termDays) * 100));
  const earned = Number((invested * dailyRoi * activeWeekdaysEarned).toFixed(2));
  const status = String(lk?.status || "Active");
              return {
                id: lk?.id || idx + 1,
                plan: termDays >= 90 ? `Prime ${termDays}D Pool` : `Standard ${termDays}D Pool`,
                invested,
                monthlyEst,
                monthsPaid: `${monthsPaid}/${totalMonths}`,
                earned,
                progressPct,
                status,
              };
            });

            return (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-extrabold text-white">Earnings</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Track your profit, bonuses and Builder salary.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {[
                    {
                      label: "TOTAL EARNINGS",
                      val: Number(user.total_earnings || 0),
                      sub: `${dailyRoiPct}% Daily ROI (Mon-Fri · Sat/Sun Closed)`,
                      color: "text-[#F5A623]",
                      icon: "↗",
                    },
                    {
                      label: "PROFIT EARNINGS",
                      val: Number(user.profit_earnings || 0),
                      sub: "From investments",
                      color: "text-emerald-400",
                      icon: "📈",
                    },
                    {
                      label: "BONUSES",
                      val: Number(user.bonuses || 0),
                      sub: "7% / 2% / 1% of referral funding (L1/L2/L3)",
                      color: "text-emerald-400",
                      icon: "👥",
                    },
                    {
                      label: "BUILDER SALARY",
                      val: Number(user.builder_salary || 0),
                      sub: "Weekly rank salary",
                      color: "text-emerald-400",
                      icon: "💼",
                    },
                    {
                      label: "THIS MONTH",
                      val: thisMonthEarned,
                      sub: `Last month: $${lastMonthEarned.toFixed(2)}`,
                      color: "text-slate-400",
                      icon: "↗",
                    },
                  ].map((c) => (
                    <div key={c.label} className="ufx-card rounded-2xl p-4 flex items-center gap-3.5">
                      <div className="w-10 h-10 rounded-full bg-[#F5A623]/12 border border-[#F5A623]/30 text-[#F5A623] flex items-center justify-center text-sm font-bold shrink-0">
                        {c.icon}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">{c.label}</p>
                        <p className="text-2xl font-extrabold text-white leading-none">${c.val.toFixed(2)}</p>
                        <p className={`text-[11px] leading-snug ${c.color}`}>{c.sub}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div
                  style={{ boxShadow: "0 0 38px -10px rgba(245, 166, 35, 0.24), inset 0 1px 0 0 rgba(245, 166, 35, 0.14)" }}
                  className="ufx-card rounded-2xl p-5 space-y-4 border border-[#F5A623]/25 transition-shadow duration-300"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-[#F5A623] text-sm">📈</span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">EARNINGS GROWTH</h3>
                    </div>
                    <div className="inline-flex items-center rounded-xl bg-[#090D16] border border-white/10 p-1 gap-1">
                      {[
                        { id: "year", label: "This Year" },
                        { id: "6m", label: "Last 6 Months" },
                        { id: "all", label: "All Time" },
                      ].map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setEarningsRange(tab.id as "year" | "6m" | "all");
                            setEarningsHoverIdx(null);
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            earningsRange === tab.id
                              ? "ufx-gold-btn text-[#07090F]"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative w-full overflow-x-auto">
                    <div className="min-w-[640px] relative">
                      <svg
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        className="w-full h-56 select-none overflow-visible"
                        onMouseMove={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          if (!rect.width || !coords.length) return;
                          const relX = ((e.clientX - rect.left) / rect.width) * svgW;
                          let bestIdx = 0;
                          let bestDist = Infinity;
                          for (let i = 0; i < coords.length; i++) {
                            const d = Math.abs(coords[i].x - relX);
                            if (d < bestDist) {
                              bestDist = d;
                              bestIdx = i;
                            }
                          }
                          setEarningsHoverIdx(bestIdx);
                        }}
                        onMouseLeave={() => setEarningsHoverIdx(null)}
                      >
                        <defs>
                          <filter id="ufxEarningsGoldGlow" x="-25%" y="-25%" width="150%" height="150%">
                            <feGaussianBlur stdDeviation="4.5" result="blur" />
                            <feMerge>
                              <feMergeNode in="blur" />
                              <feMergeNode in="SourceGraphic" />
                            </feMerge>
                          </filter>
                          <linearGradient id="ufxEarningsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#F5A623" stopOpacity="0.28" />
                            <stop offset="85%" stopColor="#F5A623" stopOpacity="0.03" />
                            <stop offset="100%" stopColor="#F5A623" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        {yTicks.map((tickVal, idx) => {
                          const y = padT + (idx / (yTicks.length - 1)) * plotH;
                          return (
                            <g key={idx}>
                              <line
                                x1={padL}
                                y1={y}
                                x2={svgW - padR}
                                y2={y}
                                stroke="rgba(255,255,255,0.06)"
                                strokeDasharray="3 3"
                              />
                              <text
                                x={padL - 8}
                                y={y + 4}
                                textAnchor="end"
                                fill="#64748b"
                                fontSize="10"
                              >
                                ${tickVal}
                              </text>
                            </g>
                          );
                        })}

                        {activePoint && (
                          <line
                            x1={activePoint.x}
                            y1={padT}
                            x2={activePoint.x}
                            y2={padT + plotH}
                            stroke="rgba(245,166,35,0.45)"
                            strokeWidth="1"
                          />
                        )}

                        {coords.length > 1 && (
                          <polygon
                            fill="url(#ufxEarningsAreaGrad)"
                            points={`${coords[0].x},${padT + plotH} ${polyPoints} ${coords[coords.length - 1].x},${padT + plotH}`}
                          />
                        )}

                        <polyline
                          fill="none"
                          stroke="#F5A623"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          filter="url(#ufxEarningsGoldGlow)"
                          points={polyPoints}
                        />

                        {coords.map((pt) => {
                          const isHovered = activeIdx === pt.idx;
                          return (
                            <g
                              key={pt.key}
                              className="cursor-pointer"
                              onMouseEnter={() => setEarningsHoverIdx(pt.idx)}
                              onClick={() => setEarningsHoverIdx(pt.idx)}
                            >
                              <rect
                                x={pt.x - plotW / (coords.length * 2)}
                                y={padT}
                                width={plotW / coords.length}
                                height={plotH + 24}
                                fill="transparent"
                              />
                              {isHovered && (
                                <circle
                                  cx={pt.x}
                                  cy={pt.y}
                                  r={11}
                                  fill="rgba(245, 166, 35, 0.22)"
                                />
                              )}
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={isHovered ? 5.5 : 3.5}
                                fill={isHovered ? "#ffffff" : "#F5A623"}
                                stroke="#F5A623"
                                strokeWidth={isHovered ? 2.5 : 1.2}
                                filter={isHovered ? "url(#ufxEarningsGoldGlow)" : undefined}
                              />
                              <text
                                x={pt.x}
                                y={svgH - 8}
                                textAnchor="middle"
                                fill={isHovered ? "#F5A623" : "#94a3b8"}
                                fontSize="10"
                                fontWeight={isHovered ? "700" : "500"}
                              >
                                {pt.label}
                              </text>
                            </g>
                          );
                        })}
                      </svg>

                      {activePoint && (
                        <div
                          style={{
                            left: `${Math.min(84, Math.max(10, (activePoint.x / svgW) * 100))}%`,
                            top: `${Math.max(12, Math.min(58, (activePoint.y / svgH) * 72))}%`,
                            transition: "left 90ms ease-out, top 90ms ease-out",
                          }}
                          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-xl bg-[#0D1322]/95 border border-[#F5A623]/50 px-3.5 py-2.5 shadow-[0_0_24px_-4px_rgba(245,166,35,0.4)] text-xs space-y-0.5 z-10"
                        >
                          <p className="font-bold text-white">{activePoint.label}</p>
                          <p className="text-[#F5A623] font-semibold">
                            Cumulative: ${activePoint.cumulative.toFixed(2)}
                          </p>
                          <p className="text-slate-300">
                            Earned: ${(activeTab === "earnings" && !hasActiveCompounding ? 0 : activePoint.earned).toFixed(2)}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="ufx-card rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[#F5A623] text-sm">🗂️</span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                        EARNINGS BY INVESTMENT
                      </h3>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {(activeTab === "earnings" && !hasActiveCompounding ? [] : investmentRows).length} {investmentRows.length === 1 ? "plan" : "plans"}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[680px]">
                      <thead>
                        <tr className="border-b border-white/10 text-[11px] font-semibold text-slate-400">
                          <th className="py-2.5 pr-4">Plan</th>
                          <th className="py-2.5 px-3">Invested</th>
                          <th className="py-2.5 px-3">Monthly</th>
                          <th className="py-2.5 px-3">Months Paid</th>
                          <th className="py-2.5 px-3">Earned</th>
                          <th className="py-2.5 px-3">Progress</th>
                          <th className="py-2.5 pl-3 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 text-xs">
                        {investmentRows.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-6 text-center text-slate-400">
                              No active investment plans yet. Fund your trading pool to start earning 0.5%-1% daily ROI (Mon-Fri · Sat/Sun Closed).
                            </td>
                          </tr>
                        ) : (
                          (activeTab === "earnings" && !hasActiveCompounding ? [] : investmentRows).map((row) => (
                            <tr key={row.id} className="hover:bg-white/[0.02]">
                              <td className="py-3 pr-4 font-bold text-white">{row.plan}</td>
                              <td className="py-3 px-3 text-slate-200">${row.invested.toFixed(2)}</td>
                              <td className="py-3 px-3 text-[#F5A623] font-semibold">${row.monthlyEst.toFixed(2)}</td>
                              <td className="py-3 px-3 text-slate-300">{row.monthsPaid}</td>
                              <td className="py-3 px-3 text-emerald-400 font-bold">${row.earned.toFixed(2)}</td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-2">
                                  <div className="w-20 h-1.5 rounded-full bg-white/10 overflow-hidden">
                                    <div
                                      className="h-full bg-[#F5A623] rounded-full"
                                      style={{ width: `${row.progressPct}%` }}
                                    />
                                  </div>
                                  <span className="text-[11px] text-slate-400">{row.progressPct}%</span>
                                </div>
                              </td>
                              <td className="py-3 pl-3 text-right">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                    row.status.toLowerCase() === "active"
                                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                      : "bg-slate-500/15 text-slate-300 border border-white/10"
                                  }`}
                                >
                                  {row.status}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {activeTab === "transactions" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-extrabold text-white">Transactions</h2>
                <p className="text-xs text-slate-400 mt-0.5">Every credit and debit across your account.</p>
              </div>
              <div className="ufx-card rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={txTypeFilter}
                      onChange={(e) => setTxTypeFilter(e.target.value)}
                      aria-label="Filter by transaction type"
                      className="px-3 py-2 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white cursor-pointer"
                    >
                      <option value="All Types">All Types</option>
                      <option value="Deposit">Deposit</option>
                      <option value="Withdrawal">Withdrawal</option>
                      <option value="Compound">Compound</option>
                      <option value="Profit">Profit</option>
                      <option value="Bonus">Bonus</option>
                      <option value="Builder Salary">Builder Salary</option>
                    </select>
                    <select
                      value={txStatusFilter}
                      onChange={(e) => setTxStatusFilter(e.target.value)}
                      aria-label="Filter by transaction status"
                      className="px-3 py-2 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white cursor-pointer"
                    >
                      <option value="All Statuses">All Statuses</option>
                      <option value="Completed">Completed</option>
                      <option value="Pending Confirmation">Pending Confirmation</option>
                      <option value="Processing">Processing</option>
                    </select>
                    {(txTypeFilter !== "All Types" || txStatusFilter !== "All Statuses") && (
                      <button
                        type="button"
                        onClick={() => {
                          setTxTypeFilter("All Types");
                          setTxStatusFilter("All Statuses");
                        }}
                        className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-slate-300 cursor-pointer transition-colors"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                  <span className="text-xs text-slate-400">{filteredTransactions.length} transactions</span>
                </div>
                {filteredTransactions.length === 0 ? (
                  <div className="py-16 text-center space-y-2">
                    <p className="text-sm font-bold text-white">No transactions found</p>
                    <p className="text-xs text-slate-400">Try adjusting your filters or switch back to All Types / All Statuses.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-white/5 text-xs">
                    {filteredTransactions.map((tx: any, i: number) => {
                      const amt = Number(tx?.amount ?? 0);
                      const isCredit = amt >= 0;
                      const st = String(tx?.status || "Completed");
                      const stLower = st.toLowerCase();
                      const dtObj = tx?.created_at ? new Date(tx.created_at) : null;
                      const dateLabel =
                        dtObj && !Number.isNaN(dtObj.getTime())
                          ? `${dtObj.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" })} · ${dtObj.toLocaleTimeString("en-US", { timeZone: "Asia/Karachi", hour: "2-digit", minute: "2-digit", hour12: true })} PKT`
                          : "";
                      return (
                        <div key={tx?.id ?? i} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-[#F5A623]">{tx?.type || "Transaction"}</p>
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  stLower === "completed" || stLower === "approved" || stLower === "paid" || stLower === "success"
                                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                    : stLower.includes("pending")
                                    ? "bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/30"
                                    : "bg-slate-500/15 text-slate-300 border border-white/10"
                                }`}
                              >
                                {st}
                              </span>
                            </div>
                            <p className="text-slate-200">{tx?.description || "Account ledger entry"}</p>
                            {dateLabel && <p className="text-[11px] font-mono text-slate-400">{dateLabel}</p>}
                          </div>
                          <span
                            className={`font-mono font-bold text-sm ${
                              isCredit ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {isCredit ? `+$${Math.abs(amt).toFixed(2)}` : `-$${Math.abs(amt).toFixed(2)}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'referrals' && (() => {
            const directList: any[] = Array.isArray(referrals) ? referrals : [];
            const fullTeamList: any[] =
              Array.isArray(teamDownline) && teamDownline.length > 0
                ? teamDownline
                : directList.map((r: any) => ({ ...r, level: 1, sponsor: user.username || (user as any).referral_code }));

            const activeReferralsCount = fullTeamList.filter(
              (m: any) => Number(m?.trading_pool || 0) > 0
            ).length;
            const commissionEarned = Number(user.bonuses || 0);
            const activeCode = String(user.referral_code || (user as any).referral_code || "");

            const formatJoinedDate = (raw: any) => {
              if (!raw) return "—";
              const d = new Date(raw);
              if (Number.isNaN(d.getTime())) return "—";
              return d.toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
            };

            return (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-extrabold text-white">Referrals</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Earn 7% / 2% / 1% of every signals funding across your first 3 levels — paid straight to your withdrawable balance.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { lvl: "LEVEL 1", pct: "7%", desc: "People you invited", sub: "$35.00 per $500" },
                    { lvl: "LEVEL 2", pct: "2%", desc: "Invited by your referrals", sub: "$10.00 per $500" },
                    { lvl: "LEVEL 3", pct: "1%", desc: "3 levels below you", sub: "$5.00 per $500" },
                  ].map((item) => (
                    <div key={item.lvl} className="ufx-card rounded-2xl p-6 text-center space-y-1.5">
                      <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">{item.lvl}</p>
                      <p className="text-3xl font-black text-[#F5A623]">{item.pct}</p>
                      <p className="text-xs text-slate-300">{item.desc}</p>
                      <p className="text-xs text-slate-400 font-medium">{item.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="ufx-card rounded-2xl p-5 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#F5A623]/12 border border-[#F5A623]/30 text-[#F5A623] flex items-center justify-center text-sm font-bold shrink-0">
                      👥
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">TOTAL REFERRALS</p>
                      <p className="text-2xl font-extrabold text-white leading-none">{fullTeamList.length}</p>
                      <p className="text-[11px] text-slate-400">People you invited</p>
                    </div>
                  </div>

                  <div className="ufx-card rounded-2xl p-5 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#F5A623]/12 border border-[#F5A623]/30 text-[#F5A623] flex items-center justify-center text-sm font-bold shrink-0">
                      📡
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">ACTIVE REFERRALS</p>
                      <p className="text-2xl font-extrabold text-white leading-none">{activeReferralsCount}</p>
                      <p className="text-[11px] text-[#F5A623]">Deployed a signal</p>
                    </div>
                  </div>

                  <div className="ufx-card rounded-2xl p-5 flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-[#F5A623]/12 border border-[#F5A623]/30 text-[#F5A623] flex items-center justify-center text-sm font-bold shrink-0">
                      $
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">COMMISSION EARNED</p>
                      <p className="text-2xl font-extrabold text-white leading-none">${commissionEarned.toFixed(2)}</p>
                      <p className="text-[11px] text-emerald-400">Withdrawable, never compounded</p>
                    </div>
                  </div>
                </div>

                <div className="ufx-card rounded-2xl p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="text-[#F5A623] text-sm">🎁</span>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">INVITE &amp; EARN</h3>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                    <div className="lg:col-span-8 space-y-1.5">
                      <p className="text-xs text-slate-400">Your Referral Link</p>
                      <div className="flex items-center gap-2.5">
                        <input
                          readOnly
                          value={referralUrl}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/10 text-xs text-slate-200"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(referralUrl, "Referral link")}
                          aria-label="Copy referral link"
                          className="ufx-gold-btn w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 cursor-pointer transition-colors"
                        >
                          ⧉
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-4 space-y-1.5">
                      <p className="text-xs text-slate-400">Referral Code</p>
                      <div className="flex items-center gap-2">
                        <input
                          readOnly
                          value={activeCode}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/10 text-xs font-mono font-bold tracking-wider text-white"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(activeCode, "Referral code")}
                          aria-label="Copy referral code"
                          className="px-3 py-2.5 rounded-xl bg-[#090D16] hover:bg-white/5 border border-white/15 text-xs text-slate-200 shrink-0 cursor-pointer transition-colors"
                        >
                          ⧉
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="ufx-card rounded-2xl p-1.5 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReferralSubTab("direct")}
                    className={`py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      referralSubTab === "direct"
                        ? "ufx-gold-btn text-[#07090F]"
                        : "text-slate-300 hover:text-white hover:bg-white/[0.03]"
                    }`}
                  >
                    <span>👥</span>
                    <span>Your referrals</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReferralSubTab("team")}
                    className={`py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                      referralSubTab === "team"
                        ? "ufx-gold-btn text-[#07090F]"
                        : "text-slate-300 hover:text-white hover:bg-white/[0.03]"
                    }`}
                  >
                    <span>🧬</span>
                    <span>My Team (downline)</span>
                  </button>
                </div>

                {referralSubTab === "direct" ? (
                  <div className="ufx-card rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[#F5A623] text-sm">👥</span>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">YOUR REFERRALS</h3>
                      </div>
                      <span className="text-xs text-slate-400">7% on level 1</span>
                    </div>

                    {directList.length === 0 ? (
                      <div className="py-12 text-center space-y-2.5">
                        <div className="w-12 h-12 rounded-full bg-[#F5A623]/10 border border-[#F5A623]/25 text-[#F5A623] flex items-center justify-center mx-auto text-lg">
                          🔗
                        </div>
                        <p className="text-sm font-bold text-white">No referrals yet</p>
                        <p className="text-xs text-slate-400">Share your link to start earning commission.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[580px]">
                          <thead>
                            <tr className="border-b border-white/10 text-[11px] font-semibold text-slate-400">
                              <th className="py-2.5 pr-4">Member</th>
                              <th className="py-2.5 px-3">Joined</th>
                              <th className="py-2.5 px-3">Signal Pool</th>
                              <th className="py-2.5 pl-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5 text-xs">
                            {directList.map((ref: any, idx: number) => {
                              const poolVal = Number(ref?.trading_pool || 0);
                              const isActive = poolVal > 0;
                              return (
                                <tr key={ref?.id ?? idx} className="hover:bg-white/[0.02]">
                                  <td className="py-3 pr-4 font-bold text-white">
                                    {ref?.username || ref?.email || `Referral #${idx + 1}`}
                                  </td>
                                  <td className="py-3 px-3 text-slate-400 font-mono text-[11px]">
                                    {formatJoinedDate(ref?.created_at)}
                                  </td>
                                  <td className="py-3 px-3 text-[#F5A623] font-semibold">
                                    ${poolVal.toFixed(2)}
                                  </td>
                                  <td className="py-3 pl-3 text-right">
                                    <span
                                      className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                        isActive
                                          ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                                          : "bg-slate-500/15 text-slate-300 border border-white/10"
                                      }`}
                                    >
                                      {isActive ? "Active" : "Registered"}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="ufx-card rounded-2xl p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[#F5A623] text-sm">🧬</span>
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">MY TEAM (DOWNLINE)</h3>
                      </div>
                      <span className="text-xs text-slate-400">Levels 1–3 (7% / 2% / 1%)</span>
                    </div>

                    {fullTeamList.length === 0 ? (
                      <div className="py-12 text-center space-y-2.5">
                        <div className="w-12 h-12 rounded-full bg-[#F5A623]/10 border border-[#F5A623]/25 text-[#F5A623] flex items-center justify-center mx-auto text-lg">
                          🧬
                        </div>
                        <p className="text-sm font-bold text-white">No downline team yet</p>
                        <p className="text-xs text-slate-400">Your Level 1, Level 2, and Level 3 referrals will appear here automatically.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[640px]">
                          <thead>
                            <tr className="border-b border-white/10 text-[11px] font-semibold text-slate-400">
                              <th className="py-2.5 pr-4">Member</th>
                              <th className="py-2.5 px-3">Level</th>
                              <th className="py-2.5 px-3">Sponsor</th>
                              <th className="py-2.5 px-3">Joined</th>
                              <th className="py-2.5 pl-3 text-right">Signal Pool</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5 text-xs">
                            {fullTeamList.map((member: any, idx: number) => {
                              const lvlNum = Number(member?.level || 1);
                              const lvlRate = lvlNum === 1 ? "7%" : lvlNum === 2 ? "2%" : "1%";
                              return (
                                <tr key={`${lvlNum}-${member?.id ?? idx}`} className="hover:bg-white/[0.02]">
                                  <td className="py-3 pr-4 font-bold text-white">
                                    {member?.username || member?.email || `Member #${idx + 1}`}
                                  </td>
                                  <td className="py-3 px-3">
                                    <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F5A623]/12 text-[#F5A623] border border-[#F5A623]/25">
                                      Level {lvlNum} ({lvlRate})
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 text-slate-300">{member?.sponsor || "—"}</td>
                                  <td className="py-3 px-3 text-slate-400 font-mono text-[11px]">
                                    {formatJoinedDate(member?.created_at)}
                                  </td>
                                  <td className="py-3 pl-3 text-right text-emerald-400 font-bold">
                                    ${Number(member?.trading_pool || 0).toFixed(2)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

                    {activeTab === "offers" && (() => {
            const liveBoost = (user as any)?.activeBoost || null;
            const boostTiers = [
              {
                tier: "STARTER",
                amount: 0,
                priceLabel: "Custom",
                ctaLabel: "Fund $500.00",
                dailySignals: "3 signals a day",
                daysLabel: "For 3 days",
                tradesLabel: "Up to 9 trades in total",
                featured: false,
                icon: "⚡",
              },
              {
                tier: "PRO",
                amount: 1000,
                priceLabel: "$1,000.00",
                ctaLabel: "Fund $1,000.00",
                dailySignals: "3 signals a day",
                daysLabel: "For 4 days",
                tradesLabel: "Up to 12 trades in total",
                featured: false,
                icon: "🔥",
              },
              {
                tier: "ELITE",
                amount: 2000,
                priceLabel: "$2,000.00 +",
                ctaLabel: "Fund $2,000.00",
                dailySignals: "3 signals a day",
                daysLabel: "For 5 days",
                tradesLabel: "Up to 15 trades in total",
                featured: true,
                icon: "👑",
              },
            ];

            const handleSelectBoost = async (b: (typeof boostTiers)[number]) => {
              try {
                const res = await fetch("/api/dashboard/action", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "activate_signal_boost",
                    tier: b.tier,
                    amount: b.amount,
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok && data?.ok) {
                  notify(
                    "success",
                    data.message || `${b.tier} boost ($${b.amount.toFixed(2)}) selected — submit deposit to confirm.`
                  );
                  if (typeof openFundWithPreset === "function") {
                    openFundWithPreset(String(b.amount), `${b.tier} Boost`);
                  }
                } else {
                  notify(
                    "error",
                    data?.message || data?.error || "Could not record boost selection."
                  );
                }
              } catch {
                notify("error", "Network error while activating boost.");
              }
            };

            return (
              <div className="space-y-6">
                <div className="rounded-2xl bg-gradient-to-r from-[#2B1D0C] via-[#171419] to-[#101522] border border-[#F5A623]/40 p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/35 text-[#F5A623] text-[10px] font-bold">
                      <span>✦</span>
                      <span>Limited offer</span>
                    </span>
                    {liveBoost?.tier && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 text-[10px] font-bold">
                        <span>●</span>
                        <span>
                          {liveBoost.status || "Active"}: {liveBoost.tier} · {liveBoost.dailySignals || 3} signals/day
                        </span>
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl md:text-3xl font-black text-white">Limited Offer</h2>
                  <p className="text-xs md:text-sm text-slate-300">Fund your Signals pool and unlock 3 signals a day.</p>
                  <div className="pt-1">
                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#090D16]/85 border border-white/10 text-[11px] text-slate-300">
                      <span className="text-[#F5A623]">📡</span>
                      <span>You trade 2 signals/day normally</span>
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">PICK YOUR BOOST</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {boostTiers.map((b) => {
                      const isCurrent = String(liveBoost?.tier || "").toUpperCase() === b.tier;
                      return (
                        <div
                          key={b.tier}
                          style={
                            b.featured || isCurrent
                              ? { boxShadow: "0 0 36px -10px rgba(245, 166, 35, 0.28)" }
                              : undefined
                          }
                          className={`ufx-card rounded-2xl p-6 flex flex-col justify-between space-y-6 relative transition-all ${
                            b.featured || isCurrent ? "border-[#F5A623]/70" : "border-white/10"
                          }`}
                        >
                          {b.featured && (
                            <span className="absolute -top-3 right-5 px-3 py-0.5 rounded-full bg-[#F5A623] text-[#07090F] text-[10px] font-extrabold">
                              Best value
                            </span>
                          )}
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <div className="w-10 h-10 rounded-xl bg-[#F5A623]/12 border border-[#F5A623]/30 text-[#F5A623] flex items-center justify-center text-base font-bold">
                                {b.icon}
                              </div>
                              {isCurrent && (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                  {liveBoost?.status || "Selected"}
                                </span>
                              )}
                            </div>

                            <div className="space-y-1">
                              <p className="text-[11px] uppercase tracking-wider font-bold text-[#F5A623]">{b.tier}</p>
                              <p className="text-3xl font-black text-white">{b.priceLabel}</p>
                            </div>

                            <ul className="space-y-2.5 text-xs text-slate-300">
                              <li className="flex items-center gap-2">
                                <span className="text-emerald-400 font-bold">✓</span>
                                <span>{b.dailySignals}</span>
                              </li>
                              <li className="flex items-center gap-2">
                                <span className="text-emerald-400 font-bold">✓</span>
                                <span>{b.daysLabel}</span>
                              </li>
                              <li className="flex items-center gap-2">
                                <span className="text-emerald-400 font-bold">✓</span>
                                <span>{b.tradesLabel}</span>
                              </li>
                              <li className="flex items-center gap-2 text-slate-400">
                                <span className="text-[#F5A623]">🕒</span>
                                <span>Starts immediately</span>
                              </li>
                            </ul>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleSelectBoost(b)}
                            className={`w-full py-3 px-4 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                              b.featured
                                ? "ufx-gold-btn text-[#07090F]"
                                : "bg-[#090D16] hover:bg-white/5 text-white border border-white/15"
                            }`}
                          >
                            <span>{b.ctaLabel}</span>
                            <span>→</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="ufx-card rounded-2xl p-6 space-y-3">
                  <h3 className="text-sm font-extrabold text-white">How it works</h3>
                  <ul className="space-y-2 text-xs text-slate-400 list-disc pl-4">
                    <li>Fund your Signals trading pool with the tier amount in a single deposit. The highest tier your deposit reaches is the one you get.</li>
                    <li>Your extra signals start the moment the deposit confirms on-chain and run for the full tier period.</li>
                    <li>Each qualifying deposit starts a fresh period. Funding again while a boost is running upgrades it or extends it to the later end date — periods don&apos;t stack.</li>
                    <li>Extra signals are daily trading slots on the Signals page. Your pool capital, withdrawal rules and Builder rank are unaffected.</li>
                  </ul>
                </div>
              </div>
            );
          })()}

          {activeTab === "wallet" && (() => {
            const { walletTradingPool, walletAvailableBalance } = computeWalletViewBalances();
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
                    <p className="text-4xl font-black text-white">${Math.max(0, Number(user.withdrawable_balance || 0)).toFixed(2)}</p>
                    <p className="text-xs text-slate-400">Trading Pool: <strong className="text-[#F5A623]">${walletTradingPool.toFixed(2)}</strong></p>
                    <div className="flex gap-3 pt-2">
                      <button onClick={() => { setDepositNetwork("BEP20"); openFundWithPreset("", "Manual USDT Deposit"); }} className="ufx-gold-btn px-5 py-2.5 rounded-xl text-xs cursor-pointer">↓ Start Trading</button>
                      <button onClick={() => setWithdrawModal(true)} className="px-5 py-2.5 rounded-xl bg-[#111726] border border-white/15 text-xs font-semibold text-white cursor-pointer">↑ Withdraw</button>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <div className="ufx-card rounded-2xl p-5"><p className="text-[11px] uppercase text-slate-400">TOTAL DEPOSITED</p><p className="text-xl font-extrabold text-white">${user.total_deposited.toFixed(2)}</p></div>
                    <div className="ufx-card rounded-2xl p-5"><p className="text-[11px] uppercase text-slate-400">TOTAL WITHDRAWN</p><p className="text-xl font-extrabold text-white">${user.total_withdrawn.toFixed(2)}</p></div>
                  </div>
                </div>

                <div className="rounded-2xl bg-gradient-to-r from-[#23190B] via-[#121726] to-[#0D1322] border border-[#F5A623]/35 p-6 space-y-4">
                  {(() => {
                    const activeLocksList = (Array.isArray(locks) ? locks : []).filter(
                      (l: any) =>
                        String(l?.status || "Active").toLowerCase() === "active" &&
                        (!l?.unlock_at || Date.parse(String(l.unlock_at)) > Date.now())
                    );
                    const totalLockedAmt = activeLocksList.reduce(
                      (acc: number, l: any) => acc + Number(l?.amount || 0),
                      0
                    );
                    return (
                      <>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F5A623]/15 border border-[#F5A623]/30 text-[#F5A623] text-[10px] font-bold">
                              <span>🔒</span>
                              <span>AUTO-COMPOUNDING VAULT</span>
                            </div>
                            <h3 className="text-base font-extrabold text-white">Lock in compounding</h3>
                            <p className="text-xs text-slate-300 max-w-2xl">
                              Choose a term of 30 / 90 / 120 / 180 / 365 days. During it your trade profit is added to your trading pool and staked again.
                            </p>
                          </div>
                          <div className="rounded-xl bg-[#090D16]/90 border border-white/10 px-4 py-2.5 text-right">
                            <p className="text-[10px] uppercase tracking-wider text-slate-400">Active Locked Balance</p>
                            <p className="text-lg font-black font-mono text-[#F5A623]">
                              ${totalLockedAmt.toFixed(2)}
                            </p>
                            <p className="text-[10px] text-emerald-400 font-semibold">
                              {activeLocksList.length} active lock{activeLocksList.length === 1 ? "" : "s"}
                            </p>
                          </div>
                        </div>

                        {activeLocksList.length > 0 && (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                            {activeLocksList.map((l: any) => (
                              <div
                                key={l.id}
                                className="rounded-xl bg-[#090D16]/85 border border-[#F5A623]/25 p-3.5 flex items-center justify-between gap-3 text-xs"
                              >
                                <div>
                                  <p className="font-mono font-extrabold text-white">
                                    ${Number(l.amount || 0).toFixed(2)}{" "}
                                    <span className="text-[#F5A623]">· {l.term_days}d</span>
                                  </p>
                                  <p className="text-[10px] text-slate-400 mt-0.5">
                                    Unlocks:{" "}
                                    {l.unlock_at
                                      ? new Date(l.unlock_at).toLocaleDateString("en-US", {
                                          month: "short",
                                          day: "numeric",
                                          year: "numeric",
                                        })
                                      : "—"}
                                  </p>
                                </div>
                                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold">
                                  Active
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (!compoundAmount) {
                              setCompoundAmount(String(Math.max(50, Math.floor(user.trading_pool || 0))));
                            }
                            setCompoundModal(true);
                          }}
                          className="ufx-gold-btn w-full py-3 rounded-xl text-xs font-extrabold cursor-pointer"
                        >
                          🔒 Choose a term
                        </button>
                      </>
                    );
                  })()}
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
              const isEmailDone = Boolean(user.email_verified);
              const isKycDone = isVerified;
              const stepsCompleted = (isEmailDone ? 1 : 0) + (isKycDone ? 1 : 0);
              const progressPercent = stepsCompleted === 2 ? 100 : stepsCompleted === 1 ? 50 : 6;

              return (
                <div className="space-y-6 transition-all duration-300">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight">Account Verification</h2>
                      <p className="text-xs md:text-sm text-slate-400 mt-1">Verify your email and unique government ID to unlock full withdrawals.</p>
                    </div>
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#101522] border border-[#F5A623]/30 text-xs font-semibold text-slate-200 self-start sm:self-auto">
                      <span className={`w-2 h-2 rounded-full ${isVerified ? "bg-emerald-400" : isPending ? "bg-amber-400 " : "bg-slate-400"}`} />
                      <span>KYC Status: <strong className={isVerified ? "text-emerald-400" : isPending ? "text-[#F5A623]" : "text-slate-300"}>{kycNorm}</strong></span>
                    </div>
                  </div>

                  {/* Verification In Progress Bar */}
                  <div className="ufx-card rounded-2xl p-5 border border-[#F5A623]/20 space-y-3 transition-all duration-300">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/35 flex items-center justify-center text-[#F5A623] text-base font-bold shrink-0">
                          ✓
                        </span>
                        <div>
                          <div className="text-sm md:text-base font-bold text-white">Verification In Progress</div>
                          <div className="text-xs text-slate-400">Complete both steps below to enable withdrawals.</div>
                        </div>
                      </div>
                      <span className="text-xs md:text-sm font-extrabold font-mono text-[#F5A623] shrink-0">
                        {stepsCompleted}/2
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#090D16] border border-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${stepsCompleted === 2 ? "bg-gradient-to-r from-emerald-500 to-emerald-400" : "bg-gradient-to-r from-[#F5A623] to-amber-300"}`}
                        style={{ width: `${progressPercent}%` }}
                      />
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
                        {user.email_verified ? (
                          <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs md:text-sm font-semibold text-emerald-300">✓ Registered email address verified</div>
                        ) : !emailCodeSent ? (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await fetch("/api/dashboard/action", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    action: "send_settings_otp",
                                    userId: (user as any)?.id,
                                    payload: { purpose: "verify_email" },
                                  }),
                                });
                                const data = await res.json();
                                if (!res.ok || !data?.ok) return notify("error", data?.error || "Failed to send verification code.");
                                setEmailCodeSent(true);
                                notify("success", data.message || "6-digit verification code sent to your Gmail.");
                              } catch {
                                notify("error", "Network error while sending verification code.");
                              }
                            }}
                            className="ufx-gold-btn w-full sm:w-auto px-6 py-3 rounded-xl text-xs md:text-sm inline-flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer"
                          >
                            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>
                            <span>Send code</span>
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
                          <span className={`px-3 py-1 rounded-full text-xs font-bold ${isVerified ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35" : isPending ? "bg-[#F5A623]/15 text-[#F5A623] border border-[#F5A623]/35" : "bg-slate-800/90 text-slate-300 border border-white/10"}`}>
                            {kycNorm}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed">
                          1 ID card can verify only <strong className="text-slate-200">1 account</strong>. Submitting an ID card already used on another account will be rejected.
                        </p>

                        <select
                          disabled={isLocked}
                          value={kycDocType}
                          onChange={(e) => setKycDocType(e.target.value)}
                          className="w-full px-4 py-3 rounded-xl bg-[#090D16] border border-white/15 focus:border-[#F5A623] outline-none text-xs md:text-sm text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          <option>Passport</option>
                          <option>National ID Card (CNIC / NICOP)</option>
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
                          <div className={`rounded-xl bg-[#090D16] border border-dashed p-4 text-center transition-all duration-200 ${isLocked ? "border-white/10 opacity-50" : kycFrontName ? "border-emerald-400/60 bg-emerald-500/[0.06]" : "border-[#F5A623]/40 hover:border-[#F5A623] hover:bg-[#0D1322]"}`}>
                            <label className={`block ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}>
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
                            {kycFrontData && !isLocked && (
                              <div className="mt-2.5 relative rounded-lg overflow-hidden border border-white/15 bg-black/50 p-1">
                                <button
                                  type="button"
                                  aria-label="Remove Front Photo"
                                  title="Remove photo"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setKycFrontData("");
                                    setKycFrontName("");
                                  }}
                                  className="absolute top-1.5 right-1.5 z-20 w-5 h-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-extrabold leading-none flex items-center justify-center shadow cursor-pointer"
                                >
                                  ✕
                                </button>
                                <img
                                  src={kycFrontData}
                                  alt="Front ID Preview"
                                  className="w-full h-20 object-contain rounded"
                                />
                              </div>
                            )}
                          </div>

                          <div className={`rounded-xl bg-[#090D16] border border-dashed p-4 text-center transition-all duration-200 ${isLocked ? "border-white/10 opacity-50" : kycBackName ? "border-emerald-400/60 bg-emerald-500/[0.06]" : "border-[#F5A623]/40 hover:border-[#F5A623] hover:bg-[#0D1322]"}`}>
                            <label className={`block ${isLocked ? "cursor-not-allowed" : "cursor-pointer"}`}>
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
                            {kycBackData && !isLocked && (
                              <div className="mt-2.5 relative rounded-lg overflow-hidden border border-white/15 bg-black/50 p-1">
                                <button
                                  type="button"
                                  aria-label="Remove Back Photo"
                                  title="Remove photo"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setKycBackData("");
                                    setKycBackName("");
                                  }}
                                  className="absolute top-1.5 right-1.5 z-20 w-5 h-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-extrabold leading-none flex items-center justify-center shadow cursor-pointer"
                                >
                                  ✕
                                </button>
                                <img
                                  src={kycBackData}
                                  alt="Back ID Preview"
                                  className="w-full h-20 object-contain rounded"
                                />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => runAction("submit_kyc", {
                            docType: kycDocType,
                            docNumber: kycDocNumber,
                            frontImage: kycFrontData,
                            backImage: kycBackData,
                            frontFileName: kycFrontName,
                            backFileName: kycBackName,
                          })}
                          className={`ufx-gold-btn w-full sm:w-auto px-6 py-3 rounded-xl text-xs md:text-sm hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer ${isLocked ? "opacity-45 cursor-not-allowed pointer-events-none" : ""}`}
                        >
                          {isVerified ? "Verified ✓" : isPending ? "Pending Approval" : "Submit for Review →"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {activeTab === "profile" && (
                            <div className="space-y-6">
                              <div>
                                <h2 className="text-2xl font-extrabold text-white">Profile</h2>
                                <p className="text-xs text-slate-400 mt-0.5">Manage your personal information and security.</p>
                              </div>

                              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                                <div className="ufx-card rounded-2xl p-6 flex flex-col items-center text-center space-y-4">
                                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-[#F5A623] to-[#C87D0F] text-[#07090F] font-black text-3xl flex items-center justify-center shadow-lg">
                                    {initials}
                                  </div>
                                  <div>
                                    <h3 className="text-lg font-extrabold text-white">{profileFullName || user.full_name}</h3>
                                    <p className="text-xs text-slate-400 mt-0.5">@{user.username}</p>
                                  </div>
                                  <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-400/30">
                                    {String(user.kyc_status || "Pending")}
                                  </span>

                                  <div className="w-full pt-2 border-t border-white/10 space-y-2.5 text-left text-xs text-slate-300">
                                    <div className="flex items-center gap-2.5 truncate">
                                      <span className="text-[#F5A623]">✉</span>
                                      <span className="truncate">{user.email}</span>
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                      <span className="text-[#F5A623]">📞</span>
                                      <span>{profilePhone || user.phone || "—"}</span>
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                      <span className="text-[#F5A623]">🌐</span>
                                      <span>{profileCountry || user.country || "—"}</span>
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                      <span className="text-[#F5A623]">📅</span>
                                      <span>
                                        Investor since{" "}
                                        {user.created_at
                                          ? new Date(user.created_at).toLocaleDateString("en-US", {
                                              month: "short",
                                              day: "numeric",
                                              year: "numeric",
                                            })
                                          : "Nov 17, 2026"}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2.5">
                                      <span className="text-[#F5A623]">🛡</span>
                                      <span>
                                        Referral code: <strong className="text-[#F5A623]">{user.referral_code}</strong>
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="lg:col-span-2 space-y-6">
                                  <div className="ufx-card rounded-2xl p-6 space-y-5">
                                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
                                      <span className="text-[#F5A623]">👤</span> PERSONAL INFORMATION
                                    </h3>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                      <div className="space-y-1.5">
                                        <label className="block text-xs font-semibold text-slate-300">Full Name</label>
                                        <input
                                          value={profileFullName}
                                          onChange={(e) => setProfileFullName(e.target.value)}
                                          placeholder="Full Name"
                                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white"
                                        />
                                      </div>

                                      <div className="space-y-1.5">
                                        <label className="block text-xs font-semibold text-slate-300">Phone Number</label>
                                        <input
                                          value={profilePhone}
                                          onChange={(e) => setProfilePhone(e.target.value)}
                                          placeholder="Phone Number"
                                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white"
                                        />
                                      </div>

                                      <div className="space-y-1.5">
                                        <label className="block text-xs font-semibold text-slate-300">Country</label>
                                        <input
                                          value={profileCountry}
                                          onChange={(e) => setProfileCountry(e.target.value)}
                                          placeholder="Country"
                                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white"
                                        />
                                      </div>

                                      <div className="space-y-1.5">
                                        <label className="block text-xs font-semibold text-slate-300">Email (locked)</label>
                                        <input
                                          readOnly
                                          value={user.email}
                                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16]/70 border border-white/10 text-xs text-slate-400 cursor-not-allowed"
                                        />
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => runAction("update_profile", { fullName: profileFullName, phone: profilePhone, country: profileCountry })}
                                      className="ufx-gold-btn px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                                    >
                                      <span>💾</span> Save Changes
                                    </button>
                                  </div>

                                  <div className="ufx-card rounded-2xl p-6 space-y-4">
                                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
                                      <span className="text-[#F5A623]">🛡</span> SECURITY
                                    </h3>
                                    <p className="text-xs text-slate-400 leading-relaxed">
                                      Your password, email, withdrawal addresses and PIN are protected by an email verification code. Manage them from Settings.
                                    </p>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                      <button
                                        type="button"
                                        onClick={() => setActiveTab("settings")}
                                        className="px-4 py-3 rounded-xl bg-[#090D16] hover:bg-[#0D1322] border border-white/10 hover:border-[#F5A623]/40 text-xs font-semibold text-slate-200 flex items-center gap-2.5 text-left transition cursor-pointer"
                                      >
                                        <span className="text-[#F5A623]">🔑</span> Change password
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => setActiveTab("settings")}
                                        className="px-4 py-3 rounded-xl bg-[#090D16] hover:bg-[#0D1322] border border-white/10 hover:border-[#F5A623]/40 text-xs font-semibold text-slate-200 flex items-center gap-2.5 text-left transition cursor-pointer"
                                      >
                                        <span className="text-[#F5A623]">✉</span> Change email
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => setActiveTab("settings")}
                                        className="px-4 py-3 rounded-xl bg-[#090D16] hover:bg-[#0D1322] border border-white/10 hover:border-[#F5A623]/40 text-xs font-semibold text-slate-200 flex items-center gap-2.5 text-left transition cursor-pointer"
                                      >
                                        <span className="text-[#F5A623]">🌐</span> Withdrawal addresses
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => setActiveTab("settings")}
                                        className="px-4 py-3 rounded-xl bg-[#090D16] hover:bg-[#0D1322] border border-white/10 hover:border-[#F5A623]/40 text-xs font-semibold text-slate-200 flex items-center gap-2.5 text-left transition cursor-pointer"
                                      >
                                        <span className="text-[#F5A623]">🔒</span> Withdrawal PIN
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

          {activeTab === "support" && (() => {
                            const list = Array.isArray(tickets) ? tickets : [];
                            const activeTicket =
                              list.find((t: any) => Number(t?.id) === Number(activeChatTicketId)) || null;
                            const isClosed =
                              String(activeTicket?.status || "").toLowerCase() === "closed" ||
                              String(activeTicket?.status || "").toLowerCase() === "resolved";
                            const threadMsgs = Array.isArray(activeTicket?.messages) ? activeTicket.messages : [];

                            const handleSendLiveMessage = async () => {
                              const text = liveChatInput.trim();
                              if (!activeTicket || (!text && !floatingChatImage) || isClosed || sendingLiveChat) return;
                              setSendingLiveChat(true);
                              try {
                                const res = await fetch("/api/dashboard/action", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  credentials: "include",
                                  body: JSON.stringify({
                                    action: "send_chat_message",
                                    ticketId: Number(activeTicket.id),
                                    message: text,
                                      attachmentUrl: floatingChatImage || "",
                                  }),
                                });
                                const json = await res.json();
                                if (!res.ok) {
                                  setToast({ type: "error", text: json?.error || "Could not send message." });
                                  return;
                                }
                                setLiveChatInput("");
                                    setFloatingChatImage("");
                                try {
                                  const rDash = await fetch("/api/dashboard", { cache: "no-store", credentials: "include" });
                                  const jDash = await rDash.json();
                                  if (rDash.ok && Array.isArray(jDash?.tickets)) {
                                    setTickets(jDash.tickets);
                                  }
                                } catch {}
                              } catch {
                                setToast({ type: "error", text: "Network error sending message." });
                              } finally {
                                setSendingLiveChat(false);
                              }
                            };

                            return (
                              <div className="space-y-6">
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                                  <div>
                                    <h2 className="text-2xl font-extrabold text-white">Support</h2>
                                    <p className="text-xs text-slate-400 mt-0.5">Chat with our team or browse the FAQ.</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setChatMinimized(false);
                                      setTicketModal(true);
                                    }}
                                    className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-auto"
                                  >
                                    <span>+</span> New message
                                  </button>
                                </div>

                                <div className="ufx-card rounded-2xl p-6 space-y-6">
                                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
                                    <span className="text-[#F5A623]">💬</span> YOUR CONVERSATIONS
                                  </h3>

                                  {list.length > 0 ? (
                                    <div className="space-y-3">
                                      {list.map((t: any, idx: number) => {
                                        const closedItem =
                                          String(t?.status || "").toLowerCase() === "closed" ||
                                          String(t?.status || "").toLowerCase() === "resolved";
                                        const isSelected = activeTicket && Number(activeTicket.id) === Number(t.id);
                                        const latestMsg =
                                          Array.isArray(t?.messages) && t.messages.length > 0
                                            ? t.messages[t.messages.length - 1]?.body
                                            : (t?.message || "");
                                        return (
                                          <button
                                            key={t?.id ?? idx}
                                            type="button"
                                            onClick={() => {
                                              setActiveChatTicketId(Number(t.id));
                                              setChatMinimized(false);
                                            }}
                                            className={`w-full text-left rounded-xl bg-[#090D16] hover:bg-[#0D1322] border p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 transition cursor-pointer ${
                                              isSelected ? "border-[#F5A623]" : "border-white/10 hover:border-[#F5A623]/40"
                                            }`}
                                          >
                                            <div>
                                              <p className="text-xs font-bold text-white">{t?.subject || `Ticket #${t?.id ?? idx + 1}`}</p>
                                              <p className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                                                {closedItem ? "Case resolved" : latestMsg}
                                              </p>
                                            </div>
                                            <span
                                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border self-start sm:self-center ${
                                                closedItem
                                                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                                                  : "bg-[#F5A623]/15 text-[#F5A623] border-[#F5A623]/30"
                                              }`}
                                            >
                                              {closedItem ? "Closed" : String(t?.status || "Open")}
                                            </span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <div className="py-12 px-4 flex flex-col items-center justify-center text-center space-y-3">
                                      <div className="w-12 h-12 rounded-2xl bg-[#F5A623]/10 border border-[#F5A623]/25 text-[#F5A623] flex items-center justify-center text-lg">
                                        💬
                                      </div>
                                      <div>
                                        <p className="text-sm font-bold text-white">No messages yet</p>
                                        <p className="text-xs text-slate-400 mt-1">Send us a message and we&apos;ll reply here.</p>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setChatMinimized(false);
                                          setTicketModal(true);
                                        }}
                                        className="ufx-gold-btn mt-1 px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                                      >
                                        <span>+</span> New message
                                      </button>
                                    </div>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                  <div className="ufx-card rounded-2xl p-5 space-y-3">
                                    <div className="w-10 h-10 rounded-xl bg-[#F5A623]/10 border border-[#F5A623]/25 text-[#F5A623] flex items-center justify-center text-sm">
                                      ✉
                                    </div>
                                    <div>
                                      <h4 className="text-sm font-bold text-white">Email</h4>
                                      <p className="text-xs text-slate-400 mt-0.5">support@ultimaxfx.com</p>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      setChatMinimized(false);
                                      if (list.length > 0 && !activeTicket) {
                                        setActiveChatTicketId(Number(list[0].id));
                                      } else if (list.length === 0) {
                                        setTicketModal(true);
                                      }
                                    }}
                                    className="ufx-card rounded-2xl p-5 space-y-3 text-left hover:border-[#F5A623]/40 transition cursor-pointer"
                                  >
                                    <div className="w-10 h-10 rounded-xl bg-[#F5A623]/10 border border-[#F5A623]/25 text-[#F5A623] flex items-center justify-center text-sm">
                                      💬
                                    </div>
                                    <div>
                                      <h4 className="text-sm font-bold text-white">In-app chat</h4>
                                      <p className="text-xs text-slate-400 mt-0.5">Replies within 24h</p>
                                    </div>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setOpenFaqIdx((prev: number | null) => (prev === null ? 0 : prev))}
                                    className="ufx-card rounded-2xl p-5 space-y-3 text-left hover:border-[#F5A623]/40 transition cursor-pointer"
                                  >
                                    <div className="w-10 h-10 rounded-xl bg-[#F5A623]/10 border border-[#F5A623]/25 text-[#F5A623] flex items-center justify-center text-sm">
                                      🛟
                                    </div>
                                    <div>
                                      <h4 className="text-sm font-bold text-white">Help centre</h4>
                                      <p className="text-xs text-slate-400 mt-0.5">Guides &amp; tutorials</p>
                                    </div>
                                  </button>
                                </div>

                                <div className="ufx-card rounded-2xl p-6 space-y-3">
                                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
                                    <span className="text-[#F5A623]">?</span> FREQUENTLY ASKED QUESTIONS
                                  </h3>
                                  {FAQ_ITEMS.map((item, idx) => (
                                    <div key={item.q} className="rounded-xl bg-[#090D16] border border-white/[0.07] overflow-hidden">
                                      <button
                                        type="button"
                                        onClick={() => setOpenFaqIdx(openFaqIdx === idx ? null : idx)}
                                        className="w-full px-4 py-3.5 text-left text-xs md:text-sm font-semibold text-white flex justify-between items-center cursor-pointer"
                                      >
                                        <span>{item.q}</span>
                                        <span className="text-[#F5A623] ml-3">{openFaqIdx === idx ? "−" : "⌄"}</span>
                                      </button>
                                      {openFaqIdx === idx && (
                                        <div className="px-4 pb-3.5 text-xs text-slate-300 border-t border-white/5 pt-2.5">
                                          {item.a}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>

                                {activeTicket && (
                                  <div className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2.5rem)] max-w-[390px] rounded-2xl bg-[#0B0F1A] border border-[#F5A623]/35 shadow-[0_20px_60px_rgba(0,0,0,0.75)] overflow-hidden flex flex-col" onClick={() => { if (chatMinimized) setChatMinimized(false); }}>
                                    <div className="px-4 py-3 bg-gradient-to-r from-[#111726] to-[#0B0F1A] border-b border-white/10 flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#F5A623] to-[#C87D0F] text-[#07090F] font-black text-xs flex items-center justify-center shrink-0">
                                          UFX
                                        </div>
                                        <div className="cursor-pointer min-w-0" onClick={() => setChatMinimized(false)}>
                                          <p className="text-xs font-extrabold text-white truncate">
                                            {activeTicket?.subject || "Live Support"}
                                          </p>
                                          <p className="text-[10px] text-emerald-400 flex items-center gap-1.5 truncate">
                                            <span className={`w-1.5 h-1.5 rounded-full ${isClosed ? "bg-slate-400" : "bg-emerald-400"}`} />
                                            <span>
                                              {isClosed
                                                ? "Case resolved · Chat closed"
                                                : "UltimaxFX Support · Online"}
                                            </span>
                                          </p>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1 shrink-0">
                                        <span
                                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                            isClosed
                                              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                                              : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                                          }`}
                                        >
                                          {isClosed ? "Closed" : "Open"}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => setChatMinimized((m) => !m)}
                                          className="w-7 h-7 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center text-xs cursor-pointer"
                                          title={chatMinimized ? "Expand chat" : "Minimize chat"}
                                        >
                                          {chatMinimized ? "▢" : "—"}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setActiveChatTicketId(null);
                                            setChatMinimized(false);
                                          }}
                                          className="w-7 h-7 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center text-xs cursor-pointer"
                                          title="Close chat box"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    </div>

                                    {!chatMinimized && (
                                      <>
                                        <div className="h-[310px] p-4 space-y-2.5 overflow-y-auto bg-[#070A12]/85">
                                          <div className="flex justify-center">
                                            <span className="px-2.5 py-0.5 rounded-full bg-white/5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                              TODAY
                                            </span>
                                          </div>

                                          {threadMsgs.map((m: any, idx: number) => {
                                            const role = String(m?.sender_role || "user").toLowerCase();
                                            const timeStr = m?.created_at
                                              ? new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                                              : "";
                                            if (role === "system") {
                                              return (
                                                <div key={m?.id ?? idx} className="my-2 flex justify-center">
                                                  <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-bold text-emerald-300">
                                                    ✓ {m?.body || "Case resolved"}
                                                  </div>
                                                </div>
                                              );
                                            }
                                            if (role === "admin") {
                                              return (
                                                <div key={m?.id ?? idx} className="flex justify-start">
                                                  <div className="max-w-[82%] rounded-2xl rounded-bl-sm bg-[#121929] border border-white/10 px-3.5 py-2 text-xs text-slate-100 space-y-0.5">
                                                    <p className="text-[10px] font-bold text-[#F5A623]">Admin Support</p>
                                                    {m?.attachment_url ? (
                                      <a href={String(m.attachment_url)} target="_blank" rel="noreferrer" className="block mb-1.5">
                                        <img src={String(m.attachment_url)} alt="Chat attachment" className="max-h-48 rounded-lg border border-white/15 object-contain bg-black/30" />
                                      </a>
                                    ) : (
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#121827]/80 border border-white/[0.07] text-[11px]">
        <span className="font-mono font-bold tracking-wide text-slate-300">NO SIGNALS</span>
        <span className="text-[10px] text-slate-400">
          {Number(user?.trading_pool ?? 0) < 50 ? "Deposit $50+ for Standard/Prime plan" : "Waiting for next signal"}
        </span>
      </div>
    )}
                                    {m?.body && m?.body !== "Screenshot" ? (
                                      <p className="whitespace-pre-wrap leading-relaxed">{m?.body}</p>
                                    ) : null}
                                                    {timeStr && <p className="text-[9px] text-slate-400 text-right">{timeStr}</p>}
                                                  </div>
                                                </div>
                                              );
                                            }
                                            return (
                                              <div key={m?.id ?? idx} className="flex justify-end">
                                                <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-gradient-to-r from-[#F5A623] to-[#E08E10] text-[#07090F] px-3.5 py-2 text-xs font-semibold space-y-0.5 shadow">
                                                  {m?.attachment_url ? (
                                      <a href={String(m.attachment_url)} target="_blank" rel="noreferrer" className="block mb-1.5">
                                        <img src={String(m.attachment_url)} alt="Chat attachment" className="max-h-48 rounded-lg border border-white/15 object-contain bg-black/30" />
                                      </a>
                                    ) : null}
                                    {m?.body && m?.body !== "Screenshot" ? (
                                      <p className="whitespace-pre-wrap leading-relaxed">{m?.body}</p>
                                    ) : null}
                                                  <p className="text-[9px] text-[#07090F]/80 text-right font-bold">
                                                    {timeStr} ✓
                                                  </p>
                                                </div>
                                              </div>
                                            );
                                          })}

                                          {isClosed && !threadMsgs.some((m: any) => String(m?.sender_role) === "system") && (
                                            <div className="my-2 flex justify-center">
                                              <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-bold text-emerald-300">
                                                ✓ Case resolved
                                              </div>
                                            </div>
                                          )}
                                        </div>

                                        <div className="p-3 bg-[#090D16] border-t border-white/10">
                                          {isClosed ? (
                                            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2.5 text-center text-[11px] font-bold text-emerald-300">
                                              Case resolved — This live chat is closed.
                                            </div>
                                          ) : (
                                            <div className="space-y-1">
                                              <div className="flex items-center gap-2 rounded-xl bg-[#0D1322] border border-white/15 px-3 py-1.5 focus-within:border-[#F5A623]/60">
                                                <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                                            {floatingChatImage && (
                                              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#090D16] border border-[#F5A623]/30 px-2.5 py-1.5">
                                                <div className="flex items-center gap-2 min-w-0">
                                                  <img src={floatingChatImage} alt="Selected file" className="w-8 h-8 rounded object-cover border border-white/10" />
                                                  <span className="text-[11px] text-slate-300 truncate">Screenshot / file attached</span>
                                                </div>
                                                <button
                                                  type="button"
                                                  onClick={() => setFloatingChatImage("")}
                                                  className="text-xs text-rose-300 hover:text-rose-200 font-bold px-1.5 cursor-pointer"
                                                >
                                                  ✕
                                                </button>
                                              </div>
                                            )}
                                            <div className="flex items-center gap-2">
                                              <label
                                                className="px-2.5 py-1.5 rounded-lg bg-[#090D16] hover:bg-[#111827] border border-white/15 text-[11px] font-bold text-slate-200 cursor-pointer inline-flex items-center gap-1 shrink-0"
                                                title="Attach screenshot or image"
                                              >
                                                <span>📎</span>
                                                <span>File</span>
                                                <input
                                                  type="file"
                                                  accept="image/*"
                                                  className="hidden"
                                                  onChange={(e) => {
                                                    const f = e.target.files?.[0];
                                                    if (!f) return;
                                                    if (f.size > 2600000) {
                                                      setToast({ type: "error", text: "Image must be under 2.5 MB." });
                                                      return;
                                                    }
                                                    const r = new FileReader();
                                                    r.onload = () => {
                                                      if (typeof r.result === "string") setFloatingChatImage(r.result);
                                                    };
                                                    r.readAsDataURL(f);
                                                    e.target.value = "";
                                                  }}
                                                />
                                              </label>
                                              <textarea
                                                  rows={1}
                                                  value={liveChatInput}
                                                  onChange={(e) => setLiveChatInput(e.target.value)}
                                                  onKeyDown={(e) => {
                                                    if (e.key === "Enter" && !e.shiftKey) {
                                                      e.preventDefault();
                                                      handleSendLiveMessage();
                                                    }
                                                  }}
                                                  placeholder="Type a message..."
                                                  className="flex-1 bg-transparent text-xs text-white placeholder:text-slate-500 resize-none focus:outline-none py-1"
                                                />
                                            </div>
                                          </div>
                                                <button
                                                  type="button"
                                                  disabled={sendingLiveChat || (!liveChatInput.trim() && !floatingChatImage)}
                                                  onClick={handleSendLiveMessage}
                                                  className="w-7 h-7 rounded-full bg-[#F5A623] text-[#07090F] font-black text-xs flex items-center justify-center cursor-pointer disabled:opacity-40"
                                                  title="Send message"
                                                >
                                                  ➤
                                                </button>
                                              </div>
                                              <p className="text-[10px] text-slate-500">
                                                Enter to send · Shift+Enter for a new line
                                              </p>
                                            </div>
                                          )}
                                        </div>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()}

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
                      <span className="text-emerald-400"><svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.07 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.89-9.89 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg></span>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">WHATSAPP CHANNEL</h3>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      Follow the official <strong className="text-white">UltimaxFX WhatsApp Channel</strong> for real-time Gold (XAUUSD) market updates, signal notifications, and platform announcements.
                    </p>
                  </div>
                  <a
                    href="https://whatsapp.com/channel/0029VbEN7OKFnSzC8lPTn72a"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.07 21.8h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.85 9.85 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.89-9.89 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"/></svg>
                    <span>Join WhatsApp Channel</span>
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
                      onClick={async () => {
                        if (!curPassword || !newPassword || newPassword.length < 6) {
                          return notify("error", "Enter current password and a new password (min 6 chars) first.");
                        }
                        if (newPassword !== confirmPassword) {
                          return notify("error", "New passwords do not match.");
                        }
                        try {
                          const res = await fetch("/api/dashboard/action", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "send_settings_otp",
                              userId: (user as any)?.id,
                              payload: { purpose: "change_password", currentPassword: curPassword, newPassword },
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok || !data?.ok) {
                            return notify("error", data?.error || "Failed to send verification code.");
                          }
                          setPwCodeSent(true);
                          notify("success", data.message || "6-digit verification code sent to your Gmail.");
                        } catch {
                          notify("error", "Network error while sending verification code.");
                        }
                      }}
                      className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>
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
                      onClick={async () => {
                        if (!newEmailInput.trim() || !newEmailInput.includes("@")) {
                          return notify("error", "Enter a valid new email address first.");
                        }
                        try {
                          const res = await fetch("/api/dashboard/action", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "send_settings_otp",
                              userId: (user as any)?.id,
                              payload: { purpose: "change_email", newEmail: newEmailInput.trim() },
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok || !data?.ok) return notify("error", data?.error || "Failed to send authorization code.");
                          setEmailChangeCodeSent(true);
                          notify("success", data.message || "6-digit authorization code sent to your current Gmail.");
                        } catch {
                          notify("error", "Network error while sending authorization code.");
                        }
                      }}
                      className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>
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
                  {!pinCodeSent ? (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!/^\d{4,6}$/.test(newPin.trim())) return notify("error", "Enter a 4–6 digit PIN first.");
                        if (newPin !== confirmPin) return notify("error", "PIN and Confirm PIN do not match.");
                        try {
                          const res = await fetch("/api/dashboard/action", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "send_settings_otp",
                              userId: (user as any)?.id,
                              payload: { purpose: "set_pin" },
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok || !data?.ok) return notify("error", data?.error || "Failed to send PIN verification code.");
                          setPinCodeSent(true);
                          notify("success", data.message || "6-digit verification code sent to your Gmail.");
                        } catch {
                          notify("error", "Network error while sending PIN verification code.");
                        }
                      }}
                      className="ufx-gold-btn px-4 py-2.5 rounded-xl text-xs inline-flex items-center gap-2 cursor-pointer"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" /></svg>
                      <span>Send code to set PIN</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <input maxLength={6} value={pinOtp} onChange={(e) => setPinOtp(e.target.value)} placeholder="6-digit code" className="px-3.5 py-2 rounded-xl bg-[#090D16] border border-white/15 text-xs font-mono text-white w-36" />
                      <button
                        type="button"
                        onClick={() => {
                          if (newPin !== confirmPin) return notify("error", "PIN and Confirm PIN do not match.");
                          runAction("set_pin", { pin: newPin, code: pinOtp }, () => {
                            setNewPin(""); setConfirmPin(""); setPinOtp(""); setPinCodeSent(false);
                          });
                        }}
                        className="ufx-gold-btn px-4 py-2 rounded-xl text-xs cursor-pointer"
                      >
                        Confirm PIN
                      </button>
                    </div>
                  )}
                </div>

                <div className="ufx-card rounded-2xl p-5 md:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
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

      <nav className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-[#090D16]  border-t border-[#F5A623]/20 px-2 py-1.5 flex items-center justify-around">
        {[
          { id: "dashboard" as TabId, label: "Home", icon: "⊞" },
          { id: "wallet" as TabId, label: "Wallet", icon: "💳" },
          { id: "signals" as TabId, label: "Signals", icon: "◉" },
          { id: "referrals" as TabId, label: "Team", icon: "👥" },
          { id: "profile" as TabId, label: "Profile", icon: "👤" },
        ].map((m) => {
          const isSignals = m.id === "signals";
          const isActive = activeTab === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => navigateTab(m.id)}
              className={`relative border-0 bg-transparent shadow-none flex flex-col items-center justify-center transition-all duration-300 cursor-pointer ${
                isSignals
                  ? `-translate-y-1.5 py-1.5 px-3.5 text-[11px] font-extrabold ${
                      isActive
                        ? "text-[#F5A623] scale-105"
                        : "text-[#F5A623]"
                    }`
                  : `py-1 px-3 rounded-xl text-[10px] font-bold ${isActive ? "text-[#F5A623]" : "text-slate-400"}`
              }`}
            >
              <span className={`${isSignals ? "text-lg leading-tight " : "text-base"}`}>{m.icon}</span>
              <span className={isSignals ? "tracking-wide leading-tight mt-0.5" : ""}>{m.label}</span>
            </button>
          );
        })}
      </nav>

      {fundModal.open && (
        <div className="fixed inset-0 z-50 bg-black/80  flex items-center justify-center p-4">
          <div className="ufx-card rounded-2xl max-w-md w-full p-6 space-y-4 border-[#F5A623]/45">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-white">Manual USDT Deposit</h3>
                <p className="text-[11px] text-slate-400">Select BEP20 or TRC20 network and submit payment details</p>
              </div>
              <button onClick={() => setFundModal({ ...fundModal, open: false })} className="text-slate-400 hover:text-white px-2 py-1">✕</button>
            </div>
            {!gatewaySettings.deposit_enabled ? (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-4 py-8 text-center text-sm font-extrabold text-rose-300">
                {gatewaySettings.deposit_off_message || "Temporarily deposit off"}
              </div>
            ) : (
              <>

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
                  onClick={() => copyText(depositNetwork === "BEP20" ? ((gatewaySettings as any).manual_address_bep20 || DEPOSIT_WALLET_BEP20) : ((gatewaySettings as any).manual_address_trc20 || DEPOSIT_WALLET_TRC20), `USDT (${depositNetwork}) address`)}
                  className="text-[#F5A623] font-bold hover:underline"
                >
                  Copy Address
                </button>
              </div>
              <div className="p-3 rounded-xl bg-[#090D16] border border-[#F5A623]/30 text-xs font-mono text-[#F5A623] break-all select-all">
                {depositNetwork === "BEP20" ? ((gatewaySettings as any).manual_address_bep20 || DEPOSIT_WALLET_BEP20) : ((gatewaySettings as any).manual_address_trc20 || DEPOSIT_WALLET_TRC20)}
              </div>
              <p className="text-[11px] text-amber-300/90">
                ⚠ Send only <strong>USDT</strong> via <strong>{depositNetwork === "BEP20" ? "BNB Smart Chain (BEP20)" : "Tron (TRC20)"}</strong>. Minimum deposit: ${Number(gatewaySettings.min_deposit || 20).toFixed(2)}.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Amount (USDT)</label>
                <input
                  type="number"
                  min={50}
                  value={depositAmount}
                  placeholder={`Min ${Number(gatewaySettings.min_deposit || 20).toFixed(2)}`}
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
              disabled={submitting || Number(depositAmount) < Number(gatewaySettings.min_deposit || 20) || !depositHash.trim()}
              onClick={() => {
                if (Number(depositAmount) < Number(gatewaySettings.min_deposit || 20) || !depositHash.trim()) {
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
              className={`ufx-gold-btn w-full py-3 rounded-xl text-xs ${(submitting || Number(depositAmount) < Number(gatewaySettings.min_deposit || 20) || !depositHash.trim()) ? "opacity-45 cursor-not-allowed pointer-events-none" : ""}`}
            >
              {submitting ? "Depositing..." : "Deposit"}
            </button>
              </>
            )}
          </div>
        </div>
      )}

            {withdrawModal && (() => {
        const activeWdLocks = (Array.isArray(locks) ? locks : []).filter(
          (l: any) =>
            String(l?.status || "Active").toLowerCase() === "active" &&
            (!l?.unlock_at || Date.parse(String(l.unlock_at)) > Date.now())
        );
        const totalWdLocked = activeWdLocks.reduce((sum: number, l: any) => sum + Number(l?.amount || 0), 0);
        const earliestUnlockMs = activeWdLocks.reduce((min: number, l: any) => {
          const ms = l?.unlock_at ? Date.parse(String(l.unlock_at)) : NaN;
          if (!Number.isFinite(ms)) return min;
          return min === 0 || ms < min ? ms : min;
        }, 0);
        const unlockDateLabel = earliestUnlockMs
          ? new Date(earliestUnlockMs).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })
          : "";
        const unlockedProfit = Number(user.withdrawable_balance || 0);
        const unlockedPool = Number(user.trading_pool || 0);
        const fullyLocked = totalWdLocked > 0 && unlockedProfit < 20 && unlockedPool < 20;

          return (
            <div className="fixed inset-0 z-50 bg-black/80  flex items-center justify-center p-4" onClick={() => setWithdrawModal(false)}>
              <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/45 max-w-md w-full p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <h3 className="text-base font-extrabold text-white">Withdraw USDT (BEP20)</h3>
                  <button type="button" onClick={() => setWithdrawModal(false)} className="px-2.5 py-1 rounded-lg bg-white/5 text-slate-300 text-xs cursor-pointer">✕</button>
                </div>
                {!gatewaySettings.withdrawal_enabled ? (
                  <div className="py-10 text-center text-sm font-extrabold text-rose-300">
                    {gatewaySettings.withdrawal_off_message || "Temporarily withdrawal off"}
                  </div>
                ) : (
                  <>
                    {totalWdLocked > 0 && (
                      <div className="rounded-xl bg-amber-500/12 border border-amber-400/40 p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-amber-300 flex items-center gap-1.5">
                            <span>🔒</span>
                            <span>Compounding Lock Active</span>
                          </span>
                          <span className="font-mono font-bold text-amber-200">${totalWdLocked.toFixed(2)} Locked</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {fullyLocked
                            ? `Your entire balance ($${totalWdLocked.toFixed(2)}) is locked in auto-compounding. Withdrawals are locked until ${unlockDateLabel || "term completion"}.`
                            : `$${totalWdLocked.toFixed(2)} is locked in compounding until ${unlockDateLabel || "term completion"}. Only your unlocked balance below can be withdrawn right now.`}
                        </p>
                        <div className="flex items-center justify-between pt-1 text-[11px] font-mono text-slate-300 border-t border-white/10">
                          <span>Unlocked Profit: <strong className="text-emerald-400">${unlockedProfit.toFixed(2)}</strong></span>
                          <span>Unlocked Pool: <strong className="text-white">${unlockedPool.toFixed(2)}</strong></span>
                        </div>
                      </div>
                    )}
                    {fullyLocked ? (
                      <div className="space-y-3 pt-1">
                        <button type="button" disabled className="w-full py-3 rounded-xl bg-white/5 border border-amber-400/30 text-amber-300 text-xs font-extrabold cursor-not-allowed">
                          🔒 Withdrawals Locked Until {unlockDateLabel || "Term End"}
                        </button>
                        <button type="button" onClick={() => setWithdrawModal(false)} className="w-full py-2.5 rounded-xl bg-[#090D16] hover:bg-white/5 border border-white/10 text-slate-300 text-xs font-semibold cursor-pointer">
                          Close
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <button type="button" onClick={() => setWithdrawSource("profit")} className={`p-3 rounded-xl border text-left cursor-pointer ${withdrawSource === "profit" ? "border-[#F5A623] bg-[#F5A623]/15" : "border-white/10"}`}>
                            <p className="font-bold text-white">Profit (0% fee)</p>
                            <p className="text-[10px] font-mono text-emerald-400 mt-0.5">${unlockedProfit.toFixed(2)} avail</p>
                          </button>
                          <button type="button" onClick={() => setWithdrawSource("capital")} className={`p-3 rounded-xl border text-left cursor-pointer ${withdrawSource === "capital" ? "border-[#F5A623] bg-[#F5A623]/15" : "border-white/10"}`}>
                            <p className="font-bold text-white">Capital (20% bot fee)</p>
                            <p className="text-[10px] font-mono text-slate-300 mt-0.5">${unlockedPool.toFixed(2)} avail</p>
                          </button>
                        </div>
                        <input type="number" value={withdrawAmount} onChange={(e) => { setWithdrawError(""); setWithdrawAmount(e.target.value); }} placeholder={`Amount (Min $${Number(gatewaySettings.min_withdrawal || 20)})`} className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs font-mono text-white" />
                        <input type="password" maxLength={6} value={withdrawPin} onChange={(e) => { setWithdrawError(""); setWithdrawPin(e.target.value); }} placeholder="Withdrawal PIN" className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs text-white" />
                        {withdrawError && (
                          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3.5 py-2.5 text-xs font-bold text-rose-300 flex items-center gap-2">
                            <span>⚠️</span>
                            <span>{withdrawError}</span>
                          </div>
                        )}
                        <button type="button" onClick={async () => {
                          setWithdrawError("");
                          if (!gatewaySettings.withdrawal_enabled) {
                            setWithdrawError(gatewaySettings.withdrawal_off_message || "Temporarily withdrawal off");
                            return;
                          }
                          if (Number(withdrawAmount) < Number(gatewaySettings.min_withdrawal || 20)) {
                            setWithdrawError(`Minimum withdrawal is $${Number(gatewaySettings.min_withdrawal || 20)}.`);
                            return;
                          }
                          if (!user.email_verified || user.kyc_status !== "Verified") {
                            setWithdrawError("Complete Email & Identity Verification (2/2) before withdrawing.");
                            return;
                          }
                          if (!user.withdrawal_wallet) {
                            setWithdrawError("Set USDT (BEP20) wallet in Settings first.");
                            return;
                          }
                          if (!withdrawPin.trim()) {
                            setWithdrawError("Enter your Withdrawal PIN.");
                            return;
                          }
                          try {
                            const res = await fetch("/api/dashboard/action", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "withdraw_request", payload: { amount: withdrawAmount, source: withdrawSource, pin: withdrawPin } }),
                            });
                            const data = await res.json().catch(() => ({}));
                            if (!res.ok || data?.error) {
                              setWithdrawError(data?.error || "Withdrawal failed.");
                              return;
                            }
                            setWithdrawError("");
                            setWithdrawAmount("");
                            setWithdrawPin("");
                            setWithdrawModal(false);
                            notify("success", data?.message || "Withdrawal request submitted.");
                          } catch {
                            setWithdrawError("Network error while submitting withdrawal.");
                          }
                        }} className="ufx-gold-btn w-full py-3 rounded-xl text-xs font-extrabold cursor-pointer">Submit Withdrawal</button>
                      </>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })()}

      {compoundModal && (
        <div className="fixed inset-0 z-50 bg-black/80  flex items-center justify-center p-4" onClick={() => setCompoundModal(false)}>
          <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/45 max-w-md w-full p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-white">Lock in Compounding</h3>
                <p className="text-[11px] text-slate-400">Auto-reinvest profits &amp; lock term for {compoundTerm} days</p>
              </div>
              <button type="button" onClick={() => setCompoundModal(false)} className="px-2.5 py-1 rounded-lg bg-white/5 text-slate-300 text-xs cursor-pointer">✕</button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Select Lock Duration</label>
              <div className="grid grid-cols-5 gap-2">
                {[30, 90, 120, 180, 365].map((d) => (
                  <button
                    type="button"
                    key={d}
                    onClick={() => setCompoundTerm(d)}
                    className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
                      compoundTerm === d
                        ? "ufx-gold-btn text-[#07090F]"
                        : "bg-[#090D16] text-slate-300 border border-white/10 hover:border-[#F5A623]/40"
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#090D16] border border-white/10 p-3 flex items-center justify-between text-xs">
              <div>
                <p className="text-[10px] uppercase text-slate-400">Trading Pool Available</p>
                <p className="font-mono font-bold text-[#F5A623] mt-0.5">${Number(user.trading_pool || 0).toFixed(2)}</p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase text-slate-400">Available Profit</p>
                <p className="font-mono font-bold text-emerald-400 mt-0.5">${Number(user.withdrawable_balance || 0).toFixed(2)}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Lock Amount ($)</span>
                <button
                  type="button"
                  onClick={() => setCompoundAmount(String(Number(user.trading_pool || 0)))}
                  className="text-[#F5A623] font-bold hover:underline cursor-pointer"
                >
                  Max Pool
                </button>
              </div>
              <input
                type="number"
                min="1"
                step="0.01"
                value={compoundAmount}
                onChange={(e) => setCompoundAmount(e.target.value)}
                placeholder="Amount ($)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#090D16] border border-white/15 text-xs font-mono text-white"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                runAction(
                  "compound_lock",
                  { amount: compoundAmount, termDays: compoundTerm, source: "pool" },
                  () => setCompoundModal(false)
                )
              }
              className="ufx-gold-btn w-full py-3 rounded-xl text-xs font-extrabold cursor-pointer"
            >
              Confirm Lock ({compoundTerm}d)
            </button>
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
