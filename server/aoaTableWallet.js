// AOA TABLE WALLET bridge (OLL-549, 27 Dec 2026, JS47). Isolated layer: links a table seat to the player's shared
// Arcades on Acid wallet through the Hub relay (/api/aoa-table/<player id>). Free play-money Acid Chips only.
// Adjustable: AOA_HUB_LOCAL / AOA_HUB_LIVE (relay address), AOA_TABLE_SYNC_MS (how often a seat's chips are reported),
// AOA_TABLE_BEAT_MS (keep-alive so a quiet seat is not treated as abandoned).
export const AOA_HUB_LOCAL = "http://localhost:6482";
export const AOA_HUB_LIVE = "https://arcades-on-acid-hub.onrender.com";
export const AOA_TABLE_SYNC_MS = 500;
export const AOA_TABLE_BEAT_MS = 30000;

const HUB = process.env.AOA_HUB_URL || (process.env.RENDER ? AOA_HUB_LIVE : AOA_HUB_LOCAL);
const PID_RE = /^[a-z0-9]{16,40}$/;
const SID_RE = /^[A-Za-z0-9_-]{4,64}$/;

export function aoaLinkFrom(msg, game) {
  const pid = msg && typeof msg.aoaPid === "string" ? msg.aoaPid : "";
  const sid = msg && typeof msg.aoaSid === "string" ? msg.aoaSid : "";
  if (!PID_RE.test(pid) || !SID_RE.test(sid)) return null;
  const ownerPlay = msg.aoaOwnerPlay && typeof msg.aoaOwnerPlay.balance === "number" && isFinite(msg.aoaOwnerPlay.balance)
    ? { balance: Math.max(0, Math.round(msg.aoaOwnerPlay.balance)), carried: msg.aoaOwnerPlay.carried === true } : null;
  const carry = msg.aoaCarry && typeof msg.aoaCarry === "object" && msg.aoaCarry.e && typeof msg.aoaCarry.e === "object" ? { e: msg.aoaCarry.e } : null;
  return { pid, sid, gen: 0, game, last: -1, busy: false, dirty: false, closed: false, ok: false, ownerPlay, carry };
}

async function call(link, body) {
  try {
    const r = await fetch(HUB + "/api/aoa-table/" + encodeURIComponent(link.pid), {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, sid: link.sid, game: link.game }),
    });
    if (!r.ok) return null;
    return await r.json();
  } catch { return null; }
}

/** Open (or resume) this tab's table session. Returns the chips to seat the player with, or null if not linked. */
export async function aoaOpen(link) {
  if (!link) return null;
  const j = await call(link, { op: "open", adjustable: true, ownerPlay: link.ownerPlay || undefined, carry: link.carry || undefined });
  if (!j || !j.seat) return null;
  link.gen = j.seat.gen; link.ok = true; link.closed = false; link.last = j.seat.held;
  return Math.max(0, Math.round(j.seat.held || 0));
}

/** Report the seat's current chips (stack + chips staked in the unfinished hand). */
export async function aoaSync(link, wealth) {
  if (!link || !link.ok || link.closed) return;
  if (link.reconciling) { link.dirty = true; link.deferred = wealth; return; }
  const w = Math.max(0, Math.round(wealth || 0));
  if (link.busy) { link.dirty = true; return; }
  if (w === link.last && !link.dirty) return;
  link.busy = true; link.dirty = false;
  const j = await call(link, { op: "sync", stack: w, gen: link.gen });
  link.busy = false;
  if (j && j.seat && j.seat.open && j.seat.gen === link.gen) link.last = w;
  if (link.dirty) { link.dirty = false; setTimeout(() => aoaSync(link, wealth), 50); }
}

export async function aoaBeat(link) {
  if (!link || !link.ok || link.closed) return null;
  return await call(link, { op: "beat", gen: link.gen });
}

/** Move any chips earned elsewhere (while seated) onto this seat. Returns chips added. */
export async function aoaTopup(link) {
  if (!link || !link.ok || link.closed || link.reconciling) return 0;
  link.reconciling = true;
  try {
    for (let i = 0; i < 40 && link.busy; i++) await new Promise((r) => setTimeout(r, 25));
    if (link.closed) return 0;
    const before = link.last;
    const j = await call(link, { op: "topup", gen: link.gen, ownerPlay: link.ownerPlay || undefined });
    if (!j || !j.seat || !j.seat.open) return 0;
    const add = Math.max(0, Math.round(j.seat.held - before));
    link.last = j.seat.held;
    return add;
  } finally { finishReconcile(link); }
}

function finishReconcile(link) {
  // Callers apply the returned amount in their promise continuation before this deferred sync.
  setTimeout(() => {
    link.reconciling = false;
  }, 0);
}

/** Apply an owner unlock/lock to a seat that is already at the table. */
export async function aoaAdjust(link, wealth) {
  if (!link || !link.ok || link.closed || link.reconciling || link.busy) return 0;
  link.reconciling = true;
  try {
    const j = await call(link, { op: "adjust", stack: Math.max(0, Math.round(wealth || 0)), gen: link.gen });
    if (!j || !j.seat || !j.seat.open) return 0;
    link.last = j.seat.held;
    return Math.round(j.claimed || 0);
  } finally { finishReconcile(link); }
}

/** Cash the seat's chips back into the shared wallet. */
export async function aoaClose(link, wealth) {
  if (!link || !link.ok || link.closed) return;
  link.closed = true;
  // let an in-flight sync finish first so the close is the last word
  for (let i = 0; i < 40 && link.busy; i++) await new Promise((r) => setTimeout(r, 50));
  await call(link, { op: "close", stack: Math.max(0, Math.round(wealth || 0)), gen: link.gen });
}
