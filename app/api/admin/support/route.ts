import { requireAdmin } from "@/lib/adminAuth";
import { NextRequest, NextResponse } from "next/server";
import { getPool, ensureAdminSchema } from "../_db";

async function ensureSupportTables(pool: any) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ufx_support_tickets (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      subject VARCHAR(160) NOT NULL,
      message TEXT NOT NULL,
      reply TEXT,
      status VARCHAR(32) DEFAULT 'Open',
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
  await pool.query(`
    ALTER TABLE ufx_support_tickets
    ADD COLUMN IF NOT EXISTS reply TEXT,
    ADD COLUMN IF NOT EXISTS status VARCHAR(32) DEFAULT 'Open'
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS ufx_support_messages (
      id SERIAL PRIMARY KEY,
      ticket_id INTEGER NOT NULL,
      sender_role VARCHAR(16) NOT NULL,
      sender_id INTEGER,
      body TEXT NOT NULL,
      attachment_url TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
  await pool.query(`
    ALTER TABLE ufx_support_messages
    ADD COLUMN IF NOT EXISTS attachment_url TEXT
  `);
}

export async function GET(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    const pool = getPool();
    await ensureAdminSchema(pool);
    await ensureSupportTables(pool);

    const tRes = await pool.query(`
      SELECT
        t.id,
        t.user_id,
        t.subject,
        t.message,
        COALESCE(t.reply, '') AS reply,
        COALESCE(t.status, 'Open') AS status,
        t.created_at,
        COALESCE(u.full_name, '') AS full_name,
        COALESCE(u.username, '') AS username,
        COALESCE(u.email, '') AS email
      FROM ufx_support_tickets t
      LEFT JOIN users u ON u.id = t.user_id
      ORDER BY t.created_at DESC, t.id DESC
      LIMIT 300
    `);

    const mRes = await pool.query(`
      SELECT
        id,
        ticket_id,
        sender_role,
        sender_id,
        body,
        COALESCE(attachment_url, '') AS attachment_url,
        created_at
      FROM ufx_support_messages
      ORDER BY id ASC
      LIMIT 3000
    `);

    const msgMap = new Map<number, any[]>();
    for (const m of mRes.rows || []) {
      const tid = Number(m.ticket_id);
      if (!msgMap.has(tid)) msgMap.set(tid, []);
      msgMap.get(tid)!.push(m);
    }

    const tickets = (tRes.rows || []).map((t: any) => {
      const thread = msgMap.get(Number(t.id)) || [];
      if (thread.length === 0) {
        if (t.message) {
          thread.push({
            id: `init-${t.id}`,
            ticket_id: t.id,
            sender_role: "user",
            sender_id: t.user_id,
            body: t.message,
            attachment_url: "",
            created_at: t.created_at,
          });
        }
        if (t.reply) {
          thread.push({
            id: `rep-${t.id}`,
            ticket_id: t.id,
            sender_role: "admin",
            sender_id: null,
            body: t.reply,
            attachment_url: "",
            created_at: t.created_at,
          });
        }
      }
      return { ...t, messages: thread };
    });

    const perUserMap = new Map<number, any>();
    for (const t of tickets) {
      const uid = Number(t.user_id);
      const thread = Array.isArray(t.messages) ? t.messages : [];
      if (!perUserMap.has(uid)) {
        perUserMap.set(uid, {
          ...t,
          messages: [...thread],
        });
      } else {
        const base = perUserMap.get(uid);
        base.messages = [...thread, ...base.messages];
        if (!base.subject && t.subject) base.subject = t.subject;
      }
    }

    return NextResponse.json({ ok: true, tickets: Array.from(perUserMap.values()) });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load support messages" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const authErr = await requireAdmin(req);
  if (authErr) return authErr;

  try {
    const bodyJson = await req.json();
    const idNum = Number(bodyJson?.ticketId);
    const closeChat = Boolean(bodyJson?.closeChat);
    const cleanReply = String(bodyJson?.reply ?? "").trim();
    const cleanAttachment = String(bodyJson?.attachmentUrl ?? "").trim();

    if (!idNum) {
      return NextResponse.json({ error: "ticketId is required" }, { status: 400 });
    }

    const pool = getPool();
    await ensureAdminSchema(pool);
    await ensureSupportTables(pool);

    const existing = await pool.query(
      `SELECT id, user_id, subject, message, reply, status, created_at FROM ufx_support_tickets WHERE id = $1`,
      [idNum]
    );
    if (!existing.rows.length) {
      return NextResponse.json({ error: "Support ticket not found" }, { status: 404 });
    }

    const cur = existing.rows[0];
    if (String(cur.status || "").toLowerCase() === "closed" && closeChat) {
      return NextResponse.json({ ok: true, message: "Case is already closed." });
    }

    if (cleanReply || cleanAttachment) {
      await pool.query(
        `INSERT INTO ufx_support_messages (ticket_id, sender_role, sender_id, body, attachment_url) VALUES ($1, 'admin', NULL, $2, $3)`,
        [idNum, cleanReply || "Screenshot", cleanAttachment || null]
      );
    }

    if (closeChat) {
      const resolvedNote = "Case resolved";
      await pool.query(
        `INSERT INTO ufx_support_messages (ticket_id, sender_role, sender_id, body, attachment_url) VALUES ($1, 'system', NULL, $2, NULL)`,
        [idNum, resolvedNote]
      );
      const nextReply = cleanReply ? `${cleanReply}\n${resolvedNote}` : cur.reply || resolvedNote;
      await pool.query(
        `UPDATE ufx_support_tickets SET reply = $1, status = 'Closed' WHERE id = $2`,
        [nextReply, idNum]
      );
      return NextResponse.json({
        ok: true,
        message: "Live chat closed. Case resolved message sent to user.",
      });
    }

    if (!cleanReply && !cleanAttachment) {
      return NextResponse.json({ error: "Reply message or screenshot is required" }, { status: 400 });
    }

    await pool.query(
      `UPDATE ufx_support_tickets SET reply = COALESCE(NULLIF($1, ''), reply), status = 'Open' WHERE id = $2`,
      [cleanReply, idNum]
    );

    return NextResponse.json({
      ok: true,
      message: "Live reply sent to user.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to process admin support action" },
      { status: 500 }
    );
  }
}
