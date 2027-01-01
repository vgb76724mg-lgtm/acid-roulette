// Arcades on Acid — ONE shared player wallet across the Hub and every game (Gavin, 27 Dec 2026 2:31 PM:
// "Wallet should show ( balance ) from all games in the hub !!"; 2:32 PM: "Wallet should function as a \" wallet \" ? For players";
// 2:33 PM: "And ' gold token " fragments " etc"). JS47. Free fun-play tokens only · no cash value.
//
// Isolated layer: it never changes game code. It watches this site's existing wallet record
// (localStorage "aoa_wallet_mock_v1", the Acid Wallet / Bonus Bandit record used by the Hub, Bingo, Blackjack and Quiz,
// and credited by the Txt-3-friends pop-up everywhere) and records every CHANGE as a ledger entry with a unique id.
//   shared value = starting amount + sum of every change made on any site (each site's starting amount counted once).
// Because entries are merged by id (union), refreshing or moving back and forth never duplicates anything.
// The games run on separate onrender.com sites, so the ledger travels by:
//   1) the Hub's small relay (/api/aoa-wallet/<player id>) — works across tabs, e.g. Hub opens a game in a new tab;
//   2) a "#aoaw=" tag added to links between the Hub and the games (fallback if the relay is asleep);
//   3) window.name for same-tab moves (fallback).
// The player id is a random secret made on the phone, never the player name, and never put in shared invite links.
(function () {
  "use strict";
  if (window.__aoaSharedWallet) return;

  // ===== AOA SHARED WALLET CONFIG (adjust here only, JS47) =====
  var HUB_LIVE = "https://arcades-on-acid-hub.onrender.com";
  var HUB_LOCAL = "http://localhost:6482"; // separate local Hub started for this wallet test      // local Hub used while testing on this computer
  var POLL_MS = 2500;                            // how often a page checks the relay
  var WATCH_MS = 400;                            // how often this site's wallet record is checked for changes
  var STORE = "aoa_shared_wallet_v1";             // ledger on this site
  var PID_KEY = "aoa_shared_wallet_pid_v1";       // this site's player id
  var PLAYER_PREF = "aoa_shared_wallet_show_items_v1"; // player Settings dial: show the collectibles line
  var OWNER_CFG = "aoa_shared_wallet_owner_v1";   // owner dials (PIN 4444): { enabled, relay }
  var OWNER_PIN = "4444";
  var WKEY = "aoa_wallet_mock_v1", WCOOKIE = "aoa_wallet_sync";
  var AKEY = "aoa_acid_wallet_v1";               // Hub header Acid Wallet (guest balance mirrors chips)
  var FRIEND_STATE = "aoa_friend_perk_v1", FRIEND_CFG = "aoa_friend_perk_cfg_v1";
  // Numeric wallet fields and their starting amounts (from the Bonus Bandit wallet defaults).
  var FIELDS = { chips: 5000, frags: 5, tokens: 1, pulls: 5, passDays: 0, weekend: 0, banditBankedSpins: 0,
    "bandit.stamps": 0, "bandit.trophies": 0, "bandit.giftPulls": 0, "bandit.meter": 0 };
  // Collectible lists (merged item by item).
  var LISTS = { "bandit.longPasses": 1, prizeWheelPasses: 1, "bandit.gifts": 0, "bandit.receivedGifts": 0 };
  var AOA_HOST = /(^|\.)onrender\.com$|^localhost$|^127\.0\.0\.1$/;
  // ===========================================================

  var isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  var isHub = !!document.querySelector(".hub-shell") || /arcades-on-acid-hub/.test(location.hostname) || (isLocal && /:6472$/.test(location.host));
  var HUB = isLocal ? (lsGet("aoa_hub_local_override_v1", null) || HUB_LOCAL) : HUB_LIVE; // local test override only
  var SITE = (function () {
    var h = location.hostname + " " + (document.title || "");
    if (isHub) return "hub";
    if (/bingo/i.test(h)) return "bingo";
    if (/blackjack/i.test(h)) return "blackjack";
    if (/quiz/i.test(h)) return "quiz";
    if (/pontoon/i.test(h)) return "pontoon";
    if (/perpoker|poker/i.test(h)) return "poker";
    if (/roulette/i.test(h)) return "roulette";
    if (/perp-boy|perp boy/i.test(h)) return "perpboy";
    return "site" + location.host.replace(/[^a-z0-9]/gi, "");
  })();

  function lsGet(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function ownerCfg() { return Object.assign({ enabled: true, relay: true }, lsGet(OWNER_CFG, {}) || {}); }
  function rnd(n) { var a = "abcdefghijkmnpqrstuvwxyz23456789", s = "", i; var buf = new Uint8Array(n); try { crypto.getRandomValues(buf); } catch (e) { for (i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 256); } for (i = 0; i < n; i++) s += a[buf[i] % a.length]; return s; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ---------- this site's wallet record (same cookie merge as the existing wallet code) ----------
  function cookieRead() { try { var m = document.cookie.match(/(?:^|; )aoa_wallet_sync=([^;]*)/); return m ? JSON.parse(decodeURIComponent(m[1])) : null; } catch (e) { return null; } }
  function readWallet() {
    // This site's own record only. (The aoa_wallet_sync cookie is shared by every localhost port, which would
    // mix sites up while testing; on the live sites each game writes localStorage and cookie together.)
    var local = lsGet(WKEY, null);
    return local && typeof local === "object" ? Object.assign({}, local) : null;
  }
  function walletExists() { return !!readWallet() || !!cookieRead(); }
  function writeWallet(S) {
    S.bandit = S.bandit || {};
    S.bandit.rev = (S.bandit.rev || 0) + 1;
    S.bandit.savedAt = Date.now();
    lsSet(WKEY, S);
    try {
      var c = clone(S); delete c.hist;
      var txt = encodeURIComponent(JSON.stringify(c));
      if (txt.length > 3800) { c.gifts = (c.gifts || []).slice(-6); txt = encodeURIComponent(JSON.stringify(c)); }
      document.cookie = WCOOKIE + "=" + txt + "; path=/; max-age=31536000; SameSite=Lax";
    } catch (e) {}
  }
  function getF(S, f) { var p = f.split("."), o = S; for (var i = 0; i < p.length && o; i++) o = o[p[i]]; return o; }
  function setF(S, f, v) { var p = f.split("."), o = S; for (var i = 0; i < p.length - 1; i++) { if (!o[p[i]] || typeof o[p[i]] !== "object") o[p[i]] = {}; o = o[p[i]]; } o[p[p.length - 1]] = v; }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }

  // ---------- ledger ----------
  var L = null;
  function blankLedger(pid) { return { v: 1, pid: pid, linked: false, e: {}, sh: {}, sd: {}, li: {}, ls: {}, lsd: {}, fr: {}, fx: 0, seq: 0 }; }
  function loadLedger() {
    var pid = lsGet(PID_KEY, null);
    if (!pid || typeof pid !== "string") { pid = rnd(22); lsSet(PID_KEY, pid); }
    var s = lsGet(STORE, null);
    if (!s || typeof s !== "object" || s.pid !== pid) s = blankLedger(pid);
    ["e", "sh", "sd", "li", "ls", "lsd", "fr"].forEach(function (k) { if (!s[k] || typeof s[k] !== "object") s[k] = {}; });
    s.seq = s.seq || 0; s.fx = s.fx || 0;
    return s;
  }
  function saveLedger() { lsSet(STORE, L); }
  function newId() { L.seq++; return SITE + "-" + L.pid.slice(0, 6) + "-" + Date.now().toString(36) + "-" + L.seq + "-" + rnd(3); }

  // Merge another copy of THIS player's ledger (union by entry id). Returns true if anything new arrived.
  function mergeLedger(o) {
    if (!o || typeof o !== "object") return false;
    var changed = false, k;
    if (o.e) for (k in o.e) if (!L.e[k] && o.e[k] && typeof o.e[k].d === "number" && FIELDS[o.e[k].f] !== undefined) { L.e[k] = { f: o.e[k].f, d: o.e[k].d }; changed = true; }
    if (o.li) for (k in o.li) {
      var it = o.li[k]; if (!it || !LISTS.hasOwnProperty(it.l)) continue;
      var cur = L.li[k];
      if (!cur) { L.li[k] = { l: it.l, v: it.v, gone: !!it.gone }; changed = true; }
      else {
        if (it.gone && !cur.gone) { cur.gone = true; changed = true; }
        // gift status only moves forward (sent -> claimed / returned)
        if (it.v && cur.v && it.v.status && cur.v.status === "sent" && it.v.status !== "sent") { cur.v = it.v; changed = true; }
        if (it.v && cur.v && it.v.thanked && !cur.v.thanked) { cur.v = Object.assign({}, cur.v, { thanked: true }); changed = true; }
      }
    }
    if (typeof o.fx === "number" && o.fx > (L.fx || 0)) { L.fx = o.fx; changed = true; }
    if (o.m && typeof o.m === "string" && !L.m) { L.m = o.m; changed = true; }
    if (o.n && typeof o.n === "string" && L.n !== o.n && !playerNameLocal()) { L.n = o.n.slice(0, 16); changed = true; }
    if (o.pass && typeof o.pass === "object") {
      var rk = { free: 0, bronze: 1, silver: 2, gold: 3 };
      if (!L.pass || (rk[o.pass.level] || 0) > (rk[L.pass.level] || 0)) { L.pass = o.pass; changed = true; }
    }
    if (o.fr) for (k in o.fr) { var n = Math.max(0, Math.round(Number(o.fr[k]) || 0)); if (!(L.fr[k] >= n)) { L.fr[k] = n; changed = true; } }
    return changed;
  }

  function sharedValue(f) {
    var t = FIELDS[f], k;
    for (k in L.e) if (L.e[k].f === f) t += L.e[k].d;
    return Math.max(0, Math.round(t));
  }
  function sharedList(name) {
    var out = [], k;
    for (k in L.li) if (L.li[k].l === name && !L.li[k].gone) out.push(L.li[k].v);
    return out;
  }

  // Record changes made on this site since we last looked.
  function observe() {
    var S = readWallet();
    var exists = !!S;
    S = S || {};
    var f;
    for (f in FIELDS) {
      var raw = getF(S, f);
      var cur = raw === undefined || raw === null ? FIELDS[f] : num(raw, FIELDS[f]);
      if (!L.sd[f]) {
        // First look on this site: keep what the player already has here, counting the starting amount once.
        // A site the player never used (no wallet record) contributes nothing.
        L.sd[f] = 1;
        var d0 = exists ? cur - FIELDS[f] : 0;
        if (d0) L.e[newId()] = { f: f, d: d0 };
        L.sh[f] = exists ? cur : FIELDS[f];
        continue;
      }
      if (!exists && raw === undefined) continue;
      var prev = L.sh[f] === undefined ? FIELDS[f] : L.sh[f];
      if (cur !== prev) { L.e[newId()] = { f: f, d: cur - prev }; L.sh[f] = cur; }
    }
    for (var name in LISTS) {
      var arr = getF(S, name); arr = Array.isArray(arr) ? arr : [];
      var keyed = !!LISTS[name];
      if (!L.lsd[name]) {
        L.lsd[name] = 1; L.ls[name] = [];
        arr.forEach(function (v, i) { var id = keyed && v && v.id ? name + ":" + v.id : newId(); L.li[id] = { l: name, v: v, gone: false }; L.ls[name].push(id); });
        continue;
      }
      var seen = L.ls[name] || [];
      var left = arr.map(function (v) { return { v: v, used: false }; });
      var keep = [];
      seen.forEach(function (id) {
        var rec = L.li[id]; if (!rec || rec.gone) return;
        var hit = -1;
        for (var i = 0; i < left.length; i++) {
          if (left[i].used) continue;
          if (keyed ? (left[i].v && rec.v && left[i].v.id === rec.v.id) : JSON.stringify(left[i].v) === JSON.stringify(rec.v)) { hit = i; break; }
        }
        if (hit < 0 && keyed) { // same gift, status changed on this site
          for (var j = 0; j < left.length; j++) if (!left[j].used && left[j].v && rec.v && left[j].v.id === rec.v.id) { hit = j; break; }
        }
        if (hit >= 0) { left[hit].used = true; if (keyed) rec.v = left[hit].v; keep.push(id); }
        else rec.gone = true; // removed on this site (e.g. pass used or gifted)
      });
      left.forEach(function (x) {
        if (x.used) return;
        var id = keyed && x.v && x.v.id ? name + ":" + x.v.id : newId();
        if (L.li[id] && L.li[id].gone) id = newId();
        if (!L.li[id]) L.li[id] = { l: name, v: x.v, gone: false };
        keep.push(id);
      });
      L.ls[name] = keep;
    }
    observeFriend();
  }

  // Txt-3-friends reward: once per player overall. If it was paid on more sites than allowed, take the extras back once.
  function friendRewards() { var s = lsGet(FRIEND_STATE, null); return s ? Math.max(0, Math.round(Number(s.rewards) || 0)) : 0; }
  function observeFriend() {
    var r = friendRewards();
    if (r > (L.fr[SITE] || 0)) L.fr[SITE] = r;
  }
  function dedupeFriend() {
    var cfg = Object.assign({ reward: 10000, maxRewards: 1 }, lsGet(FRIEND_CFG, {}) || {});
    var maxR = Math.max(1, Math.round(Number(cfg.maxRewards) || 1));
    var reward = Math.max(0, Math.round(Number(cfg.reward) || 0));
    var total = 0, k;
    for (k in L.fr) total += L.fr[k];
    var extra = Math.max(0, total - maxR) - (L.fx || 0);
    if (extra > 0 && reward > 0) {
      L.e[newId()] = { f: "chips", d: -extra * reward };
      L.fx = (L.fx || 0) + extra;
      try { if (window.AcidWallet && !window.AcidWallet.isOwner()) window.AcidWallet.addTokens(-extra * reward); } catch (e) {}
    }
  }

  // Write the shared values into this site's wallet record when they differ.
  function apply() {
    var S = readWallet();
    var exists = !!S;
    var target = {}, f, diff = false;
    for (f in FIELDS) target[f] = sharedValue(f);
    // Combine fragments collected on different sites using the existing rule: 8 fragments = 1 Full Brass Token = 4 pulls.
    var owner = lsGet("aoa_bandit_owner_v1", null) || {};
    var fpt = Math.max(1, Math.floor(Number(owner.fragPerToken) || 8)), ppt = Math.max(0, Math.floor(owner.pullsPerToken === undefined ? 4 : Number(owner.pullsPerToken) || 0));
    if (target.frags >= fpt) {
      var made = Math.floor(target.frags / fpt);
      L.e[newId()] = { f: "frags", d: -made * fpt };
      L.e[newId()] = { f: "tokens", d: made };
      if (ppt) L.e[newId()] = { f: "pulls", d: made * ppt };
      target.frags = sharedValue("frags"); target.tokens = sharedValue("tokens"); target.pulls = sharedValue("pulls");
    }
    var lists = {}, name;
    for (name in LISTS) lists[name] = sharedList(name);
    if (!exists) {
      // Don't create a wallet on a site the player hasn't joined; only bring one in if something was earned elsewhere.
      var any = false;
      for (f in FIELDS) if (target[f] !== FIELDS[f]) any = true;
      for (name in LISTS) if (lists[name].length) any = true;
      if (!any) return false;
      S = {};
    }
    for (f in FIELDS) {
      var raw = getF(S, f);
      var cur = raw === undefined || raw === null ? FIELDS[f] : num(raw, FIELDS[f]);
      if (cur !== target[f] || (raw === undefined && target[f] !== FIELDS[f])) { setF(S, f, target[f]); diff = true; }
      L.sh[f] = target[f];
    }
    for (name in LISTS) {
      var curL = getF(S, name); curL = Array.isArray(curL) ? curL : [];
      if (JSON.stringify(curL) !== JSON.stringify(lists[name]) && (curL.length || lists[name].length)) {
        setF(S, name, clone(lists[name])); diff = true;
      }
      L.ls[name] = Object.keys(L.li).filter(function (id) { return L.li[id].l === name && !L.li[id].gone; });
    }
    if (diff) {
      writeWallet(S);
      saveLedger();
      mirrorHub(target.chips + heldChips);
      try { window.dispatchEvent(new CustomEvent("aoa-shared-wallet", { detail: snapshot() })); } catch (e) {}
      try { window.dispatchEvent(new CustomEvent("aoa-profile-change")); } catch (e) {}
    } else mirrorHub(target.chips + heldChips);
    return diff;
  }

  // ---------- Owner wallet plays like the shared wallet (1 Jan 2027, JS47) ----------
  function ownerPlayMode() {
    var mode = { on: false, at: 0, key: "" };
    if (!L || !L.e) return mode;
    for (var k in L.e) {
      if (k.indexOf("op1-") !== 0) continue;
      var a = k.split("-"), at = Number(a[1]);
      if (at > mode.at || (at === mode.at && k > mode.key)) mode = { on: a[2] === "on", at: at, key: k };
    }
    return mode;
  }
  function localOwner() {
    var aw = lsGet(AKEY, null);
    return !!(aw && aw.ownerRecognised && !aw.guestPreview);
  }
  var tvWalletPage = /^\/tv(\/|$)/.test(location.pathname);
  function preparePlayWallet() {
    // A missing phone wallet is rebuilt from the shared ledger without counting as a loss or a gain.
    if (!readWallet() && !tvWalletPage) {
      var fresh = { chips: sharedValue("chips") };
      // If this is the first observation on this site, start from the default and let apply() reconcile it.
      if (!L.sd.chips) fresh.chips = FIELDS.chips;
      lsSet(WKEY, fresh);
    }
  }
  var ownerRelayReady = false;
  function ownerPending() {
    var aw = lsGet(AKEY, null), mirror = lsGet("aoa_owner_play_mirror_v1", null);
    return !!(isHub && L && ownerPlayMode().on && aw && aw.ownerRecognised && !aw.guestPreview &&
      mirror && mirror.pid === L.pid && typeof aw.ownerBalance === "number" && aw.ownerBalance !== mirror.balance);
  }
  function flushOwnerAdjustment() {
    L = loadLedger();
    if (!ownerPending()) return;
    var aw = lsGet(AKEY, null), mirror = lsGet("aoa_owner_play_mirror_v1", null);
    var delta = Math.round(aw.ownerBalance - mirror.balance);
    if (delta) L.e[newId()] = { f: "chips", d: delta };
    lsSet("aoa_owner_play_mirror_v1", { pid: L.pid, balance: aw.ownerBalance });
    saveLedger();
  }
  function mirrorOwnerPlay() {
    if (!L) return;
    if (!ownerPlayMode().on) {
      if (lsGet("aoa_owner_play_mirror_v1", null)) {
        try { localStorage.removeItem("aoa_owner_play_mirror_v1"); } catch (e) {}
      }
      return;
    }
    if (!ownerRelayReady && ownerCfg().relay) return;
    var aw = lsGet(AKEY, null);
    if (!aw || !aw.ownerRecognised || aw.guestPreview) return;
    var total = walletTotal();
    if (ownerPending()) return;
    var mirror = lsGet("aoa_owner_play_mirror_v1", null);
    if (!mirror || mirror.pid !== L.pid || mirror.balance !== total)
      lsSet("aoa_owner_play_mirror_v1", { pid: L.pid, balance: total });
    if (aw.ownerBalance !== total) {
      aw.ownerBalance = total;
      lsSet(AKEY, aw);
      try { window.dispatchEvent(new Event("aoa-owner-display-change")); } catch (e) {}
    }
    var synced = lsGet("aoa_owner_display_sync_v1", null);
    if (!synced || synced.pid !== L.pid || !synced.owner)
      lsSet("aoa_owner_display_sync_v1", { pid: L.pid, owner: true, balance: total });
  }
  function receiveRelay(j) {
    if (!j || !L) return;
    if (typeof j.held === "number") {
      heldChips = Math.max(0, Math.round(Number(j.held) || 0));
      ownerRelayReady = true;
    } else if (j.ok) ownerRelayReady = true;
    if (j.ledger) {
      L = loadLedger();
      mergeLedger(j.ledger);
      observe();
      // Wallet events can synchronously run another tick; persist merged entries first.
      saveLedger();
      apply();
      saveLedger();
    }
    mirrorOwnerPlay();
    paint(); paintPanel();
  }

  var lastRefillRequest = 0;
  function requestGuestRefill() {
    if (tvWalletPage || localOwner() || ownerPlayMode().on || !L) return;
    if (walletTotal() > 0) return;
    var now = Date.now();
    if (now - lastRefillRequest < 3000) return;
    lastRefillRequest = now;
    refillRequested = true;
  }
  var refillRequested = false;

  // Hub header Acid Wallet (guest view) shows the same shared chips.
  function mirrorHub(chips) {
    mirrorOwnerPlay();
    if (!isHub) return;
    try {
      var a = lsGet(AKEY, null);
      if (window.AcidWallet && window.AcidWallet.isOwner && window.AcidWallet.isOwner()) return;
      if (!a) return; // header wallet not set up yet; nothing to mirror
      a.guest = a.guest || { name: "", balance: 0, saved: false };
      if (Math.round(Number(a.guest.balance) || 0) !== chips) {
        if (window.AcidWallet && window.AcidWallet.setBalance) window.AcidWallet.setBalance(chips);
        else { a.guest.balance = chips; lsSet(AKEY, a); }
      }
    } catch (e) {}
  }

  function snapshot() {
    var o = {};
    for (var f in FIELDS) o[f] = sharedValue(f);
    o.chips = sharedValue("chips") + heldChips;
    o.longPasses = sharedList("bandit.longPasses").length;
    o.prizeWheelPasses = sharedList("prizeWheelPasses").length;
    return o;
  }

  // ---------- carrying the ledger between sites ----------
  function packForCarry() { ensureMember(); notePass(); playerName(); var o = { p: L.pid, e: L.e, li: L.li, fr: L.fr, fx: L.fx || 0, m: L.m, n: L.n || null, pass: L.pass || null }; try { var wk = lsGet("aoa_wallet_key_v1", ""); if (typeof wk === "string" && wk) { o.k = wk; var wc = lsGet("aoa_wallet_code_v1", ""); if (wc) o.c = wc; } } catch (e) {} return o; }
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
  function b64d(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return decodeURIComponent(escape(atob(s))); }
  var NAME_TAG = "AOASW1:";
  function stashName() {
    try { var n = window.name || ""; if (n.indexOf(NAME_TAG) === 0 || !n) window.name = NAME_TAG + JSON.stringify(packForCarry()); } catch (e) {}
  }
  function readName() {
    try { var n = window.name || ""; if (n.indexOf(NAME_TAG) === 0) return JSON.parse(n.slice(NAME_TAG.length)); } catch (e) {}
    return null;
  }
  function readHash() {
    var m = (location.hash || "").match(/[#&]aoaw=([^&]+)/);
    if (!m) return null;
    var out = null;
    try { out = JSON.parse(b64d(m[1])); } catch (e) {}
    try { history.replaceState(history.state, "", location.pathname + location.search + location.hash.replace(/[#&]aoaw=[^&]*/, "").replace(/^&/, "#")); } catch (e) {}
    return out;
  }
  // Adopt a carried ledger if it belongs to this player, or links this site to the player for the first time.
  function acceptCarry(c) {
    if (!c || !c.p) return false;
    if (c.p === L.pid) { L.linked = true; var ch = mergeLedger(c); if (c.m && typeof c.m === "string" && L.m !== c.m && !L.mFromCarry) { L.m = c.m; L.mFromCarry = true; lsSet(MEMBER_KEY, c.m); ch = true; } return ch; }
    if (!L.linked) {
      if (c.m && typeof c.m === "string") { L.m = c.m; L.mFromCarry = true; lsSet(MEMBER_KEY, c.m); }
      // First time this site is reached from the Hub / another game: join that player's wallet, keeping this site's own changes.
      L.pid = c.p; lsSet(PID_KEY, L.pid); L.linked = true;
      mergeLedger(c);
      return true;
    }
    return false; // a different player id on a site already linked: keep players separate
  }

  // Links between the Hub and the games carry the ledger in the # tag (never sent to servers, stripped on arrival).
  function decorate(a) {
    try {
      if (!a || !a.href) return;
      var u = new URL(a.href, location.href);
      if (!/^https?:$/.test(u.protocol) || !AOA_HOST.test(u.hostname) || u.origin === location.origin) return;
      if (/\.vcf$/i.test(u.pathname)) return;
      var base = u.href.replace(/#.*$/, "");
      var oldHash = (u.hash || "").replace(/[#&]aoaw=[^&]*/, "");
      a.href = base + (oldHash && oldHash !== "#" ? oldHash + "&" : "#") + "aoaw=" + b64e(JSON.stringify(packForCarry()));
    } catch (e) {}
  }
  document.addEventListener("click", function (e) { var a = e.target && e.target.closest ? e.target.closest("a[href]") : null; if (a) { tick(); decorate(a); stashName(); } }, true);
  document.addEventListener("pointerdown", function (e) { var a = e.target && e.target.closest ? e.target.closest("a[href]") : null; if (a) decorate(a); }, true);

  // ---------- Hub relay ----------
  var relayOk = null, pushing = false;
  function relayUrl() { return HUB + "/api/aoa-wallet/" + encodeURIComponent(L.pid); }
  function push() {
    if (!ownerCfg().relay || pushing || !window.fetch) return Promise.resolve();
    pushing = true;
    var payload = packForCarry();
    if (refillRequested) { payload.refill = true; refillRequested = false; }
    lastPush = JSON.stringify([L.e, L.li, L.fr]);
    return fetch(relayUrl(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), keepalive: true })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { relayOk = !!j; if (j) receiveRelay(j); if (j && j.ledger && typeof j.ledger.m === "string" && L && L.m !== j.ledger.m) { L.m = j.ledger.m; lsSet(MEMBER_KEY, L.m); saveLedger(); paintPanel(); } saveLedger(); stashName(); })
      .catch(function () { relayOk = false; })
      .then(function () { pushing = false; });
  }
  function pull() {
    if (!ownerCfg().relay || !window.fetch || document.visibilityState === "hidden") return;
    fetch(relayUrl(), { method: "GET", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { relayOk = !!j; if (j) receiveRelay(j); if (j && j.ledger && typeof j.ledger.m === "string" && L && L.m !== j.ledger.m) { L.m = j.ledger.m; lsSet(MEMBER_KEY, L.m); saveLedger(); paintPanel(); } })
      .catch(function () { relayOk = false; });
  }

  // Chips currently sitting on open Pontoon / Poker / Roulette tables (moved out of the ledger while at the table).
  var heldChips = 0;
  function noteHeld(h) { h = Math.max(0, Math.round(Number(h) || 0)); if (h !== heldChips) { heldChips = h; mirrorHub(walletTotal()); paint(); paintPanel(); } }
  function walletTotal() { return sharedValue("chips") + heldChips; }

  // ---------- main loop ----------
  var lastPush = "";
  function tick() {
    if (!ownerCfg().enabled) return;
    L = loadLedger();
    preparePlayWallet();
    flushOwnerAdjustment();
    observe();
    dedupeFriend();
    saveLedger();
    apply();
    saveLedger();
    stashName();
    paint();
    placeGameCards(); paintPanel();
    mirrorOwnerPlay();
    requestGuestRefill();
    var sig = JSON.stringify([L.e, L.li, L.fr]);
    if ((sig !== lastPush || refillRequested) && !pushing) push();
  }


  // ---------- membership card (Gavin, 27 Dec 2026 2:36 PM: "Free, bronze, silver, gold"; 2:37 PM: "Designed into our wallets") ----------
  // Free = no pass · Bronze = Solo Pass (£2) · Silver = Mates Pack (£9.99) · Gold = Pub / Party Pack (£29.99). Mapping adjustable behind owner PIN 4444.
  // Passes are preview only: a preview/demo pass is labelled PREVIEW, never shown as a real purchase.
  var MEMBER_KEY = "aoa_member_public_id_v1";
  var TIER_CFG = "aoa_member_tier_map_v1";
  var TIER_DEFAULT = { solo: "bronze", mates: "silver", party: "gold", guest: "bronze", day: "bronze", weekend: "silver", mate: "silver", vip: "gold" };
  var LEVELS = {
    free:   { label: "FREE",   bg: "linear-gradient(135deg,#3a3f4b,#1d2129)", fg: "#f2f2f2", edge: "#9aa3b2" },
    bronze: { label: "BRONZE", bg: "linear-gradient(135deg,#e0a46a,#9c5a2a 55%,#6e3b17)", fg: "#fff6ea", edge: "#f0c49a" },
    silver: { label: "SILVER", bg: "linear-gradient(135deg,#f4f6f8,#b9c0c9 55%,#7d868f)", fg: "#1d2129", edge: "#ffffff" },
    gold:   { label: "GOLD",   bg: "linear-gradient(135deg,#fff1a8,#f2c230 50%,#b8860b)", fg: "#3a2208", edge: "#fff6c8" }
  };
  var RANK = { free: 0, bronze: 1, silver: 2, gold: 3 };
  function tierMap() { return Object.assign({}, TIER_DEFAULT, lsGet(TIER_CFG, {}) || {}); }
  function ensureMember() {
    if (L.m) return L.m;
    var m = lsGet(MEMBER_KEY, null);
    if (!m || typeof m !== "string") { var a = rnd(8).toUpperCase(); m = "AOA-" + a.slice(0, 4) + "-" + a.slice(4, 8); }
    lsSet(MEMBER_KEY, m);
    L.m = m; return m;
  }
  function notePass() {
    var S = readWallet() || {}, map = tierMap(), best = null;
    function consider(tier, how, at) {
      var lvl = map[String(tier || "").toLowerCase()];
      if (!lvl || !LEVELS[lvl]) return;
      if (!best || RANK[lvl] > RANK[best.level]) best = { level: lvl, tier: String(tier), how: how, at: at || 0 };
    }
    var ap = S.allGamesPass;
    if (ap && typeof ap === "object") consider(ap.tier, (ap.guestCode || ap.tier === "guest") ? "gifted" : "preview", ap.updatedAt);
    (Array.isArray(S.prizeWheelPasses) ? S.prizeWheelPasses : []).forEach(function (p) {
      if (p) consider(p.tier, /^gift/i.test(String(p.source || "")) ? "gifted" : "won", p.at);
    });
    var lp = S.bandit && Array.isArray(S.bandit.longPasses) ? S.bandit.longPasses.length : 0;
    if (lp) consider("vip", "won", 0); else if ((S.weekend || 0) > 0) consider("weekend", "won", 0); else if ((S.passDays || 0) > 0) consider("day", "won", 0);
    if (best) L.pass = best;
    else if (!L.pass || L.pass.src === SITE) L.pass = { level: "free", how: "", tier: "", at: 0, src: SITE };
    if (L.pass && best) L.pass.src = SITE;
  }
  function playerNameLocal() { var p = lsGet("aoa_wallet_profile_v1", null) || {}, w = readWallet() || {}; return p.playerName || w.playerName || ""; }
  function playerName() {
    var p = lsGet("aoa_wallet_profile_v1", null) || {}, w = readWallet() || {};
    var n = p.playerName || w.playerName || "";
    try { if (!n && window.AcidWallet && window.AcidWallet.get) n = window.AcidWallet.get().name || ""; } catch (e) {}
    if (n) { L.n = String(n).slice(0, 16); return L.n; }
    return String(L.n || "Player").slice(0, 16);
  }
  function escHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function cardHtml() {
    var pass = L.pass || { level: "free" }, lv = LEVELS[pass.level] || LEVELS.free;
    var tag = pass.how === "won" ? "WON" : pass.how === "gifted" ? "GIFTED" : pass.how === "preview" ? "PREVIEW" : "";
    return '<div class="aoaMemberCard" data-testid="member-card" data-level="' + pass.level + '" style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin:4px 0 10px;padding:12px 14px;border-radius:14px;background:' + lv.bg + ';color:' + lv.fg + ';border:2px solid ' + lv.edge + ';box-shadow:0 3px 10px #0006;text-align:left">' +
      '<div style="min-width:0"><div style="font-size:11px;letter-spacing:.12em;opacity:.85;font-weight:800">ARCADES ON ACID · MEMBER</div>' +
      '<div style="font-size:19px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" data-testid="member-name">' + escHtml(playerName()) + '</div>' +
      '<div style="font-size:13px;font-weight:800;letter-spacing:.08em" data-testid="member-id">ID ' + escHtml(ensureMember()) + '</div></div>' +
      '<div style="text-align:right;flex:0 0 auto"><div style="font-size:20px;font-weight:900;letter-spacing:.06em" data-testid="member-level">' + lv.label + '</div>' +
      (tag ? '<div style="font-size:11px;font-weight:800;opacity:.9" data-testid="member-how">' + tag + '</div>' : '') + '</div></div>';
  }
  function placeCard(drawer) {
    if (!drawer || !L) return;
    var html = cardHtml();
    var card = drawer.querySelector(".aoaMemberCard");
    if (!card) {
      var tmp = document.createElement("div"); tmp.innerHTML = html; card = tmp.firstChild;
      var head = drawer.querySelector(".aw-head");
      if (head) head.after(card); else drawer.insertBefore(card, drawer.firstChild);
      card.__html = html;
    } else if (card.__html !== html) {
      var t2 = document.createElement("div"); t2.innerHTML = html; var nc = t2.firstChild; nc.__html = html; card.replaceWith(nc);
    }
  }
  // Games: same card inside their existing wallet / profile panels (never floating over play).
  var GAME_PANEL_SEL = ".wcCard, .hwCard, #walletPanel, .wallet-panel, .aoaWalletCard, [data-wallet-panel], #settings .card";
  function placeGameCards() {
    if (isHub || !L) return;
    var panels = document.querySelectorAll(GAME_PANEL_SEL);
    for (var i = 0; i < panels.length; i++) {
      var pnl = panels[i];
      if (pnl.offsetParent === null && pnl.getClientRects().length === 0) continue;
      var html = cardHtml();
      var card = pnl.querySelector(".aoaMemberCard");
      if (!card) { var tmp = document.createElement("div"); tmp.innerHTML = html; card = tmp.firstChild; card.__html = html; pnl.insertBefore(card, pnl.firstChild); }
      else if (card.__html !== html) { var t2 = document.createElement("div"); t2.innerHTML = html; var nc = t2.firstChild; nc.__html = html; card.replaceWith(nc); }
    }
  }

  // ---------- display: simple collectibles line in the Hub wallet ----------
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString("en-GB"); }
  function itemsLine() {
    var s = snapshot(), bits = [];
    bits.push("🥉 " + fmt(s.frags) + "/8 fragments");
    bits.push("🪙 " + fmt(s.tokens) + " brass token" + (s.tokens === 1 ? "" : "s"));
    bits.push("🎰 " + fmt(s.pulls) + " pull" + (s.pulls === 1 ? "" : "s"));
    if (s.banditBankedSpins) bits.push("⭐ " + fmt(s.banditBankedSpins) + " banked spin" + (s.banditBankedSpins === 1 ? "" : "s"));
    var passes = s.passDays + s.weekend + s.longPasses + s.prizeWheelPasses;
    if (passes) bits.push("🎟️ " + fmt(passes) + " pass" + (passes === 1 ? "" : "es"));
    if (s["bandit.trophies"]) bits.push("🏆 " + fmt(s["bandit.trophies"]));
    try { var a = lsGet(AKEY, null); var med = a && Array.isArray(a.ownerMedals) && window.AcidWallet && window.AcidWallet.isOwner && window.AcidWallet.isOwner() ? a.ownerMedals.length : 0; if (med) bits.push("🥇 " + med + " medal" + (med === 1 ? "" : "s")); } catch (e) {}
    return bits.join(" · ");
  }
  function showItems() { return lsGet(PLAYER_PREF, true) !== false; }
  function paint() {
    if (!isHub || !L) return;
    try {
      var chips = walletTotal();
      // Hub profile chip (shown on /tv and non-compact layouts)
      var hc = document.querySelector('[data-testid="hub-wallet-chips"]');
      if (hc) { var t = "🪙 " + fmt(chips) + " Acid Chips"; if (hc.textContent !== t) hc.textContent = t; }
      var drawer = document.querySelector(".aw-card");
      var anchor = drawer && drawer.querySelector(".aw-balance-card");
      placeCard(drawer);
      var line = document.getElementById("aoaSharedItems");
      if (anchor && showItems()) {
        if (!line) { line = document.createElement("div"); line.id = "aoaSharedItems"; line.dataset.testid = "shared-wallet-items"; line.style.cssText = "margin:6px 0 2px;font-size:13px;font-weight:700;line-height:1.5;text-align:center;opacity:.95"; }
        var txt = itemsLine();
        if (line.textContent !== txt) line.textContent = txt;
        if (line.previousSibling !== anchor) anchor.after(line);
      } else if (line && !showItems()) line.remove();
      // small note under the balance: one wallet for every game
      if (anchor && !document.getElementById("aoaSharedNote")) {
        var note = document.createElement("div"); note.id = "aoaSharedNote"; note.dataset.testid = "shared-wallet-note";
        note.style.cssText = "font-size:11px;opacity:.75;text-align:center;margin-top:2px";
        note.textContent = "One wallet for the Hub and every game";
        (line && line.parentNode ? line : anchor).after(note);
      }
      addSettings(drawer);
    } catch (e) {}
  }
  function addSettings(drawer) {
    if (!drawer || document.getElementById("aoaSharedSettings")) return;
    var box = document.createElement("div"); box.id = "aoaSharedSettings"; box.style.cssText = "margin-top:8px;font-size:13px;text-align:left";
    box.innerHTML = '<label style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="aoaSharedShowItems"' + (showItems() ? " checked" : "") + '> Show fragments, brass tokens &amp; passes</label>';
    var ownerOn = false; try { ownerOn = !!(window.AcidWallet && window.AcidWallet.isOwner && window.AcidWallet.isOwner()); } catch (e) {}
    if (ownerOn) {
      var oc = ownerCfg();
      box.innerHTML += '<div style="margin-top:6px;padding:6px;border:1px dashed #ffd23f;border-radius:8px" data-testid="shared-wallet-owner"><b>🔒 Owner</b><br>' +
        '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="aoaSharedEnabled"' + (oc.enabled ? " checked" : "") + '> Shared wallet across games</label>' +
        '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="aoaSharedRelay"' + (oc.relay ? " checked" : "") + '> Live sync through the Hub</label></div>';
    }
    drawer.appendChild(box);
    box.querySelector("#aoaSharedShowItems").onchange = function (e) { lsSet(PLAYER_PREF, !!e.target.checked); paint(); };
    var en = box.querySelector("#aoaSharedEnabled"), rl = box.querySelector("#aoaSharedRelay");
    if (en) en.onchange = function () { var c = ownerCfg(); c.enabled = en.checked; c.relay = rl ? rl.checked : c.relay; lsSet(OWNER_CFG, c); };
    if (ownerOn && !box.querySelector("#aoaTierMap")) {
      var tm = tierMap();
      var row = document.createElement("div"); row.id = "aoaTierMap"; row.style.cssText = "margin-top:6px;font-size:12px";
      row.innerHTML = '<b>Owner · card levels</b><br>' + [["solo", "Solo Pass"], ["mates", "Mates Pack"], ["party", "Pub / Party Pack"], ["guest", "Guest Pass"], ["day", "Day Pass (won)"], ["weekend", "Weekend Pass (won)"], ["vip", "VIP Pass (won)"]].map(function (x) {
        return '<label style="display:flex;justify-content:space-between;gap:6px;margin:2px 0">' + x[1] + '<select data-tier="' + x[0] + '">' + ["free", "bronze", "silver", "gold"].map(function (l) { return '<option value="' + l + '"' + (tm[x[0]] === l ? " selected" : "") + '>' + l.toUpperCase() + '</option>'; }).join("") + '</select></label>';
      }).join("");
      box.appendChild(row);
      row.querySelectorAll("select").forEach(function (sel) { sel.onchange = function () { var m = lsGet(TIER_CFG, {}) || {}; m[sel.dataset.tier] = sel.value; lsSet(TIER_CFG, m); L.pass = null; tick(); }; });
    }
    if (rl) rl.onchange = function () { var c = ownerCfg(); c.relay = rl.checked; c.enabled = en ? en.checked : c.enabled; lsSet(OWNER_CFG, c); };
  }


  // ---------- wallet panel for games without their own (Pontoon, Poker, Roulette) + membership card everywhere ----------
  // Tap the chip count at the table to open "Your wallet": membership card, total chips across all games, collectibles.
  var CHIP_TAP_SEL = '[data-testid="wallet-chips"], [data-testid="my-stack"], [data-testid="seat-chips"], [data-testid="wallet-tag"], [data-testid="wallet-chip-balance"], #aoaChipBal';
  function panelWanted() { return !isHub; }
  function paintPanel() {
    var pnl = document.getElementById("aoaGameWalletPanel");
    if (!pnl || !L) return;
    var s = snapshot();
    var body = pnl.querySelector(".aoaGWBody");
    var html = '<div style="font-weight:900;letter-spacing:.08em;color:#ffd23f;font-size:14px;text-align:center">👛 YOUR WALLET</div>' + cardHtml() +
      '<div style="font-size:26px;font-weight:900;text-align:center;margin:6px 0 2px" data-testid="game-wallet-total">🪙 ' + fmt(s.chips) + ' Acid Chips</div>' +
      '<div style="font-size:12px;opacity:.8;text-align:center;margin-bottom:6px">One wallet for the Hub and every game</div>' +
      (heldChips ? '<div style="font-size:12px;opacity:.8;text-align:center" data-testid="game-wallet-held">Includes ' + fmt(heldChips) + ' at the tables</div>' : '') +
      '<div style="font-size:13px;font-weight:700;line-height:1.5;text-align:center" data-testid="game-wallet-items">' + itemsLine() + '</div>' +
      '<div style="font-size:11px;opacity:.7;text-align:center;margin-top:6px">Free play-money chips only · no cash value</div>' +
      '<button type="button" class="aoaGWClose" data-testid="game-wallet-close" style="display:block;margin:10px auto 0;min-height:44px;padding:6px 22px;border-radius:12px;border:2px solid #ffd23f;background:#1b1240;color:#ffd23f;font-weight:900;font-size:15px">Close</button>';
    if (body.__html !== html) { body.innerHTML = html; body.__html = html; body.querySelector(".aoaGWClose").onclick = function () { closePanel(); }; }
  }
  function openPanel() {
    var pnl = document.getElementById("aoaGameWalletPanel");
    if (!pnl) {
      pnl = document.createElement("div"); pnl.id = "aoaGameWalletPanel"; pnl.dataset.testid = "game-wallet-panel";
      pnl.style.cssText = "position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:16px";
      var card = document.createElement("div"); card.className = "aoaWalletCard aoaGWBody"; card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "Your wallet");
      card.style.cssText = "width:min(420px,100%);max-height:90vh;overflow:auto;box-sizing:border-box;padding:14px;border-radius:18px;background:linear-gradient(160deg,#1b1240,#0d0826);color:#fff;border:2px solid #ffd23f;box-shadow:0 8px 30px #000a;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif";
      pnl.appendChild(card);
      pnl.addEventListener("click", function (e) { if (e.target === pnl) closePanel(); });
      document.body.appendChild(pnl);
    }
    pnl.style.display = "flex"; tick(); pull(); paintPanel();
  }
  function closePanel() { var pnl = document.getElementById("aoaGameWalletPanel"); if (pnl) pnl.style.display = "none"; }
  document.addEventListener("click", function (e) {
    if (!panelWanted() || !e.target || !e.target.closest) return;
    if (e.target.closest("#aoaGameWalletPanel")) return;
    var hit = e.target.closest(CHIP_TAP_SEL);
    if (!hit) return;
    if (hit.matches('[data-testid="seat-chips"]') && !hit.closest('.seat.me, .seat-me, .me, [data-me="1"], .you, .my-seat, .seat.hero, .pontoon-seat.you')) return;
    openPanel();
  }, false);

  function boot() {
    L = loadLedger();
    var h = readHash(); if (h) acceptCarry(h);
    var n = readName(); if (n) acceptCarry(n);
    tick();
    pull();
    setInterval(tick, WATCH_MS);
    setInterval(pull, POLL_MS);
    window.addEventListener("hashchange", function () { var hh = readHash(); if (hh && acceptCarry(hh)) { saveLedger(); } tick(); pull(); });
    window.addEventListener("pageshow", function () { var nn = readName(); if (nn) acceptCarry(nn); tick(); pull(); });
    window.addEventListener("focus", function () { tick(); pull(); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") { tick(); pull(); } else { tick(); } });
    window.addEventListener("pagehide", function () { tick(); });
    window.addEventListener("aoa-friend-reward", function () { setTimeout(tick, 0); });
    if (window.MutationObserver && isHub) new MutationObserver(function () { paint(); }).observe(document.body, { childList: true, subtree: true });
  }
  window.__aoaSharedWallet = {
    refresh: function () { pull(); },
    ready: function () { return ownerRelayReady; },
    flushOwnerAdjustment: flushOwnerAdjustment,
    ownerAdjustmentPending: ownerPending,
    receive: function (id, j) { if (L && L.pid === id) receiveRelay(j); },
    ownerPlaying: function () { return ownerPlayMode().on; }, snapshot: snapshot, ledger: function () { return L; }, tick: tick, site: SITE, ownerPin: OWNER_PIN, held: function () { return heldChips; }, available: function () { return sharedValue("chips"); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

// ===== AOA TABLE WALLET client layer (OLL-549, 27 Dec 2026, JS47) =====
// Acid Pontoon, Per'poker Face and Acid Roulette: tells the table server which shared wallet this phone uses, so table
// bets and wins come out of / go into the one shared wallet. Also gives those games (and any game without its own
// wallet panel) a wallet panel with the membership card, opened by tapping the chip count at the table.
// Adjustable: PANEL_GAMES, CHIP_TAP_SEL.
(function () {
  "use strict";
  var SW = window.__aoaSharedWallet;
  if (!SW || SW.tableWallet) return;
  var PANEL_GAMES = { pontoon: 1, poker: 1, roulette: 1 };
  var SID_KEY = "aoa_table_sid_v1";
  var held = 0;

  function sid() {
    var s = null;
    try { s = sessionStorage.getItem(SID_KEY); } catch (e) {}
    if (!s || !/^[A-Za-z0-9_-]{4,64}$/.test(s)) {
      s = "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      try { sessionStorage.setItem(SID_KEY, s); } catch (e) {}
    }
    return s;
  }
  function pid() {
    var v = null;
    try { v = JSON.parse(localStorage.getItem("aoa_shared_wallet_pid_v1")); } catch (e) {}
    if (!v || typeof v !== "string") { // table opened before the shared wallet finished starting: use the id carried from the Hub, else make one now
      try { var hm = (location.hash || "").match(/[#&]aoaw=([^&]+)/); if (hm) { var c = JSON.parse(b64d(hm[1])); if (c && typeof c.p === "string") { v = c.p; lsSet(PID_KEY, v); } } } catch (e) {}
    }
    if (!v || typeof v !== "string") {
      try { SW.tick(); } catch (e) {}
      try { v = JSON.parse(localStorage.getItem("aoa_shared_wallet_pid_v1")); } catch (e) {}
    }
    return v;
  }
  function ids() {
    try { SW.tick(); } catch (e) {}
    var out = { aoaPid: pid(), aoaSid: sid() };
    try {
      var aw = JSON.parse(localStorage.getItem("aoa_acid_wallet_v1") || "null");
      if (aw && aw.ownerRecognised && !aw.guestPreview) {
        out.aoaOwnerPlay = { balance: typeof aw.ownerBalance === "number" ? aw.ownerBalance : 200000, carried: true };
      }
      var led = SW.ledger();
      if (led && led.e) {
        var e = {};
        for (var k in led.e) if (led.e[k] && led.e[k].f === "chips") e[k] = led.e[k];
        if (JSON.stringify(e).length < 100000) out.aoaCarry = { e: e };
      }
    } catch (err) {}
    return out;
  }

  if (PANEL_GAMES[SW.site]) {
    sid();
    // Pontoon / Poker: add the wallet ids to the "hello" message.
    try {
      var proto = WebSocket.prototype, origSend = proto.send;
      proto.send = function (data) {
        try {
          if (typeof data === "string" && data.indexOf('"hello"') >= 0 && /\/ws\/(pontoon|poker)/.test(this.url || "")) {
            var m = JSON.parse(data);
            if (m && m.t === "hello") { var i = ids(); Object.assign(m, i); data = JSON.stringify(m); }
          }
        } catch (e) {}
        return origSend.call(this, data);
      };
    } catch (e) {}
    // Roulette: add the wallet ids to room:create / room:join.
    try {
      if (typeof window.io === "function" && !window.io.__aoaTableWallet) {
        var origIo = window.io;
        var wrappedIo = function () {
          var sock = origIo.apply(this, arguments);
          try {
            var origEmit = sock.emit;
            sock.emit = function (ev, payload) {
              if ((ev === "room:create" || ev === "room:join") && payload && typeof payload === "object") {
                var i = ids(); Object.assign(payload, i);
              }
              return origEmit.apply(this, arguments);
            };
          } catch (e) {}
          return sock;
        };
        for (var k in origIo) try { wrappedIo[k] = origIo[k]; } catch (e) {}
        wrappedIo.__aoaTableWallet = true;
        window.io = wrappedIo;
      }
    } catch (e) {}
  }

  // Held chips (on open tables) reported by the Hub relay.
  SW.setHeld = function (h) { h = Math.max(0, Math.round(Number(h) || 0)); if (h !== held) { held = h; SW.repaint && SW.repaint(); } };
  SW.tableWallet = true;
})();
})();

// Soft, temporary wallet messages across the Hub and games (JS47).
(function () {
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function activeTotal() {
    try {
      var sw = window.__aoaSharedWallet;
      var aw = read("aoa_acid_wallet_v1");
      if (sw && sw.ownerPlaying && sw.ownerPlaying() && sw.ready()) return Number(sw.snapshot().chips) || 0;
      if (aw && aw.ownerRecognised && !aw.guestPreview) return Number(aw.ownerBalance) || 0;
      if (sw) return Number(sw.snapshot().chips) || 0;
    } catch (e) {}
    return 0;
  }
  var re = /no chips left|not enough.{0,24}(chips|tokens)|out of chips|no chips in your wallet|you.?re out of chips/i;
  var soft = new WeakMap();
  var nudgeTimer = null, lastNudge = 0;
  function nudge() {
    if (Date.now() - lastNudge < 10000) return;
    lastNudge = Date.now();
    var n = document.getElementById("aoaSoftWalletNudge");
    if (!n) {
      n = document.createElement("div"); n.id = "aoaSoftWalletNudge";
      n.setAttribute("aria-live", "polite");
      n.style.cssText = "position:fixed;left:16px;right:16px;bottom:22%;text-align:center;background:transparent;border:0;box-shadow:none;color:rgba(255,255,255,.85);text-shadow:0 1px 3px rgba(0,0,0,.9);font:500 15px/1.35 system-ui,sans-serif;pointer-events:none;z-index:9001";
      document.body.appendChild(n);
    }
    n.textContent = activeTotal() > 0 ? "Try a smaller bet with the chips you have" : "Fresh fun chips are on their way";
    n.hidden = false;
    clearTimeout(nudgeTimer);
    nudgeTimer = setTimeout(function () { n.hidden = true; }, 3200);
  }
  function restore(el) {
    var old = soft.get(el);
    if (!old) return;
    if (old.css === null) el.removeAttribute("style"); else el.setAttribute("style", old.css);
    soft.delete(el);
  }
  function hide(el) {
    if (!soft.has(el)) soft.set(el, { css: el.getAttribute("style") });
    if (el.style.getPropertyValue("display") !== "none" || el.style.getPropertyPriority("display") !== "important")
      el.style.setProperty("display", "none", "important");
  }
  var rebuySent = new WeakMap();
  function soften() {
    if (!document.body) return;
    var total = activeTotal();
    var buttons = document.querySelectorAll("[data-testid='btn-rebuy'], #btnRebuy");
    for (var j = 0; j < buttons.length; j++) {
      var b = buttons[j];
      if (total <= 0) { restore(b); continue; }
      var visible = !b.hidden && (soft.has(b) || getComputedStyle(b).display !== "none");
      hide(b);
      var isPoker = b.id !== "btnRebuy" && b.id !== "btnHandRebuy" && !/^\s*\+/.test(b.textContent || "");
      if (visible && isPoker && (!rebuySent.has(b) || Date.now() - rebuySent.get(b) > 4000)) {
        rebuySent.set(b, Date.now());
        try { window.__aoaSharedWallet.tick(); } catch (e) {}
        // Server timers move available chips onto the table automatically.
      }
    }
    var nodes = document.querySelectorAll(".toast, #toast, .toast *, .awwErr, [role='alert'], [class*='error'], [class*='Error']");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el === document.getElementById("aoaSoftWalletNudge")) continue;
      if (el.closest("#aoaGameWalletModal, #aoaWelcome, #aoaGameWalletPill")) continue;
      var text = (el.textContent || "").trim();
      if (!text || text.length > 180 || el.children.length > 2 || !re.test(text)) {
        restore(el);
        continue;
      }
      // The soft text replaces harsh wallet error boxes and disappears by itself.
      if (!soft.has(el)) {
        try { window.__aoaSharedWallet.tick(); window.__aoaSharedWallet.refresh(); } catch (e) {}
        nudge();
      }
      hide(el);
      if (el.parentElement && el.parentElement.matches(".toast")) hide(el.parentElement);
    }
  }
  var q = false;
  function bootSoft() {
    if (!document.body) return;
    soften();
    if (window.MutationObserver) new MutationObserver(function (records) {
      var relevant = false;
      for (var i = 0; i < records.length; i++) {
        var t = records[i].target;
        if (t && t.id === "aoaSoftWalletNudge") continue;
        relevant = true; break;
      }
      if (!relevant || q) return;
      q = true;
      setTimeout(function () { q = false; soften(); }, 80);
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    setInterval(soften, 1000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootSoft); else bootSoft();
})();
