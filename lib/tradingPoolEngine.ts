export type SignalTier = "NO_PLAN" | "STANDARD" | "PRIME";

export interface PoolAccountState {
  tradingPool: number;
  availableBalance: number;
  poolTarget: number;
}

export interface TradeHistoryEntry {
  tradeId: number | string;
  symbol: string;
  side: "BUY" | "SELL" | string;
  realizedPnl: number;
  tradingPoolAfter: number;
  availableBalanceAfter: number;
  poolTargetAfter: number;
  closedAt: string;
  source: "USER_CLOSE" | "ADMIN_OVERRIDE" | "DEPOSIT";
}

export interface PoolEngineOutput {
  state: PoolAccountState;
  tier: SignalTier;
  historyEntry: TradeHistoryEntry;
}

const r2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

export function getSignalTier(tradingPool: number): SignalTier {
  const p = Number(tradingPool) || 0;
  if (p >= 1000) return "PRIME";
  if (p >= 50) return "STANDARD";
  return "NO_PLAN";
}

export function runTradingPoolEngine(params: {
  current: PoolAccountState;
  action: "DEPOSIT" | "TRADE_CLOSE" | "ADMIN_SET";
  amount: number;
  tradeMeta?: {
    tradeId?: number | string;
    symbol?: string;
    side?: string;
    adminAvailableBalance?: number;
    adminPoolTarget?: number;
  };
}): PoolEngineOutput {
  let pool = Math.max(0, r2(params.current.tradingPool));
  let avail = Math.max(0, r2(params.current.availableBalance));
  let target = Math.max(0, r2(params.current.poolTarget || pool));
  const val = r2(params.amount);

  if (params.action === "DEPOSIT") {
    const dep = Math.max(0, val);
    pool = r2(pool + dep);
    target = r2(target + dep);
  } else if (params.action === "TRADE_CLOSE") {
    if (val >= 0) {
      const needForTarget = Math.max(0, r2(target - pool));
      const toPool = Math.min(val, needForTarget);
      const toAvail = r2(val - toPool);
      pool = r2(pool + toPool);
      avail = r2(avail + toAvail);
    } else {
      const loss = Math.abs(val);
      const fromAvail = Math.min(avail, loss);
      avail = r2(avail - fromAvail);
      const remainingLoss = r2(loss - fromAvail);
      if (remainingLoss > 0) {
        pool = Math.max(0, r2(pool - remainingLoss));
      }
    }
  } else if (params.action === "ADMIN_SET") {
    pool = Math.max(0, val);
    avail =
      params.tradeMeta?.adminAvailableBalance !== undefined
        ? Math.max(0, r2(params.tradeMeta.adminAvailableBalance))
        : avail;
    target =
      params.tradeMeta?.adminPoolTarget !== undefined
        ? Math.max(0, r2(params.tradeMeta.adminPoolTarget))
        : Math.max(pool, target);
  }

  const nextState: PoolAccountState = {
    tradingPool: pool,
    availableBalance: avail,
    poolTarget: target,
  };

  return {
    state: nextState,
    tier: getSignalTier(pool + avail),
    historyEntry: {
      tradeId: params.tradeMeta?.tradeId ?? Date.now(),
      symbol: params.tradeMeta?.symbol ?? "XAUUSD",
      side: params.tradeMeta?.side ?? "BUY",
      realizedPnl: params.action === "TRADE_CLOSE" ? val : 0,
      tradingPoolAfter: pool,
      availableBalanceAfter: avail,
      poolTargetAfter: target,
      closedAt: new Date().toISOString(),
      source:
        params.action === "DEPOSIT"
          ? "DEPOSIT"
          : params.action === "ADMIN_SET"
          ? "ADMIN_OVERRIDE"
          : "USER_CLOSE",
    },
  };
}
