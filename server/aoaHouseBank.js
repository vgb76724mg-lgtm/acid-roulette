// AOA HOUSE BANK reporter (31 Dec 2026, JS47). Isolated layer.
// Sends each settled hand / spin / round to the Hub's House Bank: game, table, tokens staked, tokens paid out.
// Fire-and-forget: reports are queued and sent in batches; a Hub that is down or asleep never slows or breaks play.
// Signing secret: AOA_HOUSE_BANK_SECRET, else AOA_FRIEND_SECRET (same as the Hub). Hub address: AOA_HUB_URL.
// Fun play tokens only. No cash value, no cash-out.
import crypto from "node:crypto";

const HUB = process.env.AOA_HUB_URL || (process.env.RENDER ? "https://arcades-on-acid-hub.onrender.com" : "http://localhost:6482");
const FLUSH_MS = Math.max(250, Number(process.env.AOA_HOUSE_BANK_FLUSH_MS) || 2000);
const TIMEOUT_MS = 4000;
const MAX_QUEUE = 5000;
const BOOT = Date.now().toString(36) + crypto.randomBytes(3).toString("hex");

function secret() {
  const a = String(process.env.AOA_HOUSE_BANK_SECRET || "").trim();
  if (a.length >= 16) return a;
  const f = String(process.env.AOA_FRIEND_SECRET || "").trim();
  return f.length >= 32 ? f : null;
}

const queue = [];
let timer = null, sending = false, backoff = FLUSH_MS, seq = 0;
export const aoaHouseBankStats = { queued: 0, sent: 0, failed: 0, dropped: 0, lastError: "" };

function later(ms) {
  if (timer) return;
  timer = setTimeout(() => { timer = null; void flush(); }, ms);
  timer.unref?.();
}

async function flush() {
  if (sending || !queue.length) return;
  const s = secret();
  if (!s) { aoaHouseBankStats.lastError = "no secret"; queue.length = 0; return; }
  sending = true;
  const batch = queue.slice(0, 100);
  try {
    const raw = JSON.stringify({ reports: batch });
    const sig = crypto.createHmac("sha256", s).update("aoa-house-bank-v1\n").update(raw).digest("hex");
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    let ok = false;
    try {
      const r = await fetch(HUB.replace(/\/$/, "") + "/api/house-bank/report", {
        method: "POST", headers: { "Content-Type": "application/json", "X-AOA-House-Sig": sig }, body: raw, signal: ctl.signal,
      });
      ok = r.ok;
      if (!ok) aoaHouseBankStats.lastError = "HTTP " + r.status;
    } finally { clearTimeout(to); }
    if (ok) {
      queue.splice(0, batch.length);
      aoaHouseBankStats.sent += batch.length;
      backoff = FLUSH_MS;
    } else {
      aoaHouseBankStats.failed++;
      backoff = Math.min(backoff * 2, 60000);
    }
  } catch (e) {
    aoaHouseBankStats.failed++;
    aoaHouseBankStats.lastError = String(e && e.message || e).slice(0, 120);
    backoff = Math.min(backoff * 2, 60000);
  }
  sending = false;
  aoaHouseBankStats.queued = queue.length;
  if (queue.length) later(backoff);
}

/** Queue one settled result. Never throws. */
export function aoaHouseReport(game, table, staked, payout, opts = {}) {
  try {
    if (process.env.AOA_HOUSE_BANK_OFF === "1") return;
    const st = Math.round(Number(staked) || 0), po = Math.round(Number(payout) || 0);
    const hands = opts.hands == null ? 1 : Math.max(0, Math.round(Number(opts.hands) || 0));
    if (!st && !po && !hands) return;
    const id = String(game) + ":" + BOOT + ":" + (++seq);
    queue.push({ id, game: String(game), table: String(table || "main").slice(0, 48), staked: st, payout: po, hands, at: Date.now() });
    if (queue.length > MAX_QUEUE) { queue.splice(0, queue.length - MAX_QUEUE); aoaHouseBankStats.dropped++; }
    aoaHouseBankStats.queued = queue.length;
    later(queue.length >= 50 ? 50 : FLUSH_MS);
  } catch { /* never break gameplay */ }
}
