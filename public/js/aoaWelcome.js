// Arcades on Acid — One-Step Welcome Card (26 Dec 2026, local, JS47).
// ONE clean first-time card: Your Name -> free Acid Wallet created automatically -> optional Save to Contacts -> PLAY.
// Remembered on this phone (aoa_welcome_done_v1 + the shared aoa_wallet_profile_v1 profile), so returning players skip straight in.
// Cross-game handoff: Hub links carry ?aoa_name=<name>; games read it, save the profile + wallet silently and skip the card.
(function () {
  "use strict";
  if (window.__aoaWelcomeLoaded) return;
  window.__aoaWelcomeLoaded = true;

  var PROFILE_KEY = "aoa_wallet_profile_v1";
  var WALLET_KEY = "aoa_wallet_mock_v1";
  var DONE_KEY = "aoa_welcome_done_v1";
  var PROFILE_COOKIE = "aoa_profile_sync";
  var WALLET_COOKIE = "aoa_wallet_sync";
  var RESERVED_MSG = "Plain \u201CGav\u201D / \u201CGavin\u201D is reserved for the owner \uD83D\uDE09 Add something to it, like \u201CGav B\u201D or \u201CGavin 2\u201D.";
  var VCARD = ["BEGIN:VCARD", "VERSION:3.0", "N:;Arcades on Acid;;;", "FN:Arcades on Acid", "ORG:Arcades on Acid",
    "URL:https://arcades-on-acid-hub.onrender.com/",
    "NOTE:Free pub arcade \u2014 Bingo, Pub Quiz, Poker, Pontoon, Roulette & On't Graft. Tap the link to pick your game! (JS47)",
    "END:VCARD", ""].join("\r\n");

  var path = location.pathname;
  var qs = new URLSearchParams(location.search);
  var isTv = /^\/tv(\/|$)/.test(path) || qs.get("tv") === "1";
  var isHub = !!document.querySelector(".hub-shell");

  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function cookieRead(name) {
    try { var m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)")); return m ? JSON.parse(decodeURIComponent(m[1])) : null; } catch (e) { return null; }
  }
  function cookieWrite(name, obj) {
    try { var txt = encodeURIComponent(JSON.stringify(obj)); if (txt.length > 3800) return; document.cookie = name + "=" + txt + "; path=/; max-age=31536000; SameSite=Lax"; } catch (e) {}
  }
  function cleanName(s) { return String(s == null ? "" : s).replace(/[<>"'&\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 16); }
  function reserved(n) { var t = String(n || "").trim().toLowerCase(); return t === "gav" || t === "gavin"; }
  function isOwner() {
    var p = lsGet(PROFILE_KEY, {}) || {};
    return p.owner === true || lsGet("aoa_owner_phone_v1", false) === true || lsGet("npq.owner.v1", false) === true;
  }
  function savedName() {
    var p = lsGet(PROFILE_KEY, {}) || {};
    var ck = cookieRead(PROFILE_COOKIE) || {};
    var w = lsGet(WALLET_KEY, {}) || {};
    var n = cleanName(p.playerName || ck.playerName || w.playerName || "");
    if (!n) { try { n = cleanName(localStorage.getItem("npq.name") || ""); } catch (e) {} }
    if (!n) { var q = lsGet("npq.profile.v1", null); if (q && q.name) n = cleanName(q.name); }
    return n;
  }
  function welcomeDone() { try { return localStorage.getItem(DONE_KEY) === "1"; } catch (e) { return false; } }

  /** Save the name into the shared profile + make sure the Acid Wallet record exists (starter chips kept if already there). */
  function saveNameAndWallet(name) {
    var nm = cleanName(name);
    var now = Date.now();
    var p = Object.assign({}, lsGet(PROFILE_KEY, {}) || {}, { v: 1, playerName: nm, setupSeen: true, updatedAt: now });
    if (!p.sprite) p.sprite = "perp_boy";
    lsSet(PROFILE_KEY, p);
    cookieWrite(PROFILE_COOKIE, { v: 1, playerName: nm, sprite: p.sprite, useSelfie: !!p.useSelfie && !!p.selfie, owner: !!p.owner, setupSeen: true, updatedAt: now });
    var w = Object.assign({}, lsGet(WALLET_KEY, {}) || {});
    var ck = cookieRead(WALLET_COOKIE);
    if (ck && typeof ck.chips === "number" && typeof w.chips !== "number") w = Object.assign(w, ck);
    if (typeof w.chips !== "number" || !isFinite(w.chips)) w.chips = 5000;
    w.playerName = nm;
    if (!w.sprite) w.sprite = p.sprite;
    w.bandit = w.bandit || {}; w.bandit.rev = (w.bandit.rev || 0) + 1; w.bandit.savedAt = now;
    lsSet(WALLET_KEY, w);
    try { var c = JSON.parse(JSON.stringify(w)); delete c.hist; cookieWrite(WALLET_COOKIE, c); } catch (e) {}
    try { localStorage.setItem("npq.name", nm); } catch (e) {}
    try { localStorage.setItem(DONE_KEY, "1"); } catch (e) {}
    document.body.classList.add("aoa-named");
    try { window.dispatchEvent(new CustomEvent("aoa-profile-change")); } catch (e) {}
    return nm;
  }

  // ---------- Hub: carry the saved name to every game launch link ----------
  function hubName() {
    var n = savedName();
    if (!n || (reserved(n) && !isOwner())) return "";
    return n;
  }
  function withName(href) {
    var n = hubName();
    if (!n || !href) return href;
    try {
      var u = new URL(href, location.href);
      if (!/^https?:$/.test(u.protocol)) return href;
      if (/\.vcf$/i.test(u.pathname) || /^\/(passes|tv)(\/|$)/.test(u.pathname) && u.origin === location.origin) return href;
      u.searchParams.set("aoa_name", n);
      return u.toString();
    } catch (e) { return href; }
  }
  if (isHub && !isTv) {
    document.addEventListener("click", function (e) {
      var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a) return;
      if (!(a.dataset && a.dataset.launch) && !a.classList.contains("launch-btn")) return;
      var next = withName(a.getAttribute("href"));
      if (next) a.setAttribute("href", next);
    }, true);
    // Keep modal launch buttons up to date as soon as the cabinet card opens too.
    document.addEventListener("click", function () {
      setTimeout(function () {
        document.querySelectorAll("#modalActions a[href]").forEach(function (a) {
          if (!a.dataset.aoaBase) a.dataset.aoaBase = a.getAttribute("href");
          a.setAttribute("href", withName(a.dataset.aoaBase));
        });
      }, 0);
    }, true);
  }

  if (isTv) return;

  // ---------- ?aoa_name= handoff ----------
  var incoming = qs.has("aoa_name") ? cleanName(qs.get("aoa_name")) : "";
  var hadParam = qs.has("aoa_name");
  if (incoming && !(reserved(incoming) && !isOwner())) {
    if (savedName() !== incoming || !welcomeDone()) saveNameAndWallet(incoming);
    else document.body.classList.add("aoa-named");
  }
  if (hadParam) {
    try { qs.delete("aoa_name"); var s = qs.toString(); history.replaceState(null, "", location.pathname + (s ? "?" + s : "") + location.hash); } catch (e) {}
  }

  var existing = savedName();
  var existingOk = !!existing && !(reserved(existing) && !isOwner());
  if (existingOk) {
    // Returning player (or handed off): never show the card. Make sure the wallet record exists quietly.
    try { localStorage.setItem(DONE_KEY, "1"); } catch (e) {}
    var w0 = lsGet(WALLET_KEY, null);
    if (!w0 || typeof w0.chips !== "number") saveNameAndWallet(existing);
    document.body.classList.add("aoa-named");
    window.__aoaWelcome = { shown: false, name: existing };
    return;
  }

  // ---------- First-time: the ONE welcome card ----------
  var CSS = [
    "#aoaWelcome{position:fixed;inset:0;z-index:9000;display:flex;align-items:center;justify-content:center;padding:max(12px,env(safe-area-inset-top)) 14px max(12px,env(safe-area-inset-bottom));background:rgba(5,3,14,.86);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);overflow:auto;box-sizing:border-box}",
    "#aoaWelcome .awwCard{width:min(400px,100%);box-sizing:border-box;margin:auto;padding:22px 20px 18px;border-radius:24px;background:linear-gradient(165deg,#22164d 0%,#120c2c 55%,#0b1a33 100%);border:3px solid #ffd23f;box-shadow:0 0 0 2px rgba(255,79,154,.35),0 0 34px rgba(255,79,154,.45),0 18px 50px rgba(0,0,0,.7);color:#fff;text-align:center;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}",
    "#aoaWelcome .awwKicker{font-size:12px;font-weight:900;letter-spacing:.16em;color:#7cf06b}",
    "#aoaWelcome h2{margin:4px 0 2px;font-size:28px;line-height:1.1;font-weight:900;color:#ffd23f;text-shadow:0 0 14px rgba(255,210,63,.45)}",
    "#aoaWelcome .awwSub{margin:0 0 14px;font-size:15px;opacity:.9}",
    "#aoaWelcome label{display:block;text-align:left;font-weight:900;font-size:16px;margin:0 0 6px;color:#fff1cc}",
    "#aoaWelcome input{width:100%;box-sizing:border-box;font-size:22px;font-weight:800;padding:12px 14px;border-radius:14px;border:3px solid #18c3b8;min-height:54px;background:#fff;color:#111}",
    "#aoaWelcome .awwErr{min-height:1.3em;margin:6px 0 2px;font-size:14px;font-weight:800;color:#ffb3c7;text-align:left;line-height:1.3}",
    "#aoaWelcome .awwNote{margin:6px 0 12px;font-size:13.5px;line-height:1.35;color:#d8feff;opacity:.92}",
    "#aoaWelcome a.awwContact{text-decoration:none;box-sizing:border-box}#aoaWelcome .awwContact{position:relative;z-index:2;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:48px;margin:0 0 4px;border-radius:14px;border:2px solid rgba(255,255,255,.45);background:rgba(255,255,255,.06);color:#fff;font-size:16px;font-weight:800;cursor:pointer}",
    "#aoaWelcome .awwContact.saved{border-color:#7cf06b;color:#b9ffb0}",
    "#aoaWelcome .awwPair{display:flex;gap:8px;margin:0 0 4px}",
    "#aoaWelcome .awwPair .awwContact{flex:1 1 0;width:auto;min-width:0;margin:0;padding:8px 6px;font-size:14.5px;line-height:1.15}",
    "#aoaWelcome .awwSend{border-color:rgba(124,240,107,.6)}",
    "#aoaWelcome .awwOpt{font-size:12px;opacity:.7;margin:0 0 14px}",
    "#aoaWelcome .awwPlay{display:block;width:100%;min-height:64px;border-radius:18px;border:3px solid #fff3b0;background:linear-gradient(180deg,#ffe066,#ffb300);color:#3a2208;font-size:28px;font-weight:900;letter-spacing:.06em;cursor:pointer;box-shadow:0 6px 0 #9a6400,0 10px 24px rgba(0,0,0,.5)}",
    "#aoaWelcome .awwPlay:active{transform:translateY(3px);box-shadow:0 3px 0 #9a6400}",
    "#aoaWelcome .awwFoot{margin:12px 0 0;font-size:11.5px;opacity:.65;letter-spacing:.04em}",
    "@media (max-height:620px){#aoaWelcome .awwCard{padding:14px 16px 12px}#aoaWelcome h2{font-size:24px}#aoaWelcome .awwPlay{min-height:54px;font-size:24px}}"
  ].join("\n");

  // ---------- Send to a friend (share sheet on phones, copy link on desktop) ----------
  function friendUrl() {
    var hub = !!document.querySelector(".hub-shell");
    return hub ? location.origin + "/" : "https://arcades-on-acid-hub.onrender.com/";
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "-1000px"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
      var ok = document.execCommand("copy"); document.body.removeChild(ta); return ok;
    } catch (e) { return false; }
  }
  function copyFriend(btn, url) {
    var done = function (ok) {
      var old = btn.getAttribute("data-label") || btn.innerHTML;
      btn.setAttribute("data-label", old);
      btn.textContent = ok ? "Link copied!" : "Copy: " + url.replace(/^https?:\/\//, "");
      clearTimeout(btn.__t); btn.__t = setTimeout(function () { btn.innerHTML = old; }, 2000);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(legacyCopy(url)); });
    } else done(legacyCopy(url));
  }
  function sendToFriend(btn) {
    var url = friendUrl();
    if (typeof navigator.share === "function") {
      try {
        var p = navigator.share({ title: "Arcades on Acid", text: "Come play Arcades on Acid!", url: url });
        if (p && p.catch) p.catch(function (err) { if (!(err && err.name === "AbortError")) copyFriend(btn, url); });
        return;
      } catch (e) { /* fall through to copy */ }
    }
    copyFriend(btn, url);
  }

  function show() {
    if (document.getElementById("aoaWelcome")) return;
    var st = document.createElement("style"); st.id = "aoaWelcomeCSS"; st.textContent = CSS; document.head.appendChild(st);
    var wrap = document.createElement("div");
    wrap.id = "aoaWelcome"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-labelledby", "awwTitle");
    wrap.dataset.testid = "welcome-card";
    wrap.innerHTML = '<div class="awwCard">' +
      '<div class="awwKicker">ARCADES ON ACID \u00B7 FREE PLAY</div>' +
      '<h2 id="awwTitle">Welcome! \uD83C\uDF89</h2>' +
      '<p class="awwSub">One quick step and you\u2019re in.</p>' +
      '<label for="awwName">Your Name</label>' +
      '<input id="awwName" type="text" maxlength="16" autocomplete="nickname" placeholder="e.g. Sam" data-testid="welcome-name">' +
      '<div class="awwErr" id="awwErr" role="alert"></div>' +
      '<div class="awwPair">' +
      '<a class="awwContact" id="awwContact" href="/arcades-on-acid.vcf" data-testid="welcome-contact">\uD83D\uDCC7 Save to Contacts</a>' +
      '<button type="button" class="awwContact awwSend" id="awwSend" data-testid="welcome-send">\uD83D\uDCE8 Send to a friend</button>' +
      '</div>' +
      '<p class="awwOpt">Optional \u2014 keeps the arcade one tap away</p>' +
      '<button type="button" class="awwPlay" id="awwPlay" data-testid="welcome-play">PLAY \u25B6</button>' +
      '<p class="awwFoot">JS47 \u00B7 fun chips only \u00B7 no real money</p>' +
      '</div>';
    document.body.appendChild(wrap);
    document.documentElement.style.overflow = "hidden";
    var inp = wrap.querySelector("#awwName");
    var err = wrap.querySelector("#awwErr");
    if (existing && reserved(existing)) { inp.value = existing; err.textContent = RESERVED_MSG; }

    function finish() {
      var nm = cleanName(inp.value);
      if (!nm) { err.textContent = "Pop your name in first \uD83D\uDE42"; inp.focus(); return; }
      if (reserved(nm) && !isOwner()) { err.textContent = RESERVED_MSG; inp.focus(); inp.select(); return; }
      saveNameAndWallet(nm);
      wrap.remove();
      document.documentElement.style.overflow = "";
      window.__aoaWelcome = { shown: false, name: nm, completed: true };
      try { window.dispatchEvent(new CustomEvent("aoa-welcome-done", { detail: { name: nm } })); } catch (e) {}
    }
    wrap.querySelector("#awwPlay").addEventListener("click", finish);
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); finish(); } });
    inp.addEventListener("input", function () { err.textContent = ""; });

    var contact = wrap.querySelector("#awwContact");
    // Direct inline vCard navigation: iOS Safari opens the native Create New Contact card (no Share Sheet) (JS47).
    // Native link navigation only (no preventDefault), so iOS opens the inline vCard contact card.

    // Send to a friend: opens the phone's share sheet (WhatsApp / Messages / Mail); desktop copies the link (JS47).
    var sendBtn = wrap.querySelector("#awwSend");
    if (sendBtn) sendBtn.addEventListener("click", function (e) { e.preventDefault(); sendToFriend(sendBtn); });
    window.__aoaWelcome = { shown: true };
  }

  if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);

  // ---------- Strip the old duplicate name / wallet hoops (the welcome card is the only first-time step) ----------
  (function stripFluff() {
    var css = [];
    var isBingoTicket = !!document.getElementById("joinScreen");
    var isQuiz = !!document.getElementById("walletNote");
    if (isHub) css.push("#hubMenuHint{display:none!important}");
    if (isBingoTicket) {
      css.push("body.aoa-named:not(.aoa-switch-open) #joinScreen .names, body.aoa-named:not(.aoa-switch-open) #joinScreen #nameIn, body.aoa-named:not(.aoa-switch-open) #aoaWalletCard{display:none!important}");
    }
    if (isQuiz) {
      css.push("body.aoa-named:not(.aoa-switching) #join > h1.ptitle, body.aoa-named:not(.aoa-switching) #join label[for=nameIn], body.aoa-named:not(.aoa-switching) #nameIn, body.aoa-named:not(.aoa-switching) #walletNote{display:none!important}");
    }
    if (!css.length) return;
    var st = document.createElement("style"); st.id = "aoaWelcomeTidyCSS"; st.textContent = css.join("\n");
    (document.head || document.documentElement).appendChild(st);
    var run = function () {
      var hint = document.getElementById("hubMenuHint"); if (hint && isHub) hint.remove();
      if (!document.body.classList.contains("aoa-named") || document.body.classList.contains("aoa-switch-open")) return;
      document.querySelectorAll("#joinScreen h2").forEach(function (h) { if (/who are you/i.test(h.textContent)) h.style.display = "none"; });
      document.querySelectorAll("#joinScreen h2").forEach(function (h) { if (/^\s*2\.\s*How many tickets/i.test(h.textContent)) h.textContent = "How many tickets?"; });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
    window.addEventListener("aoa-welcome-done", function () { setTimeout(run, 0); });
    document.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("#aoaSwitchPlayer, #wcSwitch, #switchBtn") : null;
      if (!t) return;
      if (t.id === "switchBtn") document.body.classList.add("aoa-switching");
      else document.body.classList.add("aoa-switch-open");
    }, true);
  })();

  // After the welcome card's PLAY: fill the game's own name box and carry on without another prompt.
  window.addEventListener("aoa-welcome-done", function (e) {
    var nm = e.detail && e.detail.name;
    var nameIn = document.getElementById("nameIn");
    if (nameIn && nm) { nameIn.value = nm; nameIn.dispatchEvent(new Event("input", { bubbles: true })); }
    var wc = document.getElementById("wcName");
    if (wc && nm) { wc.value = nm; wc.dispatchEvent(new Event("input", { bubbles: true })); }
    var joinScreen = document.getElementById("joinScreen");
    var joinBtn = document.getElementById("joinBtn");
    if (joinScreen && joinBtn && document.body.classList.contains("qrSignin") && !joinScreen.hidden) {
      setTimeout(function () { joinBtn.click(); }, 0);
    }
    if (document.getElementById("walletNote") && joinBtn && /[?&]room=[A-Za-z]{4}/.test(location.search) && !/[?&]solo=1/.test(location.search)) {
      setTimeout(function () { joinBtn.click(); }, 0);
    }
  });
})();
