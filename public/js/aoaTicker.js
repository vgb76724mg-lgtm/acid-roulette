/* Arcades on Acid — news-desk ticker on every game's TV screen (JS47).
   Scrolling strip along the bottom: winners, false calls, joins/leaves, streaks, big wins, Hub tips between events.
   Players shown as "Name @ Venue" (e.g. "Chris @ Fiona's"). Variety + cooldowns so lines never repeat or spam.
   Owner switches behind PIN 4444: hide player names on false calls, hide venue names, hide the ticker. */
(function () {
  "use strict";
  if (window.__aoaTicker) return; window.__aoaTicker = true;
  var GAME = (document.currentScript && document.currentScript.getAttribute("data-game")) || "";
  var K_NONAME = "aoa_ticker_hide_false_names_v1", K_NOVENUE = "aoa_ticker_hide_venues_v1", K_OFF = "aoa_ticker_off_v1";
  function flag(k) { try { return localStorage.getItem(k) === "1"; } catch (e) { return false; } }
  function setFlag(k, v) { try { localStorage.setItem(k, v ? "1" : "0"); } catch (e) {} }
  var venues = {}; // name -> venue
  var hostVenue = "";
  var queue = [], recent = [], lastTipAt = 0, lastAnyAt = 0, tipBag = [];
  var TIPS = [
    "📺 Put the game on the big TV — open the browser and type arcades-on-acid-hub.onrender.com/tv",
    "💬 Playing with mates? Send them the room link from Txt a friend",
    "🍻 Arcades on Acid — free play, just for fun",
    "📱 Bookmark the TV page so it's one tap next time",
    "🎉 Next game starting soon — grab your phone and join in",
    "👀 Watch the ticker for winners from every table"
  ];
  function esc(s) { return String(s == null ? "" : s).replace(/[<>&"]/g, function (c) { return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]; }); }
  function who(name) {
    name = String(name || "Player").trim();
    var v = venues[name] || "";
    if (!v || flag(K_NOVENUE)) return name;
    return name + " @ " + v;
  }
  window.__aoaWho = who;
  window.__aoaVenues = function () { return venues; };

  // ---- queue with variety + cooldowns ----
  function push(text, kind, pri) {
    if (!text) return;
    var now = Date.now();
    if (recent.indexOf(text) >= 0) return; // never repeat a line recently shown
    if (queue.some(function (q) { return q.text === text; })) return;
    if (kind !== "tip" && queue.filter(function (q) { return q.kind !== "tip"; }).length >= 6) queue.shift();
    queue.push({ text: text, kind: kind || "event", pri: pri || 1 });
    queue.sort(function (a, b) { return b.pri - a.pri; });
  }
  function nextTip() {
    if (!tipBag.length) { tipBag = TIPS.slice(); for (var i = tipBag.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = tipBag[i]; tipBag[i] = tipBag[j]; tipBag[j] = t; } }
    return tipBag.pop();
  }

  // ---- DOM ----
  function css() {
    var s = document.createElement("style"); s.id = "aoaTickerCss";
    s.textContent = "#aoaTicker{position:fixed;left:0;right:0;bottom:0;height:clamp(44px,6.2vh,76px);z-index:9990;display:flex;align-items:stretch;overflow:hidden;background:linear-gradient(90deg,rgba(8,6,30,.78),rgba(20,10,50,.72));border-top:3px solid rgba(255,211,77,.85);box-shadow:0 -4px 24px rgba(255,60,200,.25);font-family:inherit;backdrop-filter:blur(3px)}" +
      "#aoaTicker .tkBrand{flex:0 0 auto;display:flex;align-items:center;padding:0 18px;background:linear-gradient(180deg,#ff3cc8,#8a1fd1);color:#fff;font-weight:900;font-size:clamp(18px,2.4vh,30px);letter-spacing:1px;text-shadow:0 0 8px #fff6}" +
      "#aoaTicker .tkWin{flex:1;overflow:hidden;position:relative}" +
      "#aoaTicker .tkRun{position:absolute;top:0;bottom:0;display:flex;align-items:center;white-space:nowrap;will-change:transform;color:#fff6cf;font-weight:800;font-size:clamp(22px,3.6vh,42px);text-shadow:0 0 10px rgba(255,200,80,.55),0 2px 2px #000}" +
      "#aoaTicker .tkItem{padding:0 1.2em}#aoaTicker .tkSep{color:#3cf0ff;padding:0 .4em}" +
      "#aoaVenuesPlaying{position:fixed;left:12px;bottom:calc(clamp(44px,6.2vh,76px) + 10px);z-index:9989;min-width:180px;max-width:32vw;padding:8px 12px;border-radius:12px;background:rgba(8,6,30,.62);border:1.5px solid rgba(60,240,255,.55);color:#fff;font-size:clamp(14px,1.9vh,22px);line-height:1.3}" +
      "#aoaVenuesPlaying b{display:block;color:#3cf0ff;font-size:.9em;letter-spacing:1px;margin-bottom:2px}#aoaVenuesPlaying .vpV{color:#ffe27a;font-weight:800}" +
      "#aoaTickerGear{position:fixed;left:6px;bottom:calc(clamp(44px,6.2vh,76px) + 6px);z-index:9991;opacity:.45;background:rgba(0,0,0,.4);color:#fff;border:1px solid #fff5;border-radius:8px;font-size:16px;padding:2px 7px}" +
      "#aoaTickerOwn{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center}" +
      "#aoaTickerOwn .c{background:#12143a;border:2px solid #ffd34d;border-radius:16px;padding:20px 24px;color:#fff;min-width:320px;font-size:20px}#aoaTickerOwn label{display:block;margin:10px 0}#aoaTickerOwn input[type=password]{font-size:24px;width:120px;text-align:center}" +
      "body.aoaHasTicker{padding-bottom:clamp(44px,6.2vh,76px)}" +
      "@media (max-width:900px){#aoaVenuesPlaying{max-width:46vw}}";
    document.head.appendChild(s);
  }
  var run, items = [], offset = 0, lastTs = 0;
  function build() {
    css();
    var bar = document.createElement("div"); bar.id = "aoaTicker";
    bar.innerHTML = '<div class="tkBrand">JS47 · LIVE</div><div class="tkWin"><div class="tkRun"></div></div>';
    document.body.appendChild(bar);
    run = bar.querySelector(".tkRun");
    var vp = document.createElement("div"); vp.id = "aoaVenuesPlaying"; vp.hidden = true; document.body.appendChild(vp);
    var g = document.createElement("button"); g.id = "aoaTickerGear"; g.type = "button"; g.textContent = "⚙"; g.title = "Ticker owner settings"; g.onclick = owner; document.body.appendChild(g);
    document.body.classList.add("aoaHasTicker");
    push(nextTip(), "tip", 0);
    requestAnimationFrame(step);
    applyOff();
  }
  function applyOff() { var off = flag(K_OFF); var b = document.getElementById("aoaTicker"); if (b) b.style.display = off ? "none" : ""; document.body.classList.toggle("aoaHasTicker", !off); }
  function render() {
    run.innerHTML = items.map(function (t) { return '<span class="tkItem">' + esc(t) + '</span><span class="tkSep">◆</span>'; }).join("");
  }
  function step(ts) {
    var dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0; lastTs = ts;
    var win = run.parentNode.getBoundingClientRect().width;
    offset -= dt * Math.max(70, win / 16); // smooth, readable pace
    var w = run.scrollWidth;
    if (!items.length || offset < -w) {
      offset = win;
      var now = Date.now();
      var pick = null;
      if (queue.length && queue[0].kind !== "tip") pick = queue.shift();
      else if (queue.length && now - lastAnyAt > 4000) pick = queue.shift();
      if (!pick && now - lastTipAt > 25000) { pick = { text: nextTip(), kind: "tip" }; }
      if (pick) {
        if (pick.kind === "tip") lastTipAt = now;
        lastAnyAt = now;
        items = [pick.text];
        recent.push(pick.text); if (recent.length > 8) recent.shift();
      } else items = [];
      render();
    }
    run.style.transform = "translateX(" + offset + "px)";
    requestAnimationFrame(step);
  }

  // ---- owner panel ----
  function owner() {
    var o = document.createElement("div"); o.id = "aoaTickerOwn";
    o.innerHTML = '<div class="c"><b>Ticker — owner</b><div id="tkPinRow"><input type="password" inputmode="numeric" maxlength="4" placeholder="PIN" id="tkPin"> <button type="button" id="tkGo">OK</button></div><div id="tkOpts" hidden>' +
      '<label><input type="checkbox" id="tkNoNames"> Hide player names on false calls</label>' +
      '<label><input type="checkbox" id="tkNoVenue"> Hide venue names</label>' +
      '<label><input type="checkbox" id="tkOff"> Hide the ticker</label></div><button type="button" id="tkClose" style="margin-top:10px">Close</button></div>';
    document.body.appendChild(o);
    o.querySelector("#tkClose").onclick = function () { o.remove(); };
    o.querySelector("#tkGo").onclick = function () {
      if (o.querySelector("#tkPin").value !== "4444") { o.querySelector("#tkPin").value = ""; o.querySelector("#tkPin").placeholder = "Wrong PIN"; return; }
      o.querySelector("#tkPinRow").hidden = true; o.querySelector("#tkOpts").hidden = false;
      var a = o.querySelector("#tkNoNames"), b = o.querySelector("#tkNoVenue"), c = o.querySelector("#tkOff");
      a.checked = flag(K_NONAME); b.checked = flag(K_NOVENUE); c.checked = flag(K_OFF);
      a.onchange = function () { setFlag(K_NONAME, a.checked); };
      b.onchange = function () { setFlag(K_NOVENUE, b.checked); paintNames(); paintVenues(); };
      c.onchange = function () { setFlag(K_OFF, c.checked); applyOff(); };
    };
  }

  // ---- venues list + "Name @ Venue" on player lists ----
  function groups() {
    var g = {};
    Object.keys(venues).forEach(function (n) { var v = venues[n] || "No venue yet"; (g[v] = g[v] || []).push(n); });
    return g;
  }
  function paintVenues() {
    var vp = document.getElementById("aoaVenuesPlaying"); if (!vp) return;
    var g = groups(), keys = Object.keys(g);
    if (!keys.length || flag(K_NOVENUE)) { vp.hidden = true; return; }
    vp.hidden = false;
    vp.innerHTML = "<b>📍 VENUES PLAYING</b>" + keys.map(function (v) { return '<div><span class="vpV">' + esc(v) + ":</span> " + g[v].map(esc).join(", ") + "</div>"; }).join("");
  }
  var SEL = "#players .badge > span, .banker-name, .seat .name, .pname, .wName, .seat .nm, .player .name, .pl-name, [data-player-name], .playerName, .p-name, .seatName, .seat-name";
  function paintNames() {
    var els = document.querySelectorAll(SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var base = el.getAttribute("data-aoa-base");
      var suffix = ((el.textContent || "").match(/\s×\d+.*$/) || [""])[0];
      var cur = (el.textContent || "").replace(/\s*🤖\s*$/, "").replace(/\s×\d+.*$/, "").trim();
      if (base == null || (cur.indexOf(" @ ") < 0 && cur !== base)) { base = cur; el.setAttribute("data-aoa-base", base); }
      if (!base) continue;
      var want = who(base);
      var bot = /🤖/.test(el.textContent || "");
      var txt = want + suffix + (bot ? " 🤖" : "");
      if ((el.textContent || "").trim() !== txt && el.children.length === 0) el.textContent = txt;
    }
  }
  setInterval(function () { paintNames(); }, 1000);

  // ---- game events ----
  var known = {}; // name -> true
  var wins = {}; // name -> count
  var STAGE = { 1: "One Line", 2: "Two Lines", 3: "a Full House" };
  function joined(name) { if (!name || known[name]) return; known[name] = true; setTimeout(function () { if (known[name]) push("👋 " + who(name) + " joined", "join", 1); }, 700); }
  function left(name) { if (!name || !known[name]) return; delete known[name]; push("🚪 " + who(name) + " left", "leave", 1); }
  function seePlayers(list) {
    if (!Array.isArray(list)) return;
    var now = {};
    list.forEach(function (p) {
      if (!p || p.isBot || p.isHouse || p.isPub || p.bot) return;
      var n = p.name; if (!n) return;
      now[n] = true;
      if (p.venue) venues[n] = p.venue;
      joined(n);
    });
    Object.keys(known).forEach(function (n) { if (!now[n]) left(n); });
    paintVenues(); paintNames();
  }
  function winner(name, what, big) {
    if (!name) return;
    var names = String(name).split(" & ");
    var label = names.map(who).join(" & ");
    push("🏆 " + label + " wins " + what + "!", "win", 3);
    names.forEach(function (n) { wins[n] = (wins[n] || 0) + 1; if (wins[n] >= 2) push("🔥 " + who(n) + " is on a " + wins[n] + "-win streak!", "streak", 2); });
    if (big) push("💰 Big win for " + label + "!", "big", 2);
  }
  function falseCall(name) {
    if (flag(K_NONAME) || !name) push("🙈 False call!", "false", 2);
    else push("🙈 False call from " + who(name), "false", 2);
  }
  function handle(m) {
    if (!m || typeof m !== "object") return;
    var t = m.t || m.type;
    if (GAME === "bingo" && t === "state" && m.status === "playing") { var op = document.getElementById("opener"); if (op && new URLSearchParams(location.search).get("room")) { var ob = document.getElementById("openHall"); if (ob) ob.click(); else op.remove(); } }
    if (t === "aoaVenues") {
      (m.players || []).forEach(function (p) { if (p && p.name) { if (p.venue) venues[p.name] = p.venue; else if (!(p.name in venues)) venues[p.name] = ""; } });
      hostVenue = m.hostVenue || hostVenue;
      paintVenues(); paintNames(); return;
    }
    if (GAME === "bingo") {
      if (t === "win") winner(m.name, STAGE[m.stage] || m.stageName || "a prize", m.stage >= 3);
      if (t === "falsecall" && (!m.beat || m.beat === "false_call")) falseCall(m.revealName ? m.name : "");
      if (t === "state" && Array.isArray(m.players)) seePlayers(m.players);
      if (t === "freshstart" && m.name) { known[m.name] = true; push("👋 " + who(m.name) + " joined", "join", 1); }
    } else if (GAME === "blackjack") {
      var lb = m.lobby;
      if (lb && Array.isArray(lb.players)) seePlayers(lb.players);
      var gm = lb && lb.game;
      if (gm && gm.phase === "over" && typeof gm.winner === "number" && gm.players && gm.players[gm.winner]) {
        var key = (lb.code || "") + ":" + (gm.handNo || gm.round || "") + ":" + gm.winner + ":" + (gm.pot || "");
        if (key !== handle._bj) { handle._bj = key; winner(gm.players[gm.winner].name, "the " + (gm.pot ? gm.pot + "-chip pot" : "hand"), gm.pot >= 1000); }
      }
    } else {
      var st = m.state || m;
      var room = st.room || st;
      var pls = room.players || st.players || (st.table && st.table.seats);
      if (Array.isArray(pls)) seePlayers(pls.filter(Boolean));
      var w = room.winnerName || st.winnerName || (room.winners && room.winners[0] && (room.winners[0].name || room.winners[0]));
      if (w && typeof w === "string" && handle._w !== w + (room.phase || "")) { handle._w = w + (room.phase || ""); winner(w, GAME === "quiz" ? "the quiz" : "the hand", false); }
    }
  }
  // sniff sockets
  var OA = WebSocket.prototype.addEventListener;
  function onMsg(ev) { try { var d = ev.data; if (typeof d !== "string") return; handle(JSON.parse(d)); } catch (e) {} }
  var WS0 = window.WebSocket;
  function Wrapped() { var ws = new (Function.prototype.bind.apply(WS0, [null].concat([].slice.call(arguments))))(); ws.addEventListener("message", onMsg); return ws; }
  Wrapped.prototype = WS0.prototype; Wrapped.OPEN = 1; Wrapped.CLOSED = 3; Wrapped.CONNECTING = 0; Wrapped.CLOSING = 2;
  try { window.WebSocket = Wrapped; } catch (e) {}
  function hookIo() {
    if (!window.io || window.io.__aoaTick) return;
    var orig = window.io;
    var w = function () { var s = orig.apply(this, arguments); try { s.onAny(function (ev, a) { if (a && typeof a === "object") handle(a); }); } catch (e) {} return s; };
    for (var k in orig) try { w[k] = orig[k]; } catch (e) {}
    w.__aoaTick = true; window.io = w;
  }
  hookIo(); var n = 0; var it = setInterval(function () { hookIo(); if (++n > 40) clearInterval(it); }, 200);
  void OA;
  function isTv() { return /\/tv\b/.test(location.pathname) || /^#\/?tv/.test(location.hash) || new URLSearchParams(location.search).get("tv") === "1"; }
  function maybe() { if (isTv() && !document.getElementById("aoaTicker")) build(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", maybe); else maybe();
  window.addEventListener("hashchange", maybe); setInterval(maybe, 1500);
})();
