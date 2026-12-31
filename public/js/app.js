// Acid Roulette — Unified Client (/play, /tv, /hand) · FREE PLAY-MONEY ACID CHIPS ONLY
import { RouletteWheel, pocketColor } from "./wheel.js?v=r5";
import { renderBettingMat, renderRacetrack, formatChipShort, chipColorClass } from "./mat.js?v=r4";
import { qrSvgPath } from "./qr.js?v=r4";
import { setSoundEnabled, playChipClink, playAcidSurgeZap, playWinFanfare } from "./sfx.js?v=r5";
import { aoa, setAoaSoundOn, mountFairgroundButton, mountRouletteVolumePill } from "./aoaRoulette.js?v=aoa3";
import { bindInviteButton } from "./inviteShare.js?v=r6";
import { voiceSprinkle } from "./voiceSprinkle.js?v=v1";
import { getAudioSettings } from "./sfx.js?v=r5";
import { pubBarHtml, bindPubBar, refreshPubBar, applyLobbyPubChoice, pubOwnerHtml, bindPubOwner, pubCardBits } from "./pubBotsUi.js?v=pub1";


// ---- Shared bells / horns / crowd snippets (26 Dec 2026, JS47). Background music removed from Roulette at Gavin's request (26 Dec 2026). ----
const aoaSfxApi = () => (typeof window !== "undefined" ? window.AoaSfx || null : null);
const aoaLevel = () => { const g = getAudioSettings(); return g.muted ? 0 : g.volume; };
function aoaSyncBed() {
  // No background music on Roulette: make sure the rotating tune bed never runs.
  const a = aoaSfxApi(); if (!a) return;
  try { if (a.state && a.state().bedWant && a.bedStop) a.bedStop(); } catch {}
}
function aoaStinger(fn) {
  const a = aoaSfxApi(); if (!a) return;
  try { a.configure({ level: aoaLevel }); fn(a); } catch {}
  aoaSyncBed();
}
["pointerdown", "touchend", "keydown"].forEach((t) => window.addEventListener(t, () => aoaSyncBed(), { passive: true }));
let aoaMissFlip = 0;

const CHIP_VALUES = [10, 25, 100, 500, 1000];
const EMOJIS = ["🔥", "🥂", "🎯", "😂", "💥", "😱"];

const socket = window.io(); window.__aoaRouletteSocket = socket;

const ui = {
  route: normalizeRoute(window.location.pathname),
  roomCode: new URLSearchParams(window.location.search).get("room")?.toUpperCase() || "",
  playerId: null,
  state: null,
  selectedChip: 25,
  matTab: "mat", // mat | racetrack
  showFuseBoard: false,
  playerName: localStorage.getItem("ar_name") || "You",
  playerAvatar: localStorage.getItem("ar_avatar") || null,
  invited: new URLSearchParams(window.location.search).get("invite") === "1",
  inviteError: "",
  lastSpinHandled: 0,
  lastSettledHandled: 0,
  wheel: null,
  shellBuilt: false,
};

function normalizeRoute(p) {
  if (p.startsWith("/tv")) return "tv";
  if (p.startsWith("/hand")) return "hand";
  if (p.startsWith("/play")) return "play";
  return "lobby";
}

function showToast(msg) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { el.hidden = true; }, 2400);
}

