// Put on TV (item 7, 31 Dec 2026, JS47). Isolated layer.
// Adds a "📺 Put on TV" button in Settings (and the Bingo options menu). It shows the short, easy-to-type address
// that always opens the TV picker on the Hub (…/tv), a QR code for it, and a screen-mirror mode with a big QR.
// One-time hint to bookmark / add to Home Screen, shown once per phone for 2 seconds? No: the hint stays until dismissed,
// but only appears once per phone.
(function () {
  "use strict";
  if (window.__aoaPutOnTv) return;
  var GAME = document.currentScript && document.currentScript.getAttribute("data-game") || "";
  var HUB = "https://arcades-on-acid-hub.onrender.com";
  function hubBase() { return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.__aoaHubLocal ? window.__aoaHubLocal : HUB; }
  function shortAddr() { return hubBase().replace(/^https?:\/\//, "") + "/tv"; }
  function room() {
    try {
      if (typeof window.__aoaJoinLink === "function") {
        var r = window.__aoaJoinLink() || {};
        if (r.inRoom && r.url) { var m = /[?&]room=([A-Za-z0-9]{4})/.exec(r.url); if (m) return m[1].toUpperCase(); }
      }
    } catch (e) {}
    var q = new URLSearchParams(location.search).get("room");
    return q && /^[A-Za-z0-9]{4}$/.test(q) ? q.toUpperCase() : "";
  }
  function tvUrl() {
    var origins = { bingo: "https://seaside-90-ball-bingo.onrender.com", blackjack: "https://thrybergh-blackjack.onrender.com", quiz: "https://neon-pub-quiz.onrender.com", pontoon: "https://acid-pontoon.onrender.com", poker: "https://perpoker-face-preview.onrender.com", roulette: "https://acid-roulette.onrender.com" };
    var base = origins[GAME] || hubBase();
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) base = location.origin;
    var r = room();
    return base + "/tv" + (r ? "?room=" + r : "");
  }
  function css() {
    if (document.getElementById("aoaPutOnTvCSS")) return;
    var s = document.createElement("style"); s.id = "aoaPutOnTvCSS";
    s.textContent = "#aoaPutOnTv{position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(4,2,14,.92);box-sizing:border-box}" +
      "#aoaPutOnTv .ptvCard{position:relative;width:min(420px,100%);max-height:calc(100dvh - 28px);overflow:auto;box-sizing:border-box;padding:22px 18px 16px;border-radius:22px;background:linear-gradient(165deg,#1d1246,#0c1a36);border:2.5px solid #ffd54f;color:#fff;font:700 17px/1.35 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center}" +
      "#aoaPutOnTv h2{margin:0 30px 6px;font-size:28px;color:#ffd54f}" +
      "#aoaPutOnTv .ptvAddr{display:block;margin:8px auto;padding:10px 8px;border-radius:14px;border:2.5px dashed #ffd54f;background:#fff;color:#120a2e;font:900 clamp(17px,4.6vw,24px)/1.2 system-ui,sans-serif;overflow-wrap:anywhere}" +
      "#aoaPutOnTv img.ptvQr{display:block;margin:8px auto;width:min(230px,60vw,32dvh);height:min(230px,60vw,32dvh);background:#fff;padding:8px;border-radius:14px;border:3px solid #ffd54f;box-sizing:content-box}" +
      "#aoaPutOnTv.mirror img.ptvQr{width:min(420px,86vw,60dvh);height:min(420px,86vw,60dvh)}" +
      "#aoaPutOnTv.mirror .ptvHide{display:none}" +
      "#aoaPutOnTv button{display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;margin-top:10px;border-radius:16px;border:2.5px solid #ffd54f;background:rgba(255,255,255,.1);color:#fff;font:900 19px/1.15 system-ui,sans-serif;cursor:pointer}" +
      "#aoaPutOnTv .ptvClose{position:absolute;top:6px;right:6px;width:48px;min-height:48px;margin:0;border-radius:50%;background:rgba(255,255,255,.14);border:2px solid #fff;font-size:26px}" +
      "#aoaPutOnTv .ptvSmall{font-size:15px;opacity:.9;margin:6px 0}" +
      ".aoaPutOnTvBtn{display:flex;align-items:center;justify-content:center;width:100%;min-height:48px;margin:8px 0;border-radius:14px;border:2px solid #7cc8ff;background:#0d2f4d;color:#fff;font-weight:900;font-size:17px;cursor:pointer}" +
      "#aoaHomeHint{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147483400;max-width:min(420px,92vw);padding:10px 40px 10px 14px;border-radius:16px;background:rgba(20,12,50,.55);border:1.5px solid rgba(255,213,79,.55);color:#fff;font:700 15px/1.35 system-ui,sans-serif;backdrop-filter:blur(3px);text-align:left}" +
      "#aoaHomeHint button{position:absolute;top:4px;right:6px;border:none;background:transparent;color:#fff;font-size:20px}";
    document.head.appendChild(s);
  }
  function close() { var p = document.getElementById("aoaPutOnTv"); if (p) p.remove(); }
  function open(mirror) {
    css(); close();
    var hh = document.getElementById("aoaHomeHint"); if (hh) hh.remove();
    var w = document.createElement("div"); w.id = "aoaPutOnTv"; if (mirror) w.className = "mirror";
    w.setAttribute("role", "dialog"); w.setAttribute("aria-label", "Put on TV");
    var url = tvUrl();
    w.innerHTML = '<div class="ptvCard"><button type="button" class="ptvClose" aria-label="Close">✕</button>' +
      "<h2>📺 Put on TV</h2>" +
      '<p class="ptvSmall ptvHide">On your smart TV or pub TV, open the web browser and type:</p>' +
      '<span class="ptvAddr" data-testid="put-on-tv-address">' + shortAddr().replace(/\/tv$/, "<wbr>/tv") + "</span>" +
      '<p class="ptvSmall ptvHide">It opens the TV picker — choose this game. Bookmark it on the TV so it is one tap next time.</p>' +
      '<img class="ptvQr" data-testid="put-on-tv-qr" alt="QR code to open this game on the TV" data-url="' + url + '" src="/qr.svg?text=' + encodeURIComponent(url) + '">' +
      '<p class="ptvSmall">' + (mirror ? "Screen mirroring? Point the TV browser camera at this big QR to open this game\u2019s TV screen." : "Or scan this QR with the TV, a tablet or another phone to open this game\u2019s TV screen.") + "</p>" +
      '<button type="button" data-mirror>' + (mirror ? "↩ Back" : "🪞 Screen-mirror mode (big QR)") + "</button>" +
      '<button type="button" class="ptvHide" data-copy>📋 Copy TV address</button></div>';
    document.body.appendChild(w);
    w.querySelector(".ptvClose").onclick = close;
    w.querySelector("[data-mirror]").onclick = function () { open(!mirror); };
    var cp = w.querySelector("[data-copy]");
    cp.onclick = function () { var a = shortAddr(); if (navigator.clipboard) navigator.clipboard.writeText(a).then(function () { cp.textContent = "✓ Copied"; }, function () {}); };
    w.addEventListener("click", function (e) { if (e.target === w) close(); });
  }
  function host() {
    var c = [document.getElementById("settings"), document.querySelector('[data-testid="settings-drawer"]'), document.querySelector('[data-testid="rules-drawer"]'), document.getElementById("fuseModal"), document.getElementById("optsMenu")];
    for (var i = 0; i < c.length; i++) if (c[i]) return c[i].querySelector(".optsCard, .setCard, .card, .drawer, .modal-card") || c[i];
    return null;
  }
  function addButton() {
    var h = host();
    if (!h || h.querySelector(".aoaPutOnTvBtn")) return;
    css();
    var b = document.createElement("button"); b.type = "button"; b.className = "aoaPutOnTvBtn"; b.dataset.testid = "put-on-tv"; b.textContent = "📺 Put on TV";
    b.onclick = function () {
      try { var st = document.getElementById("settings"); if (st && !st.classList.contains("hidden")) { var c = document.getElementById("setClose"); if (c) c.click(); } } catch (e) {}
      open(false);
    };
    var anchor = h.querySelector('[data-testid="settings-save-contact"], #setContactLink, .aoaContactLink');
    if (anchor) anchor.before(b); else h.appendChild(b);
  }
  // One-time Add to Home Screen hint (once per phone).
  function homeHint() {
    var K = "aoa_home_hint_v1";
    try { if (localStorage.getItem(K)) return; } catch (e) {}
    if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return;
    if (document.getElementById("aoaPutOnTv")) return;
    css();
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var d = document.createElement("div"); d.id = "aoaHomeHint"; d.setAttribute("role", "status");
    d.innerHTML = "📲 Tip: add this to your Home Screen for a one-tap shortcut — " + (ios ? "tap Share, then <b>Add to Home Screen</b>." : "open the browser menu (⋮), then <b>Add to Home screen</b>.") + '<button type="button" aria-label="Close tip">✕</button>';
    document.body.appendChild(d);
    try { localStorage.setItem(K, "1"); } catch (e) {}
    d.querySelector("button").onclick = function () { d.remove(); };
    setTimeout(function () { if (d.parentNode) d.remove(); }, 8000);
  }
  setInterval(addButton, 1000);
  setTimeout(homeHint, 6000);
  window.__aoaPutOnTv = { open: open, close: close, shortAddr: shortAddr, tvUrl: tvUrl };
})();
