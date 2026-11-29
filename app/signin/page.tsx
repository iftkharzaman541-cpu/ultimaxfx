"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight, ArrowLeft } from "lucide-react";
import { AuthBrandingLeft } from "@/components/AuthBrandingLeft";

export default function SignInPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  // Forgot password states
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetCodeSent, setResetCodeSent] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Invalid credentials.");
      } else {
        setInfo(data?.message || "Signed in successfully.");
        setTimeout(() => window.location.assign("/dashboard"), 400);
      }
    } catch {
      setError("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setResetLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "send_code", email: resetEmail }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Failed to send verification code.");
      } else {
        if (data?.email) setResetEmail(data.email);
        setResetCodeSent(true);
        setInfo(data?.message || "6-digit verification code sent to your Gmail.");
      }
    } catch {
      setError("Network error while sending code.");
    } finally {
      setResetLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    if (!/^\d{6}$/.test(resetCode.trim())) {
      setError("Please enter the 6-digit code sent to your Gmail.");
      return;
    }
    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and Confirm password do not match.");
      return;
    }

    setResetLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "reset_password",
          email: resetEmail,
          code: resetCode.trim(),
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Failed to reset password.");
      } else {
        setIdentifier(resetEmail);
        setPassword("");
        setForgotMode(false);
        setResetCodeSent(false);
        setResetCode("");
        setNewPassword("");
        setConfirmPassword("");
        setInfo(data?.message || "Password reset successfully! Please sign in.");
      }
    } catch {
      setError("Network error while resetting password.");
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#07090F] text-slate-100">
      <AuthBrandingLeft />

      {/* Right Sign-In Form Pane */}
      <div className="flex-1 flex flex-col justify-between px-5 sm:px-10 lg:px-16 py-7">
        {/* Top Mobile Logo & Back to Home */}
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:hidden inline-flex items-center gap-2">
            <img src="/brand-logo.png" alt="UltimaxFX" className="w-8 h-8 rounded-lg object-contain shrink-0" />
            <span className="text-lg font-black tracking-tight text-white">
              Ultimax<span className="text-[#F5A623]">FX</span>
            </span>
          </Link>

          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-[#F5A623] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </Link>
        </div>

        {/* Centered Form Box */}
        <div className="my-auto mx-auto w-full max-w-md py-6">
          {!forgotMode ? (
            <>
              <div className="mb-7">
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  Welcome back
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  Sign in to your investor dashboard.
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-300">
                  {error}
                </div>
              )}

              {info && (
                <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-300">
                  {info}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-2">
                    Email or Username
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-[#20293E] bg-[#0B101C] px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-[#F5A623] transition"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-slate-300">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setInfo("");
                        setResetEmail(identifier.includes("@") ? identifier : "");
                        setResetCodeSent(false);
                        setResetCode("");
                        setNewPassword("");
                        setConfirmPassword("");
                        setForgotMode(true);
                      }}
                      className="text-xs font-semibold text-[#F5A623] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>

                  <div className="relative flex items-center rounded-xl border border-[#20293E] bg-[#0B101C] focus-within:border-[#F5A623] transition">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-transparent px-4 py-3 pr-11 text-sm text-white placeholder-slate-500 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 text-slate-400 hover:text-white p-1"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="btn-gold-glow w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 px-5 text-sm disabled:opacity-60"
                >
                  <ArrowRight className="h-4 w-4" />
                  {loading ? "Signing in..." : "Sign In"}
                </button>
              </form>

              <p className="mt-6 text-center text-xs sm:text-sm text-slate-400">
                Don&apos;t have an account?{" "}
                <Link
                  href="/register"
                  className="font-bold text-[#F5A623] hover:underline"
                >
                  Create one
                </Link>
              </p>
            </>
          ) : (
            <>
              <div className="mb-7">
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  Reset Password
                </h2>
                <p className="mt-1.5 text-sm text-slate-400">
                  {!resetCodeSent
                    ? "Enter your registered Gmail address to receive a 6-digit verification code."
                    : "Enter the 6-digit code sent to your Gmail and set your new password."}
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-300">
                  {error}
                </div>
              )}

              {info && (
                <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-300">
                  {info}
                </div>
              )}

              {!resetCodeSent ? (
                <form onSubmit={handleSendResetCode} className="space-y-5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                      Registered Gmail / Email
                    </label>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="w-full rounded-xl border border-[#20293E] bg-[#0B101C] px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-[#F5A623] transition"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="btn-gold-glow w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 px-5 text-sm disabled:opacity-60"
                  >
                    <ArrowRight className="h-4 w-4" />
                    {resetLoading ? "Sending Code..." : "Send Code to Gmail"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-slate-300">
                        6-Digit Gmail Code
                      </label>
                      <button
                        type="button"
                        disabled={resetLoading}
                        onClick={handleSendResetCode}
                        className="text-xs font-semibold text-[#F5A623] hover:underline disabled:opacity-50"
                      >
                        Resend Code
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="Enter 6-digit code"
                      className="w-full rounded-xl border border-[#20293E] bg-[#0B101C] px-4 py-3 text-sm font-mono tracking-widest text-white placeholder-slate-500 outline-none focus:border-[#F5A623] transition"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                      New Password
                    </label>
                    <div className="relative flex items-center rounded-xl border border-[#20293E] bg-[#0B101C] focus-within:border-[#F5A623] transition">
                      <input
                        type={showNewPassword ? "text" : "password"}
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="w-full bg-transparent px-4 py-3 pr-11 text-sm text-white placeholder-slate-500 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        className="absolute right-3 text-slate-400 hover:text-white p-1"
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-2">
                      Confirm Password
                    </label>
                    <input
                      type={showNewPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm new password"
                      className="w-full rounded-xl border border-[#20293E] bg-[#0B101C] px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-[#F5A623] transition"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={resetLoading}
                    className="btn-gold-glow w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 px-5 text-sm disabled:opacity-60"
                  >
                    <ArrowRight className="h-4 w-4" />
                    {resetLoading ? "Updating Password..." : "Reset Password"}
                  </button>
                </form>
              )}

              <p className="mt-6 text-center text-xs sm:text-sm text-slate-400">
                Remembered your password?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setInfo("");
                    setForgotMode(false);
                    setResetCodeSent(false);
                  }}
                  className="font-bold text-[#F5A623] hover:underline"
                >
                  Back to Sign In
                </button>
              </p>
            </>
          )}
        </div>

        <div className="lg:hidden text-center text-[11px] text-slate-500">
          © 2026 UltimaxFX. All rights reserved.
        </div>
      </div>
    </div>
  );
}