function spawnEmojiBurst({ emoji, playerName }) {
  const layer = document.getElementById("emojiLayer");
  if (!layer) return;
  const node = document.createElement("div");
  node.className = "emoji-float";
  node.style.left = (15 + Math.random() * 70) + "%";
  node.innerHTML = `<div>${escapeHtml(emoji)}</div><span>${escapeHtml(playerName || "")}</span>`;
  layer.appendChild(node);
  setTimeout(() => node.remove(), 2300);
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function canRepeatBet(isBetting, me) {
  return !!isBetting && !!me && !!me.hasLastBets && !(me.totalBet > 0);
}

function getMe() {
  if (!ui.state || !ui.playerId) return null;
  return ui.state.players.find((p) => p.id === ui.playerId) || null;
}

function renderLegalBar() {
  return `
    <div class="legal-bar" data-testid="legal-banner">
      <span>FREE PLAY-MONEY · NO REAL MONEY · ACID CHIPS ONLY</span>
      <span class="legal-pill">EUROPEAN SINGLE-ZERO (0–36)</span>
    </div>
  `;
}

function renderStatsStrip(state) {
  const hist = state.history || [];
  const hc = state.hotCold || { hot: [], cold: [], stats: { redPct: 0, blackPct: 0, greenPct: 0 } };
  const pills = hist.slice(0, 20).map((n, idx) => {
    const col = pocketColor(n);
    return `<span class="hist-pill hist-${col}${idx === 0 ? " is-latest" : ""}">${n}</span>`;
  }).join("");

  const hotHtml = hc.hot.map((h) => `<span class="hc-mini hist-${h.color}">${h.number}</span>`).join("");
  const coldHtml = hc.cold.map((c) => `<span class="hc-mini hist-${c.color}">${c.number}</span>`).join("");

  return `
    <div class="history-marquee" data-testid="history-marquee">${pills}</div>
    <div class="hot-cold-group" data-testid="hot-cold-strip">
      <div class="hc-box"><span class="hc-label-hot">🔥 HOT</span>${hotHtml}</div>
      <div class="hc-box"><span class="hc-label-cold">❄️ COLD</span>${coldHtml}</div>
      <div class="hc-box">R ${hc.stats.redPct}% · B ${hc.stats.blackPct}% · 0 ${hc.stats.greenPct}%</div>
    </div>
  `;
}

function renderSurgeBar(state) {
  const s = state.settings || {};
  const mults = state.currentSpin?.surgeMultipliers || {};
  const entries = Object.entries(mults);
  if (!s.acidSurge) {
    return `<div class="surge-bar" data-testid="surge-bar">Classic European Mode · Straight-Up pays <strong>35:1</strong></div>`;
  }
  if (entries.length === 0) {
    return `<div class="surge-bar" data-testid="surge-bar">⚡ <strong>ACID SURGE ON</strong> · 1–3 lucky numbers boost up to <strong>250×</strong> on spin!</div>`;
  }
  const chips = entries.map(([n, m]) => `<span class="surge-chip">#${n} ⚡${m}×</span>`).join("");
  return `<div class="surge-bar" data-testid="surge-bar">⚡ ACID SURGE: ${chips}</div>`;
}

// Player profile characters (public/avatars/<key>.png)
const AR_PROFILE_CHARS = [["oldbo", "Old Bo"], ["kim", "Kim"], ["macron", "Macron"], ["prichard", "Prichard"], ["karen", "Karen"], ["tinfoil", "Tinfoil Guy"], ["alice", "Alice"], ["tiggy_kid", "Tiggy Kid"]];

function renderPlayerCard(p, isMe) {
  const av = p.avatar
    ? `<img class="avatar-img" src="${escapeHtml(p.avatar)}" alt="${escapeHtml(p.name)}" />`
    : `<div class="avatar-fallback">${escapeHtml((p.name || "P").slice(0, 1).toUpperCase())}</div>`;
  const winBadge = p.lastWin > 0
    ? `<span class="player-win-badge">+${p.lastWin.toLocaleString()}${p.lastSurgeHit ? " ⚡" + p.lastSurgeHit.multiplier + "×" : ""}</span>`
    : "";
  return `
    <div class="player-card${isMe ? " is-me" : ""}${p.lastWin > 0 ? " is-winner" : ""}${p.isPubBot ? " is-pub" : ""}"${p.isPubBot ? ` data-pub-bot="${escapeHtml(p.botKey)}"` : ""}>
      ${winBadge}
      ${av}
      <div class="player-meta">
        <div class="player-name">${escapeHtml(p.name)}${isMe ? " (You)" : ""}${p.waitingNext ? ` <span class="angry-next" data-testid="angry-next">😠 Next spin</span>` : ""}</div>
        <div class="player-chips">🪙 ${p.chips.toLocaleString()} · Bet ${p.totalBet.toLocaleString()}</div>
        ${p.speech && !p.isPubBot ? `<div class="player-speech">“${escapeHtml(p.speech)}”</div>` : ""}
        ${pubCardBits(p)}
      </div>
    </div>
  `;
}

function renderQrSvg(url, size = 210) {
  const qr = qrSvgPath(url);
  return `
    <svg data-testid="tv-qr" data-url="${escapeHtml(url)}" width="${size}" height="${size}" viewBox="0 0 ${qr.size} ${qr.size}" shape-rendering="crispEdges" role="img" aria-label="QR code to join room" style="display:block;background:#fff;border-radius:10px">
      <rect width="${qr.size}" height="${qr.size}" fill="#ffffff" />
      <path d="${qr.d}" fill="#000000" />
    </svg>
  `;
}

function renderFuseBoardModal() {
  const existing = document.getElementById("fuseModal");
  if (!ui.showFuseBoard || !ui.state) {
    if (existing) existing.remove();
    return;
  }
  const s = ui.state.settings;
  const me = getMe();

  const html = `
    <div class="modal-backdrop" id="fuseModal" data-testid="fuse-board-modal">
      <div class="modal-card">
        <div class="modal-head">
          <h2>⚡ Fuse Board Shortcuts</h2>
          <button type="button" class="btn" id="btnCloseFuse" data-testid="btn-close-fuse">✕</button>
        </div>

        <div class="fuse-row">
          <label>Spin Speed</label>
          <div class="seg-group">
            ${["dramatic", "normal", "quick"].map((sp) => `
              <button type="button" class="seg-btn${s.spinSpeed === sp ? " active" : ""}" data-fuse-speed="${sp}" data-testid="fuse-speed-${sp}">${sp[0].toUpperCase() + sp.slice(1)}</button>
            `).join("")}
          </div>
        </div>

        <div class="fuse-row">
          <label>⚡ Acid Surge (up to 250×)</label>
          <div class="seg-group">
            <button type="button" class="seg-btn${s.acidSurge ? " active" : ""}" data-fuse-surge="true" data-testid="fuse-surge-on">ON</button>
            <button type="button" class="seg-btn${!s.acidSurge ? " active" : ""}" data-fuse-surge="false" data-testid="fuse-surge-off">OFF (35:1)</button>
          </div>
        </div>

        <div class="fuse-row">
          <label>Auto-Spin Timer</label>
          <div class="seg-group">
            ${["manual", "15s", "25s"].map((au) => `
              <button type="button" class="seg-btn${s.autoSpin === au ? " active" : ""}" data-fuse-auto="${au}" data-testid="fuse-auto-${au}">${au === "manual" ? "Manual" : au}</button>
            `).join("")}
          </div>
        </div>

        <div class="fuse-row">
          <label>Sound & Wheel Clatter</label>
          <div class="seg-group">
            <button type="button" class="seg-btn${s.soundEnabled ? " active" : ""}" data-fuse-sound="true" data-testid="fuse-sound-on">ON</button>
            <button type="button" class="seg-btn${!s.soundEnabled ? " active" : ""}" data-fuse-sound="false" data-testid="fuse-sound-off">OFF</button>
          </div>
        </div>

        <div class="fuse-row" data-testid="fuse-fairground">
          <label>🎡 Subtle Fairground Ambience</label>
          <div class="seg-group" id="aoaFairSlot"></div>
        </div>

        <div class="fuse-row">
          <label>House Players at Table</label>
          <div class="seg-group">
            <button type="button" class="seg-btn${s.botsEnabled ? " active" : ""}" data-fuse-bots="true">ON</button>
            <button type="button" class="seg-btn${!s.botsEnabled ? " active" : ""}" data-fuse-bots="false">OFF</button>
          </div>
        </div>

        ${pubOwnerHtml(ui.state)}

        ${me ? `
          <div class="fuse-row" style="flex-direction:column;align-items:stretch;gap:6px">
            <label>Player Name & Profile Pic</label>
            <div style="display:flex;gap:6px">
              <input type="text" class="input-field" id="profileNameInput" value="${escapeHtml(me.name)}" maxlength="18" style="padding:7px 10px;font-size:13px" />
              <button type="button" class="btn btn-gold" id="btnSaveProfile">Save</button>
            </div>
            <input type="file" id="profilePicInput" accept="image/*" style="font-size:12px;color:var(--muted)" />
            <div style="font-size:12px;color:var(--muted);margin-top:4px">Or pick a character:</div>
            <div class="ar-char-grid" id="profileCharPick" data-testid="profile-char-pick" style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px">
              ${AR_PROFILE_CHARS.map(([k, label]) => `<button type="button" class="ar-char-opt" data-profile-char="${k}" data-testid="profile-char-${k}" style="display:flex;flex-direction:column;align-items:center;gap:2px;background:#ffffff12;border:2px solid ${ui.playerAvatar === "/avatars/" + k + ".png" ? "#ffd600" : "transparent"};border-radius:12px;color:#fff;font-size:11px;padding:4px;cursor:pointer"><img src="/avatars/${k}.png" alt="${label}" style="width:44px;height:44px;border-radius:50%;object-fit:cover" /><span>${label}</span></button>`).join("")}
            </div>
          </div>
        ` : ""}

        <!-- Save to Contacts (27 Dec 2026, JS47): plain native link to the inline vCard -->
        <button type="button" class="aoaContactLink" id="optsTxtFriend" data-testid="menu-txt-friend" style="display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;border-radius:14px;border:2px solid #7cf06b;background:#0d4d2b;color:#fff;font-weight:900;font-size:17px;margin:8px 0;cursor:pointer">💬 Txt a friend · QR</button>
        <a class="aoaContactLink" href="/arcades-on-acid.vcf" data-testid="settings-save-contact" style="display:flex;align-items:center;justify-content:center;min-height:46px;margin:10px 0 4px;border-radius:14px;border:2px solid #ffd54f;background:rgba(255,255,255,.08);color:#fff;font-weight:900;font-size:17px;text-decoration:none;touch-action:manipulation">📇 Save to Contacts</a>
        <div style="display:flex;justify-content:space-between;gap:8px;margin-top:4px">
          <button type="button" class="btn btn-danger" id="btnResetFuse" data-testid="btn-reset-fuse">↺ Reset Fuse Board</button>
          <button type="button" class="btn btn-gold" id="btnDoneFuse">Done</button>
        </div>
      </div>
    </div>
  `;

  if (existing) existing.outerHTML = html;
  else document.body.insertAdjacentHTML("beforeend", html);

  const modal = document.getElementById("fuseModal");
  modal.onclick = (e) => {
    if (e.target === modal) {
      ui.showFuseBoard = false;
      renderFuseBoardModal();
    }
  };
  document.getElementById("btnCloseFuse").onclick = () => { ui.showFuseBoard = false; renderFuseBoardModal(); };
  document.getElementById("btnDoneFuse").onclick = () => { ui.showFuseBoard = false; renderFuseBoardModal(); };
  document.getElementById("btnResetFuse").onclick = () => {
    socket.emit("settings:reset");
    showToast("Fuse Board reset to defaults");
  };

  modal.querySelectorAll("[data-fuse-speed]").forEach((b) => {
    b.onclick = () => socket.emit("settings:update", { spinSpeed: b.getAttribute("data-fuse-speed") });
  });
  modal.querySelectorAll("[data-fuse-surge]").forEach((b) => {
    b.onclick = () => socket.emit("settings:update", { acidSurge: b.getAttribute("data-fuse-surge") === "true" });
  });
  modal.querySelectorAll("[data-fuse-auto]").forEach((b) => {
    b.onclick = () => socket.emit("settings:update", { autoSpin: b.getAttribute("data-fuse-auto") });
  });
  mountFairgroundButton(aoa, modal.querySelector("#aoaFairSlot"), { slider: true });
  modal.querySelectorAll("[data-fuse-sound]").forEach((b) => {
    b.onclick = () => {
      const v = b.getAttribute("data-fuse-sound") === "true";
      setSoundEnabled(v);
      setAoaSoundOn(v);
      socket.emit("settings:update", { soundEnabled: v });
    };
  });
  bindPubOwner(socket, modal, renderFuseBoardModal, showToast);
  modal.querySelectorAll("[data-fuse-bots]").forEach((b) => {
    b.onclick = () => socket.emit("settings:update", { botsEnabled: b.getAttribute("data-fuse-bots") === "true" });
  });

  const saveBtn = document.getElementById("btnSaveProfile");
  if (saveBtn) {
    saveBtn.onclick = () => {
      const v = document.getElementById("profileNameInput").value.trim();
      if (v) {
        ui.playerName = v;
        localStorage.setItem("ar_name", v);
        socket.emit("player:update", { name: v });
        showToast("Profile name saved");
      }
    };
  }
  modal.querySelectorAll("[data-profile-char]").forEach((b) => {
    b.onclick = () => {
      const src = "/avatars/" + b.getAttribute("data-profile-char") + ".png";
      ui.playerAvatar = src;
      try { localStorage.setItem("ar_avatar", src); } catch {}
      socket.emit("player:update", { avatar: src });
      showToast("Profile pic updated");
      renderFuseBoardModal();
    };
  });
  const picInput = document.getElementById("profilePicInput");
  if (picInput) {
    picInput.onchange = () => {
      const file = picInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        if (dataUrl.startsWith("data:image/")) {
          ui.playerAvatar = dataUrl;
          try { localStorage.setItem("ar_avatar", dataUrl); } catch {}
          socket.emit("player:update", { avatar: dataUrl });
          showToast("Profile pic updated");
        }
      };
      reader.readAsDataURL(file);
    };
  }
}

