"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, UserPlus, ArrowLeft } from "lucide-react";
import { AuthBrandingLeft } from "@/components/AuthBrandingLeft";
import {
  CountryPhoneInput,
  COUNTRIES,
  CountryItem,
} from "@/components/CountryPhoneInput";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<CountryItem>(
    COUNTRIES[0]
  );
  const [phone, setPhone] = useState("");
  const [referralCode, setReferralCode] = useState("");
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = (
        params.get("ref") ||
        params.get("invite") ||
        params.get("code") ||
        params.get("referral") ||
        ""
      ).trim();
      if (fromQuery) {
        setReferralCode(fromQuery);
        return;
      }
      const match = window.location.pathname.match(/\/register\/([^/?#]+)/i);
      if (match && match[1]) {
        setReferralCode(decodeURIComponent(match[1]).trim());
      }
    } catch {}
  }, []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          username,
          password,
          countryCode: selectedCountry.dial,
          countryIso: selectedCountry.iso,
          phone,
          referralCode,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || "Could not create account.");
      } else {
        setSuccess(data?.message || "Account created successfully!");
        setTimeout(() => router.push("/signin"), 900);
      }
    } catch {
      setError("Network error while creating account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-[#07090F] text-slate-100">
      <AuthBrandingLeft />

      {/* Right Registration Form Pane */}
      <div className="flex-1 flex flex-col justify-between px-5 sm:px-10 lg:px-16 py-6">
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

        <div className="my-auto mx-auto w-full max-w-md py-4">
          <div className="mb-5">
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Create your account
            </h2>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs sm:text-sm text-rose-300">
              {error}
            </div>
          )}

          {success && (
            <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs sm:text-sm text-emerald-300">
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Full name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-xl border border-[#20293E] bg-[#0B101C] px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#F5A623] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#20293E] bg-[#0B101C] px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#F5A623] transition"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username"
                  className="w-full rounded-xl border border-[#20293E] bg-[#0B101C] px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#F5A623] transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative flex items-center rounded-xl border border-[#20293E] bg-[#0B101C] focus-within:border-[#F5A623] transition">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full bg-transparent px-3.5 py-2.5 pr-9 text-sm text-white placeholder-slate-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2.5 text-slate-400 hover:text-white p-1"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Phone number
              </label>
              <CountryPhoneInput
                selectedCountry={selectedCountry}
                onSelectCountry={setSelectedCountry}
                phone={phone}
                onPhoneChange={setPhone}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Referral Code
              </label>
              <input
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-xl border border-[#20293E] bg-[#0B101C] px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-[#F5A623] transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-gold-glow mt-1 w-full inline-flex items-center justify-center gap-2 rounded-xl py-3.5 px-5 text-sm disabled:opacity-60"
            >
              <UserPlus className="h-4 w-4" />
              {loading ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <p className="mt-5 text-center text-xs sm:text-sm text-slate-400">
            Already have an account?{" "}
            <Link
              href="/signin"
              className="font-bold text-[#F5A623] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>

        <div className="lg:hidden text-center text-[11px] text-slate-500">
          © 2026 UltimaxFX. All rights reserved.
        </div>
      </div>
    </div>
  );
}
