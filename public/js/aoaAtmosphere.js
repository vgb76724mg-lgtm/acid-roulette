// Arcades on Acid — Atmosphere layer (item 5, 31 Dec 2026, JS47). Isolated layer.
// 100% original sounds synthesised live with the Web Audio API (oscillators + filtered noise). No audio files, nothing borrowed.
//  - Heartbeat: soft low "lub-dub" that builds (faster + a little louder) at tense near-win moments, then stops.
//  - Win flourish: bright bell + fairground-style rising run, ONLY when this player wins.
//  - No background music: nothing plays between these moments.
//  - Follows the game's own volume slider (SFX stay at normal level relative to it). Haptic knock only above 50% volume.
//  - Player dial "Atmosphere sounds" in Settings. Owner dials (heartbeat on/off, win flourish on/off, level) behind PIN 4444.
(function () {
  "use strict";
  if (window.__aoaAtmosphere) return;
  var GAME = document.currentScript && document.currentScript.getAttribute("data-game") || "";
  var PKEY = "aoa_atmo_player_v1", OKEY = "aoa_atmo_owner_v1";
  var log = [];
  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function player() { var p = lsGet(PKEY, {}); return { on: p.on !== false, level: clamp(p.level == null ? 1 : p.level, 0, 1) }; }
  function owner() { var o = lsGet(OKEY, {}); return { heart: o.heart !== false, win: o.win !== false, level: clamp(o.level == null ? 1 : o.level, 0, 1.5) }; }
  function clamp(v, a, b) { v = Number(v); return isFinite(v) ? Math.max(a, Math.min(b, v)) : a; }
  function note(e) { e.at = Date.now(); log.push(e); if (log.length > 60) log.shift(); }

  // Game volume (0..1). Reads the game's own volume control where one exists.
  function gameVolume() {
    try {
      var sels = ['[data-vol="sfx"]', "#optVol", "#volMaster", "#volume", "#volSlider", "#soundVolume"];
      for (var i = 0; i < sels.length; i++) { var el = document.querySelector(sels[i]); if (el && el.value !== "") { var mx = Number(el.max) || 100; return clamp(Number(el.value) / mx, 0, 1); } }
      var keys = ["aoa_volume", "volume", "npq.volume", "bj.volume"];
      for (var j = 0; j < keys.length; j++) { var v = localStorage.getItem(keys[j]); if (v != null && isFinite(Number(v))) { var n = Number(v); return clamp(n > 1 ? n / 100 : n, 0, 1); } }
    } catch (e) {}
    return 0.7;
  }
  function gainLevel() {
    var p = player(), o = owner();
    if (!p.on) return 0;
    return 0.55 * p.level * o.level * gameVolume();
  }

  var ctx = null, master = null;
  function audio() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }
  ["pointerdown", "touchend", "keydown", "click"].forEach(function (t) {
    document.addEventListener(t, function () { var c = audio(); if (c && c.state === "suspended") c.resume().catch(function () {}); }, { passive: true, capture: true });
  });

  // --- original synth voices ---
  function thump(t, freq, amp, dur) {
    var c = ctx, o = c.createOscillator(), g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.55, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function bell(t, freq, amp, dur) {
    var c = ctx;
    [[1, 1], [2.76, 0.35], [5.4, 0.12]].forEach(function (p) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.value = freq * p[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp * p[1]), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (p[0] > 1 ? 0.6 : 1));
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + 0.05);
    });
  }
  function fairRun(t, amp) {
    // fairground-style rising run with a little wobble, square wave through a soft low-pass
    var c = ctx, lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600; lp.connect(master);
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach(function (f, i) {
      var st = t + i * 0.085, o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      o.type = "square"; o.frequency.value = f;
      lfo.frequency.value = 6; lg.gain.value = 5; lfo.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp * 0.35), st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + (i === notes.length - 1 ? 0.5 : 0.12));
      o.connect(g); g.connect(lp);
      o.start(st); lfo.start(st); o.stop(st + 0.6); lfo.stop(st + 0.6);
    });
  }

  function haptic(ms) {
    if (gameVolume() <= 0.5) return; // haptics mute at or below halfway
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }

  // --- heartbeat ---
  var heartTimer = null, heartLevel = 0, heartUntil = 0;
  function beat() {
    var lv = gainLevel();
    if (!owner().heart || lv <= 0 || Date.now() > heartUntil) { stopHeartbeat("end"); return; }
    var c = audio(); if (!c) return;
    var t = c.currentTime + 0.02, amp = lv * (0.45 + 0.55 * heartLevel);
    thump(t, 62, amp, 0.16);
    thump(t + 0.17, 52, amp * 0.7, 0.14);
    haptic([18, 90, 12]);
    heartLevel = Math.min(1, heartLevel + 0.12);
    var gap = 1000 - 480 * heartLevel; // builds from ~60 to ~115 bpm
    heartTimer = setTimeout(beat, gap);
    note({ sound: "heartbeat", level: +heartLevel.toFixed(2) });
  }
  function startHeartbeat(ms) {
    if (!owner().heart || !player().on) return;
    heartUntil = Date.now() + (ms || 12000);
    if (heartTimer) return;
    heartLevel = 0;
    beat();
  }
  function stopHeartbeat(why) {
    if (heartTimer) clearTimeout(heartTimer);
    heartTimer = null; heartLevel = 0;
    if (why) note({ sound: "heartbeat-stop", why: why });
  }

  var lastWin = 0;
  function winFlourish() {
    if (!owner().win || !player().on) return;
    if (Date.now() - lastWin < 6000) return;
    lastWin = Date.now();
    stopHeartbeat("win");
    var lv = gainLevel(); if (lv <= 0) { note({ sound: "win", skipped: "muted" }); return; }
    var c = audio(); if (!c) return;
    if (c.state === "suspended") c.resume().catch(function () {});
    var t = c.currentTime + 0.02;
    bell(t, 1318.5, lv * 0.8, 0.9);
    bell(t + 0.16, 1760, lv * 0.7, 0.9);
    fairRun(t + 0.3, lv);
    bell(t + 0.85, 2093, lv * 0.6, 1.2);
    haptic([30, 60, 30, 60, 60]);
    note({ sound: "win" });
  }

  // --- moment detection (reads the page only) ---
  function vis(el) { return !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden" && !el.hidden); }
  function text(sel) { var e = document.querySelector(sel); return e ? String(e.textContent || "") : ""; }
  var myName = function () {
    try { var p = JSON.parse(localStorage.getItem("aoa_wallet_profile_v1") || "{}"); return String(p.playerName || "").trim(); } catch (e) { return ""; }
  };
  var tense = false, won = false;
  function detect() {
    var T = false, W = false;
    try {
      if (GAME === "blackjack") {
        var u = window.__ubj, g = u && u.game;
        if (g && g.phase !== "over" && g.you >= 0) {
          var mine = g.players[g.you];
          var oppOne = g.players.some(function (p, i) { return i !== g.you && p.count === 1; });
          T = (mine && mine.count <= 2) || oppOne;
        }
        var op = document.getElementById("overPanel");
        if (g && g.phase === "over" && vis(op)) W = g.winner === g.you || /you win|winner.*you/i.test(text("#overTitle"));
      } else if (GAME === "bingo") {
        var need = [].map.call(document.querySelectorAll(".togo, .ticket .need, .ticketNeed, [data-need], .toGo"), function (e) { return parseInt(e.textContent, 10); }).filter(isFinite);
        T = need.some(function (n) { return n === 1; }) || /1 (number|to go)|one to go/i.test(text("#status") + " " + text("#gameStatus"));
        var claim = document.querySelector("#winOverlay, #winPanel, .winOverlay, [data-testid=win-overlay], #claimResult");
        W = vis(claim) && !/not|false|wrong/i.test(claim.textContent || "");
        if (!W) W = [].some.call(document.querySelectorAll("#winnerBanner"), function (e) { if (!vis(e)) return false; var nm = (e.querySelector(".wb-name") || {}).textContent || ""; var me = myName(); return /^\/tv/.test(location.pathname) || (!!me && nm.trim().toLowerCase() === me.toLowerCase()); });
      } else if (GAME === "quiz") {
        var timer = parseInt(text("#timer") || text(".timer"), 10);
        T = isFinite(timer) && timer > 0 && timer <= 5 && !!document.querySelector("#question:not(.hidden), .qscreen:not(.hidden)");
        var fin = document.querySelector("#final:not(.hidden), #finish:not(.hidden), .final:not(.hidden)");
        W = !!fin && /you win|winner|champion|1st/i.test(fin.textContent || "") && (myName() ? (fin.textContent || "").indexOf(myName()) >= 0 : true);
      } else if (GAME === "pontoon" || GAME === "poker") {
        var body = document.body.innerText || "";
        if (GAME === "pontoon") T = /your hand:?\s*(19|20)\b/i.test(body) || /dealer.*draws/i.test(body) && false;
        else T = !!document.querySelector(".seat.you.allin, .all-in, [data-testid=all-in-banner]") || /all[- ]in/i.test(text(".pot-info"));
        W = [].some.call(document.querySelectorAll(".winner, .win-glow, .you.winner, [data-testid*=win]"), function (e) { var s = e.closest(".seat"); return vis(e) && s && /\byou\b/.test(s.className); });
      } else if (GAME === "roulette") {
        W = [].some.call(document.querySelectorAll(".player-card.is-me.is-winner, .win-banner, #winBanner"), vis);
        T = /no more bets/i.test(document.body.innerText || "") && !!document.querySelector(".chip-on-table, .bet-chip, [data-bet]");
      }
    } catch (e) {}
    if (W && !won) winFlourish();
    won = W;
    if (T && !W) { startHeartbeat(4000); tense = true; }
    else if (tense && !T) { stopHeartbeat("calm"); tense = false; }
  }
  setInterval(detect, 600);

  // --- dials ---
  function settingsHost() {
    var c = [document.getElementById("settings"), document.querySelector('[data-testid="settings-drawer"]'), document.querySelector('[data-testid="rules-drawer"]'), document.getElementById("fuseModal"), document.getElementById("optsMenu"), document.querySelector("details.psettings")];
    for (var i = 0; i < c.length; i++) if (c[i]) return c[i].querySelector(".optsCard, .setCard, .card, .drawer, .modal-card") || c[i];
    return null;
  }
  function buildDials() {
    var host = settingsHost();
    if (!host || host.querySelector(".aoaAtmoDial")) return;
    var p = player(), o = owner();
    var box = document.createElement("div");
    box.className = "aoaAtmoDial";
    box.style.cssText = "margin:10px 0;padding:10px;border-radius:12px;border:1.5px solid rgba(255,213,79,.45);text-align:left;font-size:15px;flex:0 0 auto;width:100%;box-sizing:border-box;color:inherit";
    box.innerHTML = '<label style="display:flex;align-items:center;gap:8px;font-weight:800"><input type="checkbox" data-atmo-on' + (p.on ? " checked" : "") + '> 💓 Atmosphere sounds (heartbeat & win bells)</label>' +
      '<label style="display:flex;align-items:center;gap:8px;margin-top:6px">Level <input type="range" min="0" max="100" data-atmo-level value="' + Math.round(p.level * 100) + '" style="flex:1"></label>' +
      '<details style="margin-top:6px"><summary style="cursor:pointer;opacity:.8">🔒 Owner dials</summary><div data-atmo-owner-gate style="display:flex;gap:6px;margin-top:6px"><input type="password" inputmode="numeric" maxlength="8" placeholder="Owner PIN" data-atmo-pin style="width:7em;padding:5px;border-radius:8px"><button type="button" data-atmo-unlock>Unlock</button></div>' +
      '<div data-atmo-owner hidden style="margin-top:6px"><label style="display:block"><input type="checkbox" data-atmo-heart' + (o.heart ? " checked" : "") + '> Heartbeat at tense moments</label><label style="display:block"><input type="checkbox" data-atmo-win' + (o.win ? " checked" : "") + '> Win bells & fairground flourish</label><label style="display:flex;gap:8px">Owner level <input type="range" min="0" max="150" data-atmo-olevel value="' + Math.round(o.level * 100) + '" style="flex:1"></label><div style="display:flex;gap:6px;margin-top:6px"><button type="button" data-atmo-test-heart>Test heartbeat</button><button type="button" data-atmo-test-win>Test win bells</button></div></div></details>';
    host.appendChild(box);
    box.querySelector("[data-atmo-on]").onchange = function (e) { var q = player(); q.on = e.target.checked; lsSet(PKEY, q); if (!q.on) stopHeartbeat("off"); };
    box.querySelector("[data-atmo-level]").oninput = function (e) { var q = player(); q.level = Number(e.target.value) / 100; lsSet(PKEY, q); };
    box.querySelector("[data-atmo-unlock]").onclick = function () {
      if (box.querySelector("[data-atmo-pin]").value === "4444") { box.querySelector("[data-atmo-owner]").hidden = false; box.querySelector("[data-atmo-owner-gate]").hidden = true; }
      else box.querySelector("[data-atmo-pin]").value = "";
    };
    box.querySelector("[data-atmo-heart]").onchange = function (e) { var q = owner(); q.heart = e.target.checked; lsSet(OKEY, q); if (!q.heart) stopHeartbeat("owner"); };
    box.querySelector("[data-atmo-win]").onchange = function (e) { var q = owner(); q.win = e.target.checked; lsSet(OKEY, q); };
    box.querySelector("[data-atmo-olevel]").oninput = function (e) { var q = owner(); q.level = Number(e.target.value) / 100; lsSet(OKEY, q); };
    box.querySelector("[data-atmo-test-heart]").onclick = function () { startHeartbeat(5000); };
    box.querySelector("[data-atmo-test-win]").onclick = function () { lastWin = 0; winFlourish(); };
  }
  setInterval(buildDials, 1000);

  window.__aoaAtmosphere = { startHeartbeat: startHeartbeat, stopHeartbeat: stopHeartbeat, winFlourish: winFlourish, log: function () { return log.slice(); }, gameVolume: gameVolume, detect: detect };
})();