// ---------- LOBBY VIEW (/) ----------
function renderInviteGone() {
  const app = document.getElementById("app");
  app.innerHTML = `${renderLegalBar()}<div class="hand-join-card" data-testid="invite-gone"><h2 style="margin:0;color:var(--gold-bright);text-align:center">🎯 Acid Roulette</h2><p style="margin:0;text-align:center">${escapeHtml(ui.inviteError)} Ask your mate for a fresh invite.</p><a class="btn btn-spin" href="/play">🎯 Play Acid Roulette</a></div>`;
}

function renderLobby() {
  const app = document.getElementById("app");
  app.innerHTML = `
    ${renderLegalBar()}
    <div class="lobby-wrap">
      <div style="font-size:44px">🎯</div>
      <h1 style="margin:0;font-size:32px;color:var(--gold-bright)">ACID ROULETTE</h1>
      <p style="margin:0;color:var(--muted)">European Single-Zero (0–36) · Optional ⚡ Acid Surge Multipliers · Free Play-Money Acid Chips</p>
      <div class="lobby-cards">
        <a class="lobby-card" href="/play" data-testid="link-play">
          <div style="font-size:28px">🎰</div>
          <strong>Play Solo + Cast</strong>
          <span style="font-size:12px;color:var(--muted)">Instant table with Old Bo, Karen, Kim & crew</span>
        </a>
        <a class="lobby-card" href="/tv" data-testid="link-tv">
          <div style="font-size:28px">📺</div>
          <strong>Living-Room TV</strong>
          <span style="font-size:12px;color:var(--muted)">Big spinning wheel + scannable QR code</span>
        </a>
        <a class="lobby-card" href="/hand" data-testid="link-hand">
          <div style="font-size:28px">📱</div>
          <strong>Phone Betting Pad</strong>
          <span style="font-size:12px;color:var(--muted)">Join a TV room via QR or 4-letter code</span>
        </a>
      </div>
      ${pubBarHtml("lobby", null)}
    </div>
  `;
}

