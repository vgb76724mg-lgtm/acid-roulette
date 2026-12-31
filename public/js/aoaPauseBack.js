/* AOA PAUSE + BACK TO HUB layer (OLL-553, 27 Dec 2026, JS47). Isolated layer: adds one small ghosted, shimmering pause
   button; it opens a simple pause menu with Resume and Back to Arcades Hub. Solo games really pause (client timers here,
   server bots/timers via the matching "aoaPause" message); multiplayer only opens the menu for this player.
   Back to Hub goes in the same tab and carries the shared wallet the same way the existing Hub links do.
   Adjustable dials: player Settings "Show pause button"; owner (PIN 4444) "Pause button on", shimmer on/off, size. */
(function () {
  "use strict";
  if (window.__aoaPauseBack) return;
  window.__aoaPauseBack = true;

  // ===== AOA PAUSE CONFIG (adjust here only, JS47) =====
  var HUB_LIVE = "https://arcades-on-acid-hub.onrender.com/";
  var HUB_LOCAL = "http://localhost:6482/";
  var SIZE = 38;                 // visible circle px (tap area is always >= 44px)
  var SHIMMER_S = 4.2;           // seconds per shimmer sweep
  var LEAVE_WAIT_MS = 900;       // max wait for table chips to be cashed back before leaving
  var PLAYER_KEY = "aoa_pause_show_v1";
  var OWNER_KEY = "aoa_pause_owner_v1";
  var OWNER_PIN = "4444";
  // Where the button sits, per game: [top, left] in px, or "tr"/"tl" corner offsets. Picked to miss every other control.
  var SPOTS = {
    bingoPlay:   { top: 2, left: 4 },
    bingoTicket: { top: 2, left: 4 },
    blackjack:   { top: 74, right: 4 },
    quiz:        { top: 60, right: 4 },
    pontoon:     { top: 150, left: 0 },
    poker:       { top: 104, left: 2 },
    roulette:    { top: 128, left: 2 },
    wheel:       { bottom: 8, left: 6 },
    perpboy:     { top: 6, left: 6 }
  };
  // ====================================================

  var path = location.pathname, host = location.hostname + " " + (document.title || "");
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var GAME = (function () {
    if (/\/prize-wheel/.test(path)) return "wheel";
    if (document.querySelector(".hub-shell")) return "hub";
    if (/bingo/i.test(host)) return /^\/ticket/.test(path) ? "bingoTicket" : /^\/play/.test(path) ? "bingoPlay" : "bingoHome";
    if (/blackjack/i.test(host)) return "blackjack";
    if (/quiz/i.test(host)) return "quiz";
    if (/pontoon/i.test(host)) return "pontoon";
    if (/perpoker|poker/i.test(host)) return "poker";
    if (/roulette/i.test(host)) return "roulette";
    if (/perp/i.test(host)) return "perpboy";
    return "other";
  })();
  if (GAME === "hub" || GAME === "bingoHome" || GAME === "other") return;
  if (/\/tv\b/.test(path)) return; // TV screens: no pause button

  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function ownerCfg() { return Object.assign({ enabled: true, shimmer: true, size: SIZE }, lsGet(OWNER_KEY, {}) || {}); }
  function shown() { return ownerCfg().enabled && lsGet(PLAYER_KEY, true) !== false && !settingsPanelOpen(); }

  // ---------- track this page's sockets (to talk to the server and to cash out tables) ----------
  var socks = [];
  try {
    var OWS = window.WebSocket;
    if (OWS && !OWS.__aoaPause) {
      var W = function (u, p) { var s = p === undefined ? new OWS(u) : new OWS(u, p); socks.push(s); return s; };
      W.prototype = OWS.prototype; W.__aoaPause = true;
      ["CONNECTING", "OPEN", "CLOSING", "CLOSED"].forEach(function (k) { W[k] = OWS[k]; });
      window.WebSocket = W;
    }
  } catch (e) {}
  var rouWs = null;
  try {
    var oSend = WebSocket.prototype.send;
    WebSocket.prototype.send = function (d) {
      try { if (GAME === "roulette" && typeof d === "string" && d.slice(0, 2) === "42") rouWs = this; } catch (e) {}
      return oSend.apply(this, arguments);
    };
  } catch (e) {}
  function openSocks() { return socks.filter(function (s) { try { return s.readyState === 1; } catch (e) { return false; } }); }

  // ---------- solo or multiplayer? ----------
  function humans() {
    // best effort: look for a room code / other human markers exposed in the page
    return null;
  }
  function isSolo() {
    var q = new URLSearchParams(location.search);
    if (GAME === "bingoPlay") return true;
    if (GAME === "bingoTicket") return false;
    if (GAME === "quiz") return q.get("solo") === "1" || /[?&]solo=1/.test(location.href);
    if (GAME === "pontoon" || GAME === "poker") return /^\/play/.test(path) && !q.get("room") && !q.get("code");
    if (GAME === "roulette") return !q.get("room") && !q.get("code") && !/phone|pad/i.test(document.body.className || "");
    if (GAME === "blackjack") {
      var tag = document.getElementById("roomTag");
      var t = tag ? (tag.textContent || "") : "";
      // Quick Play vs bots has no room code; rooms with friends show a 4-letter code.
      return !/[A-Z]{4}/.test(t.replace(/ROOM|CODE/g, ""));
    }
    if (GAME === "wheel" || GAME === "perpboy") return true;
    return false;
  }

  // ---------- client-side timer hold (solo) ----------
  // Installed from page load so every game timer is tracked; while paused (solo), timers that fall due are held
  // and run on Resume with the time they had left. clearTimeout/clearInterval keep working through proxy ids.
  var NAT = { st: window.setTimeout, ct: window.clearTimeout, si: window.setInterval, ci: window.clearInterval };
  var held = false, recs = {}, nextId = 1e9;
  function arm(r) {
    r.start = Date.now();
    r.real = NAT.st.call(window, function fire() {
      if (r.dead) return;
      if (held) { r.left = 0; r.waiting = true; return; }
      if (!r.interval) delete recs[r.id];
      try { if (typeof r.fn === "function") r.fn.apply(window, r.a); else (0, eval)(String(r.fn)); } catch (e) { NAT.st.call(window, function () { throw e; }, 0); }
      if (r.interval && !r.dead) { r.left = r.period; arm(r); }
    }, r.left);
  }
  function add(fn, ms, a, interval) { var id = nextId++; var r = { id: id, fn: fn, a: a, left: Math.max(0, Number(ms) || 0), interval: interval, period: Math.max(0, Number(ms) || 0) }; recs[id] = r; arm(r); return id; }
  window.setTimeout = function (fn, ms) { return add(fn, ms, Array.prototype.slice.call(arguments, 2), false); };
  window.setInterval = function (fn, ms) { return add(fn, ms, Array.prototype.slice.call(arguments, 2), true); };
  function clr(id) { var r = recs[id]; if (r) { r.dead = true; NAT.ct.call(window, r.real); delete recs[id]; return; } NAT.ct.call(window, id); }
  window.clearTimeout = clr; window.clearInterval = clr;
  function holdTimers() {
    if (held) return; held = true;
    var now = Date.now();
    for (var k in recs) { var r = recs[k]; if (r.waiting) continue; r.left = Math.max(0, r.left - (now - r.start)); NAT.ct.call(window, r.real); r.waiting = true; }
  }
  function releaseTimers() {
    if (!held) return; held = false;
    for (var k in recs) { var r = recs[k]; if (r.waiting && !r.dead) { r.waiting = false; arm(r); } }
  }

  function serverPause(on) {
    var msg = GAME === "blackjack" ? { type: on ? "aoaPause" : "aoaResume" } : { t: on ? "aoaPause" : "aoaResume" };
    if (GAME === "quiz") msg = { t: on ? "pause" : "resume" };
    openSocks().forEach(function (s) { try { s.send(JSON.stringify(msg)); } catch (e) {} });
    if (GAME === "roulette") {
      try { if (rouWs && rouWs.readyState === 1) rouWs.send('42' + JSON.stringify([on ? "aoa:pause" : "aoa:resume"])); } catch (e) {}
    }
  }

  // ---------- UI ----------
  var css = document.createElement("style");
  css.id = "aoaPauseCss";
  css.textContent =
    "#aoaPauseBtn{position:fixed!important;z-index:2147482000;width:44px;height:44px;padding:0;margin:0;border:0;background:transparent;display:flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}" +
    "#aoaPauseBtn[hidden]{display:none}" +
    "#aoaPauseBtn .aoaPzDot{position:relative;width:var(--aoaPzSize,38px);height:var(--aoaPzSize,38px);border-radius:50%;display:flex;align-items:center;justify-content:center;gap:4px;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.38);box-shadow:0 0 10px rgba(255,255,255,.12),inset 0 0 8px rgba(255,255,255,.10);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);overflow:hidden;opacity:.72}" +
    "#aoaPauseBtn .aoaPzDot i{display:block;width:3.5px;height:14px;border-radius:2px;background:rgba(255,255,255,.88);box-shadow:0 0 4px rgba(255,255,255,.6)}" +
    "#aoaPauseBtn .aoaPzDot::after{content:'';position:absolute;top:-60%;left:-80%;width:55%;height:220%;transform:rotate(22deg);background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.75),rgba(190,255,240,.45),rgba(255,255,255,0));animation:aoaPzShim var(--aoaPzShim,4.2s) ease-in-out infinite;pointer-events:none}" +
    "#aoaPauseBtn.noShim .aoaPzDot::after{display:none}" +
    "@keyframes aoaPzShim{0%{left:-80%}45%{left:130%}100%{left:130%}}" +
    "@media (prefers-reduced-motion:reduce){#aoaPauseBtn .aoaPzDot::after{animation:none;opacity:.35;left:25%}}" +
    "#aoaPauseMenu{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(6,4,16,.42);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}" +
    "#aoaPauseMenu[hidden]{display:none}" +
    "#aoaPauseMenu .aoaPzCard{width:min(320px,92vw);border-radius:22px;padding:18px 18px 14px;background:rgba(24,18,48,.62);border:1px solid rgba(255,255,255,.28);box-shadow:0 8px 40px rgba(0,0,0,.35),inset 0 0 18px rgba(255,255,255,.06);color:#fff;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;text-align:center;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}" +
    "#aoaPauseMenu h2{margin:0 0 4px;font-size:22px;letter-spacing:.12em;font-weight:900;color:rgba(255,255,255,.92)}" +
    "#aoaPauseMenu .aoaPzNote{font-size:13px;opacity:.78;margin:0 0 12px}" +
    "#aoaPauseMenu button.aoaPzMain{display:block;width:100%;min-height:50px;margin:8px 0;border-radius:16px;font-size:18px;font-weight:900;cursor:pointer}" +
    "#aoaPauseMenu .aoaPzResume{border:1px solid rgba(160,255,190,.7);background:rgba(60,200,120,.28);color:#eafff1}" +
    "#aoaPauseMenu .aoaPzHub{border:1px solid rgba(255,255,255,.45);background:rgba(255,255,255,.10);color:#fff}" +
    "#aoaPauseMenu details{margin-top:8px;font-size:13px;text-align:left;opacity:.9}" +
    "#aoaPauseMenu summary{cursor:pointer;text-align:center;opacity:.75}" +
    "#aoaPauseMenu label{display:flex;gap:8px;align-items:center;margin:6px 0}" +
    ".aoaPzGearTucked{display:none!important}" +
    "#aoaPauseMenu .aoaPzOpts{border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08);color:#fff}" +
    "#aoaPauseMenu .aoaPzOwner{border:1px dashed rgba(255,210,63,.6);border-radius:10px;padding:6px;margin-top:6px}" +
    ".aoaPzHideDup{display:none!important}";
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.type = "button"; btn.id = "aoaPauseBtn"; btn.setAttribute("aria-label", "Pause"); btn.dataset.testid = "aoa-pause";
  btn.innerHTML = '<span class="aoaPzDot" aria-hidden="true"><i></i><i></i></span>';
  var menu = document.createElement("div");
  menu.id = "aoaPauseMenu"; menu.hidden = true; menu.setAttribute("role", "dialog"); menu.setAttribute("aria-label", "Paused"); menu.dataset.testid = "aoa-pause-menu";

  function place() {
    var s = SPOTS[GAME] || { top: 6, left: 6 };
    btn.style.top = btn.style.left = btn.style.right = btn.style.bottom = "";
    var safeTop = 0;
    btn.style.top = "calc(" + (s.top || 0) + "px + env(safe-area-inset-top, 0px))";
    if (s.bottom != null) btn.style.top = "auto", btn.style.bottom = "calc(" + s.bottom + "px + env(safe-area-inset-bottom, 0px))";
    if (s.left != null) btn.style.left = s.left + "px";
    if (s.right != null) btn.style.right = s.right + "px";
    var oc = ownerCfg();
    btn.style.setProperty("--aoaPzSize", Math.max(26, Math.min(48, Number(oc.size) || SIZE)) + "px");
    btn.style.setProperty("--aoaPzShim", SHIMMER_S + "s");
    btn.classList.toggle("noShim", !oc.shimmer);
    btn.hidden = !shown() || !onGameScreen();
    if (GAME === "pontoon" && !btn.hidden) avoidSeats();
  }
  // Pontoon: seats move up on short phones. Put the pause button in the first clear gap on the left edge:
  // between the Landlord and the top-left seat, or else between the two left seats.
  function avoidSeats() {
    try {
      var land = document.querySelector(".shop-landlord");
      var seats = [].slice.call(document.querySelectorAll(".pontoon-seat")).map(function (e) { return e.getBoundingClientRect(); }).filter(function (q) { return q.width && q.left < 120; }).sort(function (a, b) { return a.top - b.top; });
      if (!land || !seats.length) return;
      var gaps = [], prev = land.getBoundingClientRect().bottom + 2;
      for (var i = 0; i < seats.length; i++) { gaps.push([prev, seats[i].top - 2]); prev = seats[i].bottom + 2; }
      var y = null, pick = -1;
      for (var g = 0; g < gaps.length; g++) if (gaps[g][1] - gaps[g][0] >= 26) { pick = g; break; }
      var dot = btn.querySelector(".aoaPzDot");
      if (pick < 0) { y = Math.round(gaps[0][0]); }
      else {
        var gh = gaps[pick][1] - gaps[pick][0];
        if (gh < 44 && dot) dot.style.width = dot.style.height = Math.max(26, Math.floor(gh - 2)) + "px";
        else if (dot) { dot.style.width = dot.style.height = ""; }
        y = Math.round((gaps[pick][0] + gaps[pick][1]) / 2 - 22);
      }
      btn.style.top = y + "px";
    } catch (e) {}
  }

  // Only show on screens where play happens (hide on pure entry screens? keep on all phone screens of the game so back is reachable).
  function onGameScreen() {
    if (GAME === "bingoTicket") { var g = document.getElementById("gameScreen"); return !!(g && !g.hidden); } // join screen: no pause button over the title
    return true;
  }

  var pausedSolo = false, isOpen = false;
  function buildMenu() {
    var solo = isSolo();
    menu.innerHTML = '<div class="aoaPzCard"><h2>' + (solo ? "PAUSED" : "MENU") + '</h2>' +
      '<p class="aoaPzNote">' + (solo ? "Take your time." : "The game carries on for everyone else.") + '</p>' +
      '<button type="button" class="aoaPzMain aoaPzResume" data-testid="aoa-resume">▶ Resume</button>' +
      '<button type="button" class="aoaPzMain aoaPzHub" data-testid="aoa-back-hub">← Back to Arcades Hub</button>' +
      '<details><summary>Options</summary>' +
      '<label><input type="checkbox" class="aoaPzShow"' + (lsGet(PLAYER_KEY, true) !== false ? " checked" : "") + '> Show pause button</label>' +
      '<div class="aoaPzPinRow"><input type="password" inputmode="numeric" maxlength="4" placeholder="Owner PIN" class="aoaPzPin" aria-label="Owner PIN" style="width:90px"> <button type="button" class="aoaPzUnlock">Unlock</button></div>' +
      '<div class="aoaPzOwner" hidden></div></details></div>';
    menu.querySelector(".aoaPzResume").onclick = closeMenu;
    menu.querySelector(".aoaPzHub").onclick = goHub;
    menu.querySelector(".aoaPzShow").onchange = function (e) { lsSet(PLAYER_KEY, !!e.target.checked); };
    menu.querySelector(".aoaPzUnlock").onclick = function () {
      if (menu.querySelector(".aoaPzPin").value !== OWNER_PIN) return;
      var oc = ownerCfg(), box = menu.querySelector(".aoaPzOwner"); box.hidden = false;
      box.innerHTML = '<b>🔒 Owner</b><label><input type="checkbox" class="oEn"' + (oc.enabled ? " checked" : "") + '> Pause button on</label>' +
        '<label><input type="checkbox" class="oSh"' + (oc.shimmer ? " checked" : "") + '> Shimmer</label>' +
        '<label>Size <input type="range" min="26" max="48" class="oSz" value="' + (oc.size || SIZE) + '"></label>';
      box.querySelector(".oEn").onchange = function (e) { var c = ownerCfg(); c.enabled = e.target.checked; lsSet(OWNER_KEY, c); place(); };
      box.querySelector(".oSh").onchange = function (e) { var c = ownerCfg(); c.shimmer = e.target.checked; lsSet(OWNER_KEY, c); place(); };
      box.querySelector(".oSz").oninput = function (e) { var c = ownerCfg(); c.size = Number(e.target.value); lsSet(OWNER_KEY, c); place(); };
    };
    menu.onclick = function (e) { if (e.target === menu) closeMenu(); };
  }

  function openMenu() {
    if (isOpen) return; isOpen = true;
    buildMenu();
    menu.hidden = false;
    if (isSolo()) { pausedSolo = true; holdTimers(); serverPause(true); }
    document.documentElement.classList.add("aoaPzOpen");
    bingoCombine();
  }
  function closeMenu() {
    if (!isOpen) return; isOpen = false;
    menu.hidden = true;
    if (pausedSolo) { pausedSolo = false; serverPause(false); releaseTimers(); }
    document.documentElement.classList.remove("aoaPzOpen");
    place();
  }
  btn.addEventListener("click", function (e) { e.stopPropagation(); openMenu(); });

  // ---------- back to Hub ----------
  try {
    if (document.referrer) { var ro = new URL(document.referrer); if (ro.origin !== location.origin && /(^|\.)onrender\.com$|^localhost$|^127\.0\.0\.1$/.test(ro.hostname) && (/arcades-on-acid-hub/.test(ro.hostname) || isLocal)) sessionStorage.setItem("aoa_hub_return_v1", ro.origin + "/"); }
  } catch (e) {}
  function hubUrl() {
    if (GAME === "wheel") return location.origin + "/";
    if (!isLocal) return HUB_LIVE;
    try { var s = sessionStorage.getItem("aoa_hub_return_v1"); if (s) return s; } catch (e) {}
    return HUB_LOCAL;
  }
  function cashOutThen(done) {
    // Leaving closes this page's sockets; the game servers cash table chips (incl. unfinished stakes) back into the wallet.
    // Poker rooms with friends keep a disconnected seat, so ask the Hub relay to cash this tab's table session back.
    var finished = false;
    function fin() { if (!finished) { finished = true; done(); } }
    var table = GAME === "pontoon" || GAME === "poker" || GAME === "roulette";
    if (!table) return fin();
    var pid = lsGet("aoa_shared_wallet_pid_v1", null), sid = null;
    try { sid = sessionStorage.getItem("aoa_table_sid_v1"); } catch (e) {}
    openSocks().forEach(function (s) { try { s.close(); } catch (e) {} });
    try { if (window.__aoaRouSocket && window.__aoaRouSocket.disconnect) window.__aoaRouSocket.disconnect(); } catch (e) {}
    NAT.st.call(window, function () {
      if (GAME === "poker" && pid && sid && window.fetch) {
        var hub = isLocal ? HUB_LOCAL.replace(/\/$/, "") : HUB_LIVE.replace(/\/$/, "");
        fetch(hub + "/api/aoa-table/" + encodeURIComponent(pid), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "close", sid: sid }), keepalive: true }).then(fin, fin);
        NAT.st.call(window, fin, 1200);
      } else fin();
    }, table ? LEAVE_WAIT_MS : 0);
  }
  function goHub() {
    var b = menu.querySelector(".aoaPzHub"); if (b) { b.disabled = true; b.textContent = "Going back…"; }
    if (pausedSolo) { pausedSolo = false; serverPause(false); releaseTimers(); }
    cashOutThen(function () {
      var a = document.createElement("a");
      a.href = hubUrl(); a.style.display = "none";
      document.body.appendChild(a);
      a.click(); // goes through the shared-wallet link decorator, same tab
      NAT.st.call(window, function () { location.href = a.href; }, 50);
    });
  }

  // ---------- hide duplicate Hub links (kept in the DOM, just hidden, so reversible) ----------
  function bingoCombine() {
    if (GAME !== "bingoPlay" && GAME !== "bingoTicket") return;
    var gear = document.getElementById("optsBtn");
    if (!gear) return;
    var on = shown();
    // one small ghosted opener: while the pause button shows, the gear is tucked away (class only, reversible)
    gear.classList.toggle("aoaPzGearTucked", on);
    if (on && isOpen) {
      var card = menu.querySelector(".aoaPzCard");
      if (card && !card.querySelector(".aoaPzOpts")) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "aoaPzMain aoaPzOpts"; b.textContent = "⚙️ Ticket options"; b.dataset.testid = "aoa-ticket-options";
        b.onclick = function () { closeMenu(); gear.click(); };
        var hub = card.querySelector(".aoaPzHub");
        if (hub) hub.after(b); else card.appendChild(b);
      }
    }
  }
  function hideDupes() {
    var sels = [];
    if (GAME === "blackjack") sels = ['#settings a.hubLink', '[data-testid="hub-link"]'];
    if (GAME === "bingoPlay" || GAME === "bingoTicket") sels = ['[data-testid="menu-arcade-hub"]'];
    if (GAME === "quiz") sels = ['.hud-link[href*="arcades-on-acid-hub"]'];
    bingoCombine();
    sels.forEach(function (sel) { document.querySelectorAll(sel).forEach(function (el) { if (!el.classList.contains("aoaPzHideDup")) el.classList.add("aoaPzHideDup"); }); });
  }

  // Item 4 (31 Dec 2026, JS47): roll out the Blackjack Settings overlap fix — while Settings is open, nothing floats over it
  // (pause button, pause card, nudges, friend pop-up, contact help). Isolated to this layer.
  var SETTINGS_GAMES = ["quiz", "pontoon", "poker", "roulette"];
  function settingsPanelOpen() {
    if (SETTINGS_GAMES.indexOf(GAME) < 0) return false;
    var cands = [document.getElementById("settings"), document.querySelector('[data-testid="settings-drawer"]'), document.querySelector('[data-testid="rules-drawer"]'), document.getElementById("fuseModal")];
    for (var i = 0; i < cands.length; i++) {
      var el = cands[i];
      if (!el || el.hidden || el.classList.contains("hidden")) continue;
      var cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (el.getClientRects().length === 0) continue;
      return true;
    }
    return false;
  }
  var SETTINGS_COVER_CSS = "html.aoaSettingsOpen #aoaPauseBtn,html.aoaSettingsOpen #aoaPauseMenu,html.aoaSettingsOpen #stallPill,html.aoaSettingsOpen .stallPill,html.aoaSettingsOpen #lapPill,html.aoaSettingsOpen .lapPill,html.aoaSettingsOpen .pkNudge,html.aoaSettingsOpen #aoaFriendPop,html.aoaSettingsOpen #aoaContactHelp,html.aoaSettingsOpen .aoaNudge,html.aoaSettingsOpen .glistenText,html.aoaSettingsOpen #aoaStallPill{visibility:hidden!important;pointer-events:none!important}";
  var settingsWas = false;
  function syncSettingsCover() {
    var open = settingsPanelOpen();
    if (open === settingsWas && document.documentElement.classList.contains("aoaSettingsOpen") === open) return;
    settingsWas = open;
    document.documentElement.classList.toggle("aoaSettingsOpen", open);
    if (open && isOpen) closeMenu();
    place();
  }
  function watchSettingsCover() {
    if (SETTINGS_GAMES.indexOf(GAME) < 0) return;
    var css = document.createElement("style"); css.id = "aoaSettingsCoverCSS"; css.textContent = SETTINGS_COVER_CSS; document.head.appendChild(css);
    new MutationObserver(syncSettingsCover).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "style"] });
    NAT.si.call(window, syncSettingsCover, 500);
    syncSettingsCover();
  }

  function boot() {
    document.body.appendChild(btn); document.body.appendChild(menu);
    watchSettingsCover();
    place(); hideDupes();
    NAT.si.call(window, function () { hideDupes(); if (btn.hidden === shown()) place(); if (GAME === "pontoon" && !btn.hidden) avoidSeats(); }, 1500);
    window.addEventListener("resize", place);
  }
  if (document.body) boot(); else document.addEventListener("DOMContentLoaded", boot);
  window.__aoaPauseBackApi = { open: openMenu, close: closeMenu, isSolo: isSolo, game: GAME };
})();
