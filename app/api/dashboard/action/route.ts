import { isWeekendMarketClosed } from "@/lib/marketSchedule";
import { activateOrAddUltimaxAi, syncUltimaxAiForUser } from "@/lib/ultimaxAiEngine";
import { NextRequest, NextResponse } from "next/server";
import { getGatewaySettings } from "@/app/api/admin/gateway/route";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

function resolveSessionUserId(req: NextRequest, bodyUserId: unknown): number {
  const names = ["ultimaxfx_session", "ultimax_session", "session", "token", "auth_token", "user_session"];
  for (const n of names) {
    const raw = req.cookies.get(n)?.value?.trim();
    if (!raw) continue;
    if (/^\d+$/.test(raw)) return Number(raw);
    try {
      if (raw.includes(".")) {
        const p = JSON.parse(Buffer.from(raw.split(".")[1], "base64url").toString("utf8"));
        const id = Number(p?.id || p?.userId || p?.sub);
        if (Number.isFinite(id) && id > 0) return id;
      }
      const parsed = JSON.parse(decodeURIComponent(raw));
      if (typeof parsed === "number" && Number.isFinite(parsed) && parsed > 0) return parsed;
      const id = Number(parsed?.id || parsed?.userId);
      if (Number.isFinite(id) && id > 0) return id;
    } catch {}
  }
  return Number(bodyUserId) || 0;
}