// ---------- /PLAY SHELL & UPDATE ----------
function buildPlayShell() {
  const app = document.getElementById("app");
  app.innerHTML = `
    ${renderLegalBar()}
    <header class="topbar">
      <div class="brand">🎯 ACID ROULETTE <span class="brand-sub">SINGLE-ZERO</span></div>
      <div class="topbar-right">
        <div class="chip-wallet" data-testid="wallet-chips"><span class="coin-dot"></span><span id="walletVal">5,000</span></div>
        <button type="button" class="btn btn-acid" id="btnRebuy" data-testid="btn-rebuy" hidden>+ Free Rebuy (5,000)</button>
        <div class="emoji-bar" data-testid="emoji-bar">
          ${EMOJIS.map((em) => `<button type="button" class="emoji-btn" data-emoji="${em}">${em}</button>`).join("")}
        </div>
        <button type="button" class="invite-friend-btn friend-nudge-inline" id="btnInviteFriend" data-testid="btn-invite-friend" title="+ Friend — text a mate your table link">+ Friend</button>
        <span id="arVolSlotPlay" style="display:inline-flex;align-items:center"></span>
        <button type="button" class="btn" id="btnOpenFuse" data-testid="btn-open-fuse">⚙️ Fuse Board</button>
      </div>
    </header>
    <div class="stats-strip" id="statsStrip"></div>
    <main class="play-layout">
      <section class="wheel-panel">
        <div class="wheel-canvas-wrap">
          <canvas id="wheelCanvas" class="wheel-canvas" data-testid="wheel-canvas"></canvas>
        </div>
        <div id="calloutBanner" class="callout-banner" data-testid="callout-banner">Place your Acid Chips & tap SPIN!</div>
        <div id="surgeWrap"></div>
        <div id="winSplash" class="win-splash" data-testid="win-splash" hidden></div>
        <div class="wheel-action-row" data-testid="wheel-action-row">
          <button type="button" class="btn btn-repeat" id="btnRebet" data-testid="btn-rebet" aria-label="Repeat Bet" title="Repeat Bet — re-place your last spin's bets">↺ Repeat Bet</button>
          <button type="button" class="btn btn-spin" id="btnSpin" data-testid="btn-spin">🎯 SPIN WHEEL</button>
        </div>
      </section>

      <section class="table-panel">
        <div class="mat-header">
          <div class="tab-pills">
            <button type="button" class="tab-pill active" id="tabMat" data-testid="tab-mat">Betting Mat</button>
            <button type="button" class="tab-pill" id="tabRacetrack" data-testid="tab-racetrack">Racetrack & Neighbours</button>
          </div>
          <div style="font-size:12px;font-weight:800;color:var(--gold-bright)" id="totalBetLabel" data-testid="total-bet">Total Bet: 0</div>
        </div>

        <div class="felt-box" id="feltContainer"></div>

        <div class="controls-bar">
          <div class="chip-rack" id="chipRack" data-testid="chip-rack"></div>
          <div class="action-btns">
            <button type="button" class="btn" id="btnDouble" data-testid="btn-double">2× Double</button>
            <button type="button" class="btn" id="btnUndo" data-testid="btn-undo">↶ Undo</button>
            <button type="button" class="btn btn-danger" id="btnClear" data-testid="btn-clear">✕ Clear</button>
          </div>
        </div>

        ${pubBarHtml("play", ui.state)}
        <div class="cast-strip" id="castStrip"></div>
      </section>
    </main>
  `;

  ui.wheel = new RouletteWheel(document.getElementById("wheelCanvas"));
  bindPubBar(socket);
  ui.shellBuilt = true;
  bindInviteFriend();

  // Bind static controls
  mountRouletteVolumePill(document.getElementById("arVolSlotPlay"));
  document.getElementById("btnOpenFuse").onclick = () => { ui.showFuseBoard = true; renderFuseBoardModal(); };
  document.getElementById("btnRebuy").onclick = () => { aoa.playTokenDrop(); socket.emit("player:rebuy"); showToast("Topped up to 5,000 free Acid Chips!"); };
  document.getElementById("btnSpin").onclick = () => socket.emit("spin:start");
  document.getElementById("btnRebet").onclick = () => socket.emit("bet:rebet", (r) => {
    if (r && !r.ok) showToast(r.error || "Can't Repeat Bet right now.");
    else { playChipClink(1); if (r && r.total) showToast(`↺ Repeat Bet — ${r.total.toLocaleString()} Acid Chips re-placed`); }
  });
  document.getElementById("btnDouble").onclick = () => socket.emit("bet:double", (r) => { if (r && !r.ok) showToast(r.error); else playChipClink(2); });
  document.getElementById("btnUndo").onclick = () => { socket.emit("bet:undo"); playChipClink(-1); };
  document.getElementById("btnClear").onclick = () => { socket.emit("bet:clear"); playChipClink(-2); };

  document.getElementById("tabMat").onclick = () => { ui.matTab = "mat"; updatePlayView(); };
  document.getElementById("tabRacetrack").onclick = () => { ui.matTab = "racetrack"; updatePlayView(); };

  document.querySelectorAll("[data-emoji]").forEach((b) => {
    b.onclick = () => socket.emit("emoji:send", { emoji: b.getAttribute("data-emoji") });
  });

  window.addEventListener("resize", () => { if (ui.state) updatePlayView(); });
}

function updatePlayView() {
  if (!ui.state) return;
  if (!ui.shellBuilt) buildPlayShell();

  const state = ui.state;
  const me = getMe();
  const isBetting = state.phase === "betting";
  const isResult = state.phase === "result";
  const winNum = isResult && state.currentSpin ? state.currentSpin.winningNumber : null;
  const surgeMults = state.currentSpin?.surgeMultipliers || {};

  document.getElementById("walletVal").textContent = me ? me.chips.toLocaleString() : "0";
  document.getElementById("btnRebuy").hidden = !(me && me.chips < 1000);
  document.getElementById("totalBetLabel").textContent = "Total Bet: " + (me ? me.totalBet.toLocaleString() : "0");
  document.getElementById("statsStrip").innerHTML = renderStatsStrip(state);
  document.getElementById("surgeWrap").innerHTML = renderSurgeBar(state);

  const banner = document.getElementById("calloutBanner");
  banner.className = "callout-banner";
  if (state.phase === "spinning") {
    banner.textContent = "No more bets — ball is spinning!";
  } else if (isResult && state.currentSpin) {
    banner.textContent = state.currentSpin.meta.callout + (surgeMults[winNum] ? ` · ⚡${surgeMults[winNum]}× SURGE!` : "");
    banner.classList.add("win-" + state.currentSpin.meta.color);
  } else {
    banner.textContent = "Place your Acid Chips & tap SPIN!";
  }

  const splash = document.getElementById("winSplash");
  if (isResult && me && me.lastWin > 0) {
    splash.hidden = false;
    splash.textContent = `🎉 YOU WON ${me.lastWin.toLocaleString()} ACID CHIPS!${me.lastSurgeHit ? " ⚡ " + me.lastSurgeHit.multiplier + "× ACID SURGE!" : ""}`;
  } else {
    splash.hidden = true;
  }

  const btnSpin = document.getElementById("btnSpin");
  btnSpin.disabled = state.phase === "spinning";
  btnSpin.textContent = state.phase === "spinning" ? "SPINNING..." : isResult ? "🎯 NEXT ROUND" : "🎯 SPIN WHEEL";
  // OLL-330: gentle next-step pulse while waiting for the player (idle to start, bets placed, or next round)
  btnSpin.classList.toggle("aoa-next-pulse", state.phase !== "spinning" && !btnSpin.disabled && (isBetting || isResult));

  document.getElementById("tabMat").classList.toggle("active", ui.matTab === "mat");
  document.getElementById("tabRacetrack").classList.toggle("active", ui.matTab === "racetrack");

  const felt = document.getElementById("feltContainer");
  const orientation = window.innerWidth <= 640 ? "vertical" : "horizontal";
  if (ui.matTab === "mat") {
    renderBettingMat(felt, {
      orientation,
      bets: me ? me.bets : {},
      surgeMultipliers: surgeMults,
      winningNumber: winNum,
      disabled: !isBetting,
      onPlaceBet: (betKey) => {
        socket.emit("bet:place", { betKey, amount: ui.selectedChip }, (res) => {
          if (res && !res.ok) showToast(res.error);
          else playChipClink(CHIP_VALUES.indexOf(ui.selectedChip)); aoa.playCoinClink(2);
        });
      },
    });
  } else {
    renderRacetrack(felt, {
      chipValue: ui.selectedChip,
      disabled: !isBetting,
      winningNumber: winNum,
      surgeMultipliers: surgeMults,
      onPlaceRacetrack: (type, number) => {
        socket.emit("bet:racetrack", { type, number, chipValue: ui.selectedChip }, (res) => {
          if (res && !res.ok) showToast(res.error);
          else { playChipClink(2); showToast(`Placed ${type.toUpperCase()} call bet!`); } aoa.playCoinClink(2);
        });
      },
    });
  }

  // Chip rack
  const rack = document.getElementById("chipRack");
  rack.innerHTML = CHIP_VALUES.map((v) => `
    <button type="button" class="rack-chip ${chipColorClass(v)}${ui.selectedChip === v ? " selected" : ""}" data-chip="${v}" data-testid="chip-${v}">${formatChipShort(v)}</button>
  `).join("");
  rack.querySelectorAll("[data-chip]").forEach((b) => {
    b.onclick = () => {
      ui.selectedChip = Number(b.getAttribute("data-chip"));
      playChipClink(0);
      updatePlayView();
    };
  });

  {
    const rb = document.getElementById("btnRebet");
    const ready = canRepeatBet(isBetting, me);
    rb.disabled = !ready;
    rb.classList.toggle("is-ready", ready);
  }
  document.getElementById("btnDouble").disabled = !isBetting || !me || me.totalBet <= 0;
  document.getElementById("btnUndo").disabled = !isBetting || !me?.canUndo;
  document.getElementById("btnClear").disabled = !isBetting || !me || me.totalBet <= 0;

  document.getElementById("castStrip").innerHTML = state.players.map((p) => renderPlayerCard(p, p.id === ui.playerId)).join("");
  refreshPubBar(socket, "play", state);

  if (ui.showFuseBoard) renderFuseBoardModal();
}

