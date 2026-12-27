/* Arcades on Acid — stall-point nudges rollout (Gavin, 27 Dec 2026, JS47).
 * Uses the shared AoaStallNudge layer. Watches the screen for moments where this player has something to do
 * and hasn't acted. After a while (default 10 s, again at 120 s) it gives a gentle nudge:
 * a small, soft, ghosted line of text that fades in and out, plus an occasional quiet voice line.
 * Nudge wording is picked at random from a small set, never the same twice in a row.
 * Voices get rarer as the session goes on. Nothing here changes game rules or blocks any tap.
 * Bingo: never talks over the caller, and never says which numbers are marked or missed.
 */
(function () {
  if (typeof window === "undefined" || window.AoaStallRollout) return;
  var path = location.pathname;
  var GAME = /prize-wheel/.test(path) ? "wheel"
    : /bingo/.test(path) || /bingo/i.test(document.title) ? "bingo"
    : /quiz/i.test(document.title) ? "quiz"
    : /pontoon/i.test(document.title) ? "pontoon"
    : /perpoker|poker/i.test(document.title) ? "poker"
    : /roulette/i.test(document.title) ? "roulette"
    : /hub/i.test(document.title) ? "hub" : null;
  if (!GAME) return;
  var TV = /(^|\/)tv(\.html)?\/?$/.test(path) || /[?&]tv=1/.test(location.search);

  var KEY = "aoa.stallRollout.v1";
  var cfg = { on: true, voice: true, firstS: 10, laterS: 120 };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
  var nudges = 0;
  try { nudges = Number(sessionStorage.getItem("aoa.stallRollout.n") || 0) || 0; } catch (e) {}

  // ---------- helpers ----------
  function vis(el) {
    if (!el || el.hidden) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05;
  }
  function txt(el) { return el ? (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim() : ""; }
  function buttons() { return Array.prototype.filter.call(document.querySelectorAll("button, [role=button], a.btn"), vis); }
  function findBtn(re, notDisabled) {
    var bs = buttons();
    for (var i = 0; i < bs.length; i++) {
      var t = txt(bs[i]) || bs[i].getAttribute("aria-label") || "";
      if (re.test(t) && !(notDisabled && (bs[i].disabled || bs[i].getAttribute("aria-disabled") === "true"))) return bs[i];
    }
    return null;
  }
  function bodyText() { return (document.body.innerText || "").replace(/\s+/g, " "); }
  function byId(id) { var el = document.getElementById(id); return vis(el) ? el : null; }

  // ---------- nudge wording (random, no immediate repeat) ----------
  var WORDS = {
    bingoStart: ["Ready when you are — tap Eyes Down", "Eyes down whenever you're ready", "Fancy a game? Tap Eyes Down"],
    bingoNext: ["Next game whenever you're ready", "Fancy another game?", "Tap when you're ready for the next one"],
    bingoPlay: ["Have a peek at your ticket", "Ticket's waiting when you are", "No rush — check your ticket"],
    quizStart: ["Fancy a quiz? Tap to start", "Ready for a round?", "Tap to start whenever you like"],
    quizAnswer: ["Your answer's waiting", "Have a go when you're ready", "Pick one whenever you like", "No rush — have a guess"],
    quizNext: ["Next round whenever you're ready", "Fancy another round?"],
    pontoonStake: ["Pop your stake on when you're ready", "Stake's waiting for you", "Pick a stake whenever you like"],
    pontoonTurn: ["Twist or stick?", "Your call — twist or stick", "Whenever you're ready"],
    pontoonNext: ["Next hand whenever you're ready", "Fancy another hand?"],
    pokerTurn: ["Your move when you're ready", "Fold, call or raise?", "Your turn — no rush"],
    pokerNext: ["Next hand whenever you're ready", "Fancy another hand?"],
    rouletteBet: ["Pop a chip down when you're ready", "Place your chips whenever you like", "Fancy a spin? Place your chips"],
    rouletteSpin: ["Spin when you're ready", "Ready to spin?", "Give the wheel a spin"],
    wheelPick: ["Pick a wheel whenever you like", "Drum or wheel? Your choice", "Choose your wheel"],
    wheelSpin: ["Give it a spin when you're ready", "Your spin's waiting", "Fancy a spin?", "Whenever you're ready — spin away"],
    wheelAgain: ["You've an extra spin waiting", "One more spin if you fancy it", "Extra spin — whenever you like"],
    wheelClaim: ["Your gift's waiting to be claimed", "Tap to claim your gift"],
    wheelBack: ["Head back whenever you're ready", "All done? Tap back when you like"],
    hubPick: ["Fancy a game? Pick one", "Pick a game whenever you like", "What are we playing?"]
  };
  var lastWord = {};
  function pick(kind) {
    var list = WORDS[kind] || ["Whenever you're ready"];
    var opts = list.filter(function (w) { return w !== lastWord[kind]; });
    if (!opts.length) opts = list;
    var w = opts[Math.floor(Math.random() * opts.length)];
    lastWord[kind] = w;
    return w;
  }

  // ---------- voice (quiet, occasional, rarer over time) ----------
  function voiceChance() { return Math.max(12, 45 - nudges * 5); }
  function soundLevel() {
    try {
      var keys = ["aoa_hub_sound_v1"];
      for (var i = 0; i < keys.length; i++) {
        var s = JSON.parse(localStorage.getItem(keys[i]) || "null");
        if (s && typeof s === "object") { if (s.muted === true) return 0; if (typeof s.volume === "number") return s.volume; }
      }
    } catch (e) {}
    return 0.75;
  }
  function bingoCallerBusy() {
    if (GAME !== "bingo") return false;
    try { if (window.speechSynthesis && speechSynthesis.speaking) return true; } catch (e) {}
    var busy = window.__bingoCallerBusy;
    if (typeof busy === "function") { try { return !!busy(); } catch (e) {} }
    return !!window.__bingoCallerBusy;
  }
  function speak(line) {
    if (!cfg.voice || TV) return;
    var lvl = soundLevel();
    if (lvl <= 0.05) return;
    if (bingoCallerBusy()) return; // never talk over the bingo caller
    try {
      if (!window.speechSynthesis) return;
      var u = new SpeechSynthesisUtterance(line);
      u.lang = "en-GB"; u.rate = 0.95; u.pitch = 1;
      u.volume = Math.min(0.55, 0.25 + lvl * 0.4); // gentle
      speechSynthesis.speak(u);
    } catch (e) {}
  }

  // ---------- stall detection per game ----------
  function stallBingo() {
    var eyes = byId("dockCall");
    var t = eyes ? txt(eyes) : "";
    if (eyes && /eyes down/i.test(t) && !eyes.disabled) return { key: "bingoStart", kind: "bingoStart" };
    if (eyes && /new game|next game|play again/i.test(t) && !eyes.disabled) return { key: "bingoNext|" + t, kind: "bingoNext" };
    var ng = byId("newgame");
    if (ng && !ng.disabled && /new game|again/i.test(txt(ng)) && !eyes) return { key: "bingoNext", kind: "bingoNext" };
    // mid-game: manual calling waiting for Next Ball (host), never about marks
    var nb = byId("next");
    if (nb && vis(nb) && !nb.disabled && eyes && /next ball/i.test(t) === false && /manual/i.test(bodyText()) && false) return null;
    return null;
  }
  function stallQuiz() {
    if (byId("join")) return findBtn(/PLAY ON THIS PHONE|SOLO \+ PUB/i) ? { key: "quizStart", kind: "quizStart" } : null;
    if (byId("wait") && findBtn(/START GAME/i, true)) return { key: "quizStartWait", kind: "quizStart" };
    var pq = byId("pq");
    if (pq) {
      var answered = pq.querySelector(".answer.selected, .answer.locked, .ans.selected, [aria-pressed=true], .picked, .chosen");
      var lock = byId("lockBtn");
      if (answered && lock && !lock.disabled) return { key: "quizLock|" + txt(document.getElementById("pNum")), kind: "quizAnswer" };
      if (!answered) return { key: "quizAnswer|" + txt(document.getElementById("pNum")), kind: "quizAnswer" };
      return null;
    }
    if (byId("pw")) return findBtn(/again|play again|new quiz/i) ? { key: "quizNext", kind: "quizNext" } : null;
    return null;
  }
  function stallPontoon() {
    var b = bodyText();
    if (/place your Acid Chips stake/i.test(b) && findBtn(/START/i, true)) return { key: "pontoonStake|" + b.slice(0, 0), kind: "pontoonStake" };
    if (findBtn(/^(🃏 )?TWIST/i, true) || findBtn(/TWIST/i, true)) {
      if (/your turn/i.test(b) || findBtn(/STICK/i, true)) return { key: "pontoonTurn|" + (txt(document.querySelector('[data-testid="play-hand-total"]')) || ""), kind: "pontoonTurn" };
    }
    var nx = document.querySelector('[data-testid="btn-next-round"]');
    if (vis(nx) && !nx.disabled) return { key: "pontoonNext|" + txt(nx), kind: "pontoonNext" };
    return null;
  }
  function stallPoker() {
    var call = findBtn(/^(CALL|CHECK)/i, true);
    var fold = findBtn(/^FOLD/i, true);
    if (call && fold) return { key: "pokerTurn|" + txt(call) + "|" + txt(document.querySelector('[data-testid="hand-status"]')), kind: "pokerTurn" };
    var deal = document.querySelector('[data-testid="btn-deal"]');
    if (vis(deal) && !deal.disabled) return { key: "pokerNext", kind: "pokerNext" };
    return null;
  }
  function stallRoulette() {
    var spin = document.querySelector('[data-testid="btn-spin"]');
    if (!vis(spin)) return null;
    var total = document.querySelector('[data-testid="total-bet"]');
    var n = total ? parseFloat(txt(total).replace(/[^0-9.]/g, "")) || 0 : 0;
    if (spin.disabled) return null;
    if (n > 0) return { key: "rouletteSpin|" + n, kind: "rouletteSpin" };
    return { key: "rouletteBet", kind: "rouletteBet" };
  }
  function stallWheel() {
    if (byId("viewPicker")) return { key: "wheelPick", kind: "wheelPick" };
    var P = window.AcidPrizeWheelPage;
    if (byId("viewSpin") && (!P || P.spinMode() === "ready")) return { key: "wheelSpin|" + (byId("againBtn") ? "x" : ""), kind: "wheelSpin" };
    if (byId("viewDrum") && (!P || P.drumMode() === "idle")) return { key: "wheelSpin|drum", kind: "wheelSpin" };
    if (byId("viewResult")) {
      var again = byId("againBtn");
      if (again) return { key: "wheelAgain", kind: "wheelAgain" };
      return { key: "wheelBack", kind: "wheelBack" };
    }
    if (byId("viewClaim") && byId("claimBtn")) return { key: "wheelClaim", kind: "wheelClaim" };
    return null;
  }
  function stallHub() {
    if (document.querySelector(".tile.playable")) return { key: "hubPick", kind: "hubPick" };
    return null;
  }
  var DETECT = { bingo: stallBingo, quiz: stallQuiz, pontoon: stallPontoon, poker: stallPoker, roulette: stallRoulette, wheel: stallWheel, hub: stallHub };

  // ---------- pill placement: a clear spot, never over buttons or cards ----------
  function pillHost() { return document.body; }
  var lastKey = null, lastChange = Date.now(), acted = false;
  function poll() {
    var N = window.AoaStallNudge;
    if (!N) return;
    if (!cfg.on) { N.watch(null); return; }
    N.configure({ firstS: cfg.firstS, laterS: cfg.laterS, enabled: true, pills: true, voiceChance: function () { return TV || bingoCallerBusy() ? 0 : voiceChance(); } });
    var s = null;
    try { s = DETECT[GAME](); } catch (e) { s = null; }
    if (!s) { N.watch(null); lastKey = null; return; }
    var word = s.key === lastKey ? null : pick(s.kind);
    if (word) { s.word = word; poll.word = word; }
    lastKey = s.key;
    N.watch({
      key: GAME + "|" + s.key,
      text: poll.word,
      voice: poll.word,
      speak: function (line) { speak(line); },
      pillHost: pillHost(),
      tv: TV,
      onNudge: function () { nudges++; try { sessionStorage.setItem("aoa.stallRollout.n", String(nudges)); } catch (e) {} placePill(); }
    });
  }
  // put the pill where it doesn't cover controls: try a few vertical spots
  function rectOf(sel) {
    var els = document.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) if (vis(els[i])) return els[i].getBoundingClientRect();
    return null;
  }
  function placePill() {
    setTimeout(function () {
      var el = document.getElementById("stallPill");
      if (!el) return;
      el.style.bottom = "auto";
      el.style.whiteSpace = "";
      el.style.left = ""; el.style.right = ""; el.style.transform = ""; el.style.maxWidth = ""; el.style.padding = ""; el.style.fontSize = ""; el.style.lineHeight = "";
      el.classList.remove("stallSide");
      // Fixed clear spots per screen (checked on a 390x844 phone), kept off controls, cards and caller text.
      var anchor = null, above = false;
      if (GAME === "hub") {
        // place5: the gap between the contacts row and the tiles is only ~12px, so sit a slim one-line pill inside it
        var c = rectOf("#hubContactRow"), t = rectOf(".tile.playable");
        el.style.whiteSpace = "nowrap";
        el.style.padding = "0 10px";
        el.style.fontSize = "12px";
        el.style.lineHeight = "1";
        if (c && t) {
          var hh = el.getBoundingClientRect().height || 12;
          var gapMid = (c.bottom + t.top) / 2;
          var tp = Math.round(gapMid - hh / 2);
          if (tp + hh > t.top - 1) tp = Math.round(t.top - 1 - hh);
          if (tp < c.bottom + 1 && c.bottom + hh <= t.top - 1) tp = Math.round(c.bottom + 1);
          el.style.top = tp + "px";
          return;
        }
      } else if (GAME === "bingo") {
        // place5: right of the drum and below the volume / caller buttons, above Eyes Down
        var vol = rectOf(".aoa-vol-btn"), drum = rectOf("#drum"), eyes = rectOf("#dockCall");
        var bubble = rectOf(".callRhyme") || rectOf(".speech") || rectOf(".callerBubble");
        var hb = el.getBoundingClientRect().height || 40;
        var topB = vol ? vol.bottom + 8 : (drum ? drum.top : innerHeight * 0.62);
        // place6: also stay below the caller speech bubble, which reaches further right than the volume button
        if (bubble && bubble.bottom + 6 > topB) topB = bubble.bottom + 6;
        if (eyes && topB + hb > eyes.top - 6) topB = eyes.top - 6 - hb;
        el.style.left = "auto";
        el.style.right = "8px";
        el.style.transform = "none";
        el.style.maxWidth = "46vw";
        el.style.textAlign = "center";
        el.style.top = Math.round(topB) + "px";
        el.classList.add("stallSide");
        return;
      } else if (GAME === "quiz") {
        // place6: lobby nudge sits in the clear band under the bot buttons, not on Switch player
        var bots = rectOf(".pubone") || rectOf(".pubclear");
        var chips = rectOf("#walletPillLobby");
        if (bots && chips && chips.top - bots.bottom > 18) {
          el.style.whiteSpace = "nowrap";
          el.style.fontSize = "14px";
          var hq = el.getBoundingClientRect().height || 18;
          el.style.top = Math.round(bots.bottom + Math.max(2, (chips.top - bots.bottom - hq) / 2)) + "px";
          return;
        }
        anchor = rectOf("#soloStart") || rectOf("#lockBtn") || rectOf("#pAnswers") || rectOf("#againBtn"); above = true;
        if (!anchor) { var st = rectOf("#wait"); if (st) { anchor = st; above = false; } }
      } else if (GAME === "pontoon") {
        // place6: open felt in the middle of the table, clear of seats, cards and the pause button
        var felt = rectOf("canvas") ;
        el.style.top = Math.round(innerHeight * 0.40) + "px";
        return;
      } else if (GAME === "poker") {
        // place6: just above the local seat name, on the lower felt, clear of the seat label and hero cards
        var seat = rectOf(".seat-name");
        var names = document.querySelectorAll(".seat-name");
        var heroTop = null;
        for (var i = 0; i < names.length; i++) {
          if (!vis(names[i])) continue;
          var nr = names[i].getBoundingClientRect();
          if (heroTop == null || nr.top > heroTop) heroTop = nr.top;
        }
        var hp = el.getBoundingClientRect().height || 22;
        if (heroTop != null) { el.style.top = Math.round(heroTop - hp - 10) + "px"; return; }
        anchor = rectOf('[data-testid="hero-fan"]') || rectOf(".hero-fan-peek");
        above = true;
      } else if (GAME === "roulette") {
        // place6: middle of the wheel, clear of the surge bar and spin controls
        var wh = rectOf("#wheelCanvas") || rectOf(".wheel-canvas-wrap");
        var hr = el.getBoundingClientRect().height || 40;
        // place7: keep the whole pill inside the inner green, below the gold hub and above the lower numbers
        if (wh) {
          el.style.maxWidth = Math.round((wh.right - wh.left) * 0.56) + "px";
          hr = el.getBoundingClientRect().height || hr;
          var cy = wh.top + (wh.bottom - wh.top) * 0.635;
          el.style.top = Math.round(cy - hr / 2) + "px";
          return;
        }
        anchor = rectOf(".wheel-action-row"); above = true;
      } else if (GAME === "wheel") {
        anchor = rectOf("#spinBtn") || rectOf("#drumPullBtn") || rectOf("#backBtn"); above = true;
      }
      if (anchor) {
        var h = el.getBoundingClientRect().height || 22;
        var top = above ? anchor.top - h - 8 : anchor.bottom + 8;
        if (top < 4) top = anchor.bottom + 8;
        el.style.top = Math.round(top) + "px";
        return;
      }
      el.style.top = Math.round(innerHeight * 0.5) + "px";
    }, 30);
  }

  // any tap counts as acting
  ["pointerdown", "keydown"].forEach(function (t) {
    document.addEventListener(t, function (ev) {
      var el = ev.target;
      // taps on the welcome card, friend pop-up or contact sheet are not game actions
      if (el && el.closest && el.closest("#aoaWelcome, .aoaWelcome, [data-testid=welcome-card], #aoaFriendPop, .aoaFriendPop, .awwCard, [id^=aww]")) return;
      if (window.AoaStallNudge) window.AoaStallNudge.acted();
    }, true);
  });

  // shared pill style: soft ghosted text, no box
  var css = document.createElement("style");
  css.textContent = "body > .stallPill.stallRoll{position:fixed !important;left:50%;transform:translateX(-50%);z-index:2147483000;pointer-events:none;max-width:86vw;white-space:normal;text-align:center;" +
    "padding:2px 12px;border:none;background:transparent;font:800 16px/1.25 system-ui,-apple-system,sans-serif;color:rgba(255,250,226,.82);" +
    "text-shadow:0 1px 3px rgba(0,0,0,.9),0 0 10px rgba(0,0,0,.7);opacity:0}" +
    "body > .stallPill.stallRoll.show{animation:stallRollIn 2.8s ease both}" +
    "body > .stallPill.stallRoll.stallSide{animation-name:stallRollSide}" +
    "@keyframes stallRollSide{0%{opacity:0;transform:translateY(5px)}14%{opacity:1;transform:none}78%{opacity:.9}100%{opacity:0}}" +
    "@keyframes stallRollIn{0%{opacity:0;transform:translateX(-50%) translateY(5px)}14%{opacity:1;transform:translateX(-50%)}78%{opacity:.9}100%{opacity:0}}";
  document.head.appendChild(css);
  var mo = new MutationObserver(function () { var el = document.getElementById("stallPill"); if (el) el.classList.add("stallRoll"); });
  mo.observe(document.documentElement, { childList: true, subtree: true });

  setInterval(poll, 700);
  window.AoaStallRollout = { game: GAME, cfg: cfg, poll: poll, detect: function () { return DETECT[GAME](); } };
})();
