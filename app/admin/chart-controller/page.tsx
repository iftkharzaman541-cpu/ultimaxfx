"use client";

import React, { useEffect, useState } from "react";
import AdminShell from "../../../components/admin/AdminShell";
import AdminChartControllerView from "../../../components/admin/AdminChartControllerView";


const STORAGE_KEY = "ufx_custom_pkt_signal_times";

export default function Page() {
  const [saving, setSaving] = useState(false);
  const [settingWait, setSettingWait] = useState(false);
  const [msg, setMsg] = useState("");
  const [sigTime1, setSigTime1] = useState("");
  const [sigTime2, setSigTime2] = useState("");
  const [sigTime3, setSigTime3] = useState("");

  useEffect(() => {
    let active = true;
    try {
      const cached = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
      if (Array.isArray(cached)) {
        setSigTime1(String(cached[0] || ""));
        setSigTime2(String(cached[1] || ""));
        setSigTime3(String(cached[2] || ""));
      }
    } catch {}

    fetch("/api/admin/chart-controller", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d?.control) return;
        try {
          const arr = JSON.parse(d.control.signal_times_json || "null");
          if (Array.isArray(arr) && arr.some((x: unknown) => Boolean(x))) {
            const t1 = String(arr[0] || "");
            const t2 = String(arr[1] || "");
            const t3 = String(arr[2] || "");
            setSigTime1(t1);
            setSigTime2(t2);
            setSigTime3(t3);
            try {
              window.localStorage.setItem(STORAGE_KEY, JSON.stringify([t1, t2, t3]));
            } catch {}
          }
        } catch {}
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleSetWaiting = async () => {
    setSettingWait(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin/chart-controller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "broadcast_signal",
          showSignal: false,
          waitingMode: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) setMsg(data?.error || "Failed to set Waiting.");
      else setMsg(data?.message || "Waiting status active for users.");
    } catch {
      setMsg("Network error while setting Waiting.");
    } finally {
      setSettingWait(false);
    }
  };

  const handleSaveSignalSchedule = async () => {
    setSaving(true);
    setMsg("");
    const times = [sigTime1, sigTime2, sigTime3];
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(times));
    } catch {}
    try {
      const res = await fetch("/api/admin/chart-controller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_schedule",
          signalTimes: times,
        }),
      });
      const data = await res.json();
      if (!res.ok) setMsg(data?.error || "Failed to save PKT schedule.");
      else setMsg(data?.message || "Custom PKT signal times saved.");
    } catch {
      setMsg("Network error while saving PKT schedule.");
    } finally {
      setSaving(false);
    }
  };

  const activeList = [sigTime1, sigTime2, sigTime3].filter(Boolean);

  return (
    <AdminShell activeId="chart-controller">
      {({ data, refresh, notify }) => (
        <div className="space-y-5">
          <AdminChartControllerView data={data} refresh={refresh} notify={notify} />

          <div
            id="ufx_signal_schedule_update"
            className="rounded-2xl bg-[#0B0F19] border border-white/10 p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">
                  Signal Schedule (Pakistan Standard Time — PKT)
                </h2>
                <p className="text-xs text-slate-400">
                  {activeList.length > 0
                    ? `Configured PKT Times: ${activeList.join(" • ")} • Standard ($50–$999: Mon/Wed/Fri, 2 signals, 0.05%) • Prime ($1,000+: Mon–Fri, 3 signals, 1% total)`
                    : "Set your desired PKT signal times below • Standard ($50–$999: Mon/Wed/Fri, 2 signals, 0.05%) • Prime ($1,000+: Mon–Fri, 3 signals, 1% total)"}
                </p>
              </div>
              <span className="px-3 py-1.5 rounded-lg bg-[#121827] border border-white/10 text-xs font-mono text-[#F5A623]">
                PKT (UTC+5)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <label className="space-y-1.5 text-xs font-semibold text-slate-300">
                <span>Signal 1 Time (PKT)</span>
                <input
                  type="time"
                  value={sigTime1}
                  onChange={(e) => setSigTime1(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#121827] border border-white/15 text-white font-mono text-sm"
                />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-slate-300">
                <span>Signal 2 Time (PKT)</span>
                <input
                  type="time"
                  value={sigTime2}
                  onChange={(e) => setSigTime2(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#121827] border border-white/15 text-white font-mono text-sm"
                />
              </label>
              <label className="space-y-1.5 text-xs font-semibold text-slate-300">
                <span>Signal 3 Time (PKT - Prime)</span>
                <input
                  type="time"
                  value={sigTime3}
                  onChange={(e) => setSigTime3(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#121827] border border-white/15 text-white font-mono text-sm"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-400">
                {msg || "Only your selected PKT times will be used for user schedules & notifications."}
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSetWaiting}
                  disabled={settingWait}
                  className="px-4 py-2.5 rounded-xl bg-[#121827] hover:bg-[#1a2338] border border-white/15 text-amber-300 font-extrabold text-xs transition-colors cursor-pointer"
                >
                  {settingWait ? "Setting..." : "Set Waiting"}
                </button>
                <button
                  type="button"
                  onClick={handleSaveSignalSchedule}
                  disabled={saving}
                  className="px-4 py-2.5 rounded-xl bg-[#F5A623] hover:bg-[#fbbf24] text-[#07090F] font-extrabold text-xs transition-colors cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Signal Times"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
