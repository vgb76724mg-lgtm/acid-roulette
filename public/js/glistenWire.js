// Acid Roulette: glisten-then-nudge for blocked bets / buttons (Gavin, 26 Dec 2026, JS47)
(function () {
  var G = window.aoaGlistenNudge;
  if (!G) return;
  function vis(el) { return el && !el.disabled && el.offsetParent !== null; }
  function spinButtons() {
    return ["btnSpin", "handSpin"].map(function (id) { return document.getElementById(id); }).filter(vis);
  }
  function phaseKey() {
    var s = document.getElementById("btnSpin") || document.getElementById("handSpin");
    return s ? (s.textContent || "").trim() + "|" + (s.disabled ? 1 : 0) : "";
  }
  G.watch({
    scope: function () { return document.getElementById("app") || document.body; },
    blocked: function (t) {
      var closed = t.closest(".is-disabled");
      if (closed && t.closest("[data-bet], [data-rt], .is-disabled")) return closed;
      return null;
    },
    describe: function (b) {
      var spins = spinButtons();
      var id = b.id || "";
      if (/spin/i.test(id)) {
        // SPIN itself is blocked while the wheel is spinning: nothing to do but watch
        return { key: "spinning|" + phaseKey(), targets: [], message: "Wheel's spinning — wait for the result!" };
      }
      var anySpin = document.getElementById("btnSpin") || document.getElementById("handSpin");
      if (!spins.length && anySpin && anySpin.disabled) {
        return { key: "spinning|" + phaseKey(), targets: [], message: "No more bets — ball is spinning, watch the wheel!" };
      }
      if (spins.length) {
        var next = /NEXT/i.test(spins[0].textContent || "");
        return { key: "closed|" + id + (b.className || "") + "|" + phaseKey(), targets: spins, message: next ? "Bets are closed — tap NEXT ROUND!" : "Tap SPIN to spin the wheel!" };
      }
      // betting is open but this button has nothing to act on (e.g. UNDO / CLEAR / DOUBLE with no bets)
      var spots = Array.prototype.slice.call(document.querySelectorAll("#feltContainer [data-bet]")).filter(function (x) { return x.offsetParent !== null; }).slice(0, 0);
      var rack = document.getElementById("chipRack");
      var targets = rack && rack.offsetParent !== null ? [rack] : spots;
      var msg = /rebet/i.test(id) ? "No previous bet to repeat — tap a number to place a chip!" : "Place a chip on the table first!";
      return { key: "nobet|" + id + "|" + phaseKey(), targets: targets, message: msg };
    },
  });
})();
