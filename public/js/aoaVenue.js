/* Arcades on Acid — "Where are you playing?" venue on the join gates (JS47).
   Players give a name AND a pub/venue. Remembered per phone (localStorage + a localhost-wide cookie) and in the shared profile on the Hub.
   Quick chips: last venues used + "🏠 Home". Joiners via an invite/QR get the host's venue prefilled.
   Blank venue: soft ghosted nudge "Which pub? e.g. The Plough", never a hard error. Max 24 chars, rude words filtered. */
(function () {
  "use strict";
  if (window.__aoaVenue) return; window.__aoaVenue = true;
  var GAME = (document.currentScript && document.currentScript.getAttribute("data-game")) || "";
  var K = "aoa_venue_v1", KH = "aoa_venue_hist_v1";
  var HUB = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://localhost:8690" : "https://arcades-on-acid-hub.onrender.com";
  var RUDE = ["fuck", "shit", "cunt", "bitch", "bastard", "wank", "twat", "dick", "cock", "piss", "slut", "whore", "bollock", "arse", "nigg", "fag", "prick", "knob"];
  function rude(v) { var t = v.toLowerCase().replace(/[^a-z]/g, "").replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s"); return RUDE.some(function (w) { return t.indexOf(w) >= 0; }); }
  function clean(v) { v = String(v || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24); return rude(v) ? "" : v; }
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function cookieGet() { try { var m = document.cookie.match(/(?:^|; )aoa_venue=([^;]*)/); return m ? decodeURIComponent(m[1]) : ""; } catch (e) { return ""; } }
  function cookieSet(v) { try { document.cookie = "aoa_venue=" + encodeURIComponent(v) + "; path=/; max-age=31536000; SameSite=Lax"; } catch (e) {} }
  var venue = clean(ls(K) || cookieGet());
  var hist = []; try { hist = JSON.parse(ls(KH) || "[]"); } catch (e) {}
  if (!Array.isArray(hist)) hist = [];
  var hostVenue = "", touched = false;
  function pid() { try { var v = JSON.parse(ls("aoa_shared_wallet_pid_v1")); return typeof v === "string" ? v : ""; } catch (e) { return ""; } }
  function pushVenue() {
    try {
      var s = window.__aoaRouletteSocket;
      if (s && s.emit) s.emit("aoaVenue", { aoaVenue: venue || "", venue: venue || "" });
    } catch (e) {}
    try {
      if (window.__aoaVenueSock && window.__aoaVenueSock.readyState === 1) window.__aoaVenueSock.send(JSON.stringify({ t: "aoaVenue", venue: venue || "" }));
    } catch (e) {}
  }
  function remember(v) {
    venue = v; lsSet(K, v); cookieSet(v);
    if (v && v !== "Home") { hist = [v].concat(hist.filter(function (h) { return h !== v; })).slice(0, 4); lsSet(KH, JSON.stringify(hist)); }
    pushVenue();
    var p = pid();
    if (p && v) { try { fetch(HUB + "/api/aoa-venue/" + encodeURIComponent(p), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ v: v, h: hist }) }).catch(function () {}); } catch (e) {} }
  }
  function pullProfile() {
    var p = pid(); if (!p) return;
    try { fetch(HUB + "/api/aoa-venue/" + encodeURIComponent(p)).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) return;
      if (Array.isArray(j.h)) { j.h.forEach(function (h) { h = clean(h); if (h && hist.indexOf(h) < 0) hist.push(h); }); hist = hist.slice(0, 4); }
      if (!venue && !touched && j.v) { venue = clean(j.v); fill(); }
      paintChips();
    }).catch(function () {}); } catch (e) {}
  }
  function roomFromUrl() { var q = new URLSearchParams(location.search); var r = (q.get("room") || q.get("code") || "").toUpperCase(); return /^[A-Z0-9]{4}$/.test(r) ? r : ""; }
  function pullHost() {
    var r = roomFromUrl(); if (!r) return;
    fetch("/api/aoa-room-venue?room=" + r).then(function (x) { return x.json(); }).then(function (j) {
      if (j && j.venue) { hostVenue = clean(j.venue); if (!touched && hostVenue) { venue = hostVenue; fill(true); } }
    }).catch(function () {});
  }

  // ---- outgoing messages carry the venue ----
  function withVenue(data) {
    if (typeof data !== "string" || data.charAt(0) !== "{") return data;
    try {
      var m = JSON.parse(data);
      var t = m.t || m.type;
      if (["join", "create", "quick", "hello", "rejoin", "host", "rename"].indexOf(t) >= 0) { m.aoaVenue = venue || ""; return JSON.stringify(m); }
    } catch (e) {}
    return data;
  }
  var OS = WebSocket.prototype.send;
  WebSocket.prototype.send = function (d) { try { window.__aoaVenueSock = this; } catch (e) {} return OS.call(this, withVenue(d)); };
  function hookIo() {
    if (!window.io || window.io.__aoaVenue) return;
    var orig = window.io;
    var wrapped = function () { var s = orig.apply(this, arguments); try { var oe = s.emit; s.emit = function (ev) { var a = Array.prototype.slice.call(arguments); if (a[1] && typeof a[1] === "object" && /^(room:join|room:create)$/.test(ev)) { a[1] = Object.assign({}, a[1], { aoaVenue: venue || "" }); } return oe.apply(this, a); }; } catch (e) {} return s; };
    for (var k in orig) try { wrapped[k] = orig[k]; } catch (e) {}
    wrapped.__aoaVenue = true; window.io = wrapped;
  }
  hookIo(); var ioTries = 0; var ioT = setInterval(function () { hookIo(); if (++ioTries > 40) clearInterval(ioT); }, 250);

  // ---- UI ----
  function css() {
    if (document.getElementById("aoaVenueCss")) return;
    var s = document.createElement("style"); s.id = "aoaVenueCss";
    s.textContent = "#aoaVenueBox{margin:10px auto 6px;max-width:420px;text-align:left;font-family:inherit}" +
      "#aoaVenueBox label{display:block;font-weight:800;font-size:17px;color:#ffe27a;margin:0 0 4px;text-shadow:0 0 8px rgba(255,200,60,.35)}" +
      "#aoaVenueIn{width:100%;box-sizing:border-box;min-height:46px;font-size:19px;padding:8px 12px;border-radius:12px;border:2px solid #ffd34d;background:#0d1030;color:#fff}" +
      "#aoaVenueChips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}" +
      "#aoaVenueChips button{min-height:36px;padding:4px 12px;border-radius:999px;border:1.5px solid rgba(255,211,77,.7);background:rgba(20,24,70,.7);color:#fff;font-size:15px;font-weight:700}" +
      "#aoaVenueNote{font-size:13px;opacity:.8;margin-top:3px;color:#cfe}" +
      "#aoaVenueNudge{position:fixed;left:50%;bottom:18%;transform:translateX(-50%);z-index:99990;padding:10px 18px;border-radius:16px;font-size:20px;font-weight:800;color:#fff6cf;background:rgba(10,12,40,.38);text-shadow:0 0 10px rgba(255,220,120,.8);pointer-events:none;opacity:0;transition:opacity .5s;white-space:nowrap}" +
      "#aoaVenueNudge.on{opacity:1}";
    document.head.appendChild(s);
  }
  var box = null;
  function build() {
    css();
    box = document.createElement("div"); box.id = "aoaVenueBox";
    box.innerHTML = '<label for="aoaVenueIn">📍 Where are you playing?</label><input id="aoaVenueIn" maxlength="24" placeholder="e.g. The Plough" autocomplete="off"><div id="aoaVenueChips"></div><div id="aoaVenueNote"></div>';
    var inp = box.querySelector("input");
    inp.addEventListener("input", function () { touched = true; var v = inp.value.slice(0, 24); box.querySelector("#aoaVenueNote").textContent = rude(v) ? "Let's keep it pub-friendly 🙂" : ""; });
    inp.addEventListener("change", function () { var v = clean(inp.value); if (inp.value.trim() && !v) { inp.value = ""; } remember(v); paintChips(); });
    return box;
  }
  function fill(fromHost) {
    var inp = document.getElementById("aoaVenueIn"); if (!inp) return;
    if (!touched || fromHost) inp.value = venue || "";
    var note = document.getElementById("aoaVenueNote");
    if (note && fromHost && hostVenue) note.textContent = "Same place as your host: " + hostVenue;
  }
  function paintChips() {
    var c = document.getElementById("aoaVenueChips"); if (!c) return;
    var list = ["Home"].concat(hist.filter(function (h) { return h !== "Home"; }));
    if (hostVenue && list.indexOf(hostVenue) < 0) list.splice(1, 0, hostVenue);
    c.innerHTML = "";
    list.slice(0, 5).forEach(function (h) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = h === "Home" ? "🏠 Home" : h;
      b.onclick = function () { touched = true; remember(h); var inp = document.getElementById("aoaVenueIn"); if (inp) inp.value = h; };
      c.appendChild(b);
    });
  }
  function anchor() {
    var sels = ["#awwName", "#nameIn", "input[placeholder*='nickname' i]", "input.name-in", "#whoLine", "#codeIn", "#joinName"];
    for (var i = 0; i < sels.length; i++) { var e = document.querySelector(sels[i]); if (e) return e; }
    return null;
  }
  function place() {
    var oldBox = document.getElementById("aoaVenueBox"); if (oldBox) { if (oldBox.isConnected && oldBox.getClientRects().length) return; oldBox.remove(); }
    if (/\/tv\b/.test(location.pathname)) return;
    var a = anchor();
    if (!a && GAME === "roulette") { var cards = document.querySelector(".lobby-cards"); if (cards && cards.getClientRects().length) { build(); cards.parentNode.insertBefore(box, cards); fill(); paintChips(); } return; }
    if (!a) return;
    build();
    var host = a.closest(".lobbyCard, .card, section, form") || a.parentNode;
    if (a.id === "whoLine") a.parentNode.insertBefore(box, a.nextSibling);
    else if (a.parentNode && a.parentNode.classList && a.parentNode.classList.contains("joinRow")) a.parentNode.parentNode.insertBefore(box, a.parentNode);
    else a.parentNode.insertBefore(box, a.nextSibling);
    void host;
    fill(); paintChips();
    // name hint
    var n = document.getElementById("nameIn") || document.querySelector("input[placeholder*='nickname' i]");
    if (n) n.setAttribute("placeholder", "e.g. Chris");
    var an = document.getElementById("awwName"); if (an) an.setAttribute("placeholder", "e.g. Chris");
  }
  function nudge() {
    var el = document.getElementById("aoaVenueNudge");
    if (!el) { el = document.createElement("div"); el.id = "aoaVenueNudge"; document.body.appendChild(el); }
    el.textContent = "Which pub? e.g. The Plough";
    el.classList.add("on"); clearTimeout(el._t); el._t = setTimeout(function () { el.classList.remove("on"); }, 3200);
  }
  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest && ev.target.closest("button"); if (!b) return;
    var inp = document.getElementById("aoaVenueIn");
    if (inp && box && box.contains(b) === false && inp.value.trim()) { var v = clean(inp.value); if (v && v !== venue) remember(v); }
    var inpNow = document.getElementById("aoaVenueIn"); if (inpNow && inpNow.value.trim()) { var vv = clean(inpNow.value); if (vv && vv !== venue) remember(vv); }
    var txt = (b.textContent || "") + " " + (b.id || "");
    if (!/join|create|quick|play|start|sit/i.test(txt)) return;
    if (!venue) setTimeout(nudge, 400);
  }, true);
  function start() { place(); pullProfile(); pullHost(); var n = 0; var t = setInterval(function () { place(); if (++n > 60) clearInterval(t); }, 500); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  setInterval(function () {
    try {
      var s = window.__aoaRouletteSocket;
      if (!s || !s.connected || !venue) return;
      if (s.__aoaVenueSent === venue && s.__aoaVenueSid === s.id) return;
      s.__aoaVenueSent = venue; s.__aoaVenueSid = s.id;
      s.emit("aoaVenue", { aoaVenue: venue, venue: venue });
    } catch (e) {}
  }, 1500);
  window.aoaVenue = { get: function () { return venue; } };
})();
