// Arcades on Acid — shared token / coin / subtle seaside fairground & pub game-feel kit (v2).
// 100% original procedural Web Audio: brass token drops, pitch-varied coin clinks, coin cascades,
// vintage pub cash-register bell + metal till drawer ("ka-ching!"), seaside bandit coin-trough payout
// ("dink-dink-dink-dink"), soft felt round-sweep, rare distant glass-collector pint-pot stack,
// gentle fairground bed, and a compact top-right 🔊 volume pill popover. No samples, no borrowed audio.

const VERSION = "aoa-fairground-kit-v3";

function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } }
function jit(span = 0.06) { return 1 + (Math.random() * 2 - 1) * span; }

export function createAoaAudio(opts = {}) {
  const key = opts.storageKey || "aoa_fairground_v1";
  const saved = lsGet(key) || {};
  const state = {
    fairOn: typeof saved.fairOn === "boolean" ? saved.fairOn : !!opts.fairDefault,
    fairVol: typeof saved.fairVol === "number" ? Math.max(0, Math.min(1, saved.fairVol)) : (typeof opts.fairVolDefault === "number" ? opts.fairVolDefault : 0.4),
  };
  const listeners = new Set();
  const log = [];
  let ctx = null, sfxBus = null, fairBus = null, bed = null, unlocked = false, wanted = false, hidden = false;
  let glassTimer = null, glassEnabled = !!opts.glassCollector;
  let sirenTimer = null, sirenFirst = true, sirenEnabled = opts.distantSiren !== false;
  let tillTimer = null, tillFirst = true, tillEnabled = opts.distantTill !== false;
  const stats = { tokenDrop: 0, coinClink: 0, coinCascade: 0, cashDrawer: 0, coinTrough: 0, roundSweep: 0, glassCollector: 0, arcadeSiren: 0, jackpot: 0, distantTill: 0, bedStarts: 0 };

  const muted = () => { try { return opts.isMuted ? !!opts.isMuted() : false; } catch { return false; } };
  const vol = () => { try { const v = opts.getVolume ? Number(opts.getVolume()) : 1; return isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; } catch { return 1; } };

  function ac() {
    if (typeof window === "undefined") return null;
    try {
      const host = opts.getContext ? opts.getContext() : null;
      if (host && host !== ctx) { ctx = host; sfxBus = null; fairBus = null; bed = null; }
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
        ctx = new AC();
      }
      if (!sfxBus || sfxBus.context !== ctx) {
        sfxBus = ctx.createGain(); sfxBus.connect(ctx.destination);
        fairBus = ctx.createGain(); fairBus.gain.value = 0; fairBus.connect(ctx.destination);
      }
      if (ctx.state === "suspended" && unlocked) ctx.resume().catch(() => {});
      return ctx;
    } catch { return null; }
  }

  // ---- synthesis helpers ----
  function partial(freq, dur, gain, when, type = "sine", dest, slideTo) {
    const c = ctx, t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.03);
  }
  function click(dur, gain, when, freq, dest, q = 1.2, filterType = "bandpass") {
    const c = ctx, len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const s = c.createBufferSource(); s.buffer = buf; const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = gain; s.connect(f).connect(g).connect(dest); s.start(c.currentTime + when);
  }
  /** One brass coin/token: inharmonic metallic partials + tiny strike (±6% pitch variation). */
  function brass(when, gain, pitch = 1, dest) {
    const base = (2350 + Math.random() * 350) * pitch * jit(0.06);
    partial(base, 0.16, gain, when, "sine", dest);
    partial(base * 1.47, 0.11, gain * 0.5, when, "sine", dest);
    partial(base * 2.09, 0.07, gain * 0.28, when, "sine", dest);
    partial(base * 0.5, 0.05, gain * 0.25, when, "triangle", dest);
    click(0.012, gain * 0.7, when, 6500, dest);
  }
  function ready() {
    if (muted()) return null;
    const c = ac(); if (!c || c.state !== "running" || vol() <= 0) return null;
    sfxBus.gain.value = vol();
    return c;
  }
  function note(kind) { stats[kind]++; log.push({ kind, at: Date.now() }); if (log.length > 50) log.shift(); }

  const api = {
    version: VERSION,
    stats, log,
    subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
    get fairOn() { return state.fairOn; },
    get fairVol() { return state.fairVol; },
    get bedRunning() { return !!bed; },
    unlock() { unlocked = true; ac(); syncBed(); scheduleGlass(); },

    /** Brass token dropping into the slot: heavy slot "clunk" + token ring + short rattle. */
    playTokenDrop() {
      note("tokenDrop");
      const c = ready(); if (!c) return;
      try {
        partial(190 * jit(0.06), 0.09, 0.22, 0, "sine", sfxBus, 80);
        click(0.02, 0.16, 0, 1400, sfxBus);
        brass(0.035, 0.2, 0.82, sfxBus);
        [0.12, 0.19, 0.245, 0.29, 0.325].forEach((w, i) => brass(w, 0.09 / (1 + i * 0.35), 0.9 + i * 0.04, sfxBus));
      } catch { /* */ }
    },
    /** 2–3 crisp brass coin clinks (bet / ante / small win), ±6% pitch varied. */
    playCoinClink(n = 3) {
      note("coinClink");
      const c = ready(); if (!c) return;
      try { for (let i = 0; i < Math.max(2, Math.min(3, n)); i++) brass(i * 0.085 + Math.random() * 0.015, 0.15, 1 + i * 0.06, sfxBus); } catch { /* */ }
    },
    /** Celebratory coin shower (big pot / Full House / Pontoon / big roulette hit). */
    playCoinCascade(big = true) {
      note("coinCascade");
      const c = ready(); if (!c) return;
      try {
        const count = big ? 18 : 10, span = big ? 1.6 : 0.9;
        for (let i = 0; i < count; i++) brass((i / count) * span + Math.random() * 0.05, big ? 0.12 : 0.1, 0.9 + Math.random() * 0.3, sfxBus);
        [784, 988, 1175, 1568].forEach((f, i) => partial(f, 0.5, 0.05, 0.05 + i * 0.09, "triangle", sfxBus));
      } catch { /* */ }
    },
    /** Vintage pub cash-register bell + sliding metal till drawer ("ka-ching!"). */
    playCashDrawer(distant = false) {
      note(distant ? "distantTill" : "cashDrawer");
      const c = ready(); if (!c) return;
      let out = sfxBus;
      try {
        if (distant) { // soft, far-off pub till chime across the room
          const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1500; lp.Q.value = 0.6;
          const dg = c.createGain(); dg.gain.value = 0.32; lp.connect(dg).connect(out); out = lp;
        }
        const j = jit(0.03);
        // Mechanical latch click + sliding metal drawer rail
        click(0.025, 0.22, 0.0, 1200, out, 2.0);
        click(0.18, 0.14, 0.02, 2400, out, 1.4);
        partial(165 * j, 0.07, 0.16, 0.02, "triangle", out, 92);
        // Crisp brass cash-register bell ("DING!")
        const b = 2637 * j;
        partial(b, 0.85, 0.20, 0.055, "sine", out);
        partial(b * 2.0, 0.55, 0.11, 0.055, "sine", out);
        partial(b * 2.76, 0.35, 0.06, 0.055, "sine", out);
        partial(b * 1.5, 0.42, 0.05, 0.055, "triangle", out);
        // Drawer hits its metal stop + coins jostle inside the till
        partial(120, 0.08, 0.22, 0.19, "sine", out, 58);
        click(0.035, 0.18, 0.19, 950, out, 1.6);
        brass(0.22, 0.10, 0.95, out);
        brass(0.27, 0.08, 1.08, out);
      } catch { /* */ }
    },
    /** Classic seaside fruit-machine brass coins ("dink-dink-dink-dink") clattering into a metal coin trough. */
    playCoinTrough(count = 12) {
      note("coinTrough");
      const c = ready(); if (!c) return;
      try {
        let t = 0.06;
        for (let i = 0; i < count; i++) {
          const gap = 0.072 + Math.random() * 0.028;
          const p = 0.94 + Math.random() * 0.16;
          // Crisp coin strike + hollow steel coin-trough resonance
          brass(t, 0.115, p, sfxBus);
          partial(690 * jit(0.05), 0.09, 0.065, t + 0.008, "triangle", sfxBus, 640);
          partial(1480 * jit(0.06), 0.06, 0.04, t + 0.006, "sine", sfxBus);
          // Occasional double-bounce off the pile
          if (i > 2 && i % 3 === 0) brass(t + 0.032, 0.055, p * 1.12, sfxBus);
          t += gap;
        }
      } catch { /* */ }
    },
    /** Crisp felt cards-sweep + fresh shuffle swoosh between rounds. */
    playRoundSweep() {
      note("roundSweep");
      const c = ready(); if (!c) return;
      try {
        const len = Math.floor(c.sampleRate * 0.24), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const x = i / len;
          d[i] = (Math.random() * 2 - 1) * Math.sin(x * Math.PI) * 0.65;
        }
        const src = c.createBufferSource(); src.buffer = buf;
        const f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.4;
        const now = c.currentTime;
        f.frequency.setValueAtTime(1650 * jit(0.06), now);
        f.frequency.exponentialRampToValueAtTime(540, now + 0.22);
        const g = c.createGain(); g.gain.value = 0.22;
        src.connect(f).connect(g).connect(sfxBus); src.start(now);
        // 3 tiny soft riffle ticks as the fresh deck squares up
        for (let i = 0; i < 3; i++) click(0.015, 0.07, 0.16 + i * 0.026, 2600 * jit(0.06), sfxBus, 2.0);
      } catch { /* */ }
    },
    /** Rare, quiet, distant British pub "glass collector" stacking pint pots (clink-clink-clunk). */
    playGlassCollector() {
      note("glassCollector");
      const c = ready(); if (!c) return;
      try {
        const j = jit(0.05);
        // Pint glass 1 clinks into glass 2 (soft, distant, warm lowpass feel)
        partial(1840 * j, 0.26, 0.036, 0.0, "sine", sfxBus);
        partial(2790 * j, 0.14, 0.016, 0.0, "sine", sfxBus);
        click(0.008, 0.028, 0.0, 4200, sfxBus, 3.0);
        // Second pint pot stacks on top (~230ms later)
        partial(1980 * j, 0.24, 0.032, 0.23, "sine", sfxBus);
        partial(3010 * j, 0.13, 0.014, 0.23, "sine", sfxBus);
        click(0.008, 0.024, 0.23, 4500, sfxBus, 3.0);
        // Set down softly on the wooden bar tray (~470ms)
        partial(235 * j, 0.075, 0.042, 0.47, "triangle", sfxBus, 145);
        click(0.018, 0.026, 0.47, 900, sfxBus, 1.5);
      } catch { /* */ }
    },

    /** 100% original seaside-arcade / fruit-machine 2-tone warble siren.
     *  distant=true: soft, lowpass ~1100 Hz, like a machine across the arcade floor; false: brighter celebratory burst. */
    playArcadeSiren(distant = true) {
      note("arcadeSiren");
      const c = ready(); if (!c) return;
      try {
        const t0 = c.currentTime, j = jit(0.03);
        const dur = distant ? 1.25 : 1.6;
        const out = c.createGain(); out.gain.value = 1;
        if (distant) { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1100; lp.Q.value = 0.7; out.connect(lp).connect(sfxBus); }
        else out.connect(sfxBus);
        const o = c.createOscillator(); o.type = distant ? "triangle" : "sawtooth";
        const lo = 660 * j, hi = 880 * j, step = distant ? 0.16 : 0.12;
        o.frequency.setValueAtTime(lo, t0);
        for (let t = step, k = 1; t < dur; t += step, k++) o.frequency.setValueAtTime(k % 2 ? hi : lo, t0 + t);
        const g = c.createGain();
        const peak = distant ? 0.05 : 0.085;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(peak, t0 + 0.06);
        g.gain.setValueAtTime(peak, t0 + dur - 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.05);
        // faint mechanical motor undertone
        partial(lo / 2, dur, peak * 0.35, 0, "sine", out);
      } catch { /* */ }
    },
    /** Celebratory seaside jackpot combo: crisp brass bell ring + arcade siren whoop + till "ka-ching!" + coin-trough clatter. */
    playJackpot() {
      note("jackpot");
      const c = ready(); if (!c) return;
      try {
        const j = jit(0.02);
        [0, 0.17, 0.34].forEach((w, i) => { // brass bell rings
          const b = 1760 * j * (1 + i * 0.0);
          partial(b, 0.7, 0.16, w, "sine", sfxBus);
          partial(b * 2.01, 0.45, 0.08, w, "sine", sfxBus);
          partial(b * 2.97, 0.28, 0.04, w, "sine", sfxBus);
          click(0.008, 0.08, w, 5200, sfxBus, 2.5);
        });
      } catch { /* */ }
      api.playArcadeSiren(false);
      setTimeout(() => api.playCashDrawer(), 260);
      setTimeout(() => api.playCoinTrough(14), 520);
    },
    setDistantSiren(on) { sirenEnabled = !!on; scheduleSiren(); },
    setDistantTill(on) { tillEnabled = !!on; scheduleTill(); },

    setGlassCollector(on) { glassEnabled = !!on; scheduleGlass(); },

    setFairground(p) {
      if (typeof p.fairOn === "boolean") state.fairOn = p.fairOn;
      if (typeof p.fairVol === "number") state.fairVol = Math.max(0, Math.min(1, p.fairVol));
      lsSet(key, state); unlocked = true;
      if (bed && ctx) bed.out.gain.setTargetAtTime(fairTarget(), ctx.currentTime, 0.2);
      syncBed(); scheduleSiren(); scheduleTill(); listeners.forEach((l) => l());
    },
    toggleFairground() { api.setFairground({ fairOn: !state.fairOn }); return state.fairOn; },
    /** Ask for the bed on this screen; returns cleanup. */
    attach() { wanted = true; syncBed(); scheduleGlass(); scheduleSiren(); scheduleTill(); return () => { wanted = false; stopBed(); stopGlass(); stopSiren(); stopTill(); }; },
    fairTargetDb() { const t = fairTarget(); return t > 0 ? 20 * Math.log10(t) : -Infinity; },
  };

  function fairTarget() { return muted() ? 0 : state.fairVol * vol() * 0.34; }
  function stopSiren() { if (sirenTimer) { clearTimeout(sirenTimer); sirenTimer = null; } }
  function stopTill() { if (tillTimer) { clearTimeout(tillTimer); tillTimer = null; } }
  function ambienceLive() { return wanted && state.fairOn && !hidden && unlocked; }
  function scheduleSiren() {
    stopSiren();
    if (!sirenEnabled || !ambienceLive()) return;
    const waitMs = sirenFirst ? 18000 + Math.floor(Math.random() * 14001) : 45000 + Math.floor(Math.random() * 40001); // first 18-32s, then 45-85s
    sirenTimer = setTimeout(() => {
      sirenTimer = null; sirenFirst = false;
      if (sirenEnabled && ambienceLive() && !muted() && vol() > 0.05) api.playArcadeSiren(true);
      scheduleSiren();
    }, waitMs);
  }
  function scheduleTill() {
    stopTill();
    if (!tillEnabled || !ambienceLive()) return;
    const waitMs = tillFirst ? 40000 + Math.floor(Math.random() * 25001) : 65000 + Math.floor(Math.random() * 55001); // first 40-65s, then 65-120s
    tillTimer = setTimeout(() => {
      tillTimer = null; tillFirst = false;
      if (tillEnabled && ambienceLive() && !muted() && vol() > 0.05) api.playCashDrawer(true);
      scheduleTill();
    }, waitMs);
  }
  function stopGlass() { if (glassTimer) { clearTimeout(glassTimer); glassTimer = null; } }
  function scheduleGlass() {
    stopGlass();
    if (!glassEnabled || !wanted || hidden || !unlocked) return;
    const waitMs = 30000 + Math.floor(Math.random() * 15000); // 30–45s
    glassTimer = setTimeout(() => {
      glassTimer = null;
      if (glassEnabled && wanted && !hidden && unlocked && !muted() && vol() > 0.05) {
        api.playGlassCollector();
      }
      scheduleGlass();
    }, waitMs);
  }

  // ---- Gentle seaside fairground bed (original, single-instance) ----
  function buildBed() {
    const c = ctx, out = c.createGain();
    out.gain.setValueAtTime(0.0001, c.currentTime);
    out.gain.linearRampToValueAtTime(Math.max(0.0001, fairTarget()), c.currentTime + 1.4);
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 680; lp.Q.value = 0.6;
    lp.connect(out).connect(c.destination);
    const sources = [];
    const nLen = c.sampleRate * 3, nBuf = c.createBuffer(1, nLen, c.sampleRate), nd = nBuf.getChannelData(0);
    let last = 0; for (let i = 0; i < nLen; i++) { last = (last + (Math.random() * 2 - 1) * 0.08) * 0.985; nd[i] = last * 0.9; }
    const ns = c.createBufferSource(); ns.buffer = nBuf; ns.loop = true;
    const nbp = c.createBiquadFilter(); nbp.type = "bandpass"; nbp.frequency.value = 340; nbp.Q.value = 0.7;
    const ng = c.createGain(); ng.gain.value = 0.22;
    ns.connect(nbp).connect(ng).connect(lp); ns.start(); sources.push(ns);

    const prog = [[261.6, 329.6, 392], [293.7, 349.2, 440], [246.9, 293.7, 392], [261.6, 329.6, 392]];
    const mel = [523.3, 659.3, 587.3, 523.3, 440, 523.3, 493.9, 392];
    let step = 0;
    const tick = () => {
      if (!ctx || ctx.state !== "running") return;
      if (out) out.gain.setTargetAtTime(fairTarget(), ctx.currentTime, 0.2);
      const bar = Math.floor(step / 3) % prog.length, beat = step % 3, ch = prog[bar];
      if (beat === 0) partial(ch[0] / 2, 0.65, 0.26, 0, "triangle", lp);
      else ch.forEach((f) => partial(f, 0.45, 0.085, 0, "sine", lp));
      if (step % 3 === 0) partial(mel[(step / 3) % mel.length], 1.15, 0.08, 0.02, "triangle", lp);
      step++;
    };
    tick();
    const timer = setInterval(tick, 640);
    return { out, sources, timer };
  }
  function stopBed() {
    if (!ambienceLive()) { stopSiren(); stopTill(); }
    if (!bed) return;
    const b = bed; bed = null;
    try {
      if (ctx) b.out.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
      clearInterval(b.timer);
      setTimeout(() => { b.sources.forEach((s) => { try { s.stop(); } catch { /* */ } }); try { b.out.disconnect(); } catch { /* */ } }, 900);
    } catch { /* */ }
    listeners.forEach((l) => l());
  }
  function syncBed() {
    const should = wanted && state.fairOn && !hidden && unlocked;
    if (!should) { stopBed(); return; }
    // Acid Roulette: the musical fairground bed is background music, removed (Gavin, 26 Dec 2026).
    // Occasional fairground snippets (siren, till, glass collector) and coin/token sounds stay.
    listeners.forEach((l) => l());
    return;
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    hidden = document.hidden;
    const onFirst = () => { unlocked = true; ac(); syncBed(); scheduleGlass(); scheduleSiren(); scheduleTill(); };
    window.addEventListener("pointerdown", onFirst, { passive: true });
    window.addEventListener("touchend", onFirst, { passive: true });
    window.addEventListener("keydown", onFirst);
    document.addEventListener("visibilitychange", () => { hidden = document.hidden; syncBed(); scheduleGlass(); scheduleSiren(); scheduleTill(); });
    window.addEventListener("pagehide", () => { hidden = true; stopBed(); stopGlass(); stopSiren(); stopTill(); });
    window.addEventListener("pageshow", () => { hidden = document.hidden; syncBed(); scheduleGlass(); scheduleSiren(); scheduleTill(); });
    if (!window.AOA_VOICE_LAPS) {
      window.AOA_VOICE_LAPS = {
        slots: {},
        register(slot, urls) { this.slots[slot] = Array.isArray(urls) ? urls.slice() : [urls]; },
        play(slot) {
          const urls = this.slots[slot]; if (!urls || !urls.length || muted()) return false;
          try { const a = new Audio(urls[Math.floor(Math.random() * urls.length)]); a.volume = vol(); a.play().catch(() => {}); return true; } catch { return false; }
        },
      };
    }
    window.AOA_AUDIO = api;
  }
  return api;
}