// ---------- /TV SHELL & UPDATE ----------
function buildTvShell() {
  const app = document.getElementById("app");
  app.innerHTML = `
    ${renderLegalBar()}
    <header class="topbar">
      <div class="brand">📺 ACID ROULETTE TV <span class="brand-sub">EUROPEAN SINGLE-ZERO</span></div>
      <div class="topbar-right">
        <button type="button" class="btn btn-spin" id="btnTvSpin" data-testid="btn-tv-spin" style="padding:7px 18px;font-size:14px">🎯 SPIN WHEEL</button>
        <button type="button" class="invite-friend-btn" id="btnInviteFriend" data-testid="btn-invite-friend">📲 Invite Friend</button>
        <span id="arVolSlotTv" style="display:inline-flex;align-items:center"></span>
        <button type="button" class="btn" id="btnTvFuse" data-testid="btn-open-fuse">⚙️ Host Controls</button>
        <button type="button" class="btn tv-qr-toggle" id="btnTvQr" data-testid="tv-qr-toggle" title="Show / hide big join QR">📱 QR</button>
      </div>
    </header>
    <div class="stats-strip" id="tvStatsStrip"></div>
    <main class="tv-layout">
      <section class="tv-wheel-box">
        <div class="wheel-canvas-wrap">
          <canvas id="tvWheelCanvas" class="wheel-canvas" data-testid="wheel-canvas"></canvas>
        </div>
        <div id="tvCallout" class="callout-banner" data-testid="callout-banner" style="font-size:18px">Scan QR to place Acid Chips!</div>
        <div id="tvSurgeWrap" style="width:100%"></div>
      </section>

      <section class="tv-center">
        <!-- Big join QR on the TV lobby (before the first spin) and during result / open-betting gaps; hidden while the ball spins -->
        <div class="tv-interval-qr" id="tvIntervalQr" data-testid="tv-interval-qr" hidden>
          <div class="tv-interval-kicker" id="tvIntervalKicker">SCAN WITH PHONE TO PLAY</div>
          <div id="tvIntervalQrMount"></div>
          <div class="tv-interval-code">Room <b id="tvIntervalCode">----</b></div>
          <div class="tv-interval-hint">Point your phone camera here · no login · no app install</div>
        </div>
        <div class="tv-leaderboard">
          <h3>🏆 Table Players & Cast</h3>
          ${pubBarHtml("tv", ui.state)}
          <div id="tvPlayers" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px"></div>
        </div>
      </section>

      <aside class="tv-qr-panel">
        <div style="font-weight:900;font-size:14px;text-align:center">POINT PHONE CAMERA TO PLAY</div>
        <div id="tvQrMount"></div>
        <div class="tv-room-code" id="tvRoomCode" data-testid="tv-room-code">----</div>
        <div style="font-size:11px;color:#444;text-align:center">No login · No app install · Free Acid Chips</div>
      </aside>
    </main>
  `;

  ui.wheel = new RouletteWheel(document.getElementById("tvWheelCanvas"));
  bindPubBar(socket);
  ui.shellBuilt = true;
  bindInviteFriend();

  document.getElementById("btnTvSpin").onclick = () => socket.emit("spin:start");
  mountRouletteVolumePill(document.getElementById("arVolSlotTv"));
  document.getElementById("btnTvFuse").onclick = () => { ui.showFuseBoard = true; renderFuseBoardModal(); };
  document.getElementById("btnTvQr").onclick = () => {
    const on = document.body.classList.toggle("tv-qr-forced");
    document.getElementById("btnTvQr").classList.toggle("on", on);
    if (ui.state) updateTvIntervalQr(ui.state, window.location.origin + "/hand?room=" + ui.state.code);
  };
}

