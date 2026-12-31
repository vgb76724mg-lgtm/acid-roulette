// Arcades on Acid — "Txt 3 friends" simple pop-up (Gavin, 26 Dec 2026: "Txt three friends to receive 10,000 tokens";
// 27 Dec 2026 1:58 PM: "We just add simple pop ups for txt a friend n the likes !!" / "3 friends"). JS47.
// One reusable, easy-to-close pop-up opened from the existing Txt a friend / Send to a friend / Invite buttons.
//  - Never opens by itself, so it never interrupts play.
//  - "Txt a friend" opens the player's OWN Messages app (sms:) with the invite link filled in; if that isn't possible,
//    the Share Sheet; on desktop it copies the link. Nothing is ever sent automatically.
//  - A website can't see whether a text was sent, so progress only moves when the player comes back and taps
//    "Yes, I sent it". A cancelled Share Sheet never counts.
//  - At 3/3 the reward (default 10,000 free fun-play tokens) is added to this phone's existing token balance, once
//    per player by default. Reward amount, friends needed and rewards per player are adjustable behind Owner PIN 4444.
(function () {
  "use strict";
  if (window.__aoaFriendPop) return;

  // ===== AOA FRIEND POP-UP CONFIG (adjust here only, JS47) =====
  var CFG_KEY = "aoa_friend_perk_cfg_v1";
  var STATE_KEY = "aoa_friend_perk_v1";
  var DEFAULTS = { reward: 10000, need: 3, maxRewards: 1 };
  var HUB = "https://arcades-on-acid-hub.onrender.com/";
  var GAMES = [
    { key: "bingo", test: /bingo/i },
    { key: "blackjack", test: /blackjack/i },
    { key: "quiz", test: /quiz/i },
    { key: "pontoon", test: /pontoon/i },
    { key: "poker", test: /perpoker|poker/i },
    { key: "roulette", test: /roulette/i }
  ];
  var TRIGGER_SEL = "#hubSendFriendBtn, #awwSend, #optsTxtFriend, #inviteFriend, #btnInviteFriend, .invite-friend-btn, [data-testid='btn-invite-friend'], [data-testid='btn-friend-nudge'], [data-testid='menu-txt-friend'], [data-testid='welcome-send'], [data-testid='hub-send-friend']";
  // ===========================================================

  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function cfg() {
    var c = Object.assign({}, DEFAULTS, lsGet(CFG_KEY, {}) || {});
    c.reward = Math.max(0, Math.round(Number(c.reward) || 0));
    c.need = Math.max(1, Math.min(10, Math.round(Number(c.need) || 3)));
    c.maxRewards = Math.max(1, Math.min(50, Math.round(Number(c.maxRewards) || 1)));
    return c;
  }
  function state() {
    var s = Object.assign({ count: 0, rewards: 0, pending: false }, lsGet(STATE_KEY, {}) || {});
    s.count = Math.max(0, Math.round(Number(s.count) || 0));
    s.rewards = Math.max(0, Math.round(Number(s.rewards) || 0));
    return s;
  }
  function saveState(s) { lsSet(STATE_KEY, s); }

  function gameKey() {
    var hay = location.hostname + " " + (document.title || "");
    for (var i = 0; i < GAMES.length; i++) if (GAMES[i].test.test(hay)) return GAMES[i].key;
    return "";
  }
  // In-game player join link (OLL-569, JS47): the game page tells us its CURRENT room every time the pop-up opens,
  // so the QR, the text and the shared link always point at the same live room (never a stale earlier room).
  // Not in a room -> the Arcades on Acid Hub.
  function liveJoin() {
    try {
      if (typeof window.__aoaJoinLink !== "function") return null;
      var r = window.__aoaJoinLink() || {};
      var url = r.url ? safeLink(r.url) : "";
      return { url: url || HUB, inRoom: !!(url && r.inRoom) };
    } catch (e) { return null; }
  }
  function inviteUrl() {
    var lj = liveJoin();
    if (lj) return lj.url;
    if (activeInvite && activeInvite.url) return activeInvite.url;
    var g = gameKey();
    if (!g && document.querySelector(".hub-shell")) return location.origin + "/";
    return HUB + (g ? "?game=" + g : "");
  }
  function inviteText() {
    var lj = liveJoin();
    if (lj) return lj.inRoom ? "Come join my game on Arcades on Acid!" : "Come play Arcades on Acid with me! Free pub games:";
    return activeInvite && activeInvite.text ? activeInvite.text : "Come play Arcades on Acid with me! Free pub games:";
  }
  // Table/room-specific link taken from the button the player tapped (see captureInvite). Only the room / invite / game
  // query bits are kept, so owner PINs or private data in a page address can never end up in a shared link. JS47.
  var LINK_KEY = "aoa_friend_invite_link_v1";
  var activeInvite = (function () { try { return JSON.parse(sessionStorage.getItem(LINK_KEY)) || null; } catch (e) { return null; } })();
  function safeLink(raw) {
    try {
      var m = String(raw || "").match(/https?:\/\/[^\s"'<>]+/i);
      if (!m) return "";
      var u = new URL(m[0]);
      if (u.protocol !== "https:" && u.protocol !== "http:") return "";
      var q = new URLSearchParams(), src = u.searchParams;
      ["room", "invite", "game"].forEach(function (k) { var v = src.get(k); if (v && /^[A-Za-z0-9_-]{1,24}$/.test(v)) q.set(k, v); });
      var qs = q.toString();
      return u.origin + u.pathname + (qs ? "?" + qs : "");
    } catch (e) { return ""; }
  }
  function setActiveInvite(inv) {
    activeInvite = inv && inv.url ? inv : null;
    try { if (activeInvite) sessionStorage.setItem(LINK_KEY, JSON.stringify(activeInvite)); else sessionStorage.removeItem(LINK_KEY); } catch (e) {}
  }
  // Let the button's OWN existing handler run once with sharing muted, and note which link it would have shared.
  // So table/room invites keep their table link, and "Send to a friend" keeps its usual link. Nothing is sent or copied.
  var bypass = false;
  function captureInvite(btn) {
    var got = null;
    var nav = window.navigator, hadShare = Object.prototype.hasOwnProperty.call(nav, "share"), oldShare = nav.share;
    var clip = nav.clipboard, oldWrite = clip && clip.writeText;
    var oldExec = document.execCommand;
    var stubbed = false;
    var abort = function () { var err = new Error("captured"); err.name = "AbortError"; return Promise.reject(err); };
    try { nav.share = function (data) { if (data && !got) got = { url: data.url || "", text: data.text || "" }; return abort(); }; stubbed = nav.share !== oldShare; } catch (e) {}
    if (!stubbed) { try { Object.defineProperty(nav, "share", { configurable: true, value: function (data) { if (data && !got) got = { url: data.url || "", text: data.text || "" }; return abort(); } }); stubbed = true; } catch (e) {} }
    try { if (clip && oldWrite) clip.writeText = function (t) { if (!got) got = { url: String(t || ""), text: "" }; return Promise.resolve(); }; } catch (e) {}
    try {
      document.execCommand = function (cmd) {
        if (String(cmd).toLowerCase() === "copy") {
          try { var a = document.activeElement; if (!got && a && typeof a.value === "string") got = { url: a.value, text: "" }; } catch (e) {}
          return true;
        }
        return oldExec.apply(document, arguments);
      };
    } catch (e) {}
    bypass = true;
    try { btn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window })); } catch (e) {}
    bypass = false;
    try { if (hadShare) nav.share = oldShare; else delete nav.share; } catch (e) {}
    try { if (clip && oldWrite) clip.writeText = oldWrite; } catch (e) {}
    try { document.execCommand = oldExec; } catch (e) {}
    var url = got && stubbed ? safeLink(got.url) : "";
    var text = got && got.text ? String(got.text).replace(/https?:\/\/\S+/gi, "").trim().slice(0, 140) : "";
    setActiveInvite(url ? { url: url, text: text } : null);
  }
  function fmt(n) { return Math.round(n).toLocaleString("en-GB"); }

  // ---- credit the existing token balance on this phone ----
  function creditTokens(amount) {
    var out = { mock: null, hub: null };
    try {
      var KEY = "aoa_wallet_mock_v1", COOKIE = "aoa_wallet_sync";
      var w = lsGet(KEY, null);
      try {
        var m = document.cookie.match(/(?:^|; )aoa_wallet_sync=([^;]*)/);
        var ck = m ? JSON.parse(decodeURIComponent(m[1])) : null;
        if (ck && (!w || (ck.bandit && (ck.bandit.rev || 0) > ((w.bandit && w.bandit.rev) || 0)))) {
          var merged = Object.assign({}, w || {}, ck);
          if (w && w.hist && !ck.hist) merged.hist = w.hist;
          w = merged;
        }
      } catch (e) {}
      w = Object.assign({}, w || {});
      if (typeof w.chips !== "number" || !isFinite(w.chips)) w.chips = 5000;
      w.chips = Math.max(0, Math.round(w.chips + amount));
      w.bandit = w.bandit || {}; w.bandit.rev = (w.bandit.rev || 0) + 1; w.bandit.savedAt = Date.now();
      lsSet(KEY, w);
      try { var c = JSON.parse(JSON.stringify(w)); delete c.hist; document.cookie = COOKIE + "=" + encodeURIComponent(JSON.stringify(c)) + "; path=/; max-age=31536000; SameSite=Lax"; } catch (e) {}
      out.mock = w.chips;
    } catch (e) {}
    try {
      if (window.AcidWallet && typeof window.AcidWallet.addTokens === "function") out.hub = window.AcidWallet.addTokens(amount, "Txt 3 friends");
    } catch (e) {}
    try { window.dispatchEvent(new CustomEvent("aoa-friend-reward", { detail: { amount: amount, balance: out } })); } catch (e) {}
    return out;
  }

  // ---- sending (player sends it themselves) ----
  function isMobile() { return /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
  function smsHref(body) {
    var sep = /iPhone|iPad|iPod/i.test(navigator.userAgent || "") || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "&" : "?";
    return "sms:" + sep + "body=" + encodeURIComponent(body);
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand("copy"); ta.remove(); return ok;
    } catch (e) { return false; }
  }
  function copyLink(done) {
    var url = inviteUrl();
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(function () { done(true); }, function () { done(legacyCopy(url)); });
    else done(legacyCopy(url));
  }

  var leftPage = false;
  function sendInvite() {
    var s = state();
    var body = inviteText() + " " + inviteUrl();
    leftPage = false;
    if (isMobile()) {
      // Player's own Messages app with the invite pre-filled. Ask for confirmation when they come back.
      s.pending = true; s.pendingAt = Date.now(); s.via = "sms"; saveState(s);
      try { window.location.href = smsHref(body); return; } catch (e) {}
    }
    if (typeof navigator.share === "function") {
      s.pending = true; s.pendingAt = Date.now(); s.via = "share"; saveState(s);
      try {
        var p = navigator.share({ title: "Arcades on Acid", text: inviteText(), url: inviteUrl() });
        if (p && p.then) p.then(function () { render(); }, function (err) {
          if (err && err.name === "AbortError") { var s2 = state(); s2.pending = false; saveState(s2); } // cancelled: never counts
          render();
        });
        return;
      } catch (e) {}
    }
    copyLink(function (ok) {
      var s3 = state(); s3.pending = true; s3.pendingAt = Date.now(); s3.via = ok ? "copy" : "manual"; saveState(s3);
      render(ok ? "Link copied. Paste it into a text to your friend." : "Copy this link: " + inviteUrl());
    });
  }

  function shareOrCopy() {
    var url = inviteUrl();
    if (typeof navigator.share === "function") {
      try {
        var p = navigator.share({ title: "Arcades on Acid", text: inviteText(), url: url });
        if (p && p.catch) p.catch(function (err) {
          if (err && err.name === "AbortError") return; // closed the Share Sheet: nothing copied, nothing counted
          copyLink(function (ok) { render(ok ? "Link copied. Paste it to your friend." : "Copy this link: " + url); });
        });
        return;
      } catch (e) {}
    }
    copyLink(function (ok) { render(ok ? "Link copied. Paste it to your friend." : "Copy this link: " + url); });
  }

  // ---- pop-up ----
  var CSS =
    "#aoaFriendPop{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(4,2,14,.62);box-sizing:border-box}" +
    "#aoaFriendPop .afpCard{position:relative;width:min(380px,100%);max-height:calc(100dvh - 32px);overflow:auto;box-sizing:border-box;padding:22px 18px 16px;border-radius:22px;background:linear-gradient(165deg,#1d1246,#0c1a36);border:2.5px solid #ffd54f;box-shadow:0 12px 40px rgba(0,0,0,.7),0 0 26px rgba(255,213,79,.28);color:#fff;font:700 17px/1.35 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center}" +
    "#aoaFriendPop h2{margin:0 30px 8px;font-size:28px;line-height:1.15;color:#ffd54f;text-shadow:0 2px 0 #000}" +
    "#aoaFriendPop p{margin:6px 0;font-size:18px}" +
    "#aoaFriendPop .afpProg{display:flex;justify-content:center;gap:12px;margin:12px 0 4px}" +
    "#aoaFriendPop .afpDot{width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;border:3px solid rgba(255,255,255,.35);background:rgba(255,255,255,.08)}" +
    "#aoaFriendPop .afpDot.on{background:#7cf06b;border-color:#d6ffd0;color:#0b2a10}" +
    "#aoaFriendPop .afpCount{font-size:22px;font-weight:900;color:#fff}" +
    "#aoaFriendPop button{display:flex;align-items:center;justify-content:center;width:100%;min-height:56px;margin-top:10px;border-radius:16px;border:2.5px solid #ffd54f;background:rgba(255,255,255,.1);color:#fff;font:900 21px/1.15 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;cursor:pointer;touch-action:manipulation}" +
    "#aoaFriendPop .afpMain{background:linear-gradient(#ffe27a,#ffb300);color:#1a1200;border-color:#fff1b0}" +
    "#aoaFriendPop .afpYes{background:linear-gradient(#9dff8c,#3fcf3a);color:#062b06;border-color:#d6ffd0}" +
    "#aoaFriendPop .afpClose{position:absolute;top:6px;right:6px;width:46px;min-height:46px;margin:0;border:none;background:transparent;font-size:26px;color:#fff}" +
    "#aoaFriendPop .afpMsg{color:#d6ffd0;font-size:17px}" +
    "#aoaFriendPop .afpSmall{font-size:14px;opacity:.85;font-weight:600}" +
    "#aoaFriendPop .afpAlt{min-height:48px;font-size:18px}" +
    "#aoaFriendPop .afpOwnerLink{width:auto;min-height:34px;margin:12px auto 0;border:none;background:transparent;font-size:13px;opacity:.6;font-weight:700}" +
    "#aoaFriendPop .afpOwner{margin-top:8px;padding:10px;border-radius:14px;border:1.5px dashed #ffd54f88;text-align:left}" +
    "#aoaFriendPop .afpOwner label{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0;font-size:15px}" +
    "#aoaFriendPop .afpOwner input{width:7em;font-size:17px;padding:6px;border-radius:8px}" +
    "#aoaFriendPop .afpOwner button{min-height:42px;font-size:16px}" +
    "#aoaFriendPop .afpClose{width:48px;min-height:48px;border-radius:50%;background:rgba(255,255,255,.14);border:2px solid #fff;font-size:28px;font-weight:900;line-height:1;z-index:2}" +
    "#aoaFriendPop .afpQrBox{margin:8px auto 2px;display:flex;flex-direction:column;align-items:center;gap:4px}" +
    "#aoaFriendPop .afpQr{display:block;width:min(250px,62vw,34dvh);height:min(250px,62vw,34dvh);background:#fff;padding:8px;border-radius:14px;box-sizing:content-box;border:3px solid #ffd54f}" +
    "#aoaFriendPop .afpQrCap{font-size:17px;font-weight:900;color:#fff;margin:2px 0 0}" +
    "#aoaFriendPop .afpOr{font-size:14px;opacity:.8;font-weight:700;margin-top:8px}" +
    "@media (max-height:560px){#aoaFriendPop .afpQr{width:min(190px,40vw,40dvh);height:min(190px,40vw,40dvh)}#aoaFriendPop .afpDot{width:40px;height:40px;font-size:20px}}";

  var msgText = "";
  function close() { var p = document.getElementById("aoaFriendPop"); if (p) p.remove(); msgText = ""; }
  function open() { closeSettingsBehind(); render(); }

  function confirmSent() {
    var c = cfg(), s = state();
    s.pending = false;
    var note = "";
    if (s.rewards >= c.maxRewards) {
      s.count = Math.max(s.count, c.need);
      note = "Thanks! You've already had this reward.";
    } else {
      s.count = Math.min(c.need, s.count + 1);
      if (s.count >= c.need) {
        if (s.rewards < c.maxRewards) {
          creditTokens(c.reward);
          s.rewards += 1;
          note = "🎉 You got " + fmt(c.reward) + " free tokens!";
          if (s.rewards < c.maxRewards) s.count = 0;
        }
      }
    }
    saveState(s);
    render(note);
  }

  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
  function qrHtml() {
    var lj = liveJoin();
    if (!lj) return "";
    var cap = lj.inRoom ? "Scan to join my game" : "Scan to open Arcades on Acid";
    return '<div class="afpQrBox" data-testid="friend-pop-qr-box"><img class="afpQr" data-testid="friend-pop-qr" alt="' + esc(cap) + '" data-url="' + esc(lj.url) + '" src="/qr.svg?text=' + encodeURIComponent(lj.url) + '"><div class="afpQrCap">' + cap + '</div></div><div class="afpOr">or send a text:</div>';
  }
  // Opening from the ⚙️ Settings: close Settings first so the pop-up is never hidden behind it.
  function closeSettingsBehind() {
    try {
      var st = document.getElementById("settings");
      if (st && !st.classList.contains("hidden") && !st.hidden) { var c = document.getElementById("setClose"); if (c) c.click(); else st.classList.add("hidden"); }
      var om = document.getElementById("optsMenu");
      if (om && !om.hidden) om.hidden = true;
      // Other games' Settings panels (item 6): close them so the pop-up is never hidden behind.
      var drawer = document.querySelector('[data-testid="settings-drawer"]');
      if (drawer && drawer.parentElement) { var x = drawer.querySelector(".drawer-head button"); if (x) x.click(); else drawer.parentElement.click(); }
      var rules = document.querySelector('[data-testid="rules-drawer"]');
      if (rules) { var rt = document.querySelector('[data-testid="btn-rules-toggle"]'); if (rt) rt.click(); }
      var fuse = document.getElementById("fuseModal");
      if (fuse) { var fx = fuse.querySelector(".modal-head button, button"); if (fx) fx.click(); }
      [].forEach.call(document.querySelectorAll("[data-close]"), function (b) { var sh = b.closest(".sheet"); if (sh && !sh.classList.contains("hidden")) b.click(); });
    } catch (e) {}
  }

  function render(note) {
    if (note != null) msgText = note;
    var old = document.getElementById("aoaFriendPop");
    var ownerOpen = old && old.querySelector(".afpOwner") && !old.querySelector(".afpOwner").hidden;
    if (old) old.remove();
    if (!document.getElementById("aoaFriendPopCSS")) { var st = document.createElement("style"); st.id = "aoaFriendPopCSS"; st.textContent = CSS; document.head.appendChild(st); }
    var c = cfg(), s = state();
    var done = s.rewards >= c.maxRewards && s.count >= c.need;
    var wrap = document.createElement("div");
    wrap.id = "aoaFriendPop"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-label", "Txt " + c.need + " friends");
    wrap.dataset.testid = "friend-pop";
    var dots = "";
    for (var i = 0; i < c.need; i++) dots += '<span class="afpDot' + (i < s.count ? " on" : "") + '" aria-hidden="true">' + (i < s.count ? "✓" : "✉") + "</span>";
    var html = '<div class="afpCard"><button type="button" class="afpClose" aria-label="Close" data-testid="friend-pop-close">✕</button>' +
      "<h2>Txt " + c.need + " friends</h2>" + qrHtml() +
      "<p>Txt " + c.need + " friends to get <b>" + fmt(c.reward) + "</b> free tokens 🙌</p>" +
      '<div class="afpProg" data-testid="friend-pop-dots">' + dots + "</div>" +
      '<div class="afpCount" data-testid="friend-pop-progress">' + Math.min(s.count, c.need) + "/" + c.need + "</div>";
    if (msgText) html += '<p class="afpMsg" data-testid="friend-pop-msg">' + msgText + "</p>";
    if (s.pending && (done || s.via === "sms" || s.via === "share" || s.via === "copy" || s.via === "manual")) {
      if (done) html += '<p class="afpSmall">Reward claimed 🎉 You can still invite friends.</p>';
      html += '<p data-testid="friend-pop-ask">Did you send it to your friend?</p>' +
        '<button type="button" class="afpYes" data-testid="friend-pop-yes">✔ Yes, I sent it</button>' +
        '<button type="button" data-testid="friend-pop-notyet">Not yet</button>';
    } else {
      if (done) html += '<p class="afpSmall">Reward claimed 🎉 You can still invite friends.</p>';
      html += '<button type="button" class="afpMain" data-testid="friend-pop-send">💬 Txt a friend</button>' +
        '<p class="afpSmall">Opens your own Messages. You choose who and press send.</p>';
    }
    {
      html += '<button type="button" class="afpAlt" data-testid="friend-pop-share">📤 Share or copy link</button>' +
        '<p class="afpSmall">WhatsApp or other apps — or copy the link if Messages won\'t open.</p>';
    }
    html += '<button type="button" class="afpOwnerLink" data-testid="friend-pop-owner">🔒 Owner</button>' +
      '<div class="afpOwner" hidden data-testid="friend-pop-owner-box"></div></div>';
    wrap.innerHTML = html;
    wrap.style.setProperty("position", "fixed", "important");
    document.body.appendChild(wrap);

    wrap.addEventListener("click", function (e) { if (e.target === wrap) close(); });
    wrap.querySelector(".afpClose").onclick = close;
    var send = wrap.querySelector("[data-testid='friend-pop-send']");
    if (send) send.onclick = function () { sendInvite(); };
    var alt = wrap.querySelector("[data-testid='friend-pop-share']");
    if (alt) alt.onclick = shareOrCopy;
    var yes = wrap.querySelector("[data-testid='friend-pop-yes']");
    if (yes) yes.onclick = confirmSent;
    var not = wrap.querySelector("[data-testid='friend-pop-notyet']");
    if (not) not.onclick = function () { var s2 = state(); s2.pending = false; saveState(s2); render(""); };
    wrap.querySelector(".afpOwnerLink").onclick = function () { ownerBox(wrap.querySelector(".afpOwner")); };
    if (ownerOpen) ownerBox(wrap.querySelector(".afpOwner"), true);
  }

  var ownerUnlocked = false;
  function ownerBox(box, unlockedView) {
    box.hidden = false;
    if (!ownerUnlocked && !unlockedView) {
      box.innerHTML = '<label>Owner PIN <input type="password" inputmode="numeric" maxlength="12" data-pin></label><button type="button" data-unlock>Unlock</button><div data-err class="afpSmall"></div>';
      var go = function () {
        if (String(box.querySelector("[data-pin]").value || "").trim() !== "4444") { box.querySelector("[data-err]").textContent = "Wrong PIN"; return; }
        ownerUnlocked = true; ownerBox(box, true);
      };
      box.querySelector("[data-unlock]").onclick = go;
      box.querySelector("[data-pin]").onkeydown = function (e) { if (e.key === "Enter") { e.preventDefault(); go(); } };
      return;
    }
    var c = cfg();
    box.innerHTML = '<label>Reward (tokens) <input type="number" min="0" step="500" data-reward value="' + c.reward + '"></label>' +
      '<label>Friends needed <input type="number" min="1" max="10" data-need value="' + c.need + '"></label>' +
      '<label>Rewards per player <input type="number" min="1" max="50" data-max value="' + c.maxRewards + '"></label>' +
      '<button type="button" data-save>Save</button><button type="button" data-reset>Reset this player\'s progress</button><div data-err class="afpSmall"></div>';
    box.querySelector("[data-save]").onclick = function () {
      lsSet(CFG_KEY, { reward: Number(box.querySelector("[data-reward]").value), need: Number(box.querySelector("[data-need]").value), maxRewards: Number(box.querySelector("[data-max]").value) });
      box.querySelector("[data-err]").textContent = "Saved.";
    };
    box.querySelector("[data-reset]").onclick = function () { saveState({ count: 0, rewards: 0, pending: false }); render("Progress reset."); };
  }

  // Coming back from Messages: show the confirmation question (only if the player had the pop-up open).
  function onReturn() {
    if (document.visibilityState && document.visibilityState !== "visible") return;
    var s = state();
    if (s.pending && s.via === "sms" && leftPage && document.getElementById("aoaFriendPop")) render();
    if (s.pending && s.via === "sms") leftPage = false;
  }
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") leftPage = true; else onReturn();
  });
  window.addEventListener("pageshow", onReturn);
  window.addEventListener("focus", onReturn);

  function trigger(e) {
    var t = e.target && e.target.closest ? e.target.closest(TRIGGER_SEL) : null;
    if (!t) return null;
    if (t.closest("#aoaFriendPop")) return null;
    return t;
  }
  document.addEventListener("click", function (e) {
    var t = trigger(e);
    if (!t || bypass) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    captureInvite(t);
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    open();
  }, true);

  window.__aoaFriendPop = { open: open, close: close, state: state, cfg: cfg, inviteUrl: inviteUrl, creditTokens: creditTokens, safeLink: safeLink };
})();
