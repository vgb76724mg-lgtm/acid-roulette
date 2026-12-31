// AOA anonymous visit counter (31 Dec 2026, JS47). Isolated layer.
// First-party only: no cookies, no third-party trackers. Sends an anonymous device id, device type and the event.
// Never sends the wallet id, name or any personal detail. Posts to this same site, which forwards quietly to the Hub.
(function () {
  "use strict";
  if (window.__aoaTraffic) return; window.__aoaTraffic = true;
  var GAME = document.currentScript && document.currentScript.getAttribute("data-game") || "";
  function ls(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  var did = ls("aoa_visit_did_v1");
  if (typeof did !== "string" || !/^[A-Za-z0-9_-]{8,40}$/.test(did)) {
    did = ""; var a = "abcdefghijkmnpqrstuvwxyz23456789";
    try { var b = new Uint8Array(20); crypto.getRandomValues(b); for (var i = 0; i < 20; i++) did += a[b[i] % a.length]; }
    catch (e) { for (var j = 0; j < 20; j++) did += a[Math.floor(Math.random() * a.length)]; }
    try { localStorage.setItem("aoa_visit_did_v1", JSON.stringify(did)); } catch (e) {}
  }
  var path = location.pathname.toLowerCase();
  var isTv = /(^|\/)tv(\.html)?\/?$/.test(path) || /[?&](tv|mode=tv)(=|&|$)/.test(location.search) || document.documentElement.classList.contains("tv");
  function dev() {
    if (isTv) return "tv";
    var w = Math.min(screen.width || 9999, screen.height || 9999);
    var iw = window.innerWidth || w;
    var m = Math.min(w, iw > 0 ? Math.max(iw, 1) : w);
    if (m < 600) return "phone";
    if (m < 1100) return "tablet";
    return "tv";
  }
  function room() {
    try { var q = new URLSearchParams(location.search); return String(q.get("room") || q.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8); } catch (e) { return ""; }
  }
  var venue = "";
  function send(type) {
    try {
      var body = JSON.stringify({ events: [{ type: type, game: GAME || undefined, did: did, dev: dev(), room: room() || undefined, venue: venue || undefined, at: Date.now() }] });
      var url = "/api/aoa-traffic";
      if (navigator.sendBeacon) { if (navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }))) return; }
      fetch(url, { method: "POST", headers: { "Content-Type": "text/plain" }, body: body, keepalive: true }).catch(function () {});
    } catch (e) {}
  }
  window.aoaTrafficVenue = function (v) { if (typeof v === "string") venue = v.replace(/[<>"'&]/g, "").trim().slice(0, 32); };
  function start() {
    send(isTv ? "tv_open" : "page_view");
    setInterval(function () { if (!document.hidden) send("heartbeat"); }, 30000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
