import crypto from "crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getPool, ensureUsersTable } from "@/lib/db";


async function sendWelcomeEmail(toEmail: string, fullName: string, username: string, referralCode: string) {
  const host = process.env.BREVO_SMTP_HOST || "smtp-relay.brevo.com";
  const port = Number(process.env.BREVO_SMTP_PORT || 587);
  const userSmtp = process.env.BREVO_SMTP_USER || "";
  const passSmtp = process.env.BREVO_SMTP_PASS || "";
  const fromEmail = process.env.BREVO_SENDER_EMAIL || "no-reply@ultimaxfx.com";
  const fromName = process.env.BREVO_SENDER_NAME || "UltimaxFX";
  if (!userSmtp || !passSmtp || !toEmail) return;

  const displayName = (fullName || username || "Trader").trim();
  const refUrl = `https://ultimaxfx.com/register?ref=${encodeURIComponent(referralCode)}`;
  const dashUrl = "https://ultimaxfx.com/dashboard";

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
    subject: "Welcome to UltimaxFX 🎉",
    text: `Welcome aboard, ${displayName}! Your UltimaxFX account is ready. Invite friends with your link: ${refUrl} or open your dashboard: ${dashUrl}`,
    html: `<div style="margin:0;padding:32px 16px;background:#070B14;font-family:Arial,Helvetica,sans-serif;color:#E2E8F0;">
      <div style="max-width:520px;margin:0 auto;background:#0D1322;border:1px solid rgba(255,255,255,0.09);border-radius:16px;overflow:hidden;">
        <div style="padding:20px 28px;border-bottom:1px solid rgba(255,255,255,0.08);">
          <span style="font-size:18px;font-weight:800;letter-spacing:1.5px;color:#F5A623;">ULTIMAX</span>
          <span style="font-size:11px;font-weight:700;letter-spacing:2px;color:#94A3B8;margin-left:4px;">FX</span>
        </div>
        <div style="padding:28px;">
          <h1 style="margin:0 0 14px;font-size:22px;font-weight:700;color:#FFFFFF;">Welcome aboard, ${displayName} 🎉</h1>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#CBD5E1;">
            Your <strong style="color:#FFFFFF;">UltimaxFX</strong> account is ready. Here&rsquo;s how it works:
          </p>
          <ul style="margin:0 0 20px;padding-left:20px;font-size:13.5px;line-height:1.75;color:#CBD5E1;">
            <li>Your capital is traded across <strong style="color:#FFFFFF;">Forex, Gold, stocks, indices &amp; commodities</strong>.</li>
            <li>Track live daily pool performance and automated trading rewards directly from your dashboard.</li>
            <li>Withdraw profits seamlessly to your verified <strong style="color:#FFFFFF;">USDT (BEP20)</strong> wallet.</li>
          </ul>
          <p style="margin:0 0 16px;font-size:13.5px;line-height:1.6;color:#CBD5E1;">
            Deposit USDT (BEP20) and activate your trading pool to get started.
          </p>
          <p style="margin:0 0 24px;font-size:13.5px;line-height:1.6;color:#CBD5E1;">
            Invite friends and earn multi-level referral commission with your link:<br/>
            <a href="${refUrl}" style="color:#F5A623;text-decoration:underline;word-break:break-all;">${refUrl}</a>
          </p>
          <a href="${dashUrl}" style="display:inline-block;padding:12px 24px;background:#F5A623;color:#090D16;font-size:13.5px;font-weight:700;text-decoration:none;border-radius:10px;">
            Go to your dashboard
          </a>
        </div>
        <div style="padding:16px 28px;border-top:1px solid rgba(255,255,255,0.07);font-size:11.5px;line-height:1.6;color:#64748B;">
          UltimaxFX &mdash; Forex, Gold &amp; Crypto Trading<br/>
          You received this email because you created an UltimaxFX account. Please do not reply to this message.
        </div>
      </div>
    </div>`,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const fullName = String(body?.fullName || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const username = String(body?.username || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const countryCode = String(body?.countryCode || "+92").trim();
    const countryIso = String(body?.countryIso || "PK").trim();
    const phone = String(body?.phone || "").trim();
    const referralCode = String(body?.referralCode || "").trim();

    if (!fullName || !email || !username || !password || !phone) {
      return NextResponse.json(
        { error: "Please fill in all required account fields." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    if (!referralCode) {
      return NextResponse.json(
        { error: "A valid referral / invite code is required to register." },
        { status: 400 }
      );
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json(
        {
          ok: true,
          message: "Account created successfully! You can now sign in.",
        },
        { status: 201 }
      );
    }

    await ensureUsersTable(pool);

    const existing = await pool.query(
      `SELECT id FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $2 LIMIT 1`,
      [email, username]
    );
    if (existing.rows.length > 0) {
      return NextResponse.json(
        { error: "Email or username is already registered." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS country_code VARCHAR(20), ADD COLUMN IF NOT EXISTS country_iso VARCHAR(10), ADD COLUMN IF NOT EXISTS phone VARCHAR(40), ADD COLUMN IF NOT EXISTS referral_code VARCHAR(100), ADD COLUMN IF NOT EXISTS referred_by VARCHAR(100)`);

    let ownReferralCode = "";
    for (let attempt = 0; attempt < 15; attempt++) {
      const candidate = "UFX" + crypto.randomBytes(3).toString("hex").toUpperCase();
      const dup = await pool.query(`SELECT id FROM users WHERE UPPER(referral_code) = $1 LIMIT 1`, [candidate]);
      if (dup.rows.length === 0) {
        ownReferralCode = candidate;
        break;
      }
    }
    if (!ownReferralCode) {
      ownReferralCode = "UFX" + Date.now().toString(36).toUpperCase().slice(-6);
    }

    const inserted = await pool.query(
      `INSERT INTO users
       (full_name, email, username, password_hash, country_code, country_iso, phone, referral_code, referred_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, full_name, email, username, referral_code`,
      [
        fullName,
        email,
        username,
        passwordHash,
        countryCode,
        countryIso,
        phone,
        ownReferralCode,
        referralCode,
      ]
    );

    try {
      const created = inserted.rows[0];
      await sendWelcomeEmail(
        String(created?.email || email),
        String(created?.full_name || fullName),
        String(created?.username || username),
        String(created?.referral_code || ownReferralCode)
      );
    } catch (mailErr) {
      console.error("Welcome email error:", mailErr);
    }

    return NextResponse.json(
      {
        ok: true,
        message: "Account created successfully! Redirecting to Sign In...",
        user: inserted.rows[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Registration failed. Please check your details and try again." },
      { status: 500 }
    );
  }
}
