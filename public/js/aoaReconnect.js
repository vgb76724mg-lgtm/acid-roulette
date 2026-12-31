// Connection resilience (item 9, JS47). Isolated layer.
// - If the arcade link drops (phone locked, app switched, signal lost, server restarting), show a friendly
//   "Waking up the arcade…" screen while the game's own reconnect brings the player back to the same seat.
// - If the room no longer exists (server restarted or room closed), show a clear message with one tap back to the Hub.
// - Coming back to the page or back online nudges a reconnect straight away.
(function () {
  "use strict";
  if (window.__aoaReconnect) return;
  var GAME = (document.currentScript && document.currentScript.getAttribute("data-game")) || "";
  var HUB = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "http://localhost:8690/" : "https://arcades-on-acid-hub.onrender.com/";
  var sockets = [], downSince = 0, everOpen = false, stale = false, wakeTimer = null;
  var NativeWS = window.WebSocket;

  function css() {
    if (document.getElementById("aoaReconnectCSS")) return;
    var s = document.createElement("style"); s.id = "aoaReconnectCSS";
    s.textContent = "#aoaWake,#aoaStale{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:radial-gradient(circle at 50% 25%,#2a1760,#0b0918 72%);color:#fff;font:700 18px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center}" +
      "#aoaWake .rwCard,#aoaStale .rwCard{width:min(460px,100%);padding:26px 20px;border-radius:24px;border:3px solid #ffd54f;background:rgba(255,255,255,.05);box-sizing:border-box}" +
      "#aoaWake h2,#aoaStale h2{margin:8px 0;font-size:clamp(26px,7vw,36px);color:#ffd54f}" +
      "#aoaWake .rwSpin{width:54px;height:54px;margin:0 auto;border-radius:50%;border:6px solid rgba(255,213,79,.25);border-top-color:#ffd54f;animation:aoaRwSpin 1s linear infinite}" +
      "@keyframes aoaRwSpin{to{transform:rotate(360deg)}}" +
      "@media (prefers-reduced-motion:reduce){#aoaWake .rwSpin{animation:none}}" +
      "#aoaStale a.rwHub{display:flex;align-items:center;justify-content:center;min-height:56px;margin-top:16px;border-radius:16px;background:linear-gradient(#ffe27a,#ffb300);color:#1a1200;font:900 21px system-ui,sans-serif;text-decoration:none}" +
      "#aoaReconnectPill{position:fixed;left:50%;top:calc(8px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:2147482900;padding:6px 14px;border-radius:999px;background:rgba(20,12,50,.6);border:1.5px solid rgba(255,213,79,.6);color:#fff;font:700 14px system-ui,sans-serif}";
    document.head.appendChild(s);
  }
  function showWake() {
    if (stale || document.getElementById("aoaWake")) return;
    css();
    var d = document.createElement("div"); d.id = "aoaWake"; d.setAttribute("role", "status"); d.setAttribute("data-testid", "waking-screen");
    d.innerHTML = '<div class="rwCard"><div class="rwSpin" aria-hidden="true"></div><h2>Waking up the arcade…</h2><p>Hang on, reconnecting you to your seat. Your game and tickets are kept.</p></div>';
    document.body.appendChild(d);
  }
  function hideWake() { var d = document.getElementById("aoaWake"); if (d) d.remove(); }
  function showStale(msg) {
    stale = true; hideWake();
    if (document.getElementById("aoaStale")) return;
    css();
    var d = document.createElement("div"); d.id = "aoaStale"; d.setAttribute("role", "alertdialog"); d.setAttribute("data-testid", "stale-room");
    d.innerHTML = '<div class="rwCard"><h2>This room has closed</h2><p>' + (msg || "That game is no longer running — the arcade may have restarted.") + '</p><p>No worries: head back to the Hub and start or join a new game.</p><a class="rwHub" data-testid="stale-back-hub" href="' + HUB + '">🏠 Back to the Hub</a></div>';
    document.body.appendChild(d);
  }
  function anyOpen() { return sockets.some(function (w) { return w.readyState === 1; }); }
  function check() {
    if (stale) return;
    if (anyOpen()) { downSince = 0; hideWake(); return; }
    if (!sockets.length && GAME !== "roulette") { downSince = 0; return; } // no link opened yet (e.g. join gate)
    if (!everOpen && !downSince) downSince = Date.now();
    if (downSince && Date.now() - downSince > 2500) showWake();
  }
  setInterval(check, 700);

  function watchText(txt) {
    if (typeof txt !== "string") return;
    if (/room\b[^"]{0,40}not found|no room with that code|roomGone|tvMissing/i.test(txt)) {
      // Only treat as stale when this page was trying to be in a room.
      var inRoom = /[?&]room=/.test(location.search) || /\/(tv|ticket|hand|play)/.test(location.pathname);
      if (inRoom) showStale();
    }
  }
  if (NativeWS) {
    var Wrapped = function (url, protocols) {
      var ws = protocols === undefined ? new NativeWS(url) : new NativeWS(url, protocols);
      sockets.push(ws);
      if (!downSince) downSince = Date.now();
      ws.addEventListener("open", function () { everOpen = true; downSince = 0; hideWake(); });
      ws.addEventListener("close", function () { if (!anyOpen() && !downSince) downSince = Date.now(); sockets = sockets.filter(function (w) { return w.readyState !== 3; }); sockets.push(ws); });
      ws.addEventListener("message", function (e) { watchText(typeof e.data === "string" ? e.data : ""); });
      return ws;
    };
    Wrapped.prototype = NativeWS.prototype;
    Wrapped.CONNECTING = 0; Wrapped.OPEN = 1; Wrapped.CLOSING = 2; Wrapped.CLOSED = 3;
    window.WebSocket = Wrapped;
  }
  // Roulette uses socket.io (its own reconnect). Watch its engine state.
  function watchIo() {
    var s = window.__aoaRouletteSocket;
    if (!s || s.__aoaWatched) return;
    s.__aoaWatched = true;
    if (!s.connected && !downSince) downSince = Date.now();
    s.on("connect", function () { everOpen = true; downSince = 0; hideWake(); });
    s.on("disconnect", function () { if (!downSince) downSince = Date.now(); });
    s.onAny && s.onAny(function () { try { watchText(JSON.stringify(Array.prototype.slice.call(arguments))); } catch (e) {} });
  }
  if (GAME === "roulette") setInterval(watchIo, 800);

  function nudge() {
    if (document.visibilityState === "hidden") return;
    sockets.forEach(function (w) { /* the game reconnects on close; nothing to force */ });
    check();
  }
  document.addEventListener("visibilitychange", nudge);
  window.addEventListener("online", nudge);
  window.addEventListener("pageshow", nudge);
  window.__aoaReconnect = { stale: showStale, wake: showWake, sockets: function () { return sockets.map(function (w) { return w.readyState; }); } };

  // Keep a copy of the page so a sleeping server can still show "Waking up the arcade…" (service worker, network first).
  if ("serviceWorker" in navigator && GAME !== "hub") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/aoaReconnectSW.js").catch(function () {}); });
  }
})();