/** Plain-DOM helper: a "🎡 Fairground" on/off button (kept for Settings drawers). */
export function mountFairgroundButton(aoa, host, { slider = false, className = "" } = {}) {
  if (!host) return null;
  const wrap = document.createElement("span"); wrap.className = "aoa-fair-wrap " + className;
  wrap.style.cssText = "display:inline-flex;align-items:center;gap:6px;flex:0 0 auto";
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "aoa-fair-btn";
  btn.dataset.testid = "btn-fairground";
  btn.style.cssText = "display:inline-flex;align-items:center;gap:4px;border-radius:999px;border:1px solid rgba(255,213,79,.55);background:rgba(20,12,40,.72);color:#ffe9a8;font:600 12px/1 system-ui,sans-serif;padding:6px 9px;cursor:pointer;white-space:nowrap;min-height:30px";
  const paint = () => {
    btn.textContent = aoa.fairOn ? "🎡 Fairground: on" : "🎡 Fairground: off";
    btn.setAttribute("aria-pressed", String(aoa.fairOn));
    btn.title = aoa.fairOn ? "Subtle seaside fairground ambience: on (tap to turn off)" : "Subtle seaside fairground ambience: off (tap to turn on)";
    btn.style.opacity = aoa.fairOn ? "1" : ".7";
  };
  btn.onclick = () => { aoa.unlock(); aoa.toggleFairground(); paint(); };
  aoa.subscribe(paint); paint();
  wrap.appendChild(btn);
  if (slider) {
    const r = document.createElement("input"); r.type = "range"; r.min = "0"; r.max = "1"; r.step = "0.05"; r.value = String(aoa.fairVol);
    r.setAttribute("aria-label", "Fairground ambience volume"); r.dataset.testid = "fairground-vol"; r.style.cssText = "width:64px;accent-color:#ffd54f";
    r.oninput = () => aoa.setFairground({ fairVol: Number(r.value) });
    wrap.appendChild(r);
  }
  host.appendChild(wrap);
  return wrap;
}

