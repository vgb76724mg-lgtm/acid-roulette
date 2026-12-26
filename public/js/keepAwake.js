// AOA Screen Wake Lock keep-awake (Gavin, 26 Dec 2026, JS47): stops phones / TVs dimming mid-game.
// Requests navigator.wakeLock "screen" on the first user tap, and again whenever the page becomes visible.
// Silently does nothing if the browser doesn't support it or refuses the request.
(function () {
  if (window.__aoaKeepAwake) return;
  var lock = null, pending = false, tapped = false;
  function supported() { try { return "wakeLock" in navigator && navigator.wakeLock && typeof navigator.wakeLock.request === "function"; } catch (e) { return false; } }
  function request() {
    if (!supported() || pending || document.visibilityState !== "visible") return;
    if (lock && !lock.released) return;
    pending = true;
    try {
      navigator.wakeLock.request("screen").then(function (l) {
        pending = false; lock = l;
        try { l.addEventListener("release", function () { if (lock === l) lock = null; }); } catch (e) {}
      }, function () { pending = false; });
    } catch (e) { pending = false; }
  }
  function onTap() { tapped = true; request(); }
  document.addEventListener("pointerdown", onTap, true);
  document.addEventListener("touchend", onTap, true);
  document.addEventListener("keydown", onTap, true);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && tapped) request(); });
  window.__aoaKeepAwake = { request: request, held: function () { return !!(lock && !lock.released); } };
})();
