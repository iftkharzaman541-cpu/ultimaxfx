import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "ufx_admin_session";

function getSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.SESSION_SECRET ||
    process.env.DATABASE_URL ||
    "ultimaxfx-admin-secret-change-in-env"
  );
}

export function getExpectedAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || "iftikharzaman540@gmail.com").trim().toLowerCase();
}

export function getExpectedAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "Iftz@92071015";
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createAdminSessionToken(email: string, ttlSeconds = 60 * 60 * 24 * 7): string {
  const exp = Date.now() + ttlSeconds * 1000;
  const payload = Buffer.from(JSON.stringify({ email, role: "admin", exp })).toString("base64url");
  const sig = signPayload(payload);
  return `${payload}.${sig}`;
}

export function verifyAdminSessionToken(token: string | undefined | null): { valid: boolean; email?: string } {
  if (!token || typeof token !== "string") return { valid: false };
  const parts = token.split(".");
  if (parts.length !== 2) return { valid: false };
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return { valid: false };

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return { valid: false };
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return { valid: false };

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!parsed || parsed.role !== "admin" || typeof parsed.exp !== "number") {
      return { valid: false };
    }
    if (Date.now() > parsed.exp) return { valid: false };
    return { valid: true, email: String(parsed.email || "") };
  } catch {
    return { valid: false };
  }
}

export function verifyAdminCredentials(emailInput: string, passwordInput: string): boolean {
  const expectedEmail = getExpectedAdminEmail();
  const expectedPass = getExpectedAdminPassword();
  const normEmail = String(emailInput || "").trim().toLowerCase();
  const normPass = String(passwordInput || "");

  const e1 = Buffer.from(normEmail);
  const e2 = Buffer.from(expectedEmail);
  const p1 = Buffer.from(normPass);
  const p2 = Buffer.from(expectedPass);

  const emailMatch = e1.length === e2.length && crypto.timingSafeEqual(e1, e2);
  const passMatch = p1.length === p2.length && crypto.timingSafeEqual(p1, p2);
  return emailMatch && passMatch;
}

export function isAdminRequest(req: NextRequest): { ok: boolean; email?: string } {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const check = verifyAdminSessionToken(token);
  if (!check.valid) return { ok: false };
  return { ok: true, email: check.email };
}

export async function requireAdmin(req: NextRequest): Promise<NextResponse | null> {
  const auth = isAdminRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized admin access." }, { status: 401 });
  }
  return null;
}
