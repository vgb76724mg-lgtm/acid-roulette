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
      if (c && typeof c.k === "string" && /^[a-z0-9]{12,64}$/.test(c.k) && typeof c.p === "string") {
        var here = pid();
        var led = lsGet(LEDGER, null);
        var linked = !!(led && led.linked);
        if (!here || here === c.p || !linked) { lsSet(KEY, c.k); if (c.c) lsSet(CODE, c.c); }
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
        if (j.key) lsSet(KEY, j.key);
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
      '<label for="aoaRKey">Your secret key</label><input id="aoaRKey" data-testid="restore-key" autocomplete="off" autocapitalize="off" placeholder="from your wallet">' +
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

  function codeHtml() {
    var c = myCode(), k = myKey();
    if (!c) return "";
    return '<div id="aoaCodeBox" data-testid="wallet-code-box">Your code <b data-testid="wallet-code">' + esc(c) + '</b>' +
      (k ? '<br><span style="opacity:.8">Secret key</span> <b data-testid="wallet-secret" style="font-size:13px">' + esc(k) + '</b>' : '') +
      '<br><button type="button" class="aoaCodeLink" data-restore style="margin-top:4px">Played before? Enter your code</button></div>';
  }
  function putBox(host, before) {
    if (!host) return;
    var old = host.querySelector("#aoaCodeBox");
    var html = codeHtml();
    if (!html) return;
    if (old) { if (old.__h !== html) { var t = document.createElement("div"); t.innerHTML = html; var n = t.firstChild; n.__h = html; old.replaceWith(n); } return; }
    var t2 = document.createElement("div"); t2.innerHTML = html; var n2 = t2.firstChild; n2.__h = html;
    if (before && before.parentNode === host) host.insertBefore(n2, before); else host.appendChild(n2);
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
    if (!card || card.querySelector("[data-restore]")) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "aoaCodeLink"; b.setAttribute("data-restore", "1");
    b.dataset.testid = "gate-restore"; b.textContent = "Played before? Enter your code";
    var play = card.querySelector("#awwPlay");
    if (play) play.after(b); else card.appendChild(b);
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
      '<div style="display:flex;gap:6px;margin-top:6px"><button type="button" id="aoaOwnerLook">Look up</button><button type="button" id="aoaOwnerRestore">New secret key</button></div>' +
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
    box.querySelector("#aoaOwnerPin").onchange = function () { pin(); status(); };
    function show(j, key) {
      if (!j || !j.ok) { out.textContent = j && j.error === "notfound" ? "No wallet with that code." : "Could not look up (check PIN and code)."; return; }
      var w = j.wallet;
      out.innerHTML = "<b>" + esc(w.code) + "</b> · " + esc(w.name || "no name") + " · 🪙 " + w.chips + " chips · version " + w.version + " · " + w.devices + " key(s)" +
        (key ? "<br>New secret key for the player: <b data-testid=wallet-owner-newkey>" + esc(key) + "</b>" : "");
    }
    box.querySelector("#aoaOwnerLook").onclick = function () { ownerPost("/api/aoa-wallet-owner/lookup", { code: box.querySelector("#aoaOwnerCode").value }, pin()).then(function (j) { show(j); }); };
    box.querySelector("#aoaOwnerRestore").onclick = function () { ownerPost("/api/aoa-wallet-owner/restore", { code: box.querySelector("#aoaOwnerCode").value }, pin()).then(function (j) { show(j, j && j.key); }); };
    status();
  }
  function boot() {
    claim(true);
    setInterval(function () { claim(false); paintAll(); ownerPanel(); }, 1500);
    if (window.MutationObserver) new MutationObserver(function () { gateLink(); }).observe(document.documentElement, { childList: true, subtree: true });
    window.addEventListener("aoa-welcome-done", function () { setTimeout(function () { claim(true); }, 50); });
    window.addEventListener("aoa-profile-change", function () { setTimeout(function () { claim(true); }, 50); });
  }
  window.__aoaWalletCode = { claim: claim, restore: restore, code: myCode, key: myKey, openRestore: openRestore };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
