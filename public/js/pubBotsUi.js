// Acid Roulette — 1-tap Pub Table House Bots UI (lobby, /play, /tv) · free play-money Acid Chips only · JS47
const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function pubBarHtml(where, state) {
  const pub = state ? (state.pubBots || 0) : 0;
  const cap = state ? (state.pubCap ?? 5) : 5;
  const full = pub >= cap;
  const lobby = where === "lobby";
  const btn = (cls, testid, label, action, disabled) => lobby
    ? '<a class="' + cls + '" href="/play?pub=' + action + '" data-testid="' + testid + '">' + label + "</a>"
    : '<button type="button" class="' + cls + '" data-pub-action="' + action + '" data-testid="' + testid + '"' + (disabled ? " disabled" : "") + ">" + label + "</button>";
  return '<div class="pub-bot-bar' + (where === "tv" ? " tv" : "") + '" data-testid="pub-bot-bar-' + where + '" data-pub-where="' + where + '">'
    + '<span class="pub-bot-title">🍻 Pub Table</span>'
    + btn("pub-btn pub-fill", "pub-fill-" + where, "🍻 + Fill Table with Pub Bots", "fill", full)
    + btn("pub-btn", "pub-add-" + where, "+1 Bot", "add", full)
    + btn("pub-btn", "pub-clear-" + where, "Clear Bots", "clear", pub === 0)
    + (pub > 0 ? '<span class="pub-count" data-testid="pub-count-' + where + '">' + pub + " pub bot" + (pub === 1 ? "" : "s") + "</span>" : "")
    + "</div>";
}

export function bindPubBar(socket, root) {
  (root || document).querySelectorAll("[data-pub-action]").forEach((b) => {
    b.onclick = () => socket.emit("pub:" + b.getAttribute("data-pub-action"));
  });
}

export function refreshPubBar(socket, where, state) {
  const sel = '[data-testid="pub-bot-bar-' + where + '"]';
  const bar = document.querySelector(sel);
  if (!bar || !state) return;
  const sig = [state.pubBots || 0, state.pubCap ?? 5].join("|");
  if (bar.dataset.sig === sig) return;
  bar.outerHTML = pubBarHtml(where, state);
  const nb = document.querySelector(sel);
  if (nb) nb.dataset.sig = sig;
  bindPubBar(socket, nb);
}

export function applyLobbyPubChoice(socket) {
  const q = new URLSearchParams(window.location.search).get("pub");
  if (q === "fill") socket.emit("pub:fill");
  else if (q === "add") socket.emit("pub:add");
  if (q) { try { history.replaceState(null, "", window.location.pathname); } catch {} }
}

let ownerPin = "";
let ownerOpen = false;
export function pubOwnerHtml(state) {
  if (!state) return "";
  if (!ownerOpen) return '<div class="fuse-row pub-owner" data-testid="pub-owner-locked" style="flex-direction:column;align-items:stretch;gap:6px">'
    + "<label>🍻 House Bots (owner)</label>"
    + '<div style="display:flex;gap:6px;align-items:center">'
    + '<input type="password" inputmode="numeric" maxlength="4" class="input-field" id="pubPinInput" placeholder="PIN" aria-label="Owner PIN" data-testid="pub-pin" style="padding:7px 10px;font-size:16px;width:90px" />'
    + '<button type="button" class="btn" id="pubPinUnlock" data-testid="pub-pin-unlock">Unlock</button>'
    + '<span class="pub-pin-err" id="pubPinErr" hidden>Wrong PIN</span></div></div>';
  const cap = state.pubCap ?? 5;
  const pace = state.pubPace || "pub";
  return '<div class="fuse-row pub-owner" data-testid="pub-owner-open" style="flex-direction:column;align-items:stretch;gap:6px">'
    + "<label>🍻 House Bots (owner)</label>"
    + '<div class="pub-dial"><span>Bot count</span><div class="seg-group" data-testid="pub-cap">'
    + [1, 2, 3, 4, 5].map((v) => '<button type="button" class="seg-btn' + (cap === v ? " active" : "") + '" data-pub-cap="' + v + '" data-testid="pub-cap-' + v + '">' + v + "</button>").join("")
    + "</div></div>"
    + '<div class="pub-dial"><span>Betting pace</span><div class="seg-group" data-testid="pub-pace">'
    + [["snappy", "Snappy"], ["pub", "Pub Chat"], ["chill", "Chill"]].map(([k, l]) => '<button type="button" class="seg-btn' + (pace === k ? " active" : "") + '" data-pub-pace="' + k + '" data-testid="pub-pace-' + k + '">' + l + "</button>").join("")
    + "</div></div>"
    + '<label class="pub-dial" style="cursor:pointer"><span>Cheeky pub banter bubbles</span><input type="checkbox" id="pubBanterToggle" data-testid="pub-banter"' + (state.pubBanterOn !== false ? " checked" : "") + " /></label>"
    + "</div>";
}

export function bindPubOwner(socket, modal, rerender, toast) {
  const unlock = modal.querySelector("#pubPinUnlock");
  if (unlock) unlock.onclick = () => {
    const v = String(modal.querySelector("#pubPinInput").value || "").trim();
    if (v === "4444") { ownerPin = v; ownerOpen = true; rerender(); }
    else { const e = modal.querySelector("#pubPinErr"); if (e) e.hidden = false; }
  };
  const send = (patch) => socket.emit("pub:settings", { pin: ownerPin, ...patch }, (r) => { if (r && !r.ok && toast) toast(r.error || "Owner PIN needed"); });
  modal.querySelectorAll("[data-pub-cap]").forEach((b) => { b.onclick = () => send({ cap: Number(b.getAttribute("data-pub-cap")) }); });
  modal.querySelectorAll("[data-pub-pace]").forEach((b) => { b.onclick = () => send({ pace: b.getAttribute("data-pub-pace") }); });
  const bt = modal.querySelector("#pubBanterToggle");
  if (bt) bt.onchange = () => send({ banter: bt.checked });
}

/** Extra lines inside a pub regular's player card: their bets / payout + short banter bubble. */
export function pubCardBits(p) {
  if (!p.isPubBot) return "";
  const line = p.pending ? "🤔 Picking bets…" : p.betSummary ? "🎯 " + esc(p.betSummary) : "—";
  const payout = p.lastWin > 0 ? ' <b class="pub-paid">→ paid ' + Number(p.lastWin).toLocaleString() + "</b>" : "";
  return '<div class="pub-bet-line" data-testid="pub-bet-line">' + line + payout + "</div>"
    + (p.speech ? '<div class="pub-bubble pub-bubble-' + esc(p.speechKind || "win") + '" data-testid="pub-bubble">“' + esc(p.speech) + "”</div>" : "");
}
