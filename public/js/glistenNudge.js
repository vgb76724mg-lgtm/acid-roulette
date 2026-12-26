// AOA glisten-then-nudge helper (Gavin's two-step rule, 26 Dec 2026, JS47)
// Step 1: first tap on a blocked / disabled control quietly glistens the control(s) the player CAN use now (no text).
// Step 2: a repeat tap (2+) on a blocked control while still in the same state keeps the glisten AND shows a soft
//         ghosted floating text nudge for ~2s. Plain DOM, no dependencies. Fun-play only.
(function (global) {
  if (global.aoaGlistenNudge) return;
  var GLISTEN_MS = 2800;
  var NUDGE_MS = 2000;
  var tries = 0;
  var stateKey = null;
  var glistened = [];
  var glistenTimer = null;
  var nudgeTimer = null;

  var CSS = [
    ".aoaGlisten{position:relative!important;outline:3px solid rgba(255,226,140,.95)!important;outline-offset:1px;",
    "box-shadow:0 0 0 3px rgba(255,226,140,.55),0 0 18px rgba(255,210,63,.85),0 0 24px rgba(45,243,255,.55)!important;",
    "animation:aoaGlistenGlow 1.05s ease-in-out infinite alternate!important;z-index:2}",
    ".aoaGlisten>.aoaGlistenSheen{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;z-index:6}",
    ".aoaGlisten>.aoaGlistenSheen::after{content:\"\";position:absolute;top:-30%;bottom:-30%;width:46%;left:-70%;",
    "background:linear-gradient(105deg,rgba(255,255,255,0) 0%,rgba(255,255,255,.25) 35%,rgba(255,250,225,.95) 50%,rgba(140,246,255,.55) 64%,rgba(255,255,255,0) 100%);",
    "transform:skewX(-18deg);animation:aoaGlistenSweep 1.8s ease-in-out infinite}",
    "@keyframes aoaGlistenSweep{0%{left:-70%}60%{left:130%}100%{left:130%}}",
    "@keyframes aoaGlistenGlow{from{filter:brightness(1)}to{filter:brightness(1.16)}}",
    ".aoaGhostNudge{position:fixed;left:50%;bottom:24%;transform:translateX(-50%);z-index:99990;pointer-events:none;",
    "max-width:calc(100vw - 24px);width:max-content;padding:2px 6px;text-align:center;white-space:normal;",
    "font:900 19px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;letter-spacing:.02em;color:rgba(255,248,222,.94);",
    "background:transparent!important;border:0!important;box-shadow:none!important;",
    "text-shadow:0 2px 8px rgba(0,0,0,.95),0 0 12px rgba(0,0,0,.85),0 0 14px rgba(255,210,63,.5);",
    "animation:aoaGhostPop .26s cubic-bezier(.2,1.4,.4,1) both}",
    "@keyframes aoaGhostPop{from{opacity:0;transform:translateX(-50%) translateY(10px) scale(.88)}to{opacity:1;transform:translateX(-50%) translateY(0) scale(1)}}",
    "@media (max-width:370px){.aoaGhostNudge{font-size:16px}}",
    "@media (prefers-reduced-motion:reduce){.aoaGlisten,.aoaGlisten>.aoaGlistenSheen::after,.aoaGhostNudge{animation:none!important}}"
  ].join("");

  function ensureCss() {
    if (document.getElementById("aoaGlistenNudgeCss")) return;
    var s = document.createElement("style");
    s.id = "aoaGlistenNudgeCss";
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function toEls(targets) {
    if (!targets) return [];
    if (typeof targets === "function") targets = targets();
    if (!targets) return [];
    if (typeof targets === "string") targets = Array.prototype.slice.call(document.querySelectorAll(targets));
    if (targets instanceof Element) targets = [targets];
    return Array.prototype.slice.call(targets).filter(function (el) {
      return el instanceof Element && el.isConnected && !el.disabled && el.getAttribute("aria-disabled") !== "true";
    });
  }

  function clearGlisten() {
    glistened.forEach(function (el) {
      el.classList.remove("aoaGlisten");
      var sh = el.querySelector(":scope > .aoaGlistenSheen");
      if (sh) sh.remove();
    });
    glistened = [];
  }

  function hideNudge() {
    if (nudgeTimer) { clearTimeout(nudgeTimer); nudgeTimer = null; }
    var el = document.getElementById("aoaGhostNudge");
    if (el) el.remove();
  }

  function showNudge(text, anchor) {
    if (!text) return;
    hideNudge();
    var el = document.createElement("div");
    el.id = "aoaGhostNudge";
    el.className = "aoaGhostNudge";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.dataset.testid = "aoa-ghost-nudge";
    el.textContent = text;
    document.body.appendChild(el);
    if (anchor && anchor.getBoundingClientRect) {
      var r = anchor.getBoundingClientRect();
      if (r.height) {
        var above = r.top > window.innerHeight * 0.3;
        var y = above ? r.top - 12 : r.bottom + 12;
        el.style.bottom = "auto";
        el.style.top = Math.round(above ? Math.max(8, y - el.offsetHeight) : Math.min(window.innerHeight - el.offsetHeight - 8, y)) + "px";
      }
    }
    nudgeTimer = setTimeout(hideNudge, NUDGE_MS);
  }

  function reset() {
    tries = 0;
    stateKey = null;
    if (glistenTimer) { clearTimeout(glistenTimer); glistenTimer = null; }
    clearGlisten();
    hideNudge();
  }

  /** opts: { key, targets, message, anchor } -> returns the blocked-tap count in this state (1 = glisten only). */
  function blockedTap(opts) {
    opts = opts || {};
    ensureCss();
    var key = String(opts.key == null ? "" : opts.key);
    if (key !== stateKey) { tries = 0; stateKey = key; clearGlisten(); hideNudge(); }
    tries += 1;
    clearGlisten();
    toEls(opts.targets).forEach(function (el) {
      el.classList.add("aoaGlisten");
      var sh = document.createElement("span");
      sh.className = "aoaGlistenSheen";
      sh.setAttribute("aria-hidden", "true");
      el.appendChild(sh);
      glistened.push(el);
    });
    if (tries >= 2) showNudge(typeof opts.message === "function" ? opts.message() : opts.message, opts.anchor);
    else hideNudge();
    if (glistenTimer) clearTimeout(glistenTimer);
    glistenTimer = setTimeout(function () { glistenTimer = null; clearGlisten(); }, Math.max(GLISTEN_MS, tries >= 2 ? NUDGE_MS + 600 : 0));
    return tries;
  }

  function isBlocked(el) {
    if (!el || !(el instanceof Element)) return false;
    if (el.matches("button:disabled, input:disabled, select:disabled, [aria-disabled='true']")) return true;
    return false;
  }

  /**
   * cfg: {
   *   scope(): root element or null (skip when null),
   *   blocked(target, e): Element | null  -- extra blocked controls (e.g. closed betting mat, uncalled cell),
   *   describe(blockedEl): { key, targets, message, anchor } | null  -- null = ignore this tap
   * }
   */
  function watch(cfg) {
    var lastPointerDown = 0;
    function onPress(e) {
      try {
        var root = cfg.scope ? cfg.scope() : document;
        if (!root) return;
        var t = e.target;
        if (!(t instanceof Element) || !root.contains(t)) return;
        var b = null;
        if (cfg.blocked) b = cfg.blocked(t, e);
        if (!b) {
          var d = t.closest("button:disabled, [aria-disabled='true']");
          if (d && root.contains(d)) b = d;
        }
        if (!b) {
          // a tap on a usable control resets the two-step count
          // (no reset here: games like Bingo handle some blocked taps in their own click handler,
          // and the state key already restarts the count when the situation changes)
          return;
        }
        var info = cfg.describe(b, e);
        if (info) blockedTap(info);
      } catch (err) { /* never break the game */ }
    }
    document.addEventListener("pointerdown", function (e) { lastPointerDown = Date.now(); onPress(e); }, true);
    // Touch fallback: some mobile browsers skip pointer events on disabled buttons, but touchstart still lands on them.
    document.addEventListener("touchstart", function (e) {
      if (Date.now() - lastPointerDown < 700) return;
      var t = e.target;
      if (!(t instanceof Element)) return;
      var d = t.closest("button:disabled, [aria-disabled='true'], .disabled");
      if (!d && !(cfg.blocked && cfg.blocked(t, e))) return;
      onPress(e);
    }, { capture: true, passive: true });
  }

  global.aoaGlistenNudge = { blockedTap: blockedTap, reset: reset, watch: watch, isBlocked: isBlocked, clearGlisten: clearGlisten, hideNudge: hideNudge };
})(window);
