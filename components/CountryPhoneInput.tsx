"use client";

import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Search, Globe, Check } from "lucide-react";

export interface CountryItem {
  name: string;
  iso: string;
  dial: string;
  flag: string;
}

export const COUNTRIES: CountryItem[] = [
  { name: "Pakistan", iso: "PK", dial: "+92", flag: "🇵🇰" },
  { name: "United Arab Emirates", iso: "AE", dial: "+971", flag: "🇦🇪" },
  { name: "Saudi Arabia", iso: "SA", dial: "+966", flag: "🇸🇦" },
  { name: "United Kingdom", iso: "GB", dial: "+44", flag: "🇬🇧" },
  { name: "United States", iso: "US", dial: "+1", flag: "🇺🇸" },
  { name: "Canada", iso: "CA", dial: "+1", flag: "🇨🇦" },
  { name: "Qatar", iso: "QA", dial: "+974", flag: "🇶🇦" },
  { name: "Kuwait", iso: "KW", dial: "+965", flag: "🇰🇼" },
  { name: "Bahrain", iso: "BH", dial: "+973", flag: "🇧🇭" },
  { name: "Oman", iso: "OM", dial: "+968", flag: "🇴🇲" },
  { name: "Germany", iso: "DE", dial: "+49", flag: "🇩🇪" },
  { name: "France", iso: "FR", dial: "+33", flag: "🇫🇷" },
  { name: "Italy", iso: "IT", dial: "+39", flag: "🇮🇹" },
  { name: "Spain", iso: "ES", dial: "+34", flag: "🇪🇸" },
  { name: "Netherlands", iso: "NL", dial: "+31", flag: "🇳🇱" },
  { name: "Turkey", iso: "TR", dial: "+90", flag: "🇹🇷" },
  { name: "Malaysia", iso: "MY", dial: "+60", flag: "🇲🇾" },
  { name: "Singapore", iso: "SG", dial: "+65", flag: "🇸🇬" },
  { name: "Indonesia", iso: "ID", dial: "+62", flag: "🇮🇩" },
  { name: "India", iso: "IN", dial: "+91", flag: "🇮🇳" },
  { name: "Bangladesh", iso: "BD", dial: "+880", flag: "🇧🇩" },
  { name: "Nigeria", iso: "NG", dial: "+234", flag: "🇳🇬" },
  { name: "South Africa", iso: "ZA", dial: "+27", flag: "🇿🇦" },
  { name: "Australia", iso: "AU", dial: "+61", flag: "🇦🇺" },
  { name: "New Zealand", iso: "NZ", dial: "+64", flag: "🇳🇿" },
  { name: "Switzerland", iso: "CH", dial: "+41", flag: "🇨🇭" },
  { name: "Sweden", iso: "SE", dial: "+46", flag: "🇸🇪" },
  { name: "Norway", iso: "NO", dial: "+47", flag: "🇳🇴" },
  { name: "Brazil", iso: "BR", dial: "+55", flag: "🇧🇷" },
  { name: "Egypt", iso: "EG", dial: "+20", flag: "🇪🇬" },
];

export function CountryPhoneInput({
  selectedCountry,
  onSelectCountry,
  phone,
  onPhoneChange,
}: {
  selectedCountry: CountryItem;
  onSelectCountry: (c: CountryItem) => void;
  phone: string;
  onPhoneChange: (val: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch("");
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [open]);

  const filtered = COUNTRIES.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.iso.toLowerCase().includes(q) ||
      c.dial.toLowerCase().includes(q) ||
      c.dial.replace("+", "").includes(q)
    );
  });

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex items-stretch rounded-xl border border-[#20293E] bg-[#0B101C] focus-within:border-[#F5A623] transition">
        {/* Searchable Country Dial Trigger */}
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="flex items-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-white/[0.03] rounded-l-xl border-r border-[#20293E] transition shrink-0"
        >
          <Globe className="h-3.5 w-3.5 text-[#F5A623]" />
          <span>{selectedCountry.flag}</span>
          <span className="text-white font-bold">{selectedCountry.dial}</span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
              open ? "rotate-180 text-[#F5A623]" : ""
            }`}
          />
        </button>

        {/* Phone Number Input */}
        <input
          type="tel"
          required
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value)}
          placeholder="300 1234567"
          className="w-full bg-transparent px-3.5 py-3 text-sm text-white placeholder-slate-500 outline-none rounded-r-xl"
        />
      </div>

      {/* Smooth Dropdown Popover */}
      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 sm:right-auto sm:w-80 z-50 mt-2 rounded-2xl border border-[#F5A623]/35 bg-[#0A0F1A] shadow-[0_18px_45px_rgba(0,0,0,0.75)] overflow-hidden"
        >
          <div className="p-2.5 border-b border-[#182135] bg-[#070B13] flex items-center gap-2">
            <Search className="h-4 w-4 text-[#F5A623] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search country or code (e.g. PK, +92, UAE)..."
              className="w-full bg-transparent text-xs sm:text-sm text-white placeholder-slate-500 outline-none"
            />
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-[#121928] no-scrollbar">
            {filtered.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                No matching country found
              </div>
            ) : (
              filtered.map((c) => {
                const isSelected =
                  c.iso === selectedCountry.iso && c.dial === selectedCountry.dial;
                return (
                  <button
                    key={`${c.iso}-${c.dial}`}
                    type="button"
                    onClick={() => {
                      onSelectCountry(c);
                      setOpen(false);
                      setSearch("");
                    }}
                    className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs sm:text-sm transition ${
                      isSelected
                        ? "bg-[#F5A623]/15 text-[#F5A623] font-semibold"
                        : "text-slate-200 hover:bg-white/[0.04]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span className="text-base">{c.flag}</span>
                      <span className="truncate">{c.name}</span>
                      <span className="text-[11px] text-slate-500">
                        {c.iso}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0 ml-2">
                      <span className="font-bold text-[#F5A623]">{c.dial}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 text-[#F5A623]" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
