import { NextRequest, NextResponse } from "next/server";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function POST(req: NextRequest) {
  try {
    const { action, userId, payload } = await req.json();
    if (!userId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

    const uRes = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [userId]);
    if (uRes.rows.length === 0) return NextResponse.json({ error: "User not found." }, { status: 404 });
    const user = uRes.rows[0];

    if (action === "deposit_request") {
      const amount = Number(payload?.amount || 0);
      const txHash = String(payload?.txHash || "").trim();
      const boostTier = String(payload?.boostTier || "Standard Pool");
      const net = String(payload?.network || "BEP20").toUpperCase() === "TRC20" ? "TRC20" : "BEP20";
      if (amount < 50) return NextResponse.json({ error: "Minimum USDT deposit is $50.00." }, { status: 400 });
      if (!txHash) return NextResponse.json({ error: "Transaction Hash / TXID is required." }, { status: 400 });
      await pool.query(
        "INSERT INTO ufx_transactions (user_id, type, description, amount, status, tx_hash) VALUES ($1,$2,$3,$4,$5,$6)",
        [userId, "Deposit", `Manual USDT (${net}) Pool Funding — ${boostTier}`, amount, "Pending Confirmation", txHash || null]
      );
      return NextResponse.json({ ok: true, message: `Deposit request of $${amount.toFixed(2)} USDT (BEP20) logged.` });
    }

    if (action === "withdraw_request") {
      const amount = Number(payload?.amount || 0);
      const source = payload?.source === "capital" ? "capital" : "profit";
      const pin = String(payload?.pin || "").trim();
      if (!user.email_verified || user.kyc_status !== "Verified") {
        return NextResponse.json({ error: "Complete Email & Identity Verification (2/2) before withdrawing." }, { status: 400 });
      }
      if (!user.withdrawal_wallet) return NextResponse.json({ error: "Set USDT (BEP20) wallet in Settings first." }, { status: 400 });
      if (!user.withdrawal_pin || user.withdrawal_pin !== pin) return NextResponse.json({ error: "Invalid Withdrawal PIN." }, { status: 400 });
      if (amount < 20) return NextResponse.json({ error: "Minimum withdrawal is $20.00 USDT." }, { status: 400 });

      const avail = source === "capital" ? Number(user.trading_pool || 0) : Number(user.withdrawable_balance || 0);
      if (amount > avail) return NextResponse.json({ error: "Insufficient balance." }, { status: 400 });

      const fee = source === "capital" ? amount * 0.2 : 0;
      const net = amount - fee;

      if (source === "capital") {
        await pool.query("UPDATE users SET trading_pool = trading_pool - $1, total_withdrawn = total_withdrawn + $2 WHERE id = $3", [amount, net, userId]);
      } else {
        await pool.query("UPDATE users SET withdrawable_balance = withdrawable_balance - $1, total_withdrawn = total_withdrawn + $2 WHERE id = $3", [amount, net, userId]);
      }
      await pool.query(
        "INSERT INTO ufx_transactions (user_id, type, description, amount, status) VALUES ($1,$2,$3,$4,$5)",
        [userId, "Withdrawal", source === "capital" ? `Capital Withdrawal (Net $${net.toFixed(2)} after 20% bot fee)` : `Profit Withdrawal ($${net.toFixed(2)} — 0% fee)`, -amount, "Processing"]
      );
      return NextResponse.json({ ok: true, message: `Withdrawal of $${net.toFixed(2)} USDT queued.` });
    }

    if (action === "compound_lock") {
      const amount = Number(payload?.amount || 0);
      const termDays = Number(payload?.termDays || 30);
      if (![30, 90, 120, 180, 365].includes(termDays)) return NextResponse.json({ error: "Invalid lock term." }, { status: 400 });
      if (amount <= 0 || amount > Number(user.withdrawable_balance || 0)) return NextResponse.json({ error: "Insufficient withdrawable profit." }, { status: 400 });
      await pool.query("UPDATE users SET withdrawable_balance = withdrawable_balance - $1, trading_pool = trading_pool + $1 WHERE id = $2", [amount, userId]);
      await pool.query("INSERT INTO ufx_compounding_locks (user_id, amount, term_days, unlock_at) VALUES ($1,$2,$3, NOW() + ($4 || ' days')::interval)", [userId, amount, termDays, String(termDays)]);
      await pool.query("INSERT INTO ufx_transactions (user_id, type, description, amount, status) VALUES ($1,$2,$3,$4,$5)", [userId, "Compound", `Compounded $${amount.toFixed(2)} (${termDays} days)`, amount, "Completed"]);
      return NextResponse.json({ ok: true, message: `$${amount.toFixed(2)} compounded for ${termDays} days.` });
    }

    if (action === "toggle_ai") {
      if (Number(user.trading_pool || 0) <= 0) return NextResponse.json({ error: "Fund your pool first." }, { status: 400 });
      const next = !user.ultimax_ai_enabled;
      await pool.query("UPDATE users SET ultimax_ai_enabled = $1 WHERE id = $2", [next, userId]);
      return NextResponse.json({ ok: true, message: next ? "UltimaxAI activated." : "UltimaxAI paused." });
    }

    if (action === "verify_email") {
      if (String(payload?.code || "").trim().length !== 6) return NextResponse.json({ error: "Enter 6-digit code." }, { status: 400 });
      await pool.query("UPDATE users SET email_verified = TRUE WHERE id = $1", [userId]);
      return NextResponse.json({ ok: true, message: "Email verified!" });
    }

    if (action === "submit_kyc") {
      const docNumber = String(payload?.docNumber || "").trim();
      if (!docNumber) return NextResponse.json({ error: "Document number required." }, { status: 400 });
      await pool.query("UPDATE users SET kyc_status = 'Pending Review', kyc_doc_type = $1, kyc_doc_number = $2 WHERE id = $3", [String(payload?.docType || "Passport"), docNumber, userId]);
      return NextResponse.json({ ok: true, message: "KYC submitted for review." });
    }

    if (action === "update_profile") {
      await pool.query(
        "UPDATE users SET full_name = COALESCE(NULLIF($1,''), full_name), phone = COALESCE(NULLIF($2,''), phone), country = COALESCE(NULLIF($3,''), country) WHERE id = $4",
        [String(payload?.fullName || "").trim(), String(payload?.phone || "").trim(), String(payload?.country || "").trim(), userId]
      );
      return NextResponse.json({ ok: true, message: "Profile updated." });
    }

    if (action === "set_wallet") {
      if (user.withdrawal_wallet) return NextResponse.json({ error: "Wallet is already locked." }, { status: 400 });
      const wallet = String(payload?.wallet || "").trim();
      if (!/^0x[a-fA-F0-9]{40}$/.test(wallet)) return NextResponse.json({ error: "Enter valid 0x... BEP20 address." }, { status: 400 });
      await pool.query("UPDATE users SET withdrawal_wallet = $1, withdrawal_wallet_label = $2 WHERE id = $3", [wallet, String(payload?.label || "BEP20").trim(), userId]);
      return NextResponse.json({ ok: true, message: "BEP20 wallet saved & locked." });
    }

    if (action === "set_pin") {
      if (user.withdrawal_pin) return NextResponse.json({ error: "PIN already set." }, { status: 400 });
      const pin = String(payload?.pin || "").trim();
      if (!/^\d{4,6}$/.test(pin)) return NextResponse.json({ error: "PIN must be 4–6 digits." }, { status: 400 });
      await pool.query("UPDATE users SET withdrawal_pin = $1 WHERE id = $2", [pin, userId]);
      return NextResponse.json({ ok: true, message: "Withdrawal PIN saved." });
    }

    if (action === "toggle_2fa") {
      const next = !user.two_fa_enabled;
      await pool.query("UPDATE users SET two_fa_enabled = $1 WHERE id = $2", [next, userId]);
      return NextResponse.json({ ok: true, message: next ? "2FA enabled." : "2FA disabled." });
    }

    if (action === "update_notifications") {
      await pool.query("UPDATE users SET notify_email = $1, notify_payout = $2, notify_referral = $3 WHERE id = $4", [Boolean(payload?.notify_email), Boolean(payload?.notify_payout), Boolean(payload?.notify_referral), userId]);
      return NextResponse.json({ ok: true, message: "Preferences saved." });
    }

    if (action === "create_ticket") {
      const subject = String(payload?.subject || "").trim();
      const message = String(payload?.message || "").trim();
      if (!subject || !message) return NextResponse.json({ error: "Subject & message required." }, { status: 400 });
      await pool.query("INSERT INTO ufx_support_tickets (user_id, subject, message) VALUES ($1,$2,$3)", [userId, subject, message]);
      return NextResponse.json({ ok: true, message: "Support message sent." });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Action error" }, { status: 500 });
  }
}
