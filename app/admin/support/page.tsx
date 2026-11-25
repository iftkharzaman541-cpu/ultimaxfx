"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import AdminShell from "../../../components/admin/AdminShell";


interface ChatMsg {
  id: number | string;
  ticket_id: number;
  sender_role: "user" | "admin" | "system" | string;
  body: string;
  attachment_url?: string;
  created_at: string;
}

interface SupportTicket {
  id: number;
  user_id: number;
  subject: string;
  message: string;
  reply: string;
  status: string;
  created_at: string;
  full_name: string;
  username: string;
  email: string;
  messages?: ChatMsg[];
}

export default function AdminSupportPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loadingTickets, setLoadingTickets] = useState(true);
  const [replyText, setReplyText] = useState("");
  const [adminImage, setAdminImage] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const loadTickets = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoadingTickets(true);
      const res = await fetch("/api/admin/support", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && Array.isArray(json.tickets)) {
        setTickets(json.tickets);
        setSelectedId((prev) => {
          if (prev !== null && json.tickets.some((x: SupportTicket) => Number(x.id) === Number(prev))) {
            return prev;
          }
          return json.tickets.length > 0 ? Number(json.tickets[0].id) : null;
        });
      }
    } finally {
      if (!silent) setLoadingTickets(false);
    }
  }, []);

  useEffect(() => {
    loadTickets();
    const timer = setInterval(() => loadTickets(true), 6000);
    return () => clearInterval(timer);
  }, [loadTickets]);

  const activeTicket =
    tickets.find((t) => Number(t.id) === Number(selectedId)) || tickets[0] || null;
  const isClosed =
    String(activeTicket?.status || "").toLowerCase() === "closed" ||
    String(activeTicket?.status || "").toLowerCase() === "resolved";

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activeTicket?.id, activeTicket?.messages?.length]);

  const handleAdminImagePick = (
    e: React.ChangeEvent<HTMLInputElement>,
    notify: (type: "ok" | "err", msg: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2600000) {
      notify("err", "Screenshot must be under 2.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setAdminImage(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSendReply = async (notify: (type: "ok" | "err", msg: string) => void) => {
    if (!activeTicket || isClosed) return;
    const clean = replyText.trim();
    if (!clean && !adminImage) {
      notify("err", "Please type a reply or attach a screenshot.");
      return;
    }
    setBusyId(activeTicket.id);
    try {
      const res = await fetch("/api/admin/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketId: activeTicket.id,
          reply: clean,
          attachmentUrl: adminImage || "",
          closeChat: false,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify("err", json.error || "Failed to send reply.");
        return;
      }
      setReplyText("");
      setAdminImage("");
      notify("ok", json.message || "Live reply sent.");
      await loadTickets(true);
    } catch {
      notify("err", "Network error sending reply.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseChat = async (notify: (type: "ok" | "err", msg: string) => void) => {
    if (!activeTicket || isClosed) return;
    setBusyId(activeTicket.id);
    try {
      const res = await fetch("/api/admin/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketId: activeTicket.id,
          reply: replyText.trim(),
          attachmentUrl: adminImage || "",
          closeChat: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        notify("err", json.error || "Failed to close live chat.");
        return;
      }
      setReplyText("");
      setAdminImage("");
      notify("ok", json.message || "Case resolved and live chat closed.");
      await loadTickets(true);
    } catch {
      notify("err", "Network error closing live chat.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminShell activeId={"support" as any}>
      {({ notify }) => (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-white">Live Support Chat</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Reply live with text or screenshots to any user, or close chat to send &quot;Case resolved&quot;.
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadTickets(false)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#111726] hover:bg-[#182238] border border-white/15 text-white cursor-pointer"
            >
              ↻ Refresh
            </button>
          </div>

          {loadingTickets ? (
            <div className="rounded-2xl bg-[#0D121E] border border-white/10 p-8 text-center text-xs text-slate-400">
              Loading live chats...
            </div>
          ) : tickets.length === 0 ? (
            <div className="rounded-2xl bg-[#0D121E] border border-white/10 p-8 text-center text-xs text-slate-400">
              No user support chats yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              <div className="rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 p-3 space-y-2 max-h-[640px] overflow-y-auto">
                {tickets.map((t) => {
                  const active = activeTicket && Number(t.id) === Number(activeTicket.id);
                  const closed =
                    String(t.status || "").toLowerCase() === "closed" ||
                    String(t.status || "").toLowerCase() === "resolved";
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedId(t.id)}
                      className={`w-full text-left rounded-xl p-3.5 border transition cursor-pointer ${
                        active
                          ? "bg-[#151E32] border-[#F5A623]"
                          : "bg-[#090D16] border-white/10 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white truncate">
                          {t.full_name || t.username || `User #${t.user_id}`}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            closed
                              ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                              : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                          }`}
                        >
                          {closed ? "Closed" : "Open"}
                        </span>
                      </div>
                      <p className="text-[11px] font-semibold text-[#F5A623] truncate mt-1">
                        {t.subject || "Support Chat"}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {closed ? "Case resolved" : t.message}
                      </p>
                    </button>
                  );
                })}
              </div>

              {activeTicket && (
                <div className="lg:col-span-2 rounded-2xl bg-[#0D121E] border border-[#F5A623]/20 overflow-hidden flex flex-col">
                  <div className="px-5 py-3.5 bg-[#090D16] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-white">
                        {activeTicket.full_name || activeTicket.username || `User #${activeTicket.user_id}`}{" "}
                        <span className="text-xs font-normal text-slate-400">
                          {activeTicket.email ? `(${activeTicket.email})` : ""}
                        </span>
                      </p>
                      <p className="text-xs text-[#F5A623] font-semibold mt-0.5">
                        Topic: {activeTicket.subject}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold border ${
                          isClosed
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                            : "bg-amber-500/15 text-amber-300 border-amber-500/30"
                        }`}
                      >
                        {isClosed ? "Closed (Case resolved)" : "Live Chat Open"}
                      </span>

                      {!isClosed && (
                        <button
                          type="button"
                          disabled={busyId === activeTicket.id}
                          onClick={() => handleCloseChat(notify)}
                          className="px-3.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          Close Chat
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-5 space-y-3 overflow-y-auto bg-[#070A12]/70 max-h-[520px] min-h-[340px]">
                    {(activeTicket.messages || []).map((m, idx) => {
                      const role = String(m?.sender_role || "user").toLowerCase();
                      const timeStr = m?.created_at
                        ? new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                        : "";
                      const imgSrc = String(m?.attachment_url || "");
                      if (role === "system") {
                        return (
                          <div key={m?.id ?? idx} className="flex justify-center my-2">
                            <div className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs font-bold text-emerald-300">
                              ✓ {m?.body || "Case resolved"}
                            </div>
                          </div>
                        );
                      }
                      if (role === "admin") {
                        return (
                          <div key={m?.id ?? idx} className="flex justify-end">
                            <div className="max-w-[78%] rounded-2xl rounded-br-sm bg-gradient-to-r from-[#F5A623] to-[#E08E10] text-[#07090F] px-4 py-2.5 text-xs font-semibold space-y-1.5">
                              <p className="text-[10px] font-black uppercase">ADMIN</p>
                              {imgSrc && (
                                <a href={imgSrc} target="_blank" rel="noreferrer" className="block">
                                  <img src={imgSrc} alt="Admin screenshot" className="max-h-52 rounded-lg border border-black/20 object-contain bg-black/20" />
                                </a>
                              )}
                              {m?.body && <p className="whitespace-pre-wrap">{m?.body}</p>}
                              {timeStr && <p className="text-[10px] text-[#07090F]/80 text-right font-bold">{timeStr}</p>}
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div key={m?.id ?? idx} className="flex justify-start">
                          <div className="max-w-[78%] rounded-2xl rounded-bl-sm bg-[#111827] border border-white/10 px-4 py-2.5 text-xs text-slate-100 space-y-1.5">
                            <p className="text-[10px] font-bold text-sky-300">User</p>
                            {imgSrc && (
                              <a href={imgSrc} target="_blank" rel="noreferrer" className="block">
                                <img src={imgSrc} alt="User screenshot" className="max-h-52 rounded-lg border border-white/15 object-contain bg-black/30" />
                              </a>
                            )}
                            {m?.body && <p className="whitespace-pre-wrap">{m?.body}</p>}
                            {timeStr && <p className="text-[10px] text-slate-400 text-right">{timeStr}</p>}
                          </div>
                        </div>
                      );
                    })}
                    <div ref={threadEndRef} />
                  </div>

                  <div className="p-4 bg-[#090D16] border-t border-white/10 space-y-2">
                    {isClosed ? (
                      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 text-center text-xs font-bold text-emerald-300">
                        Case resolved — This live chat is closed.
                      </div>
                    ) : (
                      <>
                        {adminImage && (
                          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0D1322] border border-[#F5A623]/30 px-3 py-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <img src={adminImage} alt="Admin preview" className="w-10 h-10 rounded object-cover border border-white/10" />
                              <span className="text-[11px] text-slate-300 truncate">Screenshot attached</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setAdminImage("")}
                              className="text-xs text-rose-300 hover:text-rose-200 font-bold px-2 cursor-pointer"
                            >
                              ✕
                            </button>
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                          <label
                            className="px-3.5 py-2.5 rounded-xl bg-[#0D1322] hover:bg-[#141D33] border border-white/15 text-xs font-bold text-slate-200 cursor-pointer inline-flex items-center justify-center gap-1.5 shrink-0"
                            title="Attach screenshot"
                          >
                            <span>📎</span>
                            <span>Screenshot</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleAdminImagePick(e, notify)}
                              className="hidden"
                            />
                          </label>
                          <input
                            type="text"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSendReply(notify);
                              }
                            }}
                            placeholder="Type live reply to user..."
                            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0D1322] border border-white/15 text-xs text-white"
                          />
                          <button
                            type="button"
                            disabled={busyId === activeTicket.id || (!replyText.trim() && !adminImage)}
                            onClick={() => handleSendReply(notify)}
                            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F5A623] to-[#D9820B] text-[#07090F] font-extrabold text-xs cursor-pointer disabled:opacity-40"
                          >
                            {busyId === activeTicket.id ? "Sending..." : "Send Reply"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
