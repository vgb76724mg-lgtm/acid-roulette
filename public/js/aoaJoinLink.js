// In-game join link provider (item 6, 31 Dec 2026, JS47). Isolated layer.
// Tells the Txt-a-friend pop-up (aoaFriendPop.js) the CURRENT live room, so the QR, text and share link drop a friend
// straight into this room with their own seat. Not in a room -> the pop-up falls back to the Arcades on Acid Hub.
(function () {
  "use strict";
  if (window.__aoaJoinLink) return;
  var GAME = document.currentScript && document.currentScript.getAttribute("data-game") || "";
  function ok(c) { c = String(c || "").toUpperCase(); return /^[A-Z0-9]{4}$/.test(c) ? c : ""; }
  function urlRoom() { try { return ok(new URLSearchParams(location.search).get("room")); } catch (e) { return ""; } }
  function txt(sel) { var e = document.querySelector(sel); return e ? String(e.textContent || "") : ""; }
  function codeFromText(t) { var m = String(t || "").toUpperCase().match(/\b([A-Z]{4})\b/); return m ? m[1] : ""; }
  function currentRoom() {
    var c = "";
    try {
      if (GAME === "quiz") {
        var q = window.__npq && window.__npq.state;
        c = ok(q && q.code) || urlRoom();
      } else if (GAME === "roulette") {
        c = urlRoom();
        if (!c && /^\/(play|hand|tv)/.test(location.pathname)) c = codeFromText(txt("#handRoomLabel") || txt("#tvRoomCode"));
        if (/^\/$/.test(location.pathname)) c = "";
      } else if (GAME === "pontoon" || GAME === "poker") {
        c = urlRoom();
        if (!c) c = codeFromText(txt('[data-testid="room-code"]') || txt(".code-chip") || txt('[data-testid="tv-code"]'));
        if (!c && /^\/(hand|tv)/.test(location.pathname)) c = codeFromText(txt(".tv-code"));
      }
    } catch (e) {}
    return ok(c);
  }
  window.__aoaJoinLink = function () {
    var c = currentRoom();
    if (!c) return { url: "", inRoom: false };
    var path = GAME === "quiz" ? "/play?room=" : GAME === "roulette" ? "/play?room=" : "/play?room=";
    var tail = (GAME === "pontoon" || GAME === "poker" || GAME === "roulette") ? "&invite=1" : "";
    return { url: location.origin + path + c + tail, inRoom: true };
  };
  window.__aoaJoinLink.room = currentRoom;
})();
