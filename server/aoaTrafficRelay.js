// AOA anonymous traffic relay (31 Dec 2026, JS47). Isolated layer.
// Browsers on this game post light anonymous events to POST /api/aoa-traffic (same origin).
// This server adds game-level events (room created, player joined, game start/finish) from a light room snapshot,
// and forwards signed batches to the Hub, fire-and-forget. A Hub that is down or asleep never slows or breaks play.
// No wallet ids, names or IP addresses are forwarded.
import crypto from "node:crypto";
import express from "express";

const HUB = process.env.AOA_HUB_URL || (process.env.RENDER ? "https://arcades-on-acid-hub.onrender.com" : "http://localhost:6482");
const FLUSH_MS = Math.max(500, Number(process.env.AOA_PLAYERS_FLUSH_MS) || 5000);
const SNAP_MS = Math.max(1000, Number(process.env.AOA_PLAYERS_SNAP_MS) || 3000);
const TIMEOUT_MS = 4000;
const MAX_QUEUE = 3000;
const BOOT = Date.now().toString(36) + crypto.randomBytes(3).toString("hex");
const TYPES = ["page_view", "heartbeat", "game_start", "room_created", "player_joined", "game_finished", "sign_in", "sign_up", "tv_open"];

function secret() {
  const a = String(process.env.AOA_HOUSE_BANK_SECRET || "").trim();
  if (a.length >= 16) return a;
  const f = String(process.env.AOA_FRIEND_SECRET || "").trim();
  return f.length >= 32 ? f : null;
}

export function mountTraffic(app, game, snapshot) {
  const queue = [];
  let timer = null, sending = false, backoff = FLUSH_MS, seq = 0, live = null;
  const stats = { sent: 0, failed: 0, dropped: 0 };

  function later(ms) { if (timer) return; timer = setTimeout(() => { timer = null; void flush(); }, ms); timer.unref?.(); }
  function push(e) {
    queue.push(e);
    if (queue.length > MAX_QUEUE) { queue.splice(0, queue.length - MAX_QUEUE); stats.dropped++; }
    later(queue.length >= 100 ? 100 : FLUSH_MS);
  }
  function note(type, extra = {}) {
    try { push(Object.assign({ id: game + ":" + BOOT + ":" + (++seq), type, game, at: Date.now() }, extra)); } catch {}
  }

  async function flush() {
    if (sending || (!queue.length && !live)) return;
    const s = secret();
    if (!s) { queue.length = 0; live = null; return; }
    sending = true;
    const batch = queue.slice(0, 150);
    const snap = live;
    try {
      const raw = JSON.stringify({ game, events: batch, live: snap || undefined });
      const sig = crypto.createHmac("sha256", s).update("aoa-players-v1\n").update(raw).digest("hex");
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      let ok = false;
      try {
        const r = await fetch(HUB.replace(/\/$/, "") + "/api/players/report", { method: "POST", headers: { "Content-Type": "application/json", "X-AOA-Players-Sig": sig }, body: raw, signal: ctl.signal });
        ok = r.ok;
      } finally { clearTimeout(to); }
      if (ok) { queue.splice(0, batch.length); if (live === snap) live = null; stats.sent += batch.length; backoff = FLUSH_MS; }
      else { stats.failed++; backoff = Math.min(backoff * 2, 60000); }
    } catch { stats.failed++; backoff = Math.min(backoff * 2, 60000); }
    sending = false;
    if (queue.length) later(backoff);
  }

  // Same-origin browser events. Always answers straight away.
  app.post("/api/aoa-traffic", express.text({ type: "*/*", limit: "8kb" }), (req, res) => {
    res.status(204).end();
    try {
      let body = {}; try { body = JSON.parse(String(req.body || "{}")); } catch {}
      const list = (Array.isArray(body.events) ? body.events : [body]).slice(0, 10);
      for (const r of list) {
        if (!r || typeof r !== "object" || !TYPES.includes(r.type)) continue;
        if (!["page_view", "heartbeat", "tv_open", "sign_in", "sign_up"].includes(r.type)) continue;
        const e = { type: r.type, game, at: Date.now() };
        if (typeof r.did === "string" && /^[A-Za-z0-9_-]{8,40}$/.test(r.did)) e.did = r.did;
        if (["phone", "tablet", "tv"].includes(r.dev)) e.dev = r.dev;
        if (typeof r.venue === "string" && r.venue.trim()) e.venue = r.venue.replace(/[<>"'&]/g, "").trim().slice(0, 32);
        if (typeof r.room === "string" && /^[A-Z0-9]{1,8}$/.test(r.room)) e.room = r.room;
        push(e);
      }
    } catch {}
  });

  // Room snapshot diffing: detects rooms created, players joined, games started and finished.
  if (typeof snapshot === "function") {
    let prev = new Map();
    let primed = false;
    const tick = () => {
      try {
        const rooms = snapshot() || [];
        const next = new Map();
        let players = 0, tvs = 0;
        for (const r of rooms) {
          next.set(r.code, r);
          players += r.players || 0; tvs += r.tvs || 0;
          const p = prev.get(r.code);
          if (!primed) continue;
          if (!p) { note("room_created", { dev: r.tvs ? "tv" : undefined, venue: r.venue || undefined }); if (r.players) note("player_joined", { n: r.players, venue: r.venue || undefined }); }
          else if (r.players > p.players) note("player_joined", { n: r.players - p.players, venue: r.venue || undefined });
          if (p) {
            if (r.started > p.started) note("game_start", { n: r.started - p.started, venue: r.venue || undefined });
            if (r.finished > p.finished) note("game_finished", { n: r.finished - p.finished, venue: r.venue || undefined });
          } else {
            if (r.started > 0 && r.state === "playing") note("game_start", { venue: r.venue || undefined });
          }
        }
        prev = next; primed = true;
        live = { rooms: rooms.length, players, tvs };
        later(FLUSH_MS);
      } catch {}
    };
    setInterval(tick, SNAP_MS).unref?.();
    setTimeout(tick, 500).unref?.();
  }
  return stats;
}
