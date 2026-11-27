export type AdminPageId =
  | "overview"
  | "users"
  | "deposits"
  | "verifications"
  | "referrals"
  | "withdrawals"
  | "trades" | "chart-controller" | "builder";

export interface AdminUser {
  id: number;
  full_name: string;
  username: string;
  email: string;
  phone: string;
  country: string;
  referral_code: string;
  referred_by: string | null;
  trading_pool: number;
  withdrawable_balance: number;
  total_earnings: number;
  profit_earnings: number;
  bonuses: number;
  total_deposited: number;
  total_withdrawn: number;
  email_verified: boolean;
  kyc_status: string;
  kyc_doc_type: string;
  kyc_doc_number: string;
  withdrawal_wallet: string;
  ultimax_ai_enabled: boolean;
  is_blocked: boolean;
  created_at: string;
}

export interface AdminTx {
  id: number;
  user_id: number;
  type: string;
  amount: number;
  status: string;
  description: string;
  tx_hash: string;
  network: string;
  created_at: string;
  username?: string;
  email?: string;
  referral_code?: string;
  referred_by?: string | null;
}

export interface AdminStats {
  totalUsers: number;
  totalPool: number;
  totalDeposited: number;
  totalBonuses: number;
  pendingDeposits: number;
  pendingKyc: number;
  referredUsersCount: number;
}

export interface AdminPayload {
  stats: AdminStats;
  users: AdminUser[];
  transactions: AdminTx[];
}

export const EMPTY_ADMIN_PAYLOAD: AdminPayload = {
  stats: {
    totalUsers: 0,
    totalPool: 0,
    totalDeposited: 0,
    totalBonuses: 0,
    pendingDeposits: 0,
    pendingKyc: 0,
    referredUsersCount: 0,
  },
  users: [],
  transactions: [],
};