function ensurePillStyles() {
  if (typeof document === "undefined" || document.getElementById("aoa-vol-pill-css")) return;
  const st = document.createElement("style");
  st.id = "aoa-vol-pill-css";
  st.textContent = `
.aoa-vol-btn{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;min-width:36px;padding:0;border-radius:10px;border:1px solid rgba(255,213,79,.48);background:rgba(16,18,30,.78);color:#fff;font-size:17px;line-height:1;cursor:pointer;flex:0 0 auto;transition:transform .12s,background .15s}
.aoa-vol-btn:active{transform:scale(.94)}
.aoa-vol-btn.muted{opacity:.62;border-color:rgba(255,255,255,.25)}
.aoa-vol-pop{position:fixed;z-index:10090;width:236px;max-width:calc(100vw - 16px);background:rgba(15,20,30,.96);color:#f7f7fb;border:1.5px solid rgba(255,213,79,.65);border-radius:14px;padding:12px 13px;box-shadow:0 12px 32px rgba(0,0,0,.62);font:500 13px/1.35 system-ui,-apple-system,sans-serif;display:flex;flex-direction:column;gap:10px;backdrop-filter:blur(8px)}
.aoa-vol-pop[hidden]{display:none}
.aoa-vol-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.aoa-vol-row label{display:flex;align-items:center;gap:6px;cursor:pointer;flex:1;color:#f7f7fb;font-weight:600}
.aoa-vol-slider-row{display:flex;align-items:center;gap:8px}
.aoa-vol-slider-row input[type=range]{flex:1;accent-color:#ffd54f;height:26px;cursor:pointer}
.aoa-vol-pct{min-width:34px;text-align:right;font-weight:700;color:#ffd54f;font-size:12px}
.aoa-vol-mute-mini{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.1);color:#fff;border-radius:8px;padding:4px 8px;font:600 12px/1 system-ui,sans-serif;cursor:pointer}
.aoa-vol-toggle{border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#cfd4e0;border-radius:999px;padding:4px 10px;font:700 11px/1 system-ui,sans-serif;cursor:pointer;min-width:44px;text-align:center}
.aoa-vol-toggle.on{background:#ffd54f;color:#14120c;border-color:#ffd54f}
`;
  document.head.appendChild(st);
}

