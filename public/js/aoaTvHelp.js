// TV Help + TV nudges (TV item follow-ups, JS47). Isolated layer.
// - Small "ℹ️ Help" button in Settings and on the Put on TV pop-up: Add to TV, Cast, mirroring, pin-a-tile, Add to Home Screen.
// - Gentle ghosted nudge "📺 Playing with mates? Put it on the TV" at natural quiet moments only (never during active play).
//   Once per session; stops for good on this phone after it is tapped or dismissed twice. Owner switch behind PIN 4444.
(function () {
  "use strict";
  if (window.__aoaTvHelp) return;
  var GAME = (document.currentScript && document.currentScript.getAttribute("data-game")) || "";
  var HUB = "https://arcades-on-acid-hub.onrender.com";
  function shortAddr() { return HUB.replace(/^https?:\/\//, "") + "/tv"; }
  var K_STOP = "aoa_tv_nudge_done_v1", K_OWNER = "aoa_tv_nudge_owner_v1", S_SHOWN = "aoa_tv_nudge_session_v1";
  function ls(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function css() {
    if (document.getElementById("aoaTvHelpCSS")) return;
    var s = document.createElement("style"); s.id = "aoaTvHelpCSS";
    s.textContent = ".aoaTvHelpBtn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;margin:6px 4px;padding:6px 14px;border-radius:14px;border:2px solid rgba(124,200,255,.8);background:rgba(13,47,77,.85);color:#fff;font:900 16px system-ui,sans-serif;cursor:pointer}" +
      "#aoaPutOnTv .aoaTvHelpBtn{position:absolute;top:8px;left:8px;margin:0;min-height:40px;padding:4px 10px;border-radius:20px;font-size:14px}" + "#aoaPutOnTv .ptvCard h2{margin-left:92px;margin-right:56px}" +
      "#aoaTvHelp{position:fixed;inset:0;z-index:2147483550;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(4,2,14,.92);box-sizing:border-box}" +
      "#aoaTvHelp .thCard{position:relative;width:min(460px,100%);max-height:calc(100dvh - 28px);overflow:auto;box-sizing:border-box;padding:22px 18px 16px;border-radius:22px;background:linear-gradient(165deg,#1d1246,#0c1a36);border:2.5px solid #ffd54f;color:#fff;font:700 18px/1.35 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}" +
      "#aoaTvHelp h2{margin:0 30px 10px;font-size:28px;color:#ffd54f;text-align:center}" +
      "#aoaTvHelp h3{margin:14px 0 4px;font-size:21px;color:#7cc8ff}" +
      "#aoaTvHelp ol{margin:4px 0 6px;padding-left:26px;font-size:20px;font-weight:800}" +
      "#aoaTvHelp li{margin:4px 0}" +
      "#aoaTvHelp .ad{display:inline-block;padding:1px 8px;border-radius:8px;background:#fff;color:#120a2e;word-break:break-all}" +
      "#aoaTvHelp .thClose{position:absolute;top:6px;right:6px;width:46px;height:46px;border-radius:50%;border:2px solid #fff;background:rgba(255,255,255,.14);color:#fff;font-size:24px}" +
      "#aoaTvHelp .thOwner{margin-top:14px;padding:8px;border-radius:12px;border:1.5px solid rgba(255,213,79,.5);font-size:15px}" +
      "#aoaTvHelp .thOwner button{min-height:40px;margin:4px;padding:4px 10px;border-radius:10px;border:2px solid #ffd54f;background:#1d1246;color:#fff;font-weight:900}" +
      "#aoaTvNudge{position:fixed;left:50%;top:calc(64px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:2147481000;display:flex;align-items:center;gap:8px;max-width:min(440px,92vw);padding:10px 12px 10px 16px;border-radius:18px;background:rgba(20,12,50,.38);border:1.5px solid rgba(255,213,79,.45);color:#fff;font:800 18px/1.3 system-ui,sans-serif;text-shadow:0 1px 4px rgba(0,0,0,.8);backdrop-filter:blur(2px);opacity:0;transition:opacity .6s;cursor:pointer}" +
      "#aoaTvNudge.on{opacity:1}" +
      "#aoaTvNudge button{border:none;background:transparent;color:#fff;font-size:20px;padding:4px 6px;cursor:pointer}";
    document.head.appendChild(s);
  }

  function helpHtml() {
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    return '<div class="thCard"><button type="button" class="thClose" aria-label="Close help">✕</button><h2>ℹ️ Help · TV & shortcuts</h2>' +
      "<h3>📺 Add to TV</h3><ol><li>On the TV remote, open the <b>Internet / Web browser</b>.</li><li>Type <b class=\"ad\">" + shortAddr() + "</b></li><li>Pick the game.</li></ol>" +
      "<h3>📡 Cast (Android)</h3><ol><li>If your phone can Cast, open <b>Put on TV</b> and tap <b>Add to TV</b>, then <b>Cast to TV</b>.</li><li>Your phone stays the controller.</li></ol>" +
      "<h3>🪞 Mirroring (iPhone AirPlay, Samsung, LG)</h3><ol><li>Mirror your phone to the TV.</li><li>In <b>Add to TV</b>, tap <b>Switch to TV layout</b> to make it big and sideways.</li></ol>" +
      "<h3>📌 Pin a tile on the TV</h3><ol><li>On the TV, open <b class=\"ad\">" + shortAddr() + "</b></li><li>Press <b>Add to Home</b> / <b>Pin</b>.</li></ol>" +
      "<h3>📲 Add to Home Screen (phone)</h3><ol><li>" + (ios ? "Tap <b>Share</b>, then <b>Add to Home Screen</b>." : "Open the browser menu (⋮), then <b>Add to Home screen</b>.") + "</li></ol>" +
      '<details class="thOwner"><summary>Owner: TV nudges (PIN)</summary><input type="password" inputmode="numeric" maxlength="4" placeholder="PIN" aria-label="Owner PIN" style="width:80px;min-height:38px"> <button type="button" data-on="1">Nudges on</button><button type="button" data-on="0">Nudges off</button><div class="thNote"></div></details></div>';
  }
  function openHelp() {
    css();
    var old = document.getElementById("aoaTvHelp"); if (old) old.remove();
    var w = document.createElement("div"); w.id = "aoaTvHelp"; w.setAttribute("role", "dialog"); w.setAttribute("aria-label", "Help"); w.setAttribute("data-testid", "tv-help");
    w.innerHTML = helpHtml();
    document.body.appendChild(w);
    w.querySelector(".thClose").onclick = function () { w.remove(); };
    w.addEventListener("click", function (e) {
      if (e.target === w) w.remove();
      var b = e.target.closest && e.target.closest("button[data-on]");
      if (!b) return;
      var pin = w.querySelector(".thOwner input").value;
      var note = w.querySelector(".thNote");
      if (pin !== "4444") { note.textContent = "Wrong PIN"; return; }
      lsSet(K_OWNER, b.dataset.on === "1" ? "on" : "off");
      note.textContent = b.dataset.on === "1" ? "TV nudges are on" : "TV nudges are off";
    });
  }
  function mkBtn(where) {
    css();
    var b = document.createElement("button"); b.type = "button"; b.className = "aoaTvHelpBtn"; b.dataset.testid = "tv-help-" + where; b.textContent = "ℹ️ Help";
    b.onclick = function (e) { e.stopPropagation(); openHelp(); };
    return b;
  }
  function placeButtons() {
    var hosts = [document.getElementById("settings"), document.querySelector('[data-testid="settings-drawer"]'), document.querySelector('[data-testid="rules-drawer"]'), document.getElementById("fuseModal"), document.getElementById("optsMenu")];
    hosts.forEach(function (h) {
      if (!h) return;
      var card = h.querySelector(".optsCard, .setCard, .card, .drawer, .modal-card") || h;
      if (card.querySelector('[data-testid="tv-help-settings"]')) return;
      var b = mkBtn("settings");
      var anchor = card.querySelector(".aoaPutOnTvBtn");
      if (anchor) anchor.after(b); else card.appendChild(b);
    });
    var pop = document.querySelector("#aoaPutOnTv .ptvCard");
    if (pop && !pop.querySelector('[data-testid="tv-help-popup"]')) pop.appendChild(mkBtn("popup"));
  }
  setInterval(placeButtons, 900);

  // ---------- nudges ----------
  var visible = function (sel) { var e = document.querySelector(sel); return !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== "hidden"); };
  function activePlay() {
    var t = document.body.innerText || "";
    if (GAME === "bingo") {
      var ph = document.body.dataset.bingoPhase;
      if (ph === "play") return true;
      return false;
    }
    if (GAME === "blackjack") return visible("#playBtn") && !/Get ready|wins|Winner/i.test(t) ? !/lobby/i.test(document.body.className) && visible("#hand, .hand, #myHand") && !visible("#startBtn") : false;
    if (GAME === "quiz") return /Question \d|seconds left|Time.?s up/i.test(t) && !/Final|Winner/i.test(t);
    return /Your turn|Spinning|No more bets/i.test(t) && !/Showdown|wins/i.test(t);
  }
  function naturalMoment() {
    var t = document.body.innerText || "";
    if (activePlay()) return false;
    if (GAME === "bingo") {
      if (/\/(tv)/.test(location.pathname)) return /Eyes Down/i.test(t) && document.body.dataset.bingoPhase !== "play";
      return document.body.dataset.bingoPhase === "interval" || /JOIN THE GAME|Waiting for/i.test(t);
    }
    if (visible("#startBtn") || visible("#createBtn")) return true; // lobby / create room
    if (/wins|Winner|Game over|Full House|Final scores|Showdown/i.test(t)) return true;
    if (GAME === "hub") return true;
    return false;
  }
  function stopped() { return Number(ls(K_STOP, "0")) >= 2; }
  function shownThisSession() { try { return sessionStorage.getItem(S_SHOWN) === "1"; } catch (e) { return false; } }
  function markDone() { lsSet(K_STOP, String(Number(ls(K_STOP, "0")) + 1)); }
  function nudge() {
    if (ls(K_OWNER, "on") === "off" || stopped() || shownThisSession()) return;
    if (document.getElementById("aoaPutOnTv") || document.getElementById("aoaTvHelp") || document.getElementById("aoaWaiting")) return;
    if (!naturalMoment()) return;
    try { sessionStorage.setItem(S_SHOWN, "1"); } catch (e) {}
    css();
    var d = document.createElement("div"); d.id = "aoaTvNudge"; d.setAttribute("role", "status"); d.setAttribute("data-testid", "tv-nudge");
    d.innerHTML = '<span>📺 Playing with mates? Put it on the TV</span><button type="button" aria-label="Dismiss">✕</button>';
    document.body.appendChild(d);
    requestAnimationFrame(function () { d.classList.add("on"); });
    var gone = false;
    function fade() { if (gone) return; gone = true; d.classList.remove("on"); setTimeout(function () { d.remove(); }, 700); }
    d.querySelector("button").onclick = function (e) { e.stopPropagation(); markDone(); fade(); };
    d.onclick = function () { markDone(); fade(); if (window.__aoaPutOnTv) window.__aoaPutOnTv.open(false); };
    setTimeout(fade, 7000);
  }
  var readyAt = Date.now() + 8000;
  setInterval(function () { if (Date.now() > readyAt) nudge(); }, 2500);
  window.__aoaTvHelp = { open: openHelp, nudge: nudge, activePlay: activePlay, moment: naturalMoment };
})();