function updateTvView() {
  if (!ui.state) return;
  if (!ui.shellBuilt) buildTvShell();

  const state = ui.state;
  const isResult = state.phase === "result";
  const winNum = isResult && state.currentSpin ? state.currentSpin.winningNumber : null;
  const surgeMults = state.currentSpin?.surgeMultipliers || {};

  document.getElementById("tvStatsStrip").innerHTML = renderStatsStrip(state);
  document.getElementById("tvSurgeWrap").innerHTML = renderSurgeBar(state);
  document.getElementById("tvRoomCode").textContent = state.code;

  const handUrl = window.location.origin + "/hand?room=" + state.code;
  const qrMount = document.getElementById("tvQrMount");
  if (qrMount.dataset.url !== handUrl) {
    qrMount.dataset.url = handUrl;
    qrMount.innerHTML = renderQrSvg(handUrl, 210);
  }

  const callout = document.getElementById("tvCallout");
  callout.className = "callout-banner";
  if (state.phase === "spinning") {
    callout.textContent = "NO MORE BETS — BALL SPINNING!";
  } else if (isResult && state.currentSpin) {
    callout.textContent = state.currentSpin.meta.callout + (surgeMults[winNum] ? ` · ⚡${surgeMults[winNum]}× SURGE!` : "");
    callout.classList.add("win-" + state.currentSpin.meta.color);
  } else {
    callout.textContent = "PLACE YOUR BETS ON YOUR PHONE!";
  }

  const btnSpin = document.getElementById("btnTvSpin");
  btnSpin.disabled = state.phase === "spinning";
  btnSpin.textContent = state.phase === "spinning" ? "SPINNING..." : isResult ? "🎯 NEXT ROUND" : "🎯 SPIN WHEEL";

  const sorted = [...state.players].sort((a, b) => Number(a.isBot) - Number(b.isBot) || b.chips - a.chips);
  document.getElementById("tvPlayers").innerHTML = sorted.map((p) => renderPlayerCard(p, false)).join("");
  refreshPubBar(socket, "tv", state);

  updateTvIntervalQr(state, handUrl);

  if (ui.showFuseBoard) renderFuseBoardModal();
}

function updateTvIntervalQr(state, handUrl) {
  const box = document.getElementById("tvIntervalQr");
  if (!box) return;
  const lobby = state.phase === "betting" && !state.currentSpin;
  const between = state.phase === "result";
  const openBets = state.phase === "betting" && !!state.currentSpin;
  // Exactly ONE join QR: the side panel card on the wide-screen start menu; the big centred card on narrow/portrait
  // start menus, between spins, and whenever the host taps 📱 QR. Never both.
  const narrow = window.matchMedia("(max-width: 960px), (orientation: portrait)").matches;
  const forced = document.body.classList.contains("tv-qr-forced");
  const show = forced || (lobby ? narrow : between || openBets);
  const panel = document.querySelector(".tv-qr-panel");
  if (panel) panel.hidden = !(lobby && !narrow) || forced;
  const tb = document.getElementById("btnTvQr");
  if (tb) tb.classList.toggle("on", forced || show || (lobby && !narrow));
  if (ui.qrPhase !== state.phase + String(!!state.currentSpin)) { ui.qrPhase = state.phase + String(!!state.currentSpin); if (forced && ui.qrPhaseSeen) { document.body.classList.remove("tv-qr-forced"); } ui.qrPhaseSeen = true; }
  box.hidden = !show;
  if (!show) return;
  document.getElementById("tvIntervalKicker").textContent = lobby
    ? "SCAN WITH PHONE TO PLAY"
    : between ? "RESULT IN · SCAN TO JOIN NEXT SPIN" : "BETS OPEN · SCAN TO JOIN THIS SPIN";
  document.getElementById("tvIntervalCode").textContent = state.code;
  const mount = document.getElementById("tvIntervalQrMount");
  if (mount.dataset.url !== handUrl) {
    mount.dataset.url = handUrl;
    mount.innerHTML = renderQrSvg(handUrl, 300);
  }
}

// ---------- /HAND (PORTRAIT PHONE PAD) ----------
function renderHandJoin() {
  const app = document.getElementById("app");
  app.innerHTML = `
    ${renderLegalBar()}
    <div class="hand-join-card">
      <h2 style="margin:0;color:var(--gold-bright);text-align:center">📱 Acid Roulette Pad</h2>
      <p style="margin:0;font-size:13px;color:var(--muted);text-align:center">Enter the 4-letter room code shown on the TV</p>
      <input type="text" id="joinCode" class="input-field code-input" maxlength="4" placeholder="CODE" value="${escapeHtml(ui.roomCode)}" data-testid="input-room-code" />
      <input type="text" id="joinName" class="input-field" maxlength="18" placeholder="Your Name" value="${escapeHtml(ui.playerName === "You" ? "" : ui.playerName)}" data-testid="input-player-name" />
      <button type="button" class="btn btn-spin aoa-next-pulse" id="btnJoinRoom" data-testid="btn-join-room">JOIN TABLE</button>
    </div>
  `;

  document.getElementById("btnJoinRoom").onclick = () => {
    const code = document.getElementById("joinCode").value.trim().toUpperCase();
    const name = document.getElementById("joinName").value.trim() || "Player";
    if (code.length < 4) { showToast("Enter the 4-letter TV room code"); return; }
    ui.playerName = name;
    localStorage.setItem("ar_name", name);
    socket.emit("room:join", { code, name, avatar: ui.playerAvatar }, (res) => {
      if (!res || !res.ok) { showToast(res?.error || "Could not join room"); return; }
      ui.roomCode = res.code;
      ui.playerId = res.playerId;
      ui.state = res.state;
      ui.shellBuilt = false;
      aoa.playTokenDrop(); // brass token drop on joining the TV room
      updateHandView();
    });
  };
}

