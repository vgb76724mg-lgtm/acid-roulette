// AOA WALLET CODE layer (OLL-571, 31 Dec 2026, JS47). Isolated add-on beside aoaSharedWallet.js.
// Gives each player a short wallet code (e.g. SAM-4821) plus a secret recovery key kept on this phone, so the same wallet
// is found in the Hub and every game, on this phone or another one, and survives Hub restarts once a database is connected.
//  - Silent: when a name is saved (welcome card, gate, profile) the wallet is claimed/linked with no extra screens.
//  - The recovery key rides along only in links between the Hub and the games (#aoaw= tag, stripped on arrival), never in
//    links shared with friends (those are rebuilt from room/invite/game only).
//  - "Played before? Enter your code" (gate + wallet panel) restores a wallet with the code AND the recovery key.
// Free play-money chips only · no cash value.
(function () {
  "use strict";
  if (window.__aoaWalletCode) return;
  var KEY = "aoa_wallet_key_v1";       // recovery key on this phone
  var CODE = "aoa_wallet_code_v1";     // wallet code on this phone
  var PID_KEY = "aoa_shared_wallet_pid_v1";
  var LEDGER = "aoa_shared_wallet_v1";
  var PROFILE_KEY = "aoa_wallet_profile_v1";
  var HUB_LIVE = "https://arcades-on-acid-hub.onrender.com";
  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var HUB = isLocal ? (lsGet("aoa_hub_local_override_v1", null) || "http://localhost:6482") : HUB_LIVE;
  var isHub = !!document.querySelector(".hub-shell") || /arcades-on-acid-hub/.test(location.hostname);
  var isTv = /^\/tv(\/|$)/.test(location.pathname) || new URLSearchParams(location.search).get("tv") === "1";

  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function pid() { var p = lsGet(PID_KEY, null); return typeof p === "string" ? p : ""; }
  function myKey() { var k = lsGet(KEY, ""); return typeof k === "string" ? k : ""; }
  function myCode() { var c = lsGet(CODE, ""); return typeof c === "string" ? c : ""; }
  function name() {
    var p = lsGet(PROFILE_KEY, {}) || {}, w = lsGet("aoa_wallet_mock_v1", {}) || {};
    var n = p.playerName || w.playerName || "";
    if (!n) { try { n = localStorage.getItem("npq.name") || ""; } catch (e) {} }
    return String(n || "").trim().slice(0, 16);
  }
  function b64d(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return decodeURIComponent(escape(atob(s))); }

  // ---------- carry: read the key from the #aoaw= tag before the shared wallet strips it ----------
  (function readCarry() {
    try {
      var m = (location.hash || "").match(/[#&]aoaw=([^&]+)/);
      var c = null;
      if (m) c = JSON.parse(b64d(m[1]));
      else { var wn = window.name || ""; if (wn.indexOf("AOASW1:") === 0) c = JSON.parse(wn.slice(7)); } // same-tab moves carry it in window.name
      if (!c) return;
      if (c && typeof c.k === "string" && /^[A-Za-z0-9-]{6,64}$/.test(c.k) && typeof c.p === "string") {
        var here = pid();
        var led = lsGet(LEDGER, null);
        var linked = !!(led && led.linked);
        if (!here || here === c.p || !linked) { lsSet(KEY, c.k); if (c.c) lsSet(CODE, c.c); }
      }
    } catch (e) {}
  })();

  // ---------- display-only avatar and owner wallet handoff between the Hub and games (JS47) ----------
  var FACE_KEY = "aoa_wallet_face_carry_v1";
  (function readFaceCarry() {
    try {
      var m = (location.hash || "").match(/[#&]aoaf=([^&]+)/);
      if (!m) return;
      var c = null;
      try { c = JSON.parse(b64d(m[1])); } catch (e) {}
      history.replaceState(history.state, "", location.pathname + location.search + location.hash.replace(/[#&]aoaf=[^&]*/, "").replace(/^&/, "#"));
      if (!c || typeof c !== "object" || isHub) return;
      lsSet(FACE_KEY, c);
      if (c.owner === true && typeof c.balance === "number") {
        var aw = lsGet("aoa_acid_wallet_v1", null);
        if (!aw || typeof aw !== "object") aw = { v: 1 };
        aw.ownerRecognised = true; aw.guestPreview = false; aw.ownerBalance = Math.max(0, c.balance);
        lsSet("aoa_acid_wallet_v1", aw);
      } else if (c.hub || c.clearOwner) {
        var prev = lsGet("aoa_acid_wallet_v1", null);
        if (prev && typeof prev === "object" && prev.ownerRecognised) {
          prev.ownerRecognised = false; prev.guestPreview = false;
          lsSet("aoa_acid_wallet_v1", prev);
        }
      }
    } catch (e) {}
  })();

  // ---------- add the key to relay calls and to carried links ----------
  var nativeFetch = window.fetch;
  if (nativeFetch) {
    window.fetch = function (input, init) {
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (/\/api\/aoa-wallet\//.test(url) && myKey()) {
          init = Object.assign({}, init || {});
          var h = new Headers(init.headers || (typeof input !== "string" && input && input.headers) || {});
          h.set("X-AOA-Key", myKey());
          init.headers = h;
        }
      } catch (e) {}
      return nativeFetch.call(this, input, init);
    };
  }
  function addKeyToLinks() {
    var k = myKey(); if (!k) return;
    var as = document.querySelectorAll("a[href*='aoaw=']");
    for (var i = 0; i < as.length; i++) {
      var a = as[i];
      try {
        var href = a.getAttribute("href") || "";
        var m = href.match(/#(?:.*&)?aoaw=([^&]+)/);
        if (!m) continue;
        var c = JSON.parse(b64d(m[1]));
        if (c.k === k && c.c === myCode()) continue;
        if (c.p && pid() && c.p !== pid()) continue;
        c.k = k; if (myCode()) c.c = myCode();
        var enc = btoa(unescape(encodeURIComponent(JSON.stringify(c)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        a.setAttribute("href", href.replace(m[1], enc));
      } catch (e) {}
    }
  }
  document.addEventListener("pointerdown", addKeyToLinks, true);
  document.addEventListener("click", addKeyToLinks, true);
  document.addEventListener("touchstart", addKeyToLinks, true);

  // ---------- claim ----------
  var claiming = false, lastClaim = "";
  function claim(force) {
    var p = pid(), n = name();
    if (!p || !n || claiming || !nativeFetch) return Promise.resolve(null);
    var sig = p + "|" + n + "|" + myKey();
    if (!force && sig === lastClaim) return Promise.resolve(null);
    claiming = true;
    var led = lsGet(LEDGER, null);
    var body = { pid: p, name: n, key: myKey() || undefined };
    if (led && led.pid === p) body.ledger = { p: p, e: led.e, li: led.li, fr: led.fr, fx: led.fx || 0 };
    return nativeFetch.call(window, HUB + "/api/aoa-wallet-code/claim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (j) {
        claiming = false;
        if (!j || !j.ok) return j;
        if (j.key) { var curK = myKey(); if (!curK || curK.toLowerCase().replace(/[^a-z0-9]/g, "") !== String(j.key).toLowerCase().replace(/[^a-z0-9]/g, "")) lsSet(KEY, j.key); } // keep the pretty BLUE-FROG-27 form
        if (j.code) lsSet(CODE, j.code);
        lastClaim = p + "|" + n + "|" + myKey();
        paintAll();
        try { window.dispatchEvent(new CustomEvent("aoa-wallet-code", { detail: { code: myCode() } })); } catch (e) {}
        return j;
      })
      .catch(function () { claiming = false; return null; });
  }

  // ---------- restore ----------
  function restore(code, key) {
    code = String(code || "").trim(); key = String(key || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    return nativeFetch.call(window, HUB + "/api/aoa-wallet-code/restore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: code, key: key }) })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { status: r.status, j: j }; }); })
      .then(function (x) {
        var j = x.j;
        if (!j || !j.ok || !j.pid) return { ok: false, later: x.status === 429 };
        // Switch this site to the restored wallet. Old local ledger belongs to another wallet, so start clean and pull.
        lsSet(PID_KEY, j.pid); lsSet(KEY, key); if (j.code) lsSet(CODE, j.code);
        try { localStorage.removeItem(LEDGER); } catch (e) {}
        var nm = j.name || (j.ledger && j.ledger.n) || "";
        if (nm) {
          var p = Object.assign({}, lsGet(PROFILE_KEY, {}) || {}, { v: 1, playerName: String(nm).slice(0, 16), setupSeen: true, updatedAt: Date.now() });
          lsSet(PROFILE_KEY, p);
          try { localStorage.setItem("aoa_welcome_done_v1", "1"); } catch (e) {}
        }
        try { sessionStorage.setItem("aoa_wallet_restored_v1", "1"); } catch (e) {}
        return { ok: true, code: j.code, name: nm };
      })
      .catch(function () { return { ok: false, offline: true }; });
  }

  // ---------- UI ----------
  var CSS = "#aoaCodeBox{margin:8px 0 4px;padding:8px 10px;border-radius:12px;border:1px dashed rgba(255,210,63,.55);font-size:13px;text-align:center;color:#fff}" +
    "#aoaCodeBox b{color:#ffd23f;letter-spacing:.06em;font-size:15px}" +
    ".aoaCodeLink{display:block;margin:10px auto 0;background:none;border:0;color:#d8feff;opacity:.85;font-size:14px;font-weight:700;text-decoration:underline;cursor:pointer;min-height:36px}" +
    "#aoaRestore{position:fixed;inset:0;z-index:99995 !important;background:rgba(5,3,14,.8);display:flex;align-items:center;justify-content:center;padding:16px}" +
    "#aoaRestore .rc{width:min(360px,100%);box-sizing:border-box;padding:18px;border-radius:20px;background:linear-gradient(165deg,#22164d,#120c2c);border:3px solid #ffd23f;color:#fff;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center}" +
    "#aoaRestore h3{margin:0 0 10px;color:#ffd23f;font-size:22px}" +
    "#aoaRestore label{display:block;text-align:left;font-weight:800;margin:8px 0 4px}" +
    "#aoaRestore input{width:100%;box-sizing:border-box;font-size:20px;font-weight:800;padding:10px 12px;border-radius:12px;border:3px solid #18c3b8;min-height:50px}" +
    "#aoaRestore .rmsg{min-height:1.3em;font-size:14px;font-weight:800;color:#ffb3c7;margin:6px 0}" +
    "#aoaRestore .rgo{width:100%;min-height:54px;border-radius:14px;border:3px solid #fff3b0;background:linear-gradient(180deg,#ffe066,#ffb300);color:#3a2208;font-size:20px;font-weight:900;cursor:pointer}" +
    "#aoaRestore .rx{margin-top:8px;background:none;border:0;color:#fff;opacity:.8;font-size:15px;text-decoration:underline;min-height:40px;cursor:pointer}";
  function css() { if (!document.getElementById("aoaCodeCSS")) { var s = document.createElement("style"); s.id = "aoaCodeCSS"; s.textContent = CSS; document.head.appendChild(s); } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function openRestore() {
    css();
    if (document.getElementById("aoaRestore")) return;
    var w = document.createElement("div"); w.id = "aoaRestore"; w.dataset.testid = "wallet-restore";
    w.innerHTML = '<div class="rc" role="dialog" aria-label="Played before?"><h3>Played before?</h3>' +
      '<label for="aoaRCode">Your code</label><input id="aoaRCode" data-testid="restore-code" autocomplete="off" autocapitalize="characters" placeholder="e.g. SAM-4821">' +
      '<label for="aoaRKey">Your secret key</label><input id="aoaRKey" data-testid="restore-key" autocomplete="off" placeholder="e.g. BLUE-FROG-27" autocapitalize="characters">' +
      '<div class="rmsg" id="aoaRMsg" role="alert"></div>' +
      '<button type="button" class="rgo" data-testid="restore-go">Find my chips</button>' +
      '<button type="button" class="rx" data-testid="restore-cancel">Cancel</button></div>';
    document.body.appendChild(w);
    var wel = document.getElementById("aoaWelcome"); if (wel) wel.style.visibility = "hidden";
    var msg = w.querySelector("#aoaRMsg");
    w.querySelector(".rx").onclick = function () { w.remove(); if (wel) wel.style.visibility = ""; };
    w.querySelector(".rgo").onclick = function () {
      var c = w.querySelector("#aoaRCode").value, k = w.querySelector("#aoaRKey").value;
      if (!c.trim() || !k.trim()) { msg.textContent = "Pop in your code and secret key 🙂"; return; }
      msg.textContent = "Looking…";
      restore(c, k).then(function (r) {
        if (r.ok) { msg.style.color = "#b9ffb0"; msg.textContent = "Found you! Loading your chips…"; setTimeout(function () { location.reload(); }, 600); }
        else msg.textContent = r.later ? "Too many tries. Try again in a bit." : r.offline ? "Can't reach the arcade just now." : "That code and key don't match. Check them and try again.";
      });
    };
  }

  function prettyKey(k) { k = String(k || ""); return /^[a-z]+-[a-z]+-[0-9]{2}$/i.test(k) ? k.toUpperCase() : k; }
  // Opens the phone's own Messages app with the code and key filled in. Nothing is sent automatically.
  function smsSelf() {
    var body = "Arcades on Acid - my code: " + myCode() + (myKey() ? "  secret key: " + prettyKey(myKey()) : "");
    var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
    return "sms:" + (ios ? "&" : "?") + "body=" + encodeURIComponent(body);
  }
  function codeHtml() {
    var c = myCode(), k = myKey();
    if (!c) return "";
    return '<div id="aoaCodeBox" data-testid="wallet-code-box">' + signinHtml("profile") +
      '<div data-backup hidden></div></div>';
  }
  function backupHtml() {
    var c = myCode(), k = myKey();
    return '<div style="font-size:13px">Your code <b data-testid="wallet-code">' + esc(c) + '</b>' +
      (k ? '<br>Secret key <b data-testid="wallet-secret">' + esc(prettyKey(k)) + '</b>' : '') +
      '<div class="aoaKeepSafe" style="margin-top:4px"><span style="opacity:.85">📸 Screenshot this</span></div></div>';
  }
  function putBox(host, before) {
    if (!host) return;
    var old = host.querySelector("#aoaCodeBox");
    var html = codeHtml();
    if (!html) return;
    if (old) { if (old.__h !== html) { var t = document.createElement("div"); t.innerHTML = html; var n = t.firstChild; n.__h = html; old.replaceWith(n); addRememberButtons(n); } else addRememberButtons(old); return; }
    var t2 = document.createElement("div"); t2.innerHTML = html; var n2 = t2.firstChild; n2.__h = html;
    if (before && before.parentNode === host) host.insertBefore(n2, before); else host.appendChild(n2);
    addRememberButtons(n2);
  }
  function fillBackup() {
    var slots = document.querySelectorAll(".aoaSignin [data-other-ways]");
    for (var i = 0; i < slots.length; i++) if (!slots[i].firstChild && myCode()) { var t = document.createElement("div"); t.innerHTML = backupHtml(); slots[i].appendChild(t.firstChild); }
  }
  function paintAll() {
    if (isTv) return;
    css();
    // Hub wallet drawer
    var drawer = document.querySelector(".aw-card");
    if (drawer) putBox(drawer);
    // game wallet panel
    var gp = document.querySelector("#aoaGameWalletPanel .aoaGWBody");
    if (gp) putBox(gp, gp.querySelector(".aoaGWClose"));
    // other wallet / profile panels in games
    var panels = document.querySelectorAll(".wcCard, .hwCard, #walletPanel, .wallet-panel, [data-wallet-panel]");
    for (var i = 0; i < panels.length; i++) if (panels[i].getClientRects().length) putBox(panels[i]);
    gateLink();
  }
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-restore]") : null;
    if (b) { e.preventDefault(); e.stopPropagation(); openRestore(); }
  }, true);

  // Gate: small plain link on the welcome card only.
  function gateLink() {
    var card = document.querySelector("#aoaWelcome .awwCard");
    if (!card || card.querySelector(".aoaSignin")) return;
    var t = document.createElement("div"); t.innerHTML = signinHtml("gate");
    var play = card.querySelector("#awwPlay");
    if (play) play.after(t.firstChild); else card.appendChild(t.firstChild);
    checkSms().then(function (on) {
      var btn = card.querySelector("[data-signin-go]");
      if (btn && !on) btn.textContent = "Text me a code";
    });
  }


  // Other gates: when a name is typed and saved in a game's own name box, claim quietly.
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t && t.matches && t.matches("input.name-in, #joinName, #nameIn, #wcName, #profileNameInput")) setTimeout(function () { claim(true); }, 300);
  }, true);


  // ---------- owner (behind PIN 4444): permanent store status + look up / restore a wallet by code ----------
  function ownerOn() {
    try { if (window.AcidWallet && window.AcidWallet.isOwner && window.AcidWallet.isOwner()) return true; } catch (e) {}
    var p = lsGet(PROFILE_KEY, {}) || {};
    return p.owner === true || lsGet("aoa_owner_phone_v1", false) === true;
  }
  function ownerPin() { try { return sessionStorage.getItem("aoa_owner_pin_wc") || ""; } catch (e) { return ""; } }
  function ownerPost(path, body, pin) {
    return nativeFetch.call(window, HUB + path, { method: "POST", headers: { "Content-Type": "application/json", "X-AOA-Owner": pin }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); });
  }
  function ownerPanel() {
    if (!isHub || isTv || !ownerOn() || document.getElementById("aoaWalletOwner")) return;
    var drawer = document.querySelector(".aw-card"); if (!drawer) return;
    var box = document.createElement("div"); box.id = "aoaWalletOwner"; box.dataset.testid = "wallet-owner-panel";
    box.style.cssText = "margin-top:8px;padding:8px;border:1px dashed #ffd23f;border-radius:8px;font-size:12px;text-align:left;color:#fff";
    box.innerHTML = '<b>🔒 Owner · permanent wallets</b><div data-testid="wallet-store-status">Checking store…</div>' +
      '<div style="display:flex;gap:6px;margin-top:6px"><input id="aoaOwnerPin" type="password" inputmode="numeric" placeholder="PIN" style="width:64px"><input id="aoaOwnerCode" placeholder="Code e.g. SAM-4821" style="flex:1;min-width:0"></div>' +
      '<div style="display:flex;gap:6px;margin-top:6px"><button type="button" id="aoaOwnerLook">Look up</button><button type="button" id="aoaOwnerRestore">New secret key</button><button type="button" id="aoaOwnerLinkOff">Switch off link</button></div>' +
      '<div id="aoaOwnerOut" data-testid="wallet-owner-out" style="margin-top:6px;word-break:break-all"></div>';
    drawer.appendChild(box);
    var out = box.querySelector("#aoaOwnerOut");
    function pin() { var v = box.querySelector("#aoaOwnerPin").value.trim() || ownerPin(); try { sessionStorage.setItem("aoa_owner_pin_wc", v); } catch (e) {} return v; }
    function status() {
      var pn = ownerPin(); if (!pn) { box.querySelector("[data-testid=wallet-store-status]").textContent = "Enter the owner PIN to see the store."; return; }
      ownerPost("/api/aoa-wallet-owner/status", {}, pn).then(function (j) {
        var el = box.querySelector("[data-testid=wallet-store-status]");
        if (!j || !j.ok) { el.textContent = "PIN not accepted."; return; }
        el.textContent = j.permanent ? "✅ Permanent database connected · " + j.wallets + " wallets" : "⚠️ No permanent database yet · saved on the server " + (j.backend === "memory+file" ? "in memory + backup file" : j.backend) + " · " + j.wallets + " wallets" + (j.dbWanted && j.dbError ? " · database error" : "");
      });
    }
    box.querySelector("#aoaOwnerPin").onchange = function () { pin(); status(); ownerPost("/api/aoa-wallet-owner/sms", {}, pin()).then(function (j) { var el = document.querySelector("[data-testid=owner-sms-counts]"); if (!el) return; if (!j || !j.ok) { el.textContent = "Texts: enter the owner PIN."; return; } el.textContent = "Texts today " + j.today + " (about $" + Number(j.costToday).toFixed(2) + ") · this month " + j.month + " (about $" + Number(j.costMonth).toFixed(2) + ") · daily cap " + j.dailyCap + (j.autoSms ? "" : " · automatic texting off"); var cap = document.querySelector("#aoaOwnerCap"); if (cap) cap.value = j.dailyCap; var pay = document.querySelector("#aoaOwnerPaying"); if (pay) pay.checked = !!j.payingOnly; }); };
    function show(j, key) {
      if (!j || !j.ok) { out.textContent = j && j.error === "notfound" ? "No wallet with that code." : "Could not look up (check PIN and code)."; return; }
      var w = j.wallet;
      out.innerHTML = "<b>" + esc(w.code) + "</b> · " + esc(w.name || "no name") + " · 🪙 " + w.chips + " chips · version " + w.version + " · " + w.devices + " key(s)" +
        (key ? "<br>New secret key for the player: <b data-testid=wallet-owner-newkey>" + esc(key) + "</b>" : "");
    }
    box.querySelector("#aoaOwnerLook").onclick = function () { ownerPost("/api/aoa-wallet-owner/lookup", { code: box.querySelector("#aoaOwnerCode").value }, pin()).then(function (j) { show(j); }); };
    box.querySelector("#aoaOwnerLinkOff").onclick = function () { ownerPost("/api/aoa-wallet-owner/remember-off", { code: box.querySelector("#aoaOwnerCode").value }, pin()).then(function (j) { if (j && j.ok) { out.textContent = j.wallet.code + ": personal link switched off. Their phone gets a new link next time."; } else show(j); }); };
    box.querySelector("#aoaOwnerRestore").onclick = function () { ownerPost("/api/aoa-wallet-owner/restore", { code: box.querySelector("#aoaOwnerCode").value }, pin()).then(function (j) { show(j, j && j.key); }); };
    status();
  }

  // Hub profile: the welcome card saves the name in aoa_wallet_profile_v1, but the Hub's own player block reads
  // aoa_acid_wallet_v1 (guest.saved). Copy the saved name across so it stops saying "Walk-in Guest", and make sure
  // the token count shows the shared chips.
  function syncHubProfile() {
    if (!isHub || isTv) return;
    try {
      if (window.AcidWallet && window.AcidWallet.isOwner && window.AcidWallet.isOwner()) return;
      var n = name();
      if (!n) return;
      var a = lsGet("aoa_acid_wallet_v1", null);
      if (!a || typeof a !== "object") a = { v: 1, guest: { name: "", balance: 0, saved: false } };
      a.guest = a.guest || { name: "", balance: 0, saved: false };
      var chips = window.__aoaSharedWallet && window.__aoaSharedWallet.snapshot ? window.__aoaSharedWallet.snapshot().chips : null;
      var changed = false;
      if (!a.guest.saved || !a.guest.name) { a.guest.name = n; a.guest.saved = true; changed = true; }
      if (typeof chips === "number" && Math.round(Number(a.guest.balance) || 0) !== chips) { a.guest.balance = chips; changed = true; }
      if (changed) {
        lsSet("aoa_acid_wallet_v1", a);
        var nm = document.querySelector('[data-testid="aw-name"]');
        if (nm && /Walk-in Guest/.test(nm.textContent)) { nm.textContent = a.guest.name; var sub = document.querySelector(".aw-guest-sub"); if (sub) sub.textContent = "Saved on this phone"; }
        var bal = document.querySelector('[data-testid="aw-balance"]');
        if (bal && typeof chips === "number") bal.textContent = Math.round(chips).toLocaleString("en-GB");
      }
    } catch (e) {}
  }

  // ---------- personal "remember me" link (main way back in; code + key stay as a backup) ----------
  var TOK = "aoa_remember_token_v1", WARN = "aoa_remember_warned_v1", OFFER = "aoa_remember_offered_v1";
  var myToken = "";
  function linkFor(t) { return HUB + "/#aoarm=" + t; }
  function getToken() {
    if (myToken) return Promise.resolve(myToken);
    var saved = lsGet(TOK, "");
    var p = pid();
    if (!p || !myKey()) return Promise.resolve(saved || "");
    return nativeFetch.call(window, HUB + "/api/aoa-remember/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pid: p, key: myKey() }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.ok && j.token) { myToken = j.token; lsSet(TOK, myToken); return myToken; } return saved || ""; })
      .catch(function () { return saved || ""; });
  }
  function readRememberToken() {
    var m = (location.hash || "").match(/[#&]aoarm=([A-Za-z0-9_-]{20,64})/);
    if (!m) return "";
    try { history.replaceState(history.state, "", location.pathname + location.search + location.hash.replace(/[#&]aoarm=[^&]*/, "").replace(/^&/, "#")); } catch (e) {}
    return m[1];
  }
  function readWalletSafe() { var w = lsGet("aoa_wallet_mock_v1", null); return w && typeof w === "object" ? w : null; }
  function openRemember(token) {
    var led = lsGet(LEDGER, null);
    var body = { token: token, fromPid: pid() || undefined, fromKey: myKey() || undefined, name: name() || undefined, code: myCode() || undefined };
    if (led && led.pid === pid()) body.ledger = { p: led.pid, e: led.e, li: led.li, fr: led.fr, fx: led.fx || 0 };
    return nativeFetch.call(window, HUB + "/api/aoa-remember/open", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (j) {
        if (!j || !j.ok || !j.pid) return false;
        var same = pid() === j.pid;
        lsSet(PID_KEY, j.pid); lsSet(KEY, j.key); if (j.code) lsSet(CODE, j.code); lsSet(TOK, token);
        if (!same) {
          // Keep this site's own changes: fold the old ledger into the remembered one, and mark this site's wallet as
          // already counted so its earlier changes are not recorded a second time.
          var oldLed = lsGet(LEDGER, null) || {};
          var nl = { v: 1, pid: j.pid, linked: true, e: {}, sh: {}, sd: {}, li: {}, ls: {}, lsd: {}, fr: {}, fx: 0, seq: oldLed.seq || 0 };
          [oldLed, j.ledger || {}].forEach(function (src) {
            var k;
            if (src.e) for (k in src.e) if (!nl.e[k]) nl.e[k] = src.e[k];
            if (src.li) for (k in src.li) if (!nl.li[k]) nl.li[k] = src.li[k];
            if (src.fr) for (k in src.fr) if (!(nl.fr[k] >= src.fr[k])) nl.fr[k] = src.fr[k];
            if (typeof src.fx === "number" && src.fx > nl.fx) nl.fx = src.fx;
          });
          var W = readWalletSafe();
          if (oldLed.sd) nl.sd = oldLed.sd;
          if (oldLed.lsd) nl.lsd = oldLed.lsd;
          if (oldLed.sh) nl.sh = oldLed.sh;
          if (oldLed.ls) nl.ls = oldLed.ls;
          lsSet(LEDGER, nl);
        }
        syncLocalProfileName(j.name || "");
        return true;
      }).catch(function () { return false; });
  }
  function smsHref(body) {
    var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
    var num = myPhone().replace(/[^0-9+]/g, "");
    return "sms:" + num + (ios ? "&" : "?") + "body=" + encodeURIComponent(body);
  }
  function copyText(text, btn) {
    var done = function () { var old = btn.textContent; btn.textContent = "Copied!"; setTimeout(function () { btn.textContent = old; }, 1800); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, function () {});
    else done();
  }
  var pendingToken = readRememberToken();

  function rememberButtonsHtml() {
    return '<div class="aoaRemember" data-testid="remember-box" style="margin-top:8px;text-align:center">' +
      '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
      '<a class="aoaTxtSelf" data-remember-txt data-testid="remember-txt" href="sms:" style="display:inline-flex;align-items:center;min-height:40px;padding:4px 12px;border-radius:10px;border:2px solid #ffd23f;background:#ffd23f;color:#3a2208;font-weight:900;text-decoration:none">📲 Txt me my link</a>' +
      '<button type="button" data-remember-copy data-testid="remember-copy" style="min-height:40px;padding:4px 12px;border-radius:10px;border:2px solid rgba(255,210,63,.7);background:transparent;color:#ffd23f;font-weight:800">Copy my link</button>' +
      '</div>' +
      '<a data-remember-card data-testid="remember-card" href="#" style="display:inline-block;margin-top:6px;color:#d8feff;font-weight:700;font-size:13px">📇 Save my link to Contacts</a>' +
      '<div style="font-size:12px;opacity:.8;margin-top:4px">Your link signs you back in on any phone or game. This link is yours, don\'t share it (it carries your chips).</div>' +
      '</div>';
  }
  function addRememberButtons(box) {
    if (!box || box.querySelector(".aoaRemember")) return;
    var t = document.createElement("div"); t.innerHTML = rememberButtonsHtml();
    var node = t.firstChild;
    var anchor = box.querySelector(".aoaKeepSafe");
    if (anchor) anchor.after(node); else box.appendChild(node);
    addPhoneRow(box);
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-remember-txt],[data-remember-copy],[data-remember-card]") : null;
    if (!t) return;
    if (t.hasAttribute("data-remember-txt")) {
      // set href synchronously if we already have the token; otherwise fetch then open Messages
      var tok = myToken || lsGet(TOK, "");
      if (tok) { t.setAttribute("href", smsHref("My Arcades on Acid link (just for me): " + linkFor(tok))); return; }
      e.preventDefault();
      getToken().then(function (k) { if (k) { t.setAttribute("href", smsHref("My Arcades on Acid link (just for me): " + linkFor(k))); location.href = t.getAttribute("href"); } });
      return;
    }
    e.preventDefault();
    if (t.hasAttribute("data-remember-copy")) getToken().then(function (k) { if (k) copyText(linkFor(k), t); });
    if (t.hasAttribute("data-remember-card")) getToken().then(function (k) { if (k) location.href = HUB + "/my-card/" + encodeURIComponent(k) + ".vcf"; });
  }, true);
  document.addEventListener("pointerdown", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-remember-txt]") : null;
    var tok = myToken || lsGet(TOK, "");
    if (t && tok) t.setAttribute("href", smsHref("My Arcades on Acid link (just for me): " + linkFor(tok)));
  }, true);

  // Brief offer after the first time a name is entered.
  function offerRemember() { return; // simple gate sign-in replaces the offer sheet
    if (isTv || document.getElementById("aoaRememberOffer")) return;
    try { if (localStorage.getItem(OFFER) === "1") return; localStorage.setItem(OFFER, "1"); } catch (e) {}
    css();
    var d = document.createElement("div"); d.id = "aoaRememberOffer"; d.dataset.testid = "remember-offer";
    d.style.cssText = "position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:99980;width:min(360px,calc(100% - 24px));box-sizing:border-box;padding:12px;border-radius:16px;background:rgba(18,12,44,.96);border:2px solid #ffd23f;color:#fff;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center;box-shadow:0 8px 24px #000a";
    d.innerHTML = '<div style="font-weight:900;margin-bottom:6px">Remember me on any phone</div>' + rememberButtonsHtml() +
      '<button type="button" data-offer-close style="margin-top:6px;background:none;border:0;color:#fff;opacity:.8;text-decoration:underline;min-height:36px">Not now</button>';
    document.body.appendChild(d);
    addPhoneRow(d);
    d.querySelector("[data-offer-close]").onclick = function () { d.remove(); };
    getToken();
    setTimeout(function () { if (d.parentNode) d.remove(); }, 25000);
  }


  // ---------- optional mobile number: only used to text this player their own link ----------
  var PHONE = "aoa_remember_phone_v1";
  function myPhone() { var v = lsGet(PHONE, ""); return typeof v === "string" ? v : ""; }
  function phoneHtml() {
    var ph = myPhone();
    return '<div class="aoaPhoneRow" data-testid="remember-phone-row" style="margin-top:8px">' +
      '<label style="display:block;font-size:12px;opacity:.85;margin-bottom:3px">Your mobile (to text yourself your link) <span style="opacity:.7">optional</span></label>' +
      '<div style="display:flex;gap:6px;justify-content:center"><input type="tel" inputmode="tel" autocomplete="tel" data-phone-in data-testid="remember-phone" placeholder="07…" value="' + esc(ph) + '" style="flex:1;min-width:0;max-width:200px;min-height:40px;border-radius:10px;border:2px solid #18c3b8;padding:4px 10px;font-size:16px;font-weight:700">' +
      (ph ? '<button type="button" data-phone-del data-testid="remember-phone-del" style="min-height:40px;border-radius:10px;border:2px solid rgba(255,255,255,.4);background:transparent;color:#fff;font-weight:700">Delete</button>' : '') +
      '</div>' +
      '<div style="font-size:11px;opacity:.7;margin-top:3px">Only used to text you your own link. Never shown to anyone else.</div></div>';
  }
  function savePhone(v) {
    v = String(v || "").trim();
    if (!v) return;
    lsSet(PHONE, v);
    nativeFetch.call(window, HUB + "/api/aoa-remember/phone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pid: pid(), key: myKey(), phone: v }) }).catch(function () {});
  }
  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t && t.matches && t.matches("[data-phone-in]")) { savePhone(t.value); paintAll(); }
  }, true);
  document.addEventListener("click", function (e) {
    var d = e.target && e.target.closest ? e.target.closest("[data-phone-del]") : null;
    if (!d) return;
    e.preventDefault();
    try { localStorage.removeItem(PHONE); } catch (x) {}
    nativeFetch.call(window, HUB + "/api/aoa-remember/phone", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pid: pid(), key: myKey(), delete: true }) }).catch(function () {});
    document.querySelectorAll(".aoaPhoneRow").forEach(function (n) { n.remove(); });
    paintAll();
  }, true);
  function addPhoneRow(box) {
    var rb = box && box.querySelector(".aoaRemember");
    if (!rb || rb.querySelector(".aoaPhoneRow")) return;
    var t = document.createElement("div"); t.innerHTML = phoneHtml();
    rb.insertBefore(t.firstChild, rb.firstChild);
  }


  // ---------- simple phone sign-in (main flow) ----------
  var autoSms = null;
  function checkSms() {
    if (autoSms !== null) return Promise.resolve(autoSms);
    return nativeFetch.call(window, HUB + "/api/aoa-remember/sms-status").then(function (r) { return r.json(); }).then(function (j) { autoSms = !!(j && j.autoSms); return autoSms; }).catch(function () { autoSms = false; return false; });
  }
  function signinHtml(where) {
    return '<div class="aoaSignin" data-testid="signin-' + where + '" style="margin-top:10px;text-align:center">' +
      '<label style="display:block;font-size:13px;font-weight:800;margin-bottom:4px;text-align:left">Mobile number <span style="opacity:.7;font-weight:600">optional</span></label>' +
      '<input type="tel" inputmode="tel" autocomplete="tel" data-signin-phone data-testid="signin-phone" placeholder="07…" style="width:100%;box-sizing:border-box;min-height:46px;border-radius:12px;border:2px solid #18c3b8;padding:6px 12px;font-size:18px;font-weight:700">' +
      '<button type="button" data-signin-go data-testid="signin-go" style="width:100%;min-height:46px;margin-top:6px;border-radius:12px;border:2px solid #ffd23f;background:#1b1240;color:#ffd23f;font-weight:900;font-size:16px">Text me a code</button>' +
      '<div data-signin-step2 style="display:none;margin-top:8px">' +
      '<a data-signin-sms data-testid="signin-sms" href="sms:" style="display:none;align-items:center;justify-content:center;min-height:46px;border-radius:12px;background:#ffd23f;color:#3a2208;font-weight:900;text-decoration:none;margin-bottom:6px">📲 Send yourself this text</a>' +
      '<input type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" data-signin-code data-testid="signin-code" placeholder="6-digit code" style="width:100%;box-sizing:border-box;min-height:46px;border-radius:12px;border:2px solid #18c3b8;padding:6px 12px;font-size:20px;font-weight:800;text-align:center;letter-spacing:.2em">' +
      '<button type="button" data-signin-verify data-testid="signin-verify" style="width:100%;min-height:44px;margin-top:6px;border-radius:12px;border:2px solid #ffd23f;background:#ffd23f;color:#3a2208;font-weight:900;font-size:16px">Sign in</button>' +
      '</div>' +
      '<div data-signin-msg data-testid="signin-msg" style="min-height:1.2em;font-size:13px;font-weight:700;margin-top:4px"></div>' +
      '<details style="margin-top:4px;text-align:center"><summary style="cursor:pointer;font-size:13px;opacity:.85;min-height:32px">Other ways to sign in</summary>' +
      '<div data-other-ways></div>' +
      '<button type="button" class="aoaCodeLink" data-restore data-testid="other-restore" style="margin-top:2px">Enter your code and secret key</button>' +
      '</details></div>';
  }
  function syncLocalProfileName(raw) {
    var nm = String(raw || "").trim().slice(0, 16);
    if (!nm) return;
    var pr = Object.assign({}, lsGet(PROFILE_KEY, {}) || {}, { v: 1, playerName: nm, setupSeen: true, updatedAt: Date.now() });
    lsSet(PROFILE_KEY, pr);
    var wm = lsGet("aoa_wallet_mock_v1", null);
    if (wm && typeof wm === "object") { wm.playerName = nm; lsSet("aoa_wallet_mock_v1", wm); }
    else lsSet("aoa_wallet_mock_v1", { playerName: nm, chips: 5000 });
    var aw = lsGet("aoa_acid_wallet_v1", null);
    if (!aw || typeof aw !== "object") aw = { v: 1, ownerRecognised: false, guestPreview: false, ownerBalance: 200000, ownerMedals: [{ id: "founder", icon: "🥇", label: "FOUNDER" }], guest: { name: nm, balance: 0, saved: true }, updatedAt: Date.now() };
    else { aw.guest = aw.guest || { name: "", balance: 0, saved: false }; aw.guest.name = nm; aw.guest.saved = true; aw.updatedAt = Date.now(); }
    lsSet("aoa_acid_wallet_v1", aw);
    try { localStorage.setItem("aoa_welcome_done_v1", "1"); } catch (e) {}
    try { localStorage.setItem("npq.name", nm); } catch (e) {}
    try {
      var ck = encodeURIComponent(JSON.stringify({ v: 1, playerName: nm, setupSeen: true, sprite: pr.sprite || "perp_boy", owner: !!pr.owner, updatedAt: pr.updatedAt }));
      if (ck.length <= 3800) document.cookie = "aoa_profile_sync=" + ck + "; path=/; max-age=31536000; SameSite=Lax";
    } catch (e) {}
    try { window.dispatchEvent(new Event("aoa-profile-change")); } catch (e) {}
  }
  function applySignedIn(j) {
    var same = pid() === j.pid;
    if (!same && pid()) {
      try { localStorage.removeItem(OWNER_SYNC); } catch (e) {}
      if (!isHub) {
        var priorOwner = lsGet("aoa_acid_wallet_v1", null);
        if (priorOwner && priorOwner.ownerRecognised) { priorOwner.ownerRecognised = false; priorOwner.guestPreview = false; lsSet("aoa_acid_wallet_v1", priorOwner); }
      }
      var switchedFace = lsGet(FACE_KEY, null);
      if (switchedFace && switchedFace.owner) {
        var switchedWallet = lsGet("aoa_acid_wallet_v1", null);
        if (switchedWallet && !isHub) { switchedWallet.ownerRecognised = false; lsSet("aoa_acid_wallet_v1", switchedWallet); }
      }
      try { localStorage.removeItem(FACE_KEY); } catch (e) {}
    }
    var oldLed = lsGet(LEDGER, null) || {};
    lsSet(PID_KEY, j.pid); lsSet(KEY, j.key); if (j.code) lsSet(CODE, j.code); if (j.token) lsSet(TOK, j.token);
    if (!same) {
      var nl = { v: 1, pid: j.pid, linked: true, e: {}, sh: {}, sd: {}, li: {}, ls: {}, lsd: {}, fr: {}, fx: 0, seq: oldLed.seq || 0 };
      [oldLed, j.ledger || {}].forEach(function (src) {
        var k;
        if (src.e) for (k in src.e) if (!nl.e[k]) nl.e[k] = src.e[k];
        if (src.li) for (k in src.li) if (!nl.li[k]) nl.li[k] = src.li[k];
        if (src.fr) for (k in src.fr) if (!(nl.fr[k] >= src.fr[k])) nl.fr[k] = src.fr[k];
      });
      if (oldLed.sd) nl.sd = oldLed.sd;
      if (oldLed.sh) nl.sh = oldLed.sh;
      if (oldLed.lsd) nl.lsd = oldLed.lsd;
      if (oldLed.ls) nl.ls = oldLed.ls;
      lsSet(LEDGER, nl);
    }
    if (j.name) syncLocalProfileName(j.name);
  }
  document.addEventListener("click", function (e) {
    var go = e.target && e.target.closest ? e.target.closest("[data-signin-go]") : null;
    var vf = e.target && e.target.closest ? e.target.closest("[data-signin-verify]") : null;
    if (!go && !vf) return;
    e.preventDefault();
    var box = (go || vf).closest(".aoaSignin");
    var msg = box.querySelector("[data-signin-msg]");
    var phone = box.querySelector("[data-signin-phone]").value.trim();
    if (go) {
      if (!phone) { msg.textContent = "Pop in your mobile number"; return; }
      lsSet(PHONE, phone);
      msg.textContent = "One moment…";
      checkSms().then(function () {
        return nativeFetch.call(window, HUB + "/api/aoa-signin/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: phone, pid: pid(), key: myKey() }) });
      }).then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); }).then(function (x) {
        var j = x.j || {};
        if (x.s === 429) { msg.textContent = "Too many tries. Try again in a bit."; return; }
        if (!j.ok) { msg.textContent = "Check the number and try again."; return; }
        var step = box.querySelector("[data-signin-step2]");
        step.style.display = "block";
        var sms = box.querySelector("[data-signin-sms]");
        if (j.auto && j.sent) { msg.textContent = "Code sent. Enter it below."; sms.style.display = "none"; }
        else if (j.self && j.link) {
          var ios = /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
          var num = phone.replace(/[^0-9+]/g, "");
          sms.setAttribute("href", "sms:" + num + (ios ? "&" : "?") + "body=" + encodeURIComponent("Your Arcades on Acid code: " + j.code + "  Or tap: " + j.link));
          sms.style.display = "flex";
          msg.textContent = "Send the text, then tap the link or enter the code.";
        } else {
          sms.style.display = "none";
          msg.textContent = "Open the link you texted yourself, or use Other ways to sign in.";
        }
      }).catch(function () { msg.textContent = "Can't reach the arcade just now."; });
    }
    if (vf) {
      var code = box.querySelector("[data-signin-code]").value;
      nativeFetch.call(window, HUB + "/api/aoa-signin/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: phone, code: code, fromPid: pid(), fromKey: myKey() }) })
        .then(function (r) { return r.json().then(function (j) { return { s: r.status, j: j }; }); })
        .then(function (x) {
          if (x.j && x.j.ok && x.j.pid) { msg.textContent = "You're in!"; applySignedIn(x.j); setTimeout(function () { location.reload(); }, 500); }
          else msg.textContent = x.s === 429 ? "Too many tries. Try again in a bit." : "That code didn't work. Try again.";
        }).catch(function () { msg.textContent = "Can't reach the arcade just now."; });
    }
  }, true);


  // ---------- password sign-in (31 Dec 2026, Gavin: "just create a password then, and a forgot password thing") ----------
  var signinHtmlBase = signinHtml;
  var PW_IN = 'width:100%;box-sizing:border-box;min-height:46px;border-radius:12px;border:2px solid #18c3b8;padding:6px 12px;font-size:18px;font-weight:700';
  var PW_BTN = 'width:100%;min-height:46px;margin-top:6px;border-radius:12px;border:2px solid #ffd23f;background:#ffd23f;color:#3a2208;font-weight:900;font-size:16px';
  function pwPost(path, body) {
    return nativeFetch.call(window, HUB + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { s: r.status, j: j || {} }; }); });
  }
  function phoneHere() {
    try { if (localStorage.getItem("aoa_welcome_done_v1") === "1") return true; } catch (e) {}
    try { if (sessionStorage.getItem("aoa_remember_opened_v1") === "1") return true; } catch (e) {}
    return !!lsGet("aoa_pw_signed_v1", false);
  }
  signinHtml = function (where) {
    var phone = signinHtmlBase(where).replace('class="aoaSignin"', 'class="aoaSigninPhone"').replace('data-testid="signin-' + where + '"', 'data-testid="signin-phone-' + where + '"');
    return '<div class="aoaSignin" data-testid="signin-' + where + '" style="margin-top:10px;text-align:center">' +
      '<div data-pw-main>' +
      '<div style="font-size:14px;font-weight:900;margin-bottom:4px">Played before? Name + Password</div>' +
      '<input type="text" autocomplete="username" data-pw-who data-testid="pw-who" placeholder="Your name or code" aria-label="Your name or code" style="' + PW_IN + '">' +
      '<input type="password" autocomplete="current-password" data-pw-pass data-testid="pw-pass" placeholder="Password" aria-label="Password" style="' + PW_IN + ';margin-top:6px">' +
      '<button type="button" data-pw-go data-testid="pw-go" style="' + PW_BTN + '">Sign in</button>' +
      '<div><button type="button" data-pw-forgot data-testid="pw-forgot" style="background:none;border:0;color:#ffe9a8;text-decoration:underline;font-size:13px;min-height:32px">Forgot password?</button></div>' +
      '</div>' +
      '<div data-pw-in data-testid="pw-yourein" style="display:none;font-weight:900;font-size:15px"></div>' +
      '<div data-pw-setbox style="display:none;margin-top:6px">' +
      '<input type="password" autocomplete="new-password" data-pw-new data-testid="pw-new" placeholder="New password (6+ characters)" aria-label="New password" style="' + PW_IN + '">' +
      '<button type="button" data-pw-save data-testid="pw-save" style="' + PW_BTN + '">Save password</button></div>' +
      '<div data-pw-forgotbox style="display:none;margin-top:6px;text-align:left;font-size:13px;line-height:1.35">' +
      '<div data-pw-foldhere style="display:none;margin-bottom:6px"><b>This phone knows you.</b> Choose a new password below, then tap Save password.</div>' +
      '<div data-pw-foldaway>On your old phone, open the link you texted yourself (or sign in with your code and secret key), then tap <b>Forgot password?</b> there to choose a new one.<br>No old phone? Ask at the arcade for a reset code.</div>' +
      '<div style="margin-top:6px"><input type="text" inputmode="numeric" data-pw-rcode data-testid="pw-reset-code" placeholder="Reset code from the arcade" aria-label="Reset code" style="' + PW_IN + '">' +
      '<input type="text" data-pw-rwho data-testid="pw-reset-who" placeholder="Your code (e.g. SAM-4821)" aria-label="Your code" style="' + PW_IN + ';margin-top:6px">' +
      '<input type="password" autocomplete="new-password" data-pw-rnew data-testid="pw-reset-new" placeholder="New password (6+ characters)" aria-label="New password" style="' + PW_IN + ';margin-top:6px">' +
      '<button type="button" data-pw-rgo data-testid="pw-reset-go" style="' + PW_BTN + '">Set new password</button></div>' +
      '</div>' +
      '<div data-pw-msg data-testid="pw-msg" style="min-height:1.2em;font-size:13px;font-weight:700;margin-top:4px"></div>' +
      '<details data-pw-phone style="margin-top:2px;text-align:center"><summary style="cursor:pointer;font-size:13px;opacity:.85;min-height:32px">Sign in with a phone code</summary>' + phone + '</details>' +
      '</div>';
  };
  function pwPaint() {
    var boxes = document.querySelectorAll(".aoaSignin");
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      if (b.__pwPainted) continue;
      b.__pwPainted = true;
      var gate = b.getAttribute("data-testid") === "signin-gate";
      if (phoneHere() && pid() && myKey()) {
        b.querySelector("[data-pw-main]").style.display = "none";
        var ph = b.querySelector("[data-pw-phone]"); if (ph) ph.style.display = "none";
        var inn = b.querySelector("[data-pw-in]");
        inn.style.display = "block";
        inn.textContent = walletOwner() && name() && name() !== "Gav" ? "Player account: " + name() : "You're in as " + (name() || "you");
        if (!gate) {
          var sb = b.querySelector("[data-pw-setbox]");
          sb.style.display = "block";
          sb.querySelector("[data-pw-save]").textContent = lsGet("aoa_pw_set_v1", false) ? "Change password" : "Set a password";
          if (!b.querySelector("[data-pw-switch]")) {
            var swWrap = document.createElement("div");
            swWrap.style.cssText = "margin-top:8px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap;font-size:13px";
            swWrap.innerHTML = '<button type="button" data-pw-switch data-testid="pw-switch" style="background:none;border:0;color:#9fe8ff;text-decoration:underline;cursor:pointer;font-weight:800;font-size:13px;padding:4px 2px">Not you? Sign in / Switch player</button>' +
              '<button type="button" data-pw-signout data-testid="pw-signout" style="background:none;border:0;color:rgba(255,255,255,.72);text-decoration:underline;cursor:pointer;font-weight:700;font-size:12px;padding:4px 2px">Sign out</button>';
            inn.after(swWrap);
          }
        }
      }
    }
  }
  function pwErr(x) {
    if (x.s === 429) return "Too many tries. Try again in 15 minutes.";
    if (x.j && x.j.error === "several") return "More than one player has that name. Use your code instead.";
    if (x.j && x.j.error === "short") return "Password needs at least 6 characters.";
    return "";
  }
  function pwDone(j, msg) {
    lsSet("aoa_pw_signed_v1", true);
    applySignedIn(j);
    msg.textContent = "You're in!";
    setTimeout(function () { location.reload(); }, 500);
  }
  function signOutLocal() {
    var keys = [PROFILE_KEY, "aoa_wallet_mock_v1", "aoa_welcome_done_v1", PID_KEY, KEY, CODE, TOK, LEDGER, "aoa_pw_set_v1", "aoa_pw_signed_v1", "npq.name"];
    keys.push(FACE_KEY, OWNER_SYNC, "pf_profile_v1", "ap_profile_v1");
    for (var i = 0; i < keys.length; i++) { try { localStorage.removeItem(keys[i]); } catch (e) {} }
    try {
      var aw = lsGet("aoa_acid_wallet_v1", null);
      if (aw && typeof aw === "object") {
        aw.guest = { name: "", balance: 0, saved: false };
        aw.ownerRecognised = false;
        aw.updatedAt = Date.now();
        lsSet("aoa_acid_wallet_v1", aw);
      }
    } catch (e) {}
    try { document.cookie = "aoa_profile_sync=; path=/; max-age=0; SameSite=Lax"; } catch (e) {}
    try { document.cookie = "aoa_wallet_sync=; path=/; max-age=0; SameSite=Lax"; } catch (e) {}
    location.reload();
  }
  document.addEventListener("click", function (e) {
    var sw = e.target && e.target.closest ? e.target.closest("[data-pw-switch],[data-pw-signout],[data-drawer-switch]") : null;
    if (sw) {
      e.preventDefault(); e.stopPropagation();
      if (sw.hasAttribute("data-pw-signout")) { signOutLocal(); return; }
      var root = sw.closest(".aoaSignin") || document.querySelector("#acidWalletDrawer .aoaSignin, #aoaGameWalletModal .aoaSignin");
      if (root) {
        var main = root.querySelector("[data-pw-main]");
        var ph = root.querySelector("[data-pw-phone]");
        if (main) { main.style.display = (sw.hasAttribute("data-pw-switch") && main.style.display !== "none") ? "none" : "block"; }
        if (ph && main) ph.style.display = main.style.display;
        var whoIn = root.querySelector("[data-pw-who]");
        if (whoIn && main && main.style.display !== "none") {
          try { whoIn.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (x) {}
          whoIn.focus();
        }
      }
      return;
    }
    var t = e.target && e.target.closest ? e.target.closest("[data-pw-go],[data-pw-forgot],[data-pw-save],[data-pw-rgo]") : null;
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    var box = t.closest(".aoaSignin");
    var msg = box.querySelector("[data-pw-msg]");
    if (t.hasAttribute("data-pw-go")) {
      var who = box.querySelector("[data-pw-who]").value.trim();
      var pass = box.querySelector("[data-pw-pass]").value;
      if (!who || !pass) { msg.textContent = "Pop in your name and password"; return; }
      msg.textContent = "One moment…";
      pwPost("/api/aoa-password/login", { who: who, password: pass, fromPid: pid(), fromKey: myKey() }).then(function (x) {
        if (x.j.ok && x.j.pid) { lsSet("aoa_pw_set_v1", true); pwDone(x.j, msg); }
        else msg.textContent = pwErr(x) || "That name and password didn't match.";
      }).catch(function () { msg.textContent = "Can't reach the arcade just now."; });
    } else if (t.hasAttribute("data-pw-forgot")) {
      var fb = box.querySelector("[data-pw-forgotbox]");
      fb.style.display = fb.style.display === "none" ? "block" : "none";
      if (phoneHere() && pid() && myKey()) {
        fb.querySelector("[data-pw-foldhere]").style.display = "block";
        fb.querySelector("[data-pw-foldaway]").style.display = "none";
        var sb2 = box.querySelector("[data-pw-setbox]");
        sb2.style.display = "block";
        fb.querySelector("[data-pw-foldhere]").appendChild(sb2);
      }
      checkSms().then(function (on) {
        if (on) { var d = box.querySelector("[data-pw-phone]"); if (d) { d.open = true; } msg.textContent = "Or use Sign in with a phone code, then set a new password."; }
      });
    } else if (t.hasAttribute("data-pw-save")) {
      var np = box.querySelector("[data-pw-new]").value;
      if (np.length < 6) { msg.textContent = "Password needs at least 6 characters."; return; }
      claim(false).then(function () {
        return pwPost("/api/aoa-password/set", { pid: pid(), key: myKey(), password: np });
      }).then(function (x) {
        if (x.j.ok) { lsSet("aoa_pw_set_v1", true); msg.textContent = "Password saved. Next time, sign in with your name and password."; t.textContent = "Change password"; box.querySelector("[data-pw-new]").value = ""; }
        else msg.textContent = pwErr(x) || "Couldn't save that. Try again.";
      }).catch(function () { msg.textContent = "Can't reach the arcade just now."; });
    } else if (t.hasAttribute("data-pw-rgo")) {
      var rc = box.querySelector("[data-pw-rcode]").value.trim();
      var rw = box.querySelector("[data-pw-rwho]").value.trim();
      var rn = box.querySelector("[data-pw-rnew]").value;
      if (rn.length < 6) { msg.textContent = "Password needs at least 6 characters."; return; }
      pwPost("/api/aoa-password/reset", { resetCode: rc, who: rw, password: rn, fromPid: pid(), fromKey: myKey() }).then(function (x) {
        if (x.j.ok && x.j.pid) { lsSet("aoa_pw_set_v1", true); pwDone(x.j, msg); }
        else msg.textContent = pwErr(x) || "That reset code didn't work.";
      }).catch(function () { msg.textContent = "Can't reach the arcade just now."; });
    }
  }, true);

  // Optional password when a player enters their name on the welcome card.
  var pendingPw = "";
  function addWelcomePassword() {
    var card = document.querySelector("#aoaWelcome .awwCard");
    if (!card || card.querySelector("#aoaPwOptional")) return;
    var anchor = card.querySelector("#awwErr");
    if (!anchor) return;
    var d = document.createElement("div");
    d.id = "aoaPwOptional"; d.dataset.testid = "welcome-password-wrap";
    d.style.cssText = "margin:6px 0 2px;text-align:left";
    d.innerHTML = '<label for="aoaPwOptionalIn" style="display:block;font-size:13px;font-weight:800">Password <span style="opacity:.7;font-weight:600">optional, so a new phone can sign in</span></label>' +
      '<input id="aoaPwOptionalIn" data-testid="welcome-password" type="password" autocomplete="new-password" maxlength="64" placeholder="6+ characters" style="' + PW_IN + ';min-height:42px">';
    anchor.after(d);
    d.querySelector("input").addEventListener("input", function (ev) { pendingPw = ev.target.value; });
  }
  function savePendingPassword() {
    var pw = pendingPw;
    if (!pw) return;
    if (pw.length < 6) return;
    pendingPw = "";
    claim(true).then(function () { return pwPost("/api/aoa-password/set", { pid: pid(), key: myKey(), password: pw }); })
      .then(function (x) { if (x && x.j && x.j.ok) lsSet("aoa_pw_set_v1", true); }).catch(function () {});
  }
  window.addEventListener("aoa-welcome-done", function () { savePendingPassword(); });

  // Owner: text counts, daily cap, paying-only toggle, one-time password reset code.
  function ownerExtras() {
    var box = document.getElementById("aoaWalletOwner");
    if (!box || box.querySelector("#aoaOwnerSms")) return;
    var d = document.createElement("div");
    d.id = "aoaOwnerSms"; d.dataset.testid = "owner-sms";
    d.style.cssText = "margin-top:8px;border-top:1px dashed #ffd23f;padding-top:6px";
    d.innerHTML = '<div data-testid="owner-sms-counts">Texts: …</div>' +
      '<div style="display:flex;gap:6px;align-items:center;margin-top:4px;flex-wrap:wrap"><label>Daily text cap <input id="aoaOwnerCap" type="number" min="0" style="width:60px"></label><button type="button" id="aoaOwnerCapSave">Save</button></div>' +
      '<label style="display:block;margin-top:4px"><input type="checkbox" id="aoaOwnerPaying"> Automatic texts for paying members only</label>' +
      '<div style="margin-top:4px"><button type="button" id="aoaOwnerResetCode" data-testid="owner-reset-code">Password reset code</button></div>';
    box.appendChild(d);
    function pin() { var v = (box.querySelector("#aoaOwnerPin") || {}).value || ""; return String(v).trim() || ownerPin(); }
    function showSms(j) {
      if (!j || !j.ok) { d.querySelector("[data-testid=owner-sms-counts]").textContent = "Texts: enter the owner PIN."; return; }
      d.querySelector("[data-testid=owner-sms-counts]").textContent = "Texts today " + j.today + " (about $" + Number(j.costToday).toFixed(2) + ") · this month " + j.month + " (about $" + Number(j.costMonth).toFixed(2) + ") · daily cap " + j.dailyCap + (j.autoSms ? "" : " · automatic texting off");
      d.querySelector("#aoaOwnerCap").value = j.dailyCap;
      d.querySelector("#aoaOwnerPaying").checked = !!j.payingOnly;
    }
    ownerPost("/api/aoa-wallet-owner/sms", {}, ownerPin()).then(showSms);
    d.querySelector("#aoaOwnerCapSave").onclick = function () { ownerPost("/api/aoa-wallet-owner/sms", { dailyCap: Number(d.querySelector("#aoaOwnerCap").value) }, pin()).then(showSms); };
    d.querySelector("#aoaOwnerPaying").onchange = function () { ownerPost("/api/aoa-wallet-owner/sms", { payingOnly: d.querySelector("#aoaOwnerPaying").checked }, pin()).then(showSms); };
    d.querySelector("#aoaOwnerResetCode").onclick = function () {
      ownerPost("/api/aoa-wallet-owner/reset-code", { code: box.querySelector("#aoaOwnerCode").value }, pin()).then(function (j) {
        var out = box.querySelector("#aoaOwnerOut");
        if (j && j.ok) out.innerHTML = "<b>" + esc(j.wallet.code) + "</b>: one-time password reset code <b data-testid=owner-reset-value>" + esc(j.resetCode) + "</b> (30 minutes). They tap Forgot password? and enter it with their code.";
        else out.textContent = "Could not make a reset code (check PIN and code).";
      });
    };
  }


  // ---------- Compact live wallet pill on every game + Hub drawer quick Switch link (31 Dec 2026, JS47) ----------
  function fmtNum(n) { try { return Math.max(0, Math.round(Number(n) || 0)).toLocaleString("en-GB"); } catch (e) { return String(Math.max(0, Math.round(Number(n) || 0))); } }
  function walletOwner() {
    var aw = lsGet("aoa_acid_wallet_v1", null);
    return !!(aw && typeof aw === "object" && aw.ownerRecognised && !aw.guestPreview);
  }
  function walletDisplayName() {
    return walletOwner() ? "Gav 👑" : (name() || "Walk-in Guest");
  }
  function sharedChips() {
    try { if (window.__aoaSharedWallet && window.__aoaSharedWallet.snapshot) { var c = window.__aoaSharedWallet.snapshot().chips; if (typeof c === "number" && isFinite(c)) return c; } } catch (e) {}
    var w = lsGet("aoa_wallet_mock_v1", null);
    if (w && typeof w.chips === "number" && isFinite(w.chips)) return w.chips;
    return 5000;
  }
  function liveTotalChips() {
    if (walletOwner() && window.__aoaSharedWallet && window.__aoaSharedWallet.ownerPlaying() && window.__aoaSharedWallet.ready && window.__aoaSharedWallet.ready()) {
      if (!(window.__aoaSharedWallet.ownerAdjustmentPending && window.__aoaSharedWallet.ownerAdjustmentPending())) return sharedChips();
    }
    if (walletOwner()) {
      var aw = lsGet("aoa_acid_wallet_v1", {}) || {};
      return typeof aw.ownerBalance === "number" && isFinite(aw.ownerBalance) ? Math.max(0, aw.ownerBalance) : 200000;
    }
    return sharedChips();
  }
  var OWNER_SYNC = "aoa_owner_display_sync_v1";
  var ownerSyncBusy = false, ownerSyncLast = 0;
  function ownerLocalState() {
    var aw = lsGet("aoa_acid_wallet_v1", {}) || {};
    var own = walletOwner();
    return { owner: own, balance: typeof aw.ownerBalance === "number" && isFinite(aw.ownerBalance) ? Math.max(0, Math.round(aw.ownerBalance)) : 200000 };
  }
  function sameOwnerState(a, b) {
    return !!a && !!b && a.owner === b.owner && (!a.owner || a.balance === b.balance);
  }
  function applyOwnerDisplay(v) {
    if (!v || typeof v.owner !== "boolean") return;
    var aw = lsGet("aoa_acid_wallet_v1", null);
    if (!aw || typeof aw !== "object") {
      if (!v.owner) return;
      aw = { v: 1, guest: { name: name(), balance: sharedChips(), saved: !!name() } };
    }
    var before = ownerLocalState();
    if (sameOwnerState(before, v)) return;
    aw.ownerRecognised = v.owner;
    aw.guestPreview = false;
    if (typeof v.balance === "number" && isFinite(v.balance)) {
      if (v.owner && window.__aoaSharedWallet && window.__aoaSharedWallet.ownerPlaying()) {
        // The shared ledger is the live playable balance once owner play has started.
        aw.ownerBalance = sharedChips();
      } else aw.ownerBalance = Math.max(0, Math.round(v.balance));
    }
    lsSet("aoa_acid_wallet_v1", aw);
    try { window.dispatchEvent(new Event("aoa-owner-display-change")); } catch (e) {}
  }
  function activatePhoneOwner(id) {
    var sw = window.__aoaSharedWallet;
    if (sw) try { sw.tick(); } catch (e) {}
    var local = ownerLocalState();
    var led = lsGet(LEDGER, null);
    var e = {};
    if (led && led.pid === id && led.e) for (var k in led.e) if (led.e[k] && led.e[k].f === "chips") e[k] = led.e[k];
    var headers = { "Content-Type": "application/json" };
    if (myKey()) headers["X-AOA-Key"] = myKey();
    return nativeFetch.call(window, HUB + "/api/aoa-wallet/" + encodeURIComponent(id), {
      method: "POST", headers: headers, credentials: "omit",
      body: JSON.stringify({ p: id, e: e, ownerActivate: { balance: local.balance, pin: "4444" } })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok || !j.ledger) return null;
      if (sw && sw.receive) sw.receive(id, j);
      var display = { owner: true, balance: Math.max(0, (Number(j.held) || 0) + 5000 + Object.keys(j.ledger.e || {}).reduce(function (sum, k) {
        var v = j.ledger.e[k]; return sum + (v && v.f === "chips" ? Number(v.d) || 0 : 0);
      }, 0)) };
      return display;
    });
  }
  function syncOwnerDisplay(force) {
    if (isTv || !nativeFetch) return;
    var id = pid();
    if (!id) return;
    var now = Date.now(), prev = lsGet(OWNER_SYNC, null);
    try { if (window.__aoaSharedWallet && window.__aoaSharedWallet.flushOwnerAdjustment) window.__aoaSharedWallet.flushOwnerAdjustment(); } catch (e) {}
    var local = ownerLocalState();
    var hubChanged = isHub && (!prev || prev.pid !== id ? local.owner : !prev.owner !== !local.owner);
    if (prev && prev.republish && isHub && prev.pid === id) hubChanged = local.owner;
    if (!force && !hubChanged && now - ownerSyncLast < 1200) return;
    if (ownerSyncBusy) return;
    ownerSyncLast = now;
    var body = { pid: id, key: myKey() || undefined };
    var write = hubChanged;
    if (write) {
      body.write = true; body.owner = local.owner; body.balance = local.balance;
      if (local.owner) body.pin = "4444";
      var sw0 = window.__aoaSharedWallet;
      if (sw0) try { sw0.tick(); } catch (e) {}
      var led0 = lsGet(LEDGER, null);
      if (led0 && led0.pid === id && led0.e) {
        var carry = {};
        for (var ck in led0.e) if (led0.e[ck] && led0.e[ck].f === "chips") carry[ck] = led0.e[ck];
        if (JSON.stringify(carry).length < 200000) body.carry = { e: carry };
      }
      // If the Hub unlocks or locks, use the current value after flushing manual changes.
      local = ownerLocalState(); body.balance = local.balance;
    }
    ownerSyncBusy = true;
    nativeFetch.call(window, HUB + "/api/aoa-wallet-owner-display", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), keepalive: JSON.stringify(body).length < 60000
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok && pid() === id) {
        var sw = window.__aoaSharedWallet;
        var cur = ownerLocalState();
        var removed = j.display && !j.display.owner;
        var needsActivation = !write && (
          (j.display && j.display.owner && sw && !sw.ownerPlaying()) ||
          (!j.display && cur.owner) ||
          (removed && cur.owner && !(prev && prev.pid === id && prev.owner) && !isHub)
        );
        if (needsActivation) {
          if (j.display && j.display.owner && !cur.owner) applyOwnerDisplay(j.display);
          return activatePhoneOwner(id).then(function (display) {
            return display ? { ok: true, display: display, activated: true } : j;
          });
        }
      }
      return j;
    }).then(function (j) {
      ownerSyncBusy = false;
      if (!j || !j.ok || pid() !== id) return;
      var current = ownerLocalState();
      if (isHub && current.owner !== local.owner) { ownerSyncLast = 0; return; }
      if (j.display) {
        lsSet(OWNER_SYNC, { pid: id, owner: j.display.owner, balance: j.display.balance });
        if (isHub && !j.display.owner && !current.owner) {
          // Keep the saved owner balance for the next unlock.
          if (typeof j.display.balance === "number") {
            var aw = lsGet("aoa_acid_wallet_v1", null);
            if (aw && (write || aw.ownerBalance !== j.display.balance)) {
              aw.ownerBalance = Math.max(0, Math.round(j.display.balance));
              lsSet("aoa_acid_wallet_v1", aw);
            }
          }
        } else {
          var sw2 = window.__aoaSharedWallet;
          if (sw2 && j.display.owner) {
            // Refresh the ledger together with held table chips before painting.
            if (sw2.refresh) sw2.refresh();
          }
          if (!(isHub && sw2 && sw2.ownerAdjustmentPending && sw2.ownerAdjustmentPending())) applyOwnerDisplay(j.display);
        }
      }
      paintGamePill();
    }).catch(function () { ownerSyncBusy = false; });
  }
  window.addEventListener("aoa-owner-display-change", function () { try { paintGamePill(); } catch (e) {} });
  window.addEventListener("acid-wallet-change", function () { syncOwnerDisplay(true); });
  window.addEventListener("pageshow", function () { syncOwnerDisplay(true); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) syncOwnerDisplay(true); });

  function faceCookie(k) {
    try { var m = document.cookie.match(new RegExp("(?:^|; )" + k + "=([^;]*)")); return m ? JSON.parse(decodeURIComponent(m[1])) : null; } catch (e) { return null; }
  }
  var FACE_ART = {
    perp_boy: "/art/perp_boy.webp", tinfoil: "/art/tinfoil.webp", tinfoil_terry: "/art/tinfoil.webp",
    alice: "/art/alice.png", tiggy_kid: "/art/tiggy_kid.webp", old_bo: "/art/oldbo.webp", oldbo: "/art/oldbo.webp",
    kim: "/art/kim.webp", macron: "/art/macron.webp", prichard: "/art/prichard.webp", karen: "/art/karen.webp",
    itch: "/art/itch.webp", gav: "/assets/gav-plasterer-avatar.png"
  };
  function faceChoices() {
    var out = [];
    function img(src) {
      if (!src || typeof src !== "string") return;
      if (/^data:image\/(png|jpeg|jpg|webp|gif);/i.test(src)) out.push({ src: src });
      else if (/^https?:\/\//i.test(src)) out.push({ src: src });
      else if (src.charAt(0) === "/" && src.charAt(1) !== "/") { out.push({ src: src }); out.push({ src: HUB + src }); }
    }
    function add(v) {
      if (!v) return;
      if (typeof v === "object") { if (v.selfie || v.src || v.data || v.avatar) add(v.selfie || v.src || v.data || v.avatar); return; }
      if (typeof v !== "string") return;
      var k = v.replace(/^char:/, "");
      if (Object.prototype.hasOwnProperty.call(FACE_ART, k)) { img(HUB + FACE_ART[k]); return; }
      if (/^(data:image\/|https?:\/\/|\/(?!\/))/i.test(v)) { img(v); return; }
      var em = v.replace(/^emoji:/, "");
      if (v.indexOf("emoji:") === 0 || (em.length <= 8 && /[\u2600-\u27BF]|[\uD800-\uDBFF]/.test(em))) { out.push({ emoji: em }); return; }
      if (/^[a-z0-9_-]{1,30}$/i.test(k)) out.push({ src: HUB + "/avatars/house/" + k + ".svg" });
    }
    if (walletOwner()) {
      if (isHub) img("/assets/gav-plasterer-avatar.png");
      else { img("/assets/gav-plasterer-avatar.png"); }
      img(HUB_LIVE + "/assets/gav-plasterer-avatar.png");
      return out;
    }
    var pr = lsGet(PROFILE_KEY, {}) || {};
    var ck = faceCookie("aoa_profile_sync") || {};
    var w = lsGet("aoa_wallet_mock_v1", {}) || {};
    var cf = lsGet(FACE_KEY, null);
    var nm = name();
    if (cf && cf.name && nm && cf.name.toLowerCase() !== nm.toLowerCase()) cf = null;
    var sc = faceCookie("aoa_profile_selfie");
    var selfie = pr.useSelfie !== false && pr.selfie ? pr.selfie : "";
    if (!selfie && pr.useSelfie !== false && ck.useSelfie && sc && sc.selfie) selfie = sc.selfie;

    var game = null;
    try {
      var keys = ["pf_profile_v1", "ap_profile_v1"];
      for (var i = 0; i < keys.length; i++) {
        var g = lsGet(keys[i], null);
        if (g && (g.kind === "photo" || g.kind === "char" || g.kind === "emoji")) { game = g; break; }
      }
    } catch (e) {}

    add(selfie);
    if (cf && cf.selfie) add(cf.selfie);
    if (game) add(game.kind === "photo" ? game.data : game.kind === "char" ? game.key : "emoji:" + game.emoji);
    if (pr.avatar) add(pr.avatar);
    var q = lsGet("npq.profile.v1", null);
    if (q && typeof q === "object" && q.avatar) add(q.avatar);
    if (cf && cf.sprite) add(cf.sprite);
    add(pr.sprite || ck.sprite || w.sprite || "");
    return out;
  }
  function faceInitials(nm) {
    if (!name() && !walletOwner()) return "🙂";
    var parts = String(nm || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "🙂";
    var first = Array.from(parts[0])[0] || "";
    var last = parts.length > 1 ? (Array.from(parts[parts.length - 1])[0] || "") : "";
    return (first + last).toUpperCase();
  }
  function paintWalletFace(m) {
    var box = m.querySelector("[data-gwm-av]");
    if (!box) return;
    var choices = faceChoices(), nm = walletDisplayName();
    var sig = JSON.stringify([choices, nm]);
    if (box.__faceSig === sig) return;
    box.__faceSig = sig;
    box.textContent = "";
    box.style.background = "radial-gradient(circle at 35% 30%, #6323a8 0%, #3b157c 55%, #102f62 100%)";
    box.style.borderColor = "#45f3e0";
    box.style.boxShadow = "0 0 10px rgba(69,243,224,.55)";
    box.style.color = "#fff";
    box.style.fontWeight = "900";
    box.style.fontSize = "19px";
    box.style.boxSizing = "border-box";
    box.setAttribute("aria-label", nm + " avatar");
    var fallback = document.createElement("span");
    fallback.textContent = faceInitials(nm);
    fallback.style.textShadow = "0 0 7px #ff5ce1";
    box.appendChild(fallback);
    var idx = 0;
    function next() {
      if (box.__faceSig !== sig || idx >= choices.length) return;
      var c = choices[idx++];
      if (c.emoji) { box.textContent = c.emoji; box.style.fontSize = "29px"; return; }
      var im = new Image();
      im.alt = nm + " avatar";
      im.style.cssText = "display:block;width:100%;height:100%;object-fit:contain;background:#fff";
      im.onload = function () {
        if (box.__faceSig !== sig) return;
        box.textContent = ""; box.appendChild(im);
        box.style.borderColor = "#ffd23f"; box.style.boxShadow = "none";
      };
      im.onerror = next;
      im.src = c.src;
    }
    next();
  }

  // Send only display details through private launch links. This does not unlock owner controls.
  var faceThumb = { src: "", value: "", loading: false };
  function localSelfie() {
    var pr = lsGet(PROFILE_KEY, {}) || {};
    var cf = lsGet(FACE_KEY, null);
    var v = pr.useSelfie !== false && typeof pr.selfie === "string" ? pr.selfie : "";
    if (!v && cf && cf.name === name() && cf.selfie) v = cf.selfie;
    if (!v) {
      var ck = faceCookie("aoa_profile_sync") || {}, sc = faceCookie("aoa_profile_selfie");
      if (pr.useSelfie !== false && ck.useSelfie && sc && typeof sc.selfie === "string") v = sc.selfie;
    }
    return /^data:image\//i.test(v) ? v : "";
  }
  function prepareFaceThumb() {
    try {
      var v = localSelfie();
      if (!v) return;
      if (v.length <= 3000) { faceThumb = { src: v, value: v, loading: false }; return; }
      if (faceThumb.src === v) return;
      faceThumb = { src: v, value: "", loading: true };
      var state = faceThumb, im = new Image();
      im.onload = function () {
        try {
          var c = document.createElement("canvas"); c.width = 64; c.height = 64;
          var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 64, 64); x.drawImage(im, 0, 0, 64, 64);
          state.value = c.toDataURL("image/webp", .8); state.loading = false;
        } catch (e) { state.value = v.length <= 48000 ? v : ""; state.loading = false; }
      };
      im.onerror = function () { state.loading = false; };
      im.src = v;
    } catch (e) {}
  }
  function carryFaceToLink(e) {
    try {
      var a = e.target && e.target.closest ? e.target.closest("a[href]") : null;
      if (!a) return;
      var u = new URL(a.href, location.href);
      if (!/^https?:$/.test(u.protocol) || u.origin === location.origin || /\.vcf$/i.test(u.pathname)) return;
      if (!/(^|\.)onrender\.com$|^localhost$|^127\.0\.0\.1$/.test(u.hostname)) return;
      if (/\/(friend|tv)(\/|$)/.test(u.pathname)) return;
      var privateLink = /[#&]aoaw=/.test(u.hash) || a.classList.contains("launch-btn") || !!(a.dataset && a.dataset.launch);
      if (!privateLink) return;
      var pr = lsGet(PROFILE_KEY, {}) || {}, cf = lsGet(FACE_KEY, null), w = lsGet("aoa_wallet_mock_v1", {}) || {};
      var nm = name(), own = walletOwner();
      if (cf && cf.name && cf.name !== nm) cf = null;
      var c = { hub: isHub, name: nm, owner: own, sprite: (cf && cf.sprite) || pr.sprite || w.sprite || "" };
      if (own) c.balance = liveTotalChips();
      else if (lsGet(FACE_KEY, null)) c.clearOwner = true;
      var sf = localSelfie();
      if (sf) c.selfie = sf.length <= 3000 ? sf : (faceThumb.src === sf && faceThumb.value ? faceThumb.value : (sf.length <= 48000 ? sf : ""));
      var g = lsGet("pf_profile_v1", null) || lsGet("ap_profile_v1", null);
      if (!c.selfie && g && typeof g === "object") {
        if (g.kind === "photo" && typeof g.data === "string" && g.data.length <= 48000) c.selfie = g.data;
        else if (g.kind === "char") c.sprite = g.key;
        else if (g.kind === "emoji") c.sprite = "emoji:" + g.emoji;
      }
      var hash = u.hash.replace(/[#&]aoaf=[^&]*/, "");
      if (hash && hash.charAt(0) !== "#") hash = "#" + hash;
      var enc = btoa(unescape(encodeURIComponent(JSON.stringify(c)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      u.hash = (hash && hash !== "#" ? hash + "&" : "#") + "aoaf=" + enc;
      a.href = u.href;
    } catch (err) {}
  }
  window.addEventListener("click", function (e) {
    carryFaceToLink(e);
    if (isHub && e.target && e.target.closest && e.target.closest("a.launch-btn")) syncOwnerDisplay(true);
  }, false);
  window.addEventListener("auxclick", carryFaceToLink, false);

  function addHubDrawerSwitchLink() {
    if (!isHub || isTv) return;
    var dr = document.getElementById("acidWalletDrawer");
    if (!dr || dr.hidden || dr.querySelector("[data-drawer-switch]")) return;
    var pinBtn = dr.querySelector(".aw-pin-toggle, button[data-act='pin-open']");
    var host = pinBtn && pinBtn.parentNode ? pinBtn.parentNode : dr.querySelector(".aw-sheet, .aw-card, .aw-panel");
    if (!host) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("data-drawer-switch", "1");
    btn.setAttribute("data-testid", "drawer-switch-player");
    btn.textContent = "🔄 Sign in / Switch player";
    btn.style.cssText = "display:inline-block;margin:6px auto 2px;background:none;border:0;color:#9fe8ff;text-decoration:underline;font-weight:800;font-size:13px;cursor:pointer;padding:4px 8px";
    if (pinBtn && pinBtn.nextSibling) host.insertBefore(btn, pinBtn.nextSibling);
    else if (pinBtn) host.appendChild(btn);
    else host.appendChild(btn);
  }
  function placeGamePill(btn) {
    // Keep clear of top-right sound/settings/pause buttons, bottom hands, tickers and the big Bingo ball.
    var rightPad = 8;
    try {
      var vw = window.innerWidth || 390;
      var els = document.querySelectorAll("button, a, [data-testid='btn-volume-pill'], #hubSoundBar, .top-actions, .hdr-actions");
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el === btn || el.offsetParent === null) continue;
        var r = el.getBoundingClientRect();
        if (r.width < 16 || r.height < 16) continue;
        if (r.top < 54 && r.right > vw * 0.52) {
          var occ = Math.ceil(vw - r.left) + 8;
          if (occ > rightPad && occ < vw - 110) rightPad = occ;
        }
      }
    } catch (e) {}
    btn.style.right = rightPad + "px";
  }
  function openGameWalletModal() {
    var m = document.getElementById("aoaGameWalletModal");
    if (!m) {
      m = document.createElement("div");
      m.id = "aoaGameWalletModal";
      m.setAttribute("data-testid", "game-wallet-modal");
      m.style.cssText = "position:fixed;inset:0;z-index:99995;background:rgba(0,0,0,.68);display:flex;align-items:center;justify-content:center;padding:14px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif";
      m.innerHTML = '<div role="dialog" aria-label="Your Wallet" style="width:min(390px,100%);max-height:90vh;overflow:auto;box-sizing:border-box;padding:16px;border-radius:18px;background:linear-gradient(160deg,#1b1240,#0d1b36);border:2px solid #ffd23f;color:#fff;box-shadow:0 12px 36px rgba(0,0,0,.65);position:relative">' +
        '<button type="button" data-gwm-close data-testid="game-wallet-close" aria-label="Close" style="position:absolute;top:10px;right:10px;width:34px;height:34px;border-radius:999px;border:2px solid rgba(255,255,255,.35);background:rgba(0,0,0,.35);color:#fff;font-size:16px;font-weight:900;cursor:pointer">✕</button>' +
        '<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">' +
          '<div data-gwm-av style="width:52px;height:52px;border-radius:50%;border:2px solid #ffd23f;background:#122446;display:flex;align-items:center;justify-content:center;font-size:24px;overflow:hidden;flex:0 0 auto">💳</div>' +
          '<div style="min-width:0;flex:1">' +
            '<div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#9fe8ff;font-weight:800">Player Wallet</div>' +
            '<div data-gwm-name style="font-size:20px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Walk-in Guest</div>' +
            '<div data-gwm-code style="font-size:11px;opacity:.72"></div>' +
          '</div>' +
        '</div>' +
        '<div style="background:linear-gradient(180deg,#143a24,#0a2215);border:2px solid #59d96b;border-radius:14px;padding:10px 12px;text-align:center;margin-bottom:10px">' +
          '<div data-gwm-chips data-testid="game-wallet-modal-chips" style="font-size:28px;font-weight:900;color:#8bff98;line-height:1.1">5,000</div>' +
          '<div style="font-size:11px;letter-spacing:.08em;font-weight:800;opacity:.9;margin-top:2px">ACID TOKENS · FUN PLAY ONLY</div>' +
          '<div style="font-size:11px;opacity:.72;margin-top:2px">One wallet for the Hub and every game</div>' +
        '</div>' +
        '<div data-gwm-signin></div>' +
      '</div>';
      m.addEventListener("click", function (ev) { if (ev.target === m || (ev.target && ev.target.closest && ev.target.closest("[data-gwm-close]"))) m.style.display = "none"; });
      document.body.appendChild(m);
    }
    var nm = walletDisplayName();
    m.querySelector("[data-gwm-name]").textContent = nm;
    m.querySelector("[data-gwm-code]").textContent = walletOwner() ? "Owner" : (myCode() ? ("Code: " + myCode()) : "Saved on this phone");
    m.querySelector("[data-gwm-chips]").textContent = fmtNum(liveTotalChips());
    paintWalletFace(m);
    var slot = m.querySelector("[data-gwm-signin]");
    if (!slot.querySelector(".aoaSignin")) {
      slot.innerHTML = signinHtml("game-wallet");
      pwPaint();
    }
    m.style.display = "flex";
  }
  function paintGamePill() {
    if (isHub || isTv || !document.body) return;
    var btn = document.getElementById("aoaGameWalletPill");
    if (!btn) {
      btn = document.createElement("button");
      btn.type = "button";
      btn.id = "aoaGameWalletPill";
      btn.setAttribute("data-testid", "game-wallet-pill");
      btn.setAttribute("aria-label", "Open your wallet");
      btn.style.cssText = "position:fixed;top:max(6px,env(safe-area-inset-top));right:8px;z-index:9000;display:inline-flex;align-items:center;gap:5px;height:28px;padding:2px 9px;border-radius:999px;border:1.5px solid #ffd23f;background:rgba(16,10,40,.9);color:#ffd23f;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;font-weight:900;line-height:1;box-shadow:0 2px 10px rgba(0,0,0,.45);cursor:pointer;backdrop-filter:blur(4px);white-space:nowrap";
      btn.innerHTML = '<span aria-hidden="true" style="font-size:13px">💳</span><span data-gwp-chips>5,000</span>';
      btn.addEventListener("click", function (ev) { ev.preventDefault(); ev.stopPropagation(); openGameWalletModal(); });
      document.body.appendChild(btn);
    }
    var wel = document.getElementById("aoaWelcome");
    var welOpen = !!(wel && wel.offsetParent !== null && getComputedStyle(wel).display !== "none");
    btn.style.display = welOpen ? "none" : "inline-flex";
    var chips = liveTotalChips();
    var txt = fmtNum(chips);
    var sp = btn.querySelector("[data-gwp-chips]");
    if (sp && sp.textContent !== txt) sp.textContent = txt;
    var own = walletOwner();
    var ownLabel = btn.querySelector("[data-gwp-owner]");
    if (own && !ownLabel) {
      ownLabel = document.createElement("span"); ownLabel.setAttribute("data-gwp-owner", "1");
      ownLabel.textContent = "Gav 👑"; btn.insertBefore(ownLabel, sp);
    } else if (!own && ownLabel) ownLabel.remove();
    var icon = btn.firstElementChild;
    if (icon) icon.style.display = own ? "none" : "";
    btn.style.flexDirection = own ? "column" : "row";
    btn.style.justifyContent = "center";
    btn.style.gap = own ? "0" : "5px";
    btn.style.height = own ? "32px" : "28px";
    btn.style.padding = own ? "2px 7px" : "2px 9px";
    if (ownLabel) ownLabel.style.cssText = "font-size:10px;line-height:12px";
    if (sp) { sp.style.fontSize = own ? "11px" : ""; sp.style.lineHeight = own ? "13px" : ""; }
    var nm = own ? "Gav 👑" : name();
    btn.setAttribute("aria-label", (nm ? nm + ", " : "") + txt + " tokens. Open your wallet");
    btn.title = (nm ? nm + " · " : "") + txt + " Acid Tokens — tap for wallet & sign-in";
    placeGamePill(btn);
    var modal = document.getElementById("aoaGameWalletModal");
    if (modal && modal.style.display !== "none") {
      var mc = modal.querySelector("[data-gwm-chips]");
      if (mc && mc.textContent !== txt) mc.textContent = txt;
      var mn = modal.querySelector("[data-gwm-name]");
      var display = walletDisplayName();
      if (mn && mn.textContent !== display) mn.textContent = display;
      var code = modal.querySelector("[data-gwm-code]");
      var codeTxt = own ? "Owner" : (myCode() ? ("Code: " + myCode()) : "Saved on this phone");
      if (code && code.textContent !== codeTxt) code.textContent = codeTxt;
      var signed = modal.querySelector("[data-pw-in]");
      if (signed) {
        var signedText = own && name() && name() !== "Gav" ? "Player account: " + name() : "You're in as " + (name() || "you");
        if (signed.textContent !== signedText) signed.textContent = signedText;
      }
      paintWalletFace(modal);
    }
  }

  function boot() {
    if (pendingToken) {
      openRemember(pendingToken).then(function (ok) {
        if (ok) { try { sessionStorage.setItem("aoa_remember_opened_v1", "1"); } catch (e) {} location.reload(); }
        else { claim(true); }
      });
      return;
    }
    claim(true);
    syncOwnerDisplay(true);
    setInterval(function () { syncOwnerDisplay(false); }, 600);
    paintGamePill(); addHubDrawerSwitchLink(); prepareFaceThumb();
    setInterval(function () { claim(false); paintAll(); fillBackup(); ownerPanel(); ownerExtras(); syncHubProfile(); pwPaint(); addWelcomePassword(); paintGamePill(); addHubDrawerSwitchLink(); prepareFaceThumb(); }, 600);
    if (window.MutationObserver) new MutationObserver(function () { gateLink(); addWelcomePassword(); }).observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener("aoa-welcome-done", function () { setTimeout(function () { claim(true).then(function () { setTimeout(offerRemember, 800); }); }, 50); });
    window.addEventListener("aoa-profile-change", function () { setTimeout(function () { claim(true); }, 50); });
  }
  window.__aoaWalletCode = { claim: claim, restore: restore, code: myCode, key: myKey, openRestore: openRestore };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
