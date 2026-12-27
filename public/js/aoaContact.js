// Arcades on Acid — Save to Contacts helper for in-app browsers (27 Dec 2026, JS47).
// Normal Safari, SFSafariViewController, and Chrome: does NOTHING — the plain <a href="/arcades-on-acid.vcf">
// stays a native inline vCard link so iOS Safari opens the native Create New Contact card directly.
// In-app WKWebView browsers (X / Twitter, Instagram, Facebook, TikTok, etc. — including bare iOS WKWebViews
// that omit both their app name and "Safari/" from the user agent) often ignore .vcf navigation. There:
//   1. If directShareFirst is true and file Web Share is supported, opens the native iOS Share Sheet
//      synchronously with the prefetched .vcf file (1 tap to Contacts).
//   2. Otherwise (or if Share is blocked), shows a compact ghosted bottom panel (never covering the header)
//      with Open in Safari, Share contact card, Copy Hub link, and a short browser-menu tip.
// Never claims the contact was saved: a website cannot know whether the phone saved it.
(function () {
  "use strict";
  if (window.__aoaContactHelper) return;
  window.__aoaContactHelper = true;

  // ===== AOA CONTACTS CONFIG (adjust here only, JS47) =====
  var AOA_CONTACT_CONFIG = {
    vcfPath: "/arcades-on-acid.vcf",
    contactFileName: "arcades-on-acid.vcf",
    contactTitle: "Arcades on Acid",
    hubUrl: "https://arcades-on-acid-hub.onrender.com/",
    inAppPattern: "Twitter for iPhone|Twitter for iPad|TwitterAndroid|\\bTwitter\\b|Instagram|FBAN|FBAV|FB_IAB|Messenger|Line\\/|Snapchat|MicroMessenger|GSA\\/|LinkedInApp|Pinterest|TikTok|BytedanceWebview|musical_ly|Reddit|WhatsApp|Telegram",
    detectBareIOSWebView: true,  // catches X & other iOS WKWebViews that omit app name AND "Safari/"
    directShareFirst: false,     // 27 Dec 2026: Save to Contacts never opens the Share Sheet (that belongs to Send / Txt a friend)
    showOpenInSafari: true,      // iPhone in-app panel: offer x-safari-https:// link
    showShareCard: false,        // panel: no Share contact card button (Share Sheet is for Send / Txt a friend only)
    showCopyLink: true,          // panel: offer Copy Hub link fallback button
    panelPosition: "bottom",     // "bottom" (keeps header & top row clear) or "top"
    fallbackVcard: [
      "BEGIN:VCARD",
      "VERSION:3.0",
      "N:;Arcades on Acid;;;",
      "FN:Arcades on Acid",
      "ORG:Arcades on Acid",
      "URL:https://arcades-on-acid-hub.onrender.com/",
      "NOTE:Free pub arcade — Bingo, Pub Quiz, Poker, Pontoon, Roulette & On't Graft. Tap the link to pick your game! (JS47)",
      "END:VCARD",
      ""
    ].join("\r\n")
  };
  // =======================================================
  window.__aoaContactConfig = AOA_CONTACT_CONFIG;

  var ua = navigator.userAgent || "";
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var knownInApp = new RegExp(AOA_CONTACT_CONFIG.inAppPattern, "i").test(ua);
  // Real Mobile Safari & SFSafariViewController include "Safari/" in the UA.
  // Third-party iOS browsers include CriOS/FxiOS/EdgiOS/OPiOS.
  // Bare iOS WKWebView (used by X and many iOS apps) has iPhone/iPad + AppleWebKit + NO "Safari/".
  var isBareIOSWebView = !!(
    AOA_CONTACT_CONFIG.detectBareIOSWebView &&
    isIOS &&
    /AppleWebKit/i.test(ua) &&
    !/Safari\//i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua)
  );
  var inApp = knownInApp || isBareIOSWebView;

  var cachedFile = null;
  function makeFallbackFile() {
    try {
      if (typeof File !== "function") return null;
      return new File([AOA_CONTACT_CONFIG.fallbackVcard], AOA_CONTACT_CONFIG.contactFileName, { type: "text/vcard" });
    } catch (e) { return null; }
  }
  function getSyncFile() {
    if (!cachedFile) cachedFile = makeFallbackFile();
    return cachedFile;
  }
  function canShareFile(file) {
    try {
      if (!file || typeof navigator.share !== "function") return false;
      if (typeof navigator.canShare === "function") return !!navigator.canShare({ files: [file] });
      return true;
    } catch (e) { return false; }
  }

  window.__aoaContactEnv = {
    inApp: inApp,
    isIOS: isIOS,
    knownInApp: knownInApp,
    isBareIOSWebView: isBareIOSWebView,
    hasFileShare: canShareFile(getSyncFile())
  };

  if (!inApp) return; // Normal Safari, SFSafariViewController, Chrome: untouched native link.

  function prefetch() {
    try {
      fetch(AOA_CONTACT_CONFIG.vcfPath, { credentials: "same-origin" })
        .then(function (r) { return r.ok ? r.blob() : null; })
        .then(function (b) {
          if (b && typeof File === "function") {
            cachedFile = new File([b], AOA_CONTACT_CONFIG.contactFileName, { type: "text/vcard" });
            window.__aoaContactEnv.hasFileShare = canShareFile(cachedFile);
          }
        })
        .catch(function () {});
    } catch (e) {}
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", prefetch); else prefetch();

  function absVcf(a) {
    try { return new URL(a.getAttribute("href") || AOA_CONTACT_CONFIG.vcfPath, location.href).href; }
    catch (e) { return location.origin + AOA_CONTACT_CONFIG.vcfPath; }
  }
  function safariHref(u) { return "x-safari-" + u.replace(/^http:/i, "https:"); }

  var CSS =
    "#aoaContactHelp{position:fixed;left:50%;transform:translateX(-50%);z-index:9500;width:min(368px,calc(100vw - 20px));box-sizing:border-box;padding:13px 14px 12px;border-radius:18px;background:rgba(14,10,36,.86);border:1.5px solid rgba(255,213,79,.65);box-shadow:0 8px 30px rgba(0,0,0,.65),0 0 20px rgba(255,210,63,.2);color:#fff;font:600 14.5px/1.35 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-align:center;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}" +
    "#aoaContactHelp p{margin:0 26px 10px;color:#fff4d6;text-shadow:0 1px 3px rgba(0,0,0,.85)}" +
    "#aoaContactHelp .achRow{display:flex;gap:8px;flex-wrap:wrap}" +
    "#aoaContactHelp a,#aoaContactHelp button{flex:1 1 130px;display:flex;align-items:center;justify-content:center;gap:5px;min-height:44px;border-radius:13px;border:2px solid rgba(255,213,79,.85);background:rgba(255,255,255,.10);color:#fff;font:800 14.5px/1.15 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;text-decoration:none;cursor:pointer;padding:6px 8px;touch-action:manipulation}" +
    "#aoaContactHelp .achShare{border-color:rgba(124,240,107,.85)}" +
    "#aoaContactHelp .achCopy{flex:1 1 100%;min-height:38px;font-size:13.5px;border-color:rgba(46,230,255,.6);background:rgba(46,230,255,.08)}" +
    "#aoaContactHelp .achClose{position:absolute;top:4px;right:4px;flex:none;min-height:34px;width:34px;border:none;background:transparent;font-size:19px;color:#fff;padding:0}" +
    "#aoaContactHelp small{display:block;margin-top:8px;opacity:.88;font-size:12.5px;font-weight:600;color:#d9d2ff}";

  var outsideHandler = null;
  function closeHelp() {
    var h = document.getElementById("aoaContactHelp");
    if (h) h.remove();
    if (outsideHandler) {
      document.removeEventListener("pointerdown", outsideHandler, true);
      outsideHandler = null;
    }
  }

  function tryShareSync(onFallback) {
    var file = getSyncFile();
    if (!canShareFile(file)) { if (onFallback) onFallback(); return false; }
    try {
      var p = navigator.share({ files: [file], title: AOA_CONTACT_CONFIG.contactTitle });
      if (p && typeof p.catch === "function") {
        p.catch(function (err) {
          // If the player explicitly cancelled the Share Sheet, stay quiet; otherwise show fallback panel.
          if (err && err.name === "AbortError") return;
          if (onFallback) onFallback();
        });
      }
      return true;
    } catch (e) {
      if (onFallback) onFallback();
      return false;
    }
  }

  function copyHubLink(btn) {
    var url = AOA_CONTACT_CONFIG.hubUrl;
    var done = function () {
      btn.textContent = "\u2705 Link copied — paste in Safari";
      setTimeout(function () { if (btn.isConnected) btn.textContent = "\uD83D\uDD17 Copy Hub link for Safari"; }, 2800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(function () { fallbackCopy(url, done); });
    } else {
      fallbackCopy(url, done);
    }
  }
  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      done();
    } catch (e) {}
  }

  function showHelp(vcf) {
    closeHelp();
    if (!document.getElementById("aoaContactHelpCSS")) {
      var st = document.createElement("style");
      st.id = "aoaContactHelpCSS";
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    var h = document.createElement("div");
    h.id = "aoaContactHelp";
    h.setAttribute("role", "dialog");
    h.setAttribute("aria-label", "Save to Contacts");
    h.dataset.testid = "contact-help";
    var appName = /Twitter/i.test(ua) ? "X" : "This in-app";
    var canShare = AOA_CONTACT_CONFIG.showShareCard && canShareFile(getSyncFile());
    var buttons = "";
    if (canShare) {
      buttons += '<button type="button" class="achShare" data-testid="contact-share-card">\uD83D\uDCE4 Share contact card</button>';
    }
    if (isIOS && AOA_CONTACT_CONFIG.showOpenInSafari) {
      buttons += '<a class="achSafari" href="' + safariHref(vcf) + '" data-testid="contact-open-safari">\uD83E\uDDED Open in Safari</a>';
    }
    if (AOA_CONTACT_CONFIG.showCopyLink) {
      buttons += '<button type="button" class="achCopy" data-testid="contact-copy-link">\uD83D\uDD17 Copy Hub link for Safari</button>';
    }
    h.innerHTML =
      '<button type="button" class="achClose" aria-label="Close">\u2715</button>' +
      "<p>" + appName + " browser may block Contacts cards.</p>" +
      '<div class="achRow">' + buttons + "</div>" +
      "<small>Tip: tap \u2022\u2022\u2022 or \u22EE \u2192 Open in Safari, then tap Save to Contacts.</small>";

    // Neon Pub Quiz forces direct body children to position:relative, so lock fixed !important.
    h.style.setProperty("position", "fixed", "important");
    if (AOA_CONTACT_CONFIG.panelPosition === "top") {
      h.style.setProperty("top", "max(12px, env(safe-area-inset-top))", "important");
      h.style.setProperty("bottom", "auto", "important");
    } else {
      h.style.setProperty("top", "auto", "important");
      h.style.setProperty("bottom", "max(16px, env(safe-area-inset-bottom))", "important");
    }
    document.body.appendChild(h);

    h.querySelector(".achClose").onclick = closeHelp;
    var shareBtn = h.querySelector(".achShare");
    if (shareBtn) {
      shareBtn.onclick = function () {
        tryShareSync(function () { shareBtn.textContent = "Use \u2022\u2022\u2022 \u2192 Open in Safari"; });
      };
    }
    var copyBtn = h.querySelector(".achCopy");
    if (copyBtn) copyBtn.onclick = function () { copyHubLink(copyBtn); };

    setTimeout(function () {
      outsideHandler = function (ev) {
        var panel = document.getElementById("aoaContactHelp");
        if (panel && !panel.contains(ev.target)) closeHelp();
      };
      document.addEventListener("pointerdown", outsideHandler, true);
    }, 50);
  }

  function vcfLink(e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href*=".vcf"], a[href^="x-safari-"]') : null;
    if (!a) return null;
    if (a.closest && a.closest("#aoaContactHelp")) return null;
    var href = a.getAttribute("href") || "";
    if (!/\.vcf(\?|#|$)/i.test(href)) return null;
    return a;
  }

  document.addEventListener("click", function (e) {
    var a = vcfLink(e);
    if (!a) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (typeof e.button === "number" && e.button !== 0)) return;
    e.preventDefault();
    var vcf = absVcf(a);
    if (AOA_CONTACT_CONFIG.directShareFirst && canShareFile(getSyncFile())) {
      tryShareSync(function () { showHelp(vcf); });
    } else {
      showHelp(vcf);
    }
  }, true);
})();
