import http from "http";
import { WebSocketServer } from "ws";
import pg from "pg";

const PORT = Number(process.env.WS_SYNC_PORT || 3099);
const DB_URL = process.env.DATABASE_URL;

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ ok: true, service: "ultimaxfx-ws" }));
});

const wss = new WebSocketServer({ server });
const clients = new Map();

wss.on("connection", (ws) => {
  clients.set(ws, { userId: null });
  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg && msg.type === "auth" && msg.userId != null) {
        clients.set(ws, { userId: String(msg.userId).trim() });
      }
    } catch {}
  });
  ws.on("close", () => {
    clients.delete(ws);
  });
});

const pgClient = new pg.Client({ connectionString: DB_URL });

async function startPgListen() {
  await pgClient.connect();
  await pgClient.query("LISTEN ultimaxfx_live");
  pgClient.on("notification", (msg) => {
    if (!msg?.payload) return;
    let payload = null;
    try {
      payload = JSON.parse(msg.payload);
    } catch {
      payload = { raw: msg.payload };
    }
    const targetUserId = payload?.user_id != null ? String(payload.user_id).trim() : "";
    const globalTables = new Set(["ufx_gold_chart_control", "user_notifications", "ufx_read_notifications", "ufx_gateway_settings", "ufx_payment_settings"]);
    const out = JSON.stringify({ type: "db_sync", event: payload });

    for (const [sock, meta] of clients.entries()) {
      if (sock.readyState !== 1) continue;
      if (globalTables.has(payload?.table) || !targetUserId || (meta.userId && meta.userId === targetUserId)) {
        sock.send(out);
      }
    }
  });
  pgClient.on("error", () => {
    setTimeout(startPgListen, 2000);
  });
}

startPgListen().catch((err) => {
  console.error("PG_LISTEN_ERR:", err.message);
  process.exit(1);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`ULTIMAXFX_WS_LISTENING_127.0.0.1:${PORT}`);
});