/**
 * Compact top-right 🔊/🔇 pill that pops open a clean volume + music + fairground popover.
 * opts: { getVolume, setVolume, isMuted, setMuted, getMusicOn?, setMusicOn?, musicLabel?, aoa?, onOpen? }
 */
export function mountVolumePill(host, opts = {}) {
  if (!host || typeof document === "undefined") return null;
  ensurePillStyles();
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "aoa-vol-btn";
  btn.dataset.testid = "btn-volume-pill";
  btn.setAttribute("aria-haspopup", "dialog");
  btn.setAttribute("aria-expanded", "false");

  const pop = document.createElement("div");
  pop.className = "aoa-vol-pop";
  pop.dataset.testid = "volume-popover";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Sound & Volume");
  pop.hidden = true;

  const hasMusic = typeof opts.getMusicOn === "function" && typeof opts.setMusicOn === "function";
  const hasFair = !!opts.aoa;

  pop.innerHTML = `
    <div class="aoa-vol-row">
      <span style="font-weight:700;color:#ffe699">🔊 Volume</span>
      <button type="button" class="aoa-vol-mute-mini" data-act="mute"></button>
    </div>
    <div class="aoa-vol-slider-row">
      <input type="range" min="0" max="100" step="5" data-testid="volume-slider" aria-label="Master volume" />
      <span class="aoa-vol-pct"></span>
    </div>
    ${hasMusic ? `<div class="aoa-vol-row"><span>🎵 ${opts.musicLabel || "Background music"}</span><button type="button" class="aoa-vol-toggle" data-act="music" data-testid="toggle-music"></button></div>` : ""}
    ${hasFair ? `<div class="aoa-vol-row"><span>🎡 Fairground ambience</span><button type="button" class="aoa-vol-toggle" data-act="fair" data-testid="toggle-fairground"></button></div>` : ""}
  `;
  document.body.appendChild(pop);

  const slider = pop.querySelector("input[type=range]");
  const pct = pop.querySelector(".aoa-vol-pct");
  const muteMini = pop.querySelector("[data-act=mute]");
  const musicBtn = pop.querySelector("[data-act=music]");
  const fairBtn = pop.querySelector("[data-act=fair]");

  const paint = () => {
    const v = Math.max(0, Math.min(1, Number(opts.getVolume ? opts.getVolume() : 0.7)));
    const m = !!(opts.isMuted ? opts.isMuted() : v <= 0.001);
    const eff = m ? 0 : Math.round(v * 100);
    btn.textContent = m || eff === 0 ? "🔇" : "🔊";
    btn.classList.toggle("muted", m || eff === 0);
    btn.title = m ? "Sound muted — tap for volume" : `Volume ${eff}% — tap to adjust`;
    btn.setAttribute("aria-label", btn.title);
    slider.value = String(eff);
    pct.textContent = eff + "%";
    muteMini.textContent = m ? "Unmute" : "Mute";
    if (musicBtn) {
      const on = !!opts.getMusicOn();
      musicBtn.textContent = on ? "ON" : "OFF";
      musicBtn.classList.toggle("on", on);
      musicBtn.setAttribute("aria-pressed", String(on));
    }
    if (fairBtn && opts.aoa) {
      const on = !!opts.aoa.fairOn;
      fairBtn.textContent = on ? "ON" : "OFF";
      fairBtn.classList.toggle("on", on);
      fairBtn.setAttribute("aria-pressed", String(on));
    }
  };

  const place = () => {
    const r = btn.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    const pw = pop.offsetWidth || 236, ph = pop.offsetHeight || 150;
    let left = Math.min(vw - pw - 8, Math.max(8, r.right - pw));
    let top = r.bottom + 8;
    if (top + ph > vh - 8 && r.top - ph - 8 >= 8) top = r.top - ph - 8;
    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
  };

  const setOpen = (open) => {
    pop.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) { paint(); place(); if (opts.onOpen) opts.onOpen(); }
  };

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    if (opts.aoa) opts.aoa.unlock();
    setOpen(pop.hidden);
  });

  slider.addEventListener("input", () => {
    const v = Number(slider.value) / 100;
    if (opts.aoa) opts.aoa.unlock();
    if (opts.setMuted && v > 0) opts.setMuted(false);
    if (opts.setMuted && v <= 0) opts.setMuted(true);
    if (opts.setVolume) opts.setVolume(v);
    paint();
  });

  muteMini.addEventListener("click", () => {
    if (opts.aoa) opts.aoa.unlock();
    const m = !!(opts.isMuted ? opts.isMuted() : false);
    if (opts.setMuted) opts.setMuted(!m);
    if (m && opts.getVolume && opts.getVolume() <= 0.01 && opts.setVolume) opts.setVolume(0.7);
    paint();
  });

  if (musicBtn) {
    musicBtn.addEventListener("click", () => {
      if (opts.aoa) opts.aoa.unlock();
      opts.setMusicOn(!opts.getMusicOn());
      paint();
    });
  }
  if (fairBtn && opts.aoa) {
    fairBtn.addEventListener("click", () => {
      opts.aoa.unlock();
      opts.aoa.toggleFairground();
      paint();
    });
    opts.aoa.subscribe(paint);
  }

  document.addEventListener("pointerdown", (e) => {
    if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) setOpen(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !pop.hidden) setOpen(false);
  });
  window.addEventListener("resize", () => { if (!pop.hidden) place(); });

  paint();
  host.appendChild(btn);
  return { btn, pop, paint, close: () => setOpen(false) };
}
