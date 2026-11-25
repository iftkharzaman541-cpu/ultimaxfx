'use client';
import AdminShell from '../../../components/admin/AdminShell';

import React, { useEffect, useState } from 'react';


export default function AdminBuilderPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<number>(0);
  const [rankNum, setRankNum] = useState<number>(0);
  const [overrideCount, setOverrideCount] = useState<number>(0);

  const fetchAdminBuilder = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/builder', { cache: 'no-store' });
      const json = await res.json();
      if (json?.ok) {
        setData(json);
        if (!selectedUserId && Array.isArray(json.builders) && json.builders.length > 0) {
          const first = json.builders[0];
          setSelectedUserId(Number(first.id));
          setRankNum(Number(first.builder_rank || 0));
          setOverrideCount(Number(first.builder_qualified_override || 0));
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminBuilder();
  }, []);

  const runAdminAction = async (payload: any) => {
    setMsg('');
    const res = await fetch('/api/admin/builder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    setMsg(json?.message || json?.error || 'Done');
    await fetchAdminBuilder();
  };

  return (
    <AdminShell activeId={"builder" as any}>
      {() => (
        <div className="min-h-screen bg-[#0B0E17] text-white p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black">Builder Incentive Admin</h1>
          <p className="text-xs text-slate-400">
            Manage ranks, $500+ builder qualifications, Sunday weekly salary claims & notifications.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => runAdminAction({ action: 'sync_all' })}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold cursor-pointer"
          >
            🔄 Sync All Ranks
          </button>
          <button
            type="button"
            onClick={() => runAdminAction({ action: 'notify_sunday_eligible' })}
            className="px-3.5 py-2 rounded-xl bg-[#F5A623] text-black text-xs font-extrabold cursor-pointer"
          >
            🔔 Notify Sunday Eligible
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-[#F5A623]/15 border border-[#F5A623]/40 px-4 py-2.5 text-xs text-[#F5A623] font-semibold">
          {msg}
        </div>
      )}

      <div className="rounded-2xl bg-[#111624] border border-white/10 p-5 space-y-4">
        <h2 className="text-sm font-bold">Manual Rank & Qualification Override</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <select
            value={selectedUserId}
            onChange={(e) => {
              const id = Number(e.target.value);
              setSelectedUserId(id);
              const found = (data?.builders || []).find((b: any) => Number(b.id) === id);
              if (found) {
                setRankNum(Number(found.builder_rank || 0));
                setOverrideCount(Number(found.builder_qualified_override || 0));
              }
            }}
            className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white"
          >
            {(data?.builders || []).map((b: any) => (
              <option key={b.id} value={b.id}>
                #{b.id} — {b.username || b.email} ({b.builder_rank_name})
              </option>
            ))}
          </select>

          <select
            value={rankNum}
            onChange={(e) => setRankNum(Number(e.target.value))}
            className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white"
          >
            <option value={0}>0. Unranked ($0/wk)</option>
            <option value={1}>1. Builder ($50/wk)</option>
            <option value={2}>2. Pro Builder ($100/wk)</option>
            <option value={3}>3. Elite Builder ($150/wk)</option>
            <option value={4}>4. Master Builder ($200/wk)</option>
            <option value={5}>5. Director ($300/wk)</option>
            <option value={6}>6. Ambassador ($500/wk)</option>
            <option value={7}>7. Legend ($750/wk)</option>
            <option value={8}>8. Icon ($1000/wk)</option>
          </select>

          <input
            type="number"
            min={0}
            value={overrideCount}
            onChange={(e) => setOverrideCount(Number(e.target.value))}
            placeholder="Qualified $500+ override"
            className="rounded-xl bg-black/40 border border-white/10 px-3 py-2 text-xs text-white"
          />

          <button
            type="button"
            onClick={() =>
              runAdminAction({
                action: 'set_rank',
                userId: selectedUserId,
                rankNumber: rankNum,
                qualifiedOverride: overrideCount,
              })
            }
            className="rounded-xl bg-[#F5A623] text-black font-extrabold text-xs px-4 py-2 cursor-pointer"
          >
            💾 Save & Notify User
          </button>
        </div>
      </div>

      <div className="rounded-2xl bg-[#111624] border border-white/10 p-5 overflow-x-auto">
        <h2 className="text-sm font-bold mb-3">
          Builders Overview ({data?.weekKey || 'Current Week'} · {data?.isSunday ? 'Sunday Claim Open' : 'Non-Sunday'})
        </h2>
        {loading ? (
          <p className="text-xs text-slate-400">Loading...</p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-2 pr-3">User</th>
                <th className="py-2 pr-3">Rank</th>
                <th className="py-2 pr-3">Weekly Salary</th>
                <th className="py-2 pr-3">Override</th>
                <th className="py-2 pr-3">Last Claim Week</th>
                <th className="py-2 pr-3">Withdrawable</th>
              </tr>
            </thead>
            <tbody>
              {(data?.builders || []).map((b: any) => (
                <tr key={b.id} className="border-b border-white/5">
                  <td className="py-2.5 pr-3 font-semibold">{b.username || b.email || `#${b.id}`}</td>
                  <td className="py-2.5 pr-3 text-[#F5A623] font-bold">
                    {b.builder_rank > 0 ? `${b.builder_rank}. ${b.builder_rank_name}` : 'Unranked'}
                  </td>
                  <td className="py-2.5 pr-3 text-emerald-400 font-bold">${Number(b.builder_salary || 0)}/wk</td>
                  <td className="py-2.5 pr-3">{Number(b.builder_qualified_override || 0)}</td>
                  <td className="py-2.5 pr-3 text-slate-400">{b.last_builder_claim_week || '-'}</td>
                  <td className="py-2.5 pr-3">${Number(b.withdrawable_balance || 0).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
      )}
    </AdminShell>
  );
}
