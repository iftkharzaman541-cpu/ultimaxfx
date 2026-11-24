"use client";

import React, { useEffect, useRef } from "react";

export function HeroTradingViewChart() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.innerHTML = "";
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: "FX:EURUSD",
      interval: "60",
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#090D16",
      gridColor: "rgba(255, 255, 255, 0.04)",
      hide_top_toolbar: false,
      hide_legend: false,
      allow_symbol_change: true,
      save_image: false,
      calendar: false,
      support_host: "https://www.tradingview.com",
    });
    containerRef.current.appendChild(script);
  }, []);

  return (
    <div className="w-full h-[310px] sm:h-[365px] rounded-xl overflow-hidden bg-[#090D16]">
      <div ref={containerRef} className="tradingview-widget-container w-full h-full" />
    </div>
  );
}

export function LiveMarketMainChart({ symbol }: { symbol: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.innerHTML = "";
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol,
      interval: "D",
      timezone: "Etc/UTC",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#090D16",
      gridColor: "rgba(255, 255, 255, 0.04)",
      hide_top_toolbar: true,
      allow_symbol_change: true,
      save_image: false,
      support_host: "https://www.tradingview.com",
    });
    containerRef.current.appendChild(script);
  }, [symbol]);

  return (
    <div className="w-full h-[185px] sm:h-[205px] rounded-xl overflow-hidden bg-[#090D16]">
      <div ref={containerRef} className="tradingview-widget-container w-full h-full" />
    </div>
  );
}

export function MiniSymbolCard({
  title,
  tag,
  symbol,
}: {
  title: string;
  tag: string;
  symbol: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.innerHTML = "";
    const script = document.createElement("script");
    script.src = "https://s3.tradingview.com/external-embedding/embed-widget-mini-symbol-overview.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      symbol,
      width: "100%",
      height: 82,
      locale: "en",
      dateRange: "1M",
      colorTheme: "dark",
      trendLineColor: "rgba(245, 166, 35, 1)",
      underLineColor: "rgba(245, 166, 35, 0.14)",
      underLineBottomColor: "rgba(245, 166, 35, 0)",
      isTransparent: true,
      autosize: false,
      largeChartUrl: "",
    });
    containerRef.current.appendChild(script);
  }, [symbol]);

  return (
    <div className="card-obsidian rounded-xl px-3.5 py-2.5">
      <div className="flex items-center justify-between mb-0.5">
        <span className="text-xs font-semibold text-slate-300">{title}</span>
        <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded bg-[#161D2E] text-slate-300 border border-[#242F47]">
          {tag}
        </span>
      </div>
      <div ref={containerRef} className="w-full h-[82px] overflow-hidden" />
    </div>
  );
}