function buildHandShell() {
  const app = document.getElementById("app");
  app.innerHTML = `
    ${renderLegalBar()}
    <header class="topbar">
      <div class="brand">🎯 <span id="handRoomLabel">ROOM</span></div>
      <div class="topbar-right">
        <div class="chip-wallet" data-testid="wallet-chips"><span class="coin-dot"></span><span id="handWallet">5,000</span></div>
        <button type="button" class="btn btn-acid" id="btnHandRebuy" data-testid="btn-rebuy" hidden>+5K</button>
        <button type="button" class="invite-friend-btn" id="btnInviteFriend" data-testid="btn-invite-friend" title="+ Friend — text a mate your table link">+ Friend</button>
        <span id="arVolSlotHand" style="display:inline-flex;align-items:center"></span>
        <button type="button" class="btn" id="btnHandFuse" data-testid="btn-open-fuse">⚙️</button>
      </div>
    </header>
    <div class="hand-shell">
      <div id="handCallout" class="callout-banner" data-testid="callout-banner">Tap numbers to place Acid Chips</div>
      <div id="handSurge"></div>
      <div id="handWinSplash" class="win-splash" data-testid="win-splash" hidden></div>

      <div class="mat-header">
        <div class="tab-pills">
          <button type="button" class="tab-pill active" id="handTabMat" data-testid="tab-mat">Mat</button>
          <button type="button" class="tab-pill" id="handTabRt" data-testid="tab-racetrack">Racetrack</button>
        </div>
        <div style="font-size:12px;font-weight:800;color:var(--gold-bright)" id="handTotalBet" data-testid="total-bet">Bet: 0</div>
      </div>

      <div class="felt-box" id="handFelt"></div>

      <div class="controls-bar" style="flex-direction:column;align-items:stretch">
        <div class="chip-rack" id="handChipRack" style="justify-content:center" data-testid="chip-rack"></div>
        <div class="action-btns" style="justify-content:space-between">
          <button type="button" class="btn btn-repeat" id="handRebet" data-testid="btn-rebet" aria-label="Repeat Bet" title="Repeat Bet — re-place your last spin's bets">↺ Repeat</button>
          <button type="button" class="btn" id="handDouble" data-testid="btn-double">2×</button>
          <button type="button" class="btn" id="handUndo" data-testid="btn-undo">↶ Undo</button>
          <button type="button" class="btn btn-danger" id="handClear" data-testid="btn-clear">✕</button>
          <button type="button" class="btn btn-spin" id="handSpin" data-testid="btn-spin" style="padding:7px 14px;font-size:13px">🎯 SPIN</button>
        </div>
      </div>

      <div style="display:flex;justify-content:center">
        <div class="emoji-bar" data-testid="emoji-bar">
          ${EMOJIS.map((em) => `<button type="button" class="emoji-btn" data-emoji="${em}">${em}</button>`).join("")}
        </div>
      </div>
    </div>
  `;

  ui.shellBuilt = true;
  bindInviteFriend();
  mountRouletteVolumePill(document.getElementById("arVolSlotHand"));
  document.getElementById("btnHandFuse").onclick = () => { ui.showFuseBoard = true; renderFuseBoardModal(); };
  document.getElementById("btnHandRebuy").onclick = () => { aoa.playTokenDrop(); socket.emit("player:rebuy"); showToast("Topped up to 5,000 Acid Chips!"); };
  document.getElementById("handSpin").onclick = () => socket.emit("spin:start");
  document.getElementById("handRebet").onclick = () => socket.emit("bet:rebet", (r) => {
    if (r && !r.ok) showToast(r.error || "Can't Repeat Bet right now.");
    else { playChipClink(1); if (r && r.total) showToast(`↺ Repeat Bet — ${r.total.toLocaleString()} Acid Chips re-placed`); }
  });
  document.getElementById("handDouble").onclick = () => socket.emit("bet:double", (r) => { if (r && !r.ok) showToast(r.error); else playChipClink(2); });
  document.getElementById("handUndo").onclick = () => { socket.emit("bet:undo"); playChipClink(-1); };
  document.getElementById("handClear").onclick = () => { socket.emit("bet:clear"); playChipClink(-2); };
  document.getElementById("handTabMat").onclick = () => { ui.matTab = "mat"; updateHandView(); };
  document.getElementById("handTabRt").onclick = () => { ui.matTab = "racetrack"; updateHandView(); };

  document.querySelectorAll("[data-emoji]").forEach((b) => {
    b.onclick = () => socket.emit("emoji:send", { emoji: b.getAttribute("data-emoji") });
  });
}

function updateHandView() {
  if (!ui.state) return;
  if (!ui.shellBuilt) buildHandShell();

  const state = ui.state;
  const me = getMe();
  const isBetting = state.phase === "betting";
  const isResult = state.phase === "result";
  const winNum = isResult && state.currentSpin ? state.currentSpin.winningNumber : null;
  const surgeMults = state.currentSpin?.surgeMultipliers || {};

  document.getElementById("handRoomLabel").textContent = "ROOM " + state.code;
  document.getElementById("handWallet").textContent = me ? me.chips.toLocaleString() : "0";
  document.getElementById("btnHandRebuy").hidden = !(me && me.chips < 1000);
  document.getElementById("handTotalBet").textContent = "Bet: " + (me ? me.totalBet.toLocaleString() : "0");
  document.getElementById("handSurge").innerHTML = renderSurgeBar(state);

  const callout = document.getElementById("handCallout");
  callout.className = "callout-banner";
  if (state.phase === "spinning") {
    callout.textContent = "Watch the TV — ball is spinning!";
  } else if (isResult && state.currentSpin) {
    callout.textContent = state.currentSpin.meta.callout + (surgeMults[winNum] ? ` · ⚡${surgeMults[winNum]}×` : "");
    callout.classList.add("win-" + state.currentSpin.meta.color);
  } else {
    callout.textContent = "Tap numbers to place Acid Chips";
  }

  const splash = document.getElementById("handWinSplash");
  if (isResult && me && me.lastWin > 0) {
    splash.hidden = false;
    splash.textContent = `🎉 WON ${me.lastWin.toLocaleString()} ACID CHIPS!`;
  } else {
    splash.hidden = true;
  }

  document.getElementById("handTabMat").classList.toggle("active", ui.matTab === "mat");
  document.getElementById("handTabRt").classList.toggle("active", ui.matTab === "racetrack");

  const felt = document.getElementById("handFelt");
  if (ui.matTab === "mat") {
    renderBettingMat(felt, {
      orientation: "vertical",
      bets: me ? me.bets : {},
      surgeMultipliers: surgeMults,
      winningNumber: winNum,
      disabled: !isBetting,
      onPlaceBet: (betKey) => {
        socket.emit("bet:place", { betKey, amount: ui.selectedChip }, (res) => {
          if (res && !res.ok) showToast(res.error);
          else playChipClink(CHIP_VALUES.indexOf(ui.selectedChip)); aoa.playCoinClink(2);
        });
      },
    });
  } else {
    renderRacetrack(felt, {
      chipValue: ui.selectedChip,
      disabled: !isBetting,
      winningNumber: winNum,
      surgeMultipliers: surgeMults,
      onPlaceRacetrack: (type, number) => {
        socket.emit("bet:racetrack", { type, number, chipValue: ui.selectedChip }, (res) => {
          if (res && !res.ok) showToast(res.error);
          else { playChipClink(2); showToast(`Placed ${type.toUpperCase()}!`); } aoa.playCoinClink(2);
        });
      },
    });
  }

  const rack = document.getElementById("handChipRack");
  rack.innerHTML = CHIP_VALUES.map((v) => `
    <button type="button" class="rack-chip ${chipColorClass(v)}${ui.selectedChip === v ? " selected" : ""}" data-chip="${v}" data-testid="chip-${v}">${formatChipShort(v)}</button>
  `).join("");
  rack.querySelectorAll("[data-chip]").forEach((b) => {
    b.onclick = () => {
      ui.selectedChip = Number(b.getAttribute("data-chip"));
      playChipClink(0);
      updateHandView();
    };
  });

  {
    const rb = document.getElementById("handRebet");
    const ready = canRepeatBet(isBetting, me);
    rb.disabled = !ready;
    rb.classList.toggle("is-ready", ready);
  }
  document.getElementById("handDouble").disabled = !isBetting || !me || me.totalBet <= 0;
  document.getElementById("handUndo").disabled = !isBetting || !me?.canUndo;
  document.getElementById("handClear").disabled = !isBetting || !me || me.totalBet <= 0;
  document.getElementById("handSpin").disabled = state.phase === "spinning";

  if (ui.showFuseBoard) renderFuseBoardModal();
}

