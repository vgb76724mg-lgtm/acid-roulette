/* Arcades on Acid — reusable stall-point nudge layer (Gavin, 27 Dec 2026, JS47).
 * Game-agnostic: a game reports which stall point is waiting (a key + short text + optional voice line).
 * If nobody acts, the layer nudges at firstS (default 10 s) and again at laterS (default 120 s).
 * A nudge is a small ghosted text pill, plus the voice line only some of the time.
 * Any change of stall key, the stall clearing, or the player acting stops the nudges and hides the pill.
 *
 * Usage:
 *   AoaStallNudge.watch({ key, text, voice, speak, pillHost, tv })   // call on every render
 *   AoaStallNudge.watch(null)                                       // nothing waiting
 *   AoaStallNudge.acted()                                           // player did something
 *   AoaStallNudge.configure({ firstS, laterS, voiceChance, pills, enabled })
 */
(function () {
  if (typeof window === "undefined" || window.AoaStallNudge) return;
  var opts = { firstS: 10, laterS: 120, voiceChance: 60, pills: true, enabled: true };
  var key = null, timers = [], acted = false, startedAt = 0, cur = null;
  var log = [];
  function clearTimers() { timers.forEach(function (t) { clearTimeout(t); }); timers = []; }
  function hidePill() { var el = document.getElementById("stallPill"); if (el) { el.classList.remove("show"); } }
  function stop() {
    clearTimers(); hidePill();
    if (cur && cur.spoke) { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }
    if (cur) cur.spoke = false;
  }
  function showPill(text, host, tv) {
    if (!opts.pills) return;
    var el = document.getElementById("stallPill");
    if (!el) {
      el = document.createElement("div"); el.id = "stallPill";
      el.setAttribute("aria-hidden", "true");
      (host || document.body).appendChild(el);
    } else if (host && el.parentNode !== host) host.appendChild(el);
    el.className = "stallPill" + (tv ? " stallPillTv" : "");
    el.textContent = text;
    void el.offsetWidth; el.classList.add("show");
  }
  function fire(which) {
    if (acted || !cur || !opts.enabled) return;
    var chance = typeof opts.voiceChance === "function" ? opts.voiceChance() : Number(opts.voiceChance);
    var speakIt = !cur.tv && typeof cur.speak === "function" && !!cur.voice && Math.random() * 100 < chance;
    log.push({ key: cur.key, which: which, at: Math.round(performance.now() - startedAt), spoken: !!speakIt, text: cur.text });
    if (log.length > 40) log.shift();
    if (speakIt) { cur.spoke = true; try { cur.speak(cur.voice); } catch (e) {} }
    // rollout2: the soft ghosted text always shows, so the nudge is visible even when the quiet voice plays
    showPill(cur.text, cur.pillHost, cur.tv);
    if (typeof cur.onNudge === "function") { try { cur.onNudge(which, !!speakIt); } catch (e) {} }
  }
  function watch(stall) {
    if (!stall || !stall.key) { if (key !== null) { key = null; cur = null; stop(); } return; }
    if (stall.key === key) { cur = Object.assign(cur || {}, stall); return; }
    stop();
    key = stall.key; acted = false; startedAt = performance.now();
    cur = Object.assign({ spoke: false }, stall);
    if (!opts.enabled) return;
    var first = Math.max(1, Number(opts.firstS) || 10) * 1000;
    var later = Math.max(1, Number(opts.laterS) || 120) * 1000;
    timers.push(setTimeout(function () { fire("first"); }, first));
    if (later > first) timers.push(setTimeout(function () { fire("later"); }, later));
  }
  function actedNow() { if (key !== null && !acted) { acted = true; stop(); } }
  function configure(o) { Object.assign(opts, o || {}); }
  window.AoaStallNudge = { watch: watch, acted: actedNow, configure: configure, log: log, opts: opts, state: function () { return { key: key, acted: acted }; } };
})();
