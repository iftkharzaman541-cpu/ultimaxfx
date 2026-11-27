import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { getPool, ensureUsersTable } from "@/lib/db";

async function sendResetOtpEmail(toEmail: string, otpCode: string) {
  const host = process.env.BREVO_SMTP_HOST || "smtp-pulse.com";
  const port = Number(process.env.BREVO_SMTP_PORT || 465);
  const userSmtp = process.env.BREVO_SMTP_USER || "";
  const passSmtp = process.env.BREVO_SMTP_PASS || "";
  const fromEmail = process.env.BREVO_SENDER_EMAIL || "no-reply@ultimaxfx.com";
  const fromName = process.env.BREVO_SENDER_NAME || "UltimaxFX";

  if (!userSmtp || !passSmtp) {
    throw new Error("SMTP credentials are missing in .env");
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
    subject: `${otpCode} is your UltimaxFX password reset code`,
    text: `Your UltimaxFX password reset code is ${otpCode}. It expires in 10 minutes. If you did not request this, ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;background:#0b101b;color:#f8fafc;border-radius:12px;border:1px solid rgba(255,255,255,0.1)">
      <h2 style="margin:0 0 12px;color:#f5a623">UltimaxFX Password Reset</h2>
      <p style="margin:0 0 16px;color:#cbd5e1;font-size:14px">Use the 6-digit security code below to reset your account password:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:6px;padding:14px 20px;background:#111827;border-radius:8px;text-align:center;color:#ffffff;margin-bottom:16px">${otpCode}</div>
      <p style="margin:0;color:#94a3b8;font-size:12px">This code expires in 10 minutes. Never share this code with anyone.</p>
    </div>`,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const step = String(body?.step || "send_code").trim();
    const identifier = String(body?.email || body?.identifier || "").trim().toLowerCase();

    if (!identifier) {
      return NextResponse.json(
        { error: "Please enter your registered Gmail / email address." },
        { status: 400 }
      );
    }

    const pool = getPool();
    if (!pool) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 500 });
    }

    await ensureUsersTable(pool);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ufx_settings_otps (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        purpose VARCHAR(64) NOT NULL,
        target_email VARCHAR(255),
        code_hash VARCHAR(128) NOT NULL,
        attempts INTEGER DEFAULT 0,
        expires_at TIMESTAMP NOT NULL,
        consumed_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

    const userRes = await pool.query(
      `SELECT id, email, username FROM users WHERE LOWER(email) = $1 OR LOWER(username) = $1 LIMIT 1`,
      [identifier]
    );
    const user = userRes.rows[0];
    if (!user || !user.email) {
      return NextResponse.json(
        { error: "No account found with this Gmail / email address." },
        { status: 404 }
      );
    }

    const targetEmail = String(user.email).trim().toLowerCase();

    if (step === "send_code") {
      const recent = await pool.query(
        `SELECT id FROM ufx_settings_otps
         WHERE user_id = $1 AND purpose = 'forgot_password' AND created_at > NOW() - INTERVAL '45 seconds'
         ORDER BY id DESC LIMIT 1`,
        [user.id]
      );
      if (recent.rows.length > 0) {
        return NextResponse.json(
          { error: "Code already sent recently. Please wait 45 seconds or check your Gmail." },
          { status: 429 }
        );
      }

      const otpCode = String(crypto.randomInt(100000, 1000000));
      const codeHash = crypto
        .createHash("sha256")
        .update(`${user.id}:forgot_password:${otpCode}`)
        .digest("hex");

      await pool.query(
        `INSERT INTO ufx_settings_otps (user_id, purpose, target_email, code_hash, attempts, expires_at, created_at)
         VALUES ($1, 'forgot_password', $2, $3, 0, NOW() + INTERVAL '10 minutes', NOW())`,
        [user.id, targetEmail, codeHash]
      );

      await sendResetOtpEmail(targetEmail, otpCode);

      return NextResponse.json({
        ok: true,
        email: targetEmail,
        message: `6-digit reset code sent to ${targetEmail}.`,
      });
    }

    if (step === "reset_password") {
      const code = String(body?.code || "").trim();
      const newPassword = String(body?.newPassword || "");
      const confirmPassword = String(body?.confirmPassword || "");

      if (!/^\d{6}$/.test(code)) {
        return NextResponse.json(
          { error: "Please enter the 6-digit verification code sent to your Gmail." },
          { status: 400 }
        );
      }
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters long." },
          { status: 400 }
        );
      }
      if (newPassword !== confirmPassword) {
        return NextResponse.json(
          { error: "New password and Confirm password do not match." },
          { status: 400 }
        );
      }

      const otpRes = await pool.query(
        `SELECT id, code_hash, attempts, expires_at
         FROM ufx_settings_otps
         WHERE user_id = $1 AND purpose = 'forgot_password' AND consumed_at IS NULL
         ORDER BY id DESC LIMIT 1`,
        [user.id]
      );
      if (!otpRes.rows.length) {
        return NextResponse.json(
          { error: "No active reset code found. Click Send Code first." },
          { status: 400 }
        );
      }

      const row = otpRes.rows[0];
      if (new Date(row.expires_at).getTime() < Date.now()) {
        return NextResponse.json(
          { error: "Verification code expired. Please request a new code." },
          { status: 400 }
        );
      }
      if (Number(row.attempts || 0) >= 5) {
        return NextResponse.json(
          { error: "Too many wrong attempts. Please request a new code." },
          { status: 400 }
        );
      }

      const expectedHash = crypto
        .createHash("sha256")
        .update(`${user.id}:forgot_password:${code}`)
        .digest("hex");

      if (row.code_hash !== expectedHash) {
        await pool.query("UPDATE ufx_settings_otps SET attempts = attempts + 1 WHERE id = $1", [row.id]);
        return NextResponse.json(
          { error: "Invalid 6-digit code. Please check your Gmail and try again." },
          { status: 400 }
        );
      }

      const newHash = await bcrypt.hash(newPassword, 10);
      await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [newHash, user.id]);
      await pool.query("UPDATE ufx_settings_otps SET consumed_at = NOW() WHERE id = $1", [row.id]);

      return NextResponse.json({
        ok: true,
        message: "Password updated successfully! You can now sign in with your new password.",
      });
    }

    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  } catch (err: any) {
    console.error("ForgotPassword error:", err);
    return NextResponse.json(
      { error: err?.message || "Unable to process password reset right now." },
      { status: 500 }
    );
  }
}