// ---------- SOCKET LISTENERS ----------
socket.on("room:state", (state) => {
  if (state && state.notice && state.notice !== ui.lastNotice) { ui.lastNotice = state.notice; setTimeout(() => showToast(state.notice), 50); }
  ui.state = state;
  try { window.__arFeedback?.onState?.(state, getMe()); } catch {} // spaced-out emoji feedback (counts played rounds only)
  setSoundEnabled(state.settings?.soundEnabled !== false);
  setAoaSoundOn(state.settings?.soundEnabled !== false);

  // Trigger wheel animation & sounds on phase transitions
  if (state.phase === "spinning" && state.currentSpin && ui.lastSpinHandled !== state.currentSpin.spinId) {
    ui.lastSpinHandled = state.currentSpin.spinId;
    if (state.settings.acidSurge && Object.keys(state.currentSpin.surgeMultipliers || {}).length > 0) {
      playAcidSurgeZap();
    }
    if (ui.wheel) ui.wheel.startSpin(state.currentSpin);
  }
  if (state.phase === "result" && state.currentSpin && ui.lastSettledHandled !== state.currentSpin.spinId) {
    ui.lastSettledHandled = state.currentSpin.spinId;
    if (ui.wheel) ui.wheel.showResult(state.currentSpin.winningNumber, state.currentSpin.meta, state.currentSpin.surgeMultipliers);
    const me = getMe();
    if (me && me.lastWin > 0) {
      ui.winStreak = (ui.winStreak || 0) + 1;
      if (ui.winStreak >= 2) {
        let hs = document.getElementById("aoa-hot-streak");
        if (!hs) {
          hs = document.createElement("div"); hs.id = "aoa-hot-streak"; hs.setAttribute("data-testid", "hot-streak-badge");
          hs.style.cssText = "position:fixed;top:60px;left:50%;transform:translateX(-50%);z-index:10080;background:linear-gradient(135deg,#ff7a18,#ffd54f);color:#1a1004;font:800 14px/1.1 system-ui,sans-serif;padding:7px 14px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.45);border:2px solid #fff3c4;pointer-events:none;transition:opacity .3s";
          document.body.appendChild(hs);
        }
        hs.textContent = `🔥 Hot Streak! ×${ui.winStreak}`; hs.style.opacity = "1";
        clearTimeout(hs._t); hs._t = setTimeout(() => { hs.style.opacity = "0"; }, 2600);
      }
      // OLL-340 light voice sprinkle on a big win (surge or 1000+ chips).
      if (!!me.lastSurgeHit || me.lastWin >= 1000) voiceSprinkle.sprinkle({ isMuted: () => getAudioSettings().muted, getVolume: () => getAudioSettings().volume, chance: 0.7 });
      const bigHit = !!me.lastSurgeHit || me.lastWin >= 1000;
      playWinFanfare(bigHit);
      const straightHit = !!(state.currentSpin && me.bets && Number(me.bets["straight:" + state.currentSpin.winningNumber]) > 0);
      if (bigHit || straightHit) { aoa.playJackpot(); aoaStinger((a) => a.playPair("jackpot", "airhorn", { gain: 0.32, gain2: 0.28 })); } // jackpot combo: brass bell + siren whoop + till ka-ching + coin trough
      else { aoa.playCashDrawer(); aoa.playCoinClink(4); aoaStinger((a) => a.playAlternate("rlWin", "bellWin", "tennis", { gain: 0.28 })); } // vintage pub till "ka-ching!" on every normal win
    } else if (me && me.totalBet > 0) {
      ui.winStreak = 0;
      aoaMissFlip++;
      if (aoaMissFlip % 2 === 0) aoaStinger((a) => a.play("slideDown", { gain: 0.22, category: "miss", cooldown: 12000 })); // occasional soft no-win whistle
      // ...and now and then when a cast character at the table wins big and you didn't.
      const castWin = (state.players || []).find((p) => p.isBot && p.lastWin > 0 && /oldbo|karen/.test(String(p.avatar || "")));
      if (castWin) voiceSprinkle.sprinkle({ isMuted: () => getAudioSettings().muted, getVolume: () => getAudioSettings().volume, prefer: /karen/.test(String(castWin.avatar)) ? "karen" : "oldbo", chance: 0.35 });
    }
  }
  if (state.phase === "betting" && ui.lastPhase === "result") {
    aoa.playRoundSweep();
  }
  ui.lastPhase = state.phase;
  if (state.phase === "betting" && ui.wheel) {
    ui.wheel.setSurgeMultipliers({});
  }

  if (ui.route === "play") updatePlayView();
  else if (ui.route === "tv") updateTvView();
  else if (ui.route === "hand") updateHandView();
});

socket.on("emoji:burst", (payload) => {
  spawnEmojiBurst(payload);
});

// ---------- BOOT ----------
function boot() {
  if (ui.route === "lobby") {
    renderLobby();
    return;
  }
  if (ui.route === "play" && /^[A-Z]{4}$/.test(ui.roomCode)) {
    // OLL-352: direct-to-table friend invite — no home menu, no room code, no join form.
    socket.emit("room:join", { code: ui.roomCode, name: ui.playerName, avatar: ui.playerAvatar, invite: true }, (res) => {
      if (res?.ok) {
        ui.roomCode = res.code;
        ui.playerId = res.playerId;
        ui.state = res.state;
        updatePlayView();
      } else {
        ui.inviteError = (res && res.error) || "That table has closed.";
        renderInviteGone();
      }
    });
    return;
  }
  if (ui.route === "play") {
    socket.emit("room:create", { mode: "solo", name: ui.playerName, avatar: ui.playerAvatar }, (res) => {
      if (res?.ok) {
        ui.roomCode = res.code;
        ui.playerId = res.playerId;
        ui.state = res.state;
        aoa.playTokenDrop(); // brass token drop on sitting down at the table
        updatePlayView();
        applyLobbyPubChoice(socket);
      }
    });
    return;
  }
  if (ui.route === "tv") {
    if (ui.roomCode) {
      socket.emit("room:join", { code: ui.roomCode, asTv: true }, (res) => {
        if (res?.ok) { ui.state = res.state; updateTvView(); }
        else {
          socket.emit("room:create", { mode: "tv" }, (r2) => {
            if (r2?.ok) { ui.roomCode = r2.code; ui.state = r2.state; updateTvView(); applyLobbyPubChoice(socket); }
          });
        }
      });
    } else {
      socket.emit("room:create", { mode: "tv" }, (res) => {
        if (res?.ok) { ui.roomCode = res.code; ui.state = res.state; updateTvView(); applyLobbyPubChoice(socket); }
      });
    }
    return;
  }
  if (ui.route === "hand") {
    renderHandJoin();
  }
}

boot();

// One-tap Invite Friend: shares the phone betting-pad join link for the current room.
function bindInviteFriend() {
  bindInviteButton(document.getElementById("btnInviteFriend"), "Acid Roulette", () => {
    const code = (ui.state && ui.state.code) || ui.roomCode;
    return code ? window.location.origin + "/play?room=" + code + "&invite=1" : window.location.origin + "/play";
  });
}