export async function POST(req: NextRequest) {

    await pool.query(`
      CREATE TABLE IF NOT EXISTS ufx_user_logs (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        action_type VARCHAR(60) NOT NULL,
        details TEXT NOT NULL,
        actor VARCHAR(40) DEFAULT 'User',
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);
    const logUserEvent = async (targetUserId: number, actionType: string, details: string, actor = "User") => {
      await pool.query(
        "INSERT INTO ufx_user_logs (user_id, action_type, details, actor, created_at) VALUES ($1, $2, $3, $4, NOW())",
        [targetUserId, actionType, details, actor]
      );
    };

  try {
    const body = await req.json();
    const action = body?.action;
    const payload = body?.payload;
    const userId = resolveSessionUserId(req, body?.userId);
    if (!userId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

    const weekendAllowedActions = new Set(["deposit_request", "mark_notifications_read", "save_dashboard_state", "share_referral", "claim_referral", "verify_email", "submit_kyc", "update_profile", "set_wallet", "send_settings_otp", "change_password", "change_email", "toggle_2fa", "update_prefs", "set_pin", "update_notifications"]);
    if (isWeekendMarketClosed() && !weekendAllowedActions.has(String(action || ""))) {
      return NextResponse.json({ ok: false, error: "Market closed" }, { status: 403 });
    }

    
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ufx_settings_otps (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        purpose VARCHAR(60) NOT NULL,
        target_email VARCHAR(255) NOT NULL,
        code_hash VARCHAR(255) NOT NULL,
        attempts INTEGER DEFAULT 0,
        expires_at TIMESTAMP NOT NULL,
        consumed_at TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    const sendBrevoOtpEmail = async (toEmail: string, otpCode: string, purposeLabel: string) => {
      const host = process.env.BREVO_SMTP_HOST || "smtp-relay.brevo.com";
      const port = Number(process.env.BREVO_SMTP_PORT || 587);
      const userSmtp = process.env.BREVO_SMTP_USER || "";
      const passSmtp = process.env.BREVO_SMTP_PASS || "";
      const fromEmail = process.env.BREVO_SENDER_EMAIL || "no-reply@ultimaxfx.com";
      const fromName = process.env.BREVO_SENDER_NAME || "UltimaxFX Security";
      if (!userSmtp || !passSmtp) {
        throw new Error("Brevo SMTP credentials are missing in .env");
      }
      const nodemailer = (await import("nodemailer")).default;
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user: userSmtp, pass: passSmtp },
      });
      await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to: toEmail,
        subject: `${otpCode} is your UltimaxFX verification code`,
        text: `Your UltimaxFX verification code for ${purposeLabel} is ${otpCode}. It expires in 10 minutes. If you did not request this, ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#0b101b;color:#f8fafc;border-radius:12px;border:1px solid rgba(255,255,255,0.1)">
          <h2 style="margin:0 0 12px;color:#f5a623">UltimaxFX Security Code</h2>
          <p style="margin:0 0 16px;color:#cbd5e1;font-size:14px">Use the 6-digit code below to confirm <strong>${purposeLabel}</strong> on your account:</p>
          <div style="font-size:28px;font-weight:700;letter-spacing:6px;padding:14px 20px;background:#111827;border-radius:8px;text-align:center;color:#ffffff;margin-bottom:16px">${otpCode}</div>
          <p style="margin:0;color:#94a3b8;font-size:12px">This code expires in 10 minutes. Never share this code with anyone.</p>
        </div>`,
      });
    };

    const verifyAndConsumeOtp = async (targetUserId: number, purpose: string, rawCode: string) => {
      const code = String(rawCode || "").trim();
      if (!/^\d{6}$/.test(code)) {
        return { ok: false, error: "Enter a valid 6-digit verification code." };
      }
      const crypto = await import("crypto");
      const hash = crypto.createHash("sha256").update(`${targetUserId}:${purpose}:${code}`).digest("hex");
      const res = await pool.query(
        `SELECT id, code_hash, attempts, expires_at, consumed_at
         FROM ufx_settings_otps
         WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL
         ORDER BY id DESC LIMIT 1`,
        [targetUserId, purpose]
      );
      if (!res.rows.length) {
        return { ok: false, error: "No active verification code found. Click Send code first." };
      }
      const row = res.rows[0];
      if (new Date(row.expires_at).getTime() < Date.now()) {
        return { ok: false, error: "Verification code expired. Please request a new code." };
      }
      if (Number(row.attempts || 0) >= 5) {
        return { ok: false, error: "Too many invalid attempts. Please request a new code." };
      }
      if (row.code_hash !== hash) {
        await pool.query("UPDATE ufx_settings_otps SET attempts = attempts + 1 WHERE id = $1", [row.id]);
        return { ok: false, error: "Invalid verification code. Please check your Gmail and try again." };
      }
      await pool.query("UPDATE ufx_settings_otps SET consumed_at = NOW() WHERE id = $1", [row.id]);
      return { ok: true };
    };

    const uRes = await pool.query("SELECT * FROM users WHERE id = $1 LIMIT 1", [userId]);
    if (uRes.rows.length === 0) return NextResponse.json({ error: "User not found." }, { status: 404 });
    const user = uRes.rows[0];

    if (action === "deposit_request") {
      const amount = Number(payload?.amount || 0);
      const txHash = String(payload?.txHash || "").trim();
      const rawTier = String(payload?.boostTier || "Standard Pool").trim() || "Standard Pool";
      const boostTier = rawTier.replace(/^manual\s+/i, "");
      const net = ["BEP20", "TRC20"].includes(String(payload?.network || "").toUpperCase())
        ? String(payload?.network).toUpperCase()
        : "BEP20";
      const gw = await getGatewaySettings();
      if (!gw.deposit_enabled) {
        return NextResponse.json({ error: gw.deposit_off_message || "Temporarily deposit off" }, { status: 400 });
      }
      if (amount < Number(gw.min_deposit || 20)) {
        return NextResponse.json({ error: `Minimum USDT deposit is $${Number(gw.min_deposit || 20).toFixed(2)}.` }, { status: 400 });
      }
      if (!txHash) {
        return NextResponse.json({ error: "Transaction hash / TXID is required." }, { status: 400 });
      }
      await pool.query(`
        CREATE TABLE IF NOT EXISTS transactions (
          id SERIAL PRIMARY KEY,
          user_id INTEGER,
          type TEXT NOT NULL,
          amount NUMERIC NOT NULL,
          status TEXT DEFAULT 'Pending',
          description TEXT DEFAULT '',
          tx_hash TEXT DEFAULT '',
          network TEXT DEFAULT 'BEP20',
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);
      await pool.query("ALTER TABLE transactions ADD COLUMN IF NOT EXISTS tx_hash TEXT DEFAULT '', ADD COLUMN IF NOT EXISTS network TEXT DEFAULT 'BEP20'");
      await pool.query(
        "INSERT INTO transactions (user_id, type, amount, status, description, tx_hash, network) VALUES ($1, 'Deposit', $2, 'Pending', $3, $4, $5)",
        [userId, amount, `${boostTier} — USDT (${net})`, txHash, net]
      );
      await pool.query(
        "INSERT INTO ufx_transactions (user_id, type, description, amount, status) VALUES ($1, $2, $3, $4, $5)",
        [userId, "Deposit", `${boostTier} (${net}) — TX: ${txHash}`, amount, "Pending"]
      );
      return NextResponse.json({
        ok: true,
        message: `Deposit request of $${amount.toFixed(2)} USDT (${net}) submitted as Pending for admin approval.`,
      });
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
      const gwWd = await getGatewaySettings();
      if (!gwWd.withdrawal_enabled) {
        return NextResponse.json({ error: gwWd.withdrawal_off_message || "Temporarily withdrawal off" }, { status: 400 });
      }
      if (amount < Number(gwWd.min_withdrawal || 20)) {
        return NextResponse.json({ error: `Minimum withdrawal is $${Number(gwWd.min_withdrawal || 20).toFixed(2)} USDT.` }, { status: 400 });
      }

      const aiPlan = await syncUltimaxAiForUser(pool, Number(userId)).catch(() => null);
      if (aiPlan && new Date(aiPlan.unlock_at).getTime() > Date.now() && source === "profit") {
        const dtStr = new Date(aiPlan.unlock_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
        return NextResponse.json(
          { error: `UltimaxAI 30-day cycle is active until ${dtStr}. You can withdraw available profit after 30 days.` },
          { status: 400 }
        );
      }
      const avail = source === "capital" ? Number(user.trading_pool || 0) : Number(user.withdrawable_balance || 0);
      if (avail <= 0) {
        const lockCheck = await pool.query(
          `SELECT COALESCE(SUM(amount), 0)::float AS locked_total, MIN(unlock_at) AS next_unlock
           FROM ufx_compounding_locks
           WHERE user_id = $1 AND LOWER(COALESCE(status, 'Active')) = 'active' AND unlock_at > NOW()`,
          [userId]
        ).catch(() => ({ rows: [{ locked_total: 0, next_unlock: null }] }));
        const lockedTotal = Number(lockCheck.rows?.[0]?.locked_total || 0);
        if (lockedTotal > 0) {
          const dt = lockCheck.rows?.[0]?.next_unlock
            ? new Date(lockCheck.rows[0].next_unlock).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
            : "term completion";
          return NextResponse.json(
            { error: `Your $${lockedTotal.toFixed(2)} balance is locked in compounding until ${dt}.` },
            { status: 400 }
          );
        }
      }
      if (amount > avail) return NextResponse.json({ error: "Insufficient balance." }, { status: 400 });

      const fee = source === "capital" ? amount * 0.2 : 0;
      const net = amount - fee;
      const desc = source === "capital"
        ? "Capital Withdrawal (Net $" + net.toFixed(2) + " after 20% bot fee) -> " + user.withdrawal_wallet
        : "Profit Withdrawal ($" + net.toFixed(2) + " — 0% fee) -> " + user.withdrawal_wallet;

      if (source === "capital") {
        await pool.query("UPDATE users SET trading_pool = trading_pool - $1 WHERE id = $2", [amount, userId]);
      } else {
        await pool.query("UPDATE users SET withdrawable_balance = withdrawable_balance - $1 WHERE id = $2", [amount, userId]);
      }

      await pool.query(`
        CREATE TABLE IF NOT EXISTS transactions (
          id SERIAL PRIMARY KEY,
          user_id INTEGER,
          type TEXT NOT NULL,
          amount NUMERIC NOT NULL,
          status TEXT DEFAULT 'Pending',
          description TEXT DEFAULT '',
          tx_hash TEXT DEFAULT '',
          network TEXT DEFAULT 'BEP20',
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);
      await pool.query(
        "INSERT INTO transactions (user_id, type, amount, status, description, tx_hash, network) VALUES ($1, 'Withdrawal', $2, 'Pending', $3, $4, 'BEP20')",
        [userId, -amount, desc, String(user.withdrawal_wallet || "")]
      );
      await pool.query(
        "INSERT INTO ufx_transactions (user_id, type, description, amount, status) VALUES ($1, $2, $3, $4, $5)",
        [userId, "Withdrawal", desc, -amount, "Pending"]
      );
      await logUserEvent(Number(user.id), "Withdrawal Requested", "Requested $" + amount.toFixed(2) + " (" + source + ") withdrawal — status Pending");
      return NextResponse.json({ ok: true, message: "Withdrawal of $" + net.toFixed(2) + " USDT submitted as Pending for admin approval." });
    }
    if (action === "compound_lock") {
      const amount = Number(payload?.amount || 0);
      const termDays = Number(payload?.termDays || 0);
      const source = String(payload?.source || "pool").toLowerCase() === "profit" ? "profit" : "pool";
      if (![30, 90, 120, 180, 365].includes(termDays)) {
        return NextResponse.json({ error: "Invalid lock term. Choose 30, 90, 120, 180, or 365 days." }, { status: 400 });
      }
      const poolBal = Number(user.trading_pool || 0);
      const profitBal = Number(user.withdrawable_balance || 0);
      const availBal = source === "profit" ? profitBal : poolBal;
      if (!Number.isFinite(amount) || amount <= 0 || amount > availBal) {
        return NextResponse.json(
          {
            error:
              source === "profit"
                ? `Insufficient available balance ($${profitBal.toFixed(2)}).`
                : `Insufficient trading pool balance ($${poolBal.toFixed(2)}).`,
          },
          { status: 400 }
        );
      }

      await pool.query(`
        CREATE TABLE IF NOT EXISTS ufx_compounding_locks (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL,
          amount NUMERIC(14,2) NOT NULL,
          term_days INTEGER NOT NULL,
          status VARCHAR(32) DEFAULT 'Active',
          unlock_at TIMESTAMP NOT NULL,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);

      const lockRes = await pool.query(
        `INSERT INTO ufx_compounding_locks (user_id, amount, term_days, status, unlock_at, created_at)
         VALUES ($1, $2, $3, 'Active', NOW() + ($4 || ' days')::INTERVAL, NOW())
         RETURNING id, amount, term_days, status, unlock_at, created_at`,
        [userId, amount, termDays, String(termDays)]
      );

      if (source === "profit") {
        await pool.query(
          "UPDATE users SET withdrawable_balance = withdrawable_balance - $1, trading_pool = trading_pool + $1 WHERE id = $2",
          [amount, userId]
        );
      } else {
        await pool.query(
          "UPDATE users SET trading_pool = GREATEST(0, trading_pool - $1) WHERE id = $2",
          [amount, userId]
        );
      }

      await pool.query(
        "INSERT INTO ufx_transactions (user_id, type, description, amount, status) VALUES ($1,$2,$3,$4,$5)",
        [
          userId,
          "Compound Lock",
          `Locked $${amount.toFixed(2)} (${source === "profit" ? "Available -> Pool" : "Trading Pool"}) for ${termDays} days — auto-compounding enabled`,
          amount,
          "Active",
        ]
      );

      await logUserEvent(
        Number(userId),
        "Compounding Lock Activated",
        `Locked $${amount.toFixed(2)} for ${termDays} days from ${source === "profit" ? "Available Balance" : "Trading Pool"}`
      );

      return NextResponse.json({
        ok: true,
        message: `Locked $${amount.toFixed(2)} for ${termDays} days — compounding active.`,
        lock: lockRes.rows?.[0] || null,
      });
    }

    if (action === "toggle_ai") {
      try {
        const resAi = await activateOrAddUltimaxAi(pool, Number(userId), payload?.poolAmount);
        return NextResponse.json({
          ok: true,
          message: `UltimaxAI active! ${resAi.addedAmount.toFixed(2)} locked from Trading Pool (Total Locked: ${resAi.totalLocked.toFixed(2)} | 2x Target: ${resAi.twoXTarget.toFixed(2)}).`,
        });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message || "Unable to activate UltimaxAI." }, { status: 400 });
      }
    }

    if (action === "verify_email") {
      const otpCheck = await verifyAndConsumeOtp(Number(userId), "verify_email", String(payload?.code || ""));
      if (!otpCheck.ok) {
        return NextResponse.json({ error: otpCheck.error || "Invalid verification code." }, { status: 400 });
      }
      await pool.query("UPDATE users SET email_verified = TRUE WHERE id = $1", [userId]);
      await logUserEvent(Number(userId), "Email Verified", "Verified registered email via 6-digit Gmail OTP");
      return NextResponse.json({ ok: true, message: "Email verified!" });
    }

    if (action === "submit_kyc") {
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_doc_type VARCHAR(60), ADD COLUMN IF NOT EXISTS kyc_doc_number VARCHAR(120), ADD COLUMN IF NOT EXISTS kyc_front_image TEXT, ADD COLUMN IF NOT EXISTS kyc_back_image TEXT");
      const curRes = await pool.query("SELECT kyc_status FROM users WHERE id = $1 LIMIT 1", [user.id]);
      const curStatus = String(curRes.rows[0]?.kyc_status || "Unverified");
      if (curStatus === "Verified") {
        return NextResponse.json({ error: "Your KYC is already Verified. Duplicate submission is locked." }, { status: 400 });
      }
      if (curStatus === "Pending") {
        return NextResponse.json({ error: "Your KYC is already Pending review. You cannot submit again while pending." }, { status: 400 });
      }
      const docType = String(payload.docType || "Passport").trim() || "Passport";
      const docNumber = String(payload.docNumber || "").trim();
      const frontImage = String(payload.frontImage || "").trim();
      const backImage = String(payload.backImage || "").trim();
      if (!docNumber) return NextResponse.json({ error: "Document number / ID card number is required." }, { status: 400 });
      if (!frontImage || !backImage) return NextResponse.json({ error: "Both Front and Back images of your ID document are required." }, { status: 400 });
      const dupRes = await pool.query(
        "SELECT id FROM users WHERE id <> $1 AND kyc_doc_number IS NOT NULL AND LOWER(TRIM(kyc_doc_number)) = LOWER(TRIM($2)) AND LOWER(COALESCE(kyc_status, '')) IN ('pending', 'verified') LIMIT 1",
        [user.id, docNumber]
      );
      if (dupRes.rows.length > 0) {
        return NextResponse.json({ error: "Already KYC: This ID card is already registered with another account. Please use a unique ID card." }, { status: 409 });
      }
      await pool.query(
        "UPDATE users SET kyc_status = 'Pending', kyc_doc_type = $1, kyc_doc_number = $2, kyc_front_image = $3, kyc_back_image = $4 WHERE id = $5",
        [docType, docNumber, frontImage, backImage, user.id]
      );
      await logUserEvent(Number(user.id), "KYC Submitted", `Submitted ${docType} (${docNumber}) for verification`);
      return NextResponse.json({ ok: true, message: "KYC submitted — status is now Pending review." });
    }

    if (action === "update_profile") {
      const fn = String(payload?.fullName || "").trim();
      const ph = String(payload?.phone || "").trim();
      const cn = String(payload?.country || "").trim();
      await pool.query(
        "UPDATE users SET full_name = COALESCE(NULLIF($1,''), full_name), phone = COALESCE(NULLIF($2,''), phone), country = COALESCE(NULLIF($3,''), country) WHERE id = $4",
        [fn, ph, cn, userId]
      );
      await logUserEvent(Number(user.id), "Profile Updated", `Name: ${fn || user.full_name || "—"}, Phone: ${ph || user.phone || "—"}, Country: ${cn || user.country || "—"}`);
      return NextResponse.json({ ok: true, message: "Profile updated." });
    }

    if (action === "set_wallet") {
      if (String(user.withdrawal_wallet || "").trim()) {
        return NextResponse.json({ error: "Wallet address is permanently locked. Only Admin can change or reset it." }, { status: 400 });
      }
      const wallet = String(payload?.wallet || "").trim();
      const label = String(payload?.label || "BEP20 Wallet").trim() || "BEP20 Wallet";
      if (!/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
        return NextResponse.json({ error: "Enter valid 0x... BEP20 address (42 characters)." }, { status: 400 });
      }
      await pool.query(
        "UPDATE users SET withdrawal_wallet = $1, withdrawal_wallet_label = $2 WHERE id = $3",
        [wallet, label, userId]
      );
      await logUserEvent(Number(user.id), "Wallet Added & Locked", `Added BEP20 wallet ${wallet} (Label: ${label})`);
      return NextResponse.json({ ok: true, message: "BEP20 wallet saved & permanently locked." });
    }


    
    if (action === "send_settings_otp") {
      const purposeRaw = String(payload?.purpose || "change_password").trim();
      const purpose = ["change_email", "verify_email", "set_pin", "toggle_2fa"].includes(purposeRaw)
        ? purposeRaw
        : "change_password";
      const nextEmail = String(payload?.newEmail || "").trim().toLowerCase();
      const recipientEmail = String(user.email || "").trim().toLowerCase();
      if (purpose === "change_email" && (!nextEmail || !nextEmail.includes("@"))) {
        return NextResponse.json({ error: "Enter a valid new email address first." }, { status: 400 });
      }

      if (!recipientEmail || !recipientEmail.includes("@")) {
        return NextResponse.json({ error: "Valid Gmail address is required to send code." }, { status: 400 });
      }
      if (purpose === "change_password") {
        const curPass = String(payload?.currentPassword || "");
        const newPass = String(payload?.newPassword || "");
        if (!curPass || !newPass || newPass.length < 6) {
          return NextResponse.json({ error: "Enter current password and new password (min 6 chars) before requesting code." }, { status: 400 });
        }
        const bcrypt = await import("bcryptjs").catch(() => null);
        if (bcrypt && user.password_hash) {
          const ok = await bcrypt.compare(curPass, String(user.password_hash));
          if (!ok) return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
        }
      }

      const recent = await pool.query(
        `SELECT id FROM ufx_settings_otps
         WHERE user_id = $1 AND purpose = $2 AND created_at > NOW() - INTERVAL '45 seconds'
         ORDER BY id DESC LIMIT 1`,
        [userId, purpose]
      );
      if (recent.rows.length > 0) {
        return NextResponse.json({ error: "Code already sent recently. Please wait a few seconds or check spam." }, { status: 429 });
      }

      const crypto = await import("crypto");
      const otpCode = String(crypto.randomInt(100000, 1000000));
      const codeHash = crypto.createHash("sha256").update(`${userId}:${purpose}:${otpCode}`).digest("hex");

      await pool.query(
        `INSERT INTO ufx_settings_otps (user_id, purpose, target_email, code_hash, attempts, expires_at, created_at)
         VALUES ($1, $2, $3, $4, 0, NOW() + INTERVAL '10 minutes', NOW())`,
        [userId, purpose, recipientEmail, codeHash]
      );

      const labelMap: Record<string, string> = {
        change_email: "Email Address Change",
        verify_email: "Email Verification",
        set_pin: "Withdrawal PIN Setup",
        toggle_2fa: "Two-Factor Authentication Update",
      };
      await sendBrevoOtpEmail(
        recipientEmail,
        otpCode,
        labelMap[purpose] || "Password Change"
      );

      return NextResponse.json({
        ok: true,
        message: `6-digit verification code sent to ${recipientEmail}.`,
      });
    }

    if (action === "change_password") {
      const curPass = String(payload?.currentPassword || "");
      const newPass = String(payload?.newPassword || "");
      const code = String(payload?.code || "").trim();
      if (!curPass || !newPass || newPass.length < 6) {
        return NextResponse.json({ error: "Enter current password and a new password (min 6 chars)." }, { status: 400 });
      }
      const otpCheck = await verifyAndConsumeOtp(Number(userId), "change_password", code);
      if (!otpCheck.ok) {
        return NextResponse.json({ error: otpCheck.error || "Invalid verification code." }, { status: 400 });
      }
      const bcrypt = await import("bcryptjs").catch(() => null);
      if (bcrypt && user.password_hash) {
        const ok = await bcrypt.compare(curPass, String(user.password_hash));
        if (!ok) return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
        const hashed = await bcrypt.hash(newPass, 10);
        await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [hashed, userId]);
      }
      await logUserEvent(Number(user.id), "Password Changed", "Account password updated via Settings");
      return NextResponse.json({ ok: true, message: "Password updated successfully." });
    }

    if (action === "change_email") {
      const nextEmail = String(payload?.newEmail || "").trim().toLowerCase();
      const code = String(payload?.code || "").trim();
      if (!nextEmail || !nextEmail.includes("@")) {
        return NextResponse.json({ error: "Enter a valid new email address." }, { status: 400 });
      }
      const otpCheck = await verifyAndConsumeOtp(Number(userId), "change_email", code);
      if (!otpCheck.ok) {
        return NextResponse.json({ error: otpCheck.error || "Invalid verification code." }, { status: 400 });
      }
      await pool.query("UPDATE users SET email = $1, email_verified = FALSE WHERE id = $2", [nextEmail, userId]);
      await logUserEvent(Number(user.id), "Email Changed", "Changed email to " + nextEmail + " (re-verification required)");
      return NextResponse.json({ ok: true, message: "Email address updated. Please re-verify your new email." });
    }

    if (action === "toggle_2fa") {
      const next2fa = !Boolean(user.two_fa_enabled);
      await pool.query("UPDATE users SET two_fa_enabled = $1 WHERE id = $2", [next2fa, userId]);
      await logUserEvent(Number(user.id), next2fa ? "2FA Enabled" : "2FA Disabled", "Two-Factor Authentication turned " + (next2fa ? "ON" : "OFF"));
      return NextResponse.json({ ok: true, message: next2fa ? "Two-Factor Authentication enabled." : "Two-Factor Authentication disabled." });
    }

    if (action === "update_prefs") {
      const nEmail = payload?.notify_email !== undefined ? Boolean(payload.notify_email) : Boolean(user.notify_email);
      const nPayout = payload?.notify_payout !== undefined ? Boolean(payload.notify_payout) : Boolean(user.notify_payout);
      const nRef = payload?.notify_referral !== undefined ? Boolean(payload.notify_referral) : Boolean(user.notify_referral);
      await pool.query(
        "UPDATE users SET notify_email = $1, notify_payout = $2, notify_referral = $3 WHERE id = $4",
        [nEmail, nPayout, nRef, userId]
      );
      return NextResponse.json({ ok: true, message: "Preferences saved." });
    }

    if (action === "set_pin") {
      if (user.withdrawal_pin) return NextResponse.json({ error: "PIN already set." }, { status: 400 });
      const pin = String(payload?.pin || "").trim();
      if (!/^\d{4,6}$/.test(pin)) return NextResponse.json({ error: "PIN must be 4–6 digits." }, { status: 400 });
      await pool.query("UPDATE users SET withdrawal_pin = $1, has_pin = TRUE WHERE id = $2", [pin, userId]);
      await logUserEvent(Number(user.id), "Withdrawal PIN Set", "User configured withdrawal security PIN");
      return NextResponse.json({ ok: true, message: "Withdrawal PIN saved." });
    }

    if (action === "toggle_2fa") {
      const next = !user.two_fa_enabled;
      await pool.query("UPDATE users SET two_fa_enabled = $1 WHERE id = $2", [next, userId]);
      return NextResponse.json({ ok: true, message: next ? "2FA enabled." : "2FA disabled." });
    }

    if (action === "mark_notifications_read") {
      const rawIds = Array.isArray(payload?.ids) ? payload.ids : [];
      const cleanIds = Array.from(
        new Set(rawIds.map((x: unknown) => String(x || "").trim()).filter(Boolean))
      ).slice(0, 200);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ufx_read_notifications (
          user_id INTEGER NOT NULL,
          notif_id VARCHAR(191) NOT NULL,
          read_at TIMESTAMP DEFAULT NOW(),
          PRIMARY KEY (user_id, notif_id)
        )
      `);
      for (const nid of cleanIds) {
        await pool.query(
          `INSERT INTO ufx_read_notifications (user_id, notif_id, read_at)
           VALUES ($1, $2, NOW())
           ON CONFLICT (user_id, notif_id) DO UPDATE SET read_at = NOW()`,
          [userId, nid]
        );
      }
      return NextResponse.json({ ok: true, readIds: cleanIds });
    }

    if (action === "save_dashboard_state") {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS user_dashboard_state (
          user_id INTEGER PRIMARY KEY,
          signals_tf VARCHAR(16) DEFAULT '1m',
          last_shown_sig TEXT DEFAULT '',
          trade_state_json TEXT DEFAULT '{}',
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `);
      const nextTf = payload?.signalsTf !== undefined ? String(payload.signalsTf || "1m") : null;
      const nextLastSig = payload?.lastShownSig !== undefined ? String(payload.lastShownSig || "") : null;
      const nextTradeJson = payload?.tradeState !== undefined ? JSON.stringify(payload.tradeState) : null;
      await pool.query(
        `INSERT INTO user_dashboard_state (user_id, signals_tf, last_shown_sig, trade_state_json, updated_at)
         VALUES ($1, COALESCE($2, '1m'), COALESCE($3, ''), COALESCE($4, '{}'), NOW())
         ON CONFLICT (user_id) DO UPDATE SET
           signals_tf = COALESCE($2, user_dashboard_state.signals_tf),
           last_shown_sig = COALESCE($3, user_dashboard_state.last_shown_sig),
           trade_state_json = COALESCE($4, user_dashboard_state.trade_state_json),
           updated_at = NOW()`,
        [userId, nextTf, nextLastSig, nextTradeJson]
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "update_notifications") {
      await pool.query("UPDATE users SET notify_email = $1, notify_payout = $2, notify_referral = $3 WHERE id = $4", [Boolean(payload?.notify_email), Boolean(payload?.notify_payout), Boolean(payload?.notify_referral), userId]);
      return NextResponse.json({ ok: true, message: "Preferences saved." });
    }

    if (action === "create_ticket") {
      const subject = String(payload?.subject || "").trim();
      const message = String(payload?.message || "").trim();
      if (!subject || !message) return NextResponse.json({ error: "Subject & message required." }, { status: 400 });
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ufx_support_messages (
          id SERIAL PRIMARY KEY,
          ticket_id INTEGER NOT NULL,
          sender_role VARCHAR(16) NOT NULL,
          sender_id INTEGER,
          body TEXT NOT NULL,
          attachment_url TEXT,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);

      const existingRes = await pool.query(
        "SELECT id, subject, status FROM ufx_support_tickets WHERE user_id = $1 ORDER BY id DESC LIMIT 1",
        [userId]
      );

      let targetTicketId: number;
      if (existingRes.rows.length > 0) {
        const cur = existingRes.rows[0];
        targetTicketId = Number(cur.id);
        const wasClosed =
          String(cur.status || "").toLowerCase() === "closed" ||
          String(cur.status || "").toLowerCase() === "resolved";
        if (wasClosed) {
          await pool.query(
            "INSERT INTO ufx_support_messages (ticket_id, sender_role, sender_id, body) VALUES ($1, 'system', NULL, 'Case reopened')",
            [targetTicketId]
          );
        }
        await pool.query(
          "UPDATE ufx_support_tickets SET subject = $1, message = $2, status = 'Open' WHERE id = $3",
          [subject || cur.subject || "Live Support", message, targetTicketId]
        );
      } else {
        const ins = await pool.query(
          "INSERT INTO ufx_support_tickets (user_id, subject, message, status) VALUES ($1,$2,$3,'Open') RETURNING id",
          [userId, subject, message]
        );
        targetTicketId = Number(ins.rows?.[0]?.id);
      }

      if (targetTicketId) {
        await pool.query(
          "INSERT INTO ufx_support_messages (ticket_id, sender_role, sender_id, body) VALUES ($1, 'user', $2, $3)",
          [targetTicketId, userId, message]
        );
      }
      return NextResponse.json({ ok: true, message: "Live support chat updated.", ticketId: targetTicketId });
    }

    if (action === "send_chat_message") {
      const ticketId = Number(payload?.ticketId);
      const bodyMsg = String(payload?.message || "").trim();
      const attachUrl = String(payload?.attachmentUrl || "").trim();
      if (!ticketId || (!bodyMsg && !attachUrl)) {
        return NextResponse.json({ error: "Chat message or screenshot is required." }, { status: 400 });
      }
      const tCheck = await pool.query(
        "SELECT id, user_id, status FROM ufx_support_tickets WHERE id = $1 AND user_id = $2",
        [ticketId, userId]
      );
      if (!tCheck.rows.length) {
        return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
      }
      if (String(tCheck.rows[0].status || "").toLowerCase() === "closed") {
        return NextResponse.json({ error: "Case resolved. This chat is closed." }, { status: 400 });
      }
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ufx_support_messages (
          id SERIAL PRIMARY KEY,
          ticket_id INTEGER NOT NULL,
          sender_role VARCHAR(16) NOT NULL,
          sender_id INTEGER,
          body TEXT NOT NULL,
          attachment_url TEXT,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);
      await pool.query(
        "INSERT INTO ufx_support_messages (ticket_id, sender_role, sender_id, body, attachment_url) VALUES ($1, 'user', $2, $3, $4)",
        [ticketId, userId, bodyMsg || "Screenshot", attachUrl || null]
      );
      return NextResponse.json({ ok: true, message: "Message sent." });
    }

        if (action === "activate_signal_boost") {
      const tierRaw = String(payload?.tier || "STARTER").toUpperCase();
      const presetMap: Record<string, { tier: string; amount: number; days: number; maxTrades: number; dailySignals: number }> = {
        STARTER: { tier: "STARTER", amount: 500, days: 3, maxTrades: 9, dailySignals: 3 },
        PRO: { tier: "PRO", amount: 1000, days: 4, maxTrades: 12, dailySignals: 3 },
        ELITE: { tier: "ELITE", amount: 2000, days: 5, maxTrades: 15, dailySignals: 3 },
      };
      const cfg = presetMap[tierRaw] || presetMap.STARTER;
      const customAmount = Number(payload?.amount);
      const finalAmount = Number.isFinite(customAmount) && customAmount >= cfg.amount ? customAmount : cfg.amount;

      await pool.query(`
        CREATE TABLE IF NOT EXISTS ufx_user_logs (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL,
          action_type VARCHAR(100) NOT NULL,
          details TEXT,
          actor VARCHAR(100) DEFAULT 'User',
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS ufx_transactions (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL,
          type VARCHAR(80) NOT NULL,
          amount NUMERIC(14,2) NOT NULL,
          status VARCHAR(60) DEFAULT 'Pending Confirmation',
          description TEXT,
          created_at TIMESTAMP DEFAULT NOW()
        )
      `);

      const now = new Date();
      const expires = new Date(now.getTime() + cfg.days * 86400000);
      const activeBoost = {
        tier: cfg.tier,
        amount: finalAmount,
        dailySignals: cfg.dailySignals,
        days: cfg.days,
        maxTrades: cfg.maxTrades,
        activatedAt: now.toISOString(),
        expiresAt: expires.toISOString(),
        status: "Active",
      };

      const detailsMsg = `BOOST_TIER=${cfg.tier}|AMOUNT=${finalAmount}|DAYS=${cfg.days}|DAILY_SIGNALS=${cfg.dailySignals}|MAX_TRADES=${cfg.maxTrades}|EXPIRES=${expires.toISOString()}`;

      await pool.query(
        `INSERT INTO ufx_user_logs (user_id, action_type, details, actor, created_at) VALUES ($1, 'Signal Boost Selected', $2, 'User', NOW())`,
        [userId, detailsMsg]
      );

      await pool.query(
        `INSERT INTO ufx_transactions (user_id, type, amount, status, description, created_at)
         VALUES ($1, 'Signal Boost Funding', $2, 'Pending Confirmation', $3, NOW())`,
        [userId, finalAmount, `${cfg.tier} Boost ($${finalAmount.toFixed(2)}) — ${cfg.dailySignals} signals/day for ${cfg.days} days (up to ${cfg.maxTrades} trades)`]
      );

      return NextResponse.json({
        ok: true,
        message: `${cfg.tier} boost ($${finalAmount.toFixed(2)}) selected — ${cfg.dailySignals} signals/day for ${cfg.days} days.`,
        activeBoost,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Action error" }, { status: 500 });
  }
}
