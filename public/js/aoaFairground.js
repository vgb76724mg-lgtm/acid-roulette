// Arcades on Acid — shared token / coin / subtle seaside fairground kit (v1).
// 100% original procedural Web Audio: brass token drops, coin clinks, coin cascades and a very gentle
// fairground bed (soft distant carousel-organ warmth + light pier murmur). No samples, no borrowed audio.
//
// Blend rules:
//  - Uses the host game's own AudioContext when it offers one (opts.getContext), so iOS Safari unlock
//    done by the game's first tap also unlocks this kit. Otherwise it makes its own context lazily.
//  - Coin SFX follow the host game's mute / volume (opts.isMuted, opts.getVolume).
//  - The fairground bed has its own on/off switch + volume, saved per game, OFF by default, and only
//    ever starts after the first user tap / key press. Single instance: never stacks a second bed.
//  - Plug-in voice-lap slots: window.AOA_VOICE_LAPS (empty registry) — drop clip URLs in later, no rewiring.

const VERSION = "aoa-fairground-kit-v1";

function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } }

export function createAoaAudio(opts = {}) {
  const key = opts.storageKey || "aoa_fairground_v1";
  const saved = lsGet(key) || {};
  const state = {
    fairOn: typeof saved.fairOn === "boolean" ? saved.fairOn : !!opts.fairDefault,
    fairVol: typeof saved.fairVol === "number" ? Math.max(0, Math.min(1, saved.fairVol)) : 0.5,
  };
  const listeners = new Set();
  const log = [];
  let ctx = null, sfxBus = null, fairBus = null, bed = null, unlocked = false, wanted = false, hidden = false;
  const stats = { tokenDrop: 0, coinClink: 0, coinCascade: 0, bedStarts: 0 };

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
  function click(dur, gain, when, freq, dest) {
    const c = ctx, len = Math.max(1, Math.floor(c.sampleRate * dur)), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const s = c.createBufferSource(); s.buffer = buf; const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = 1.2;
    const g = c.createGain(); g.gain.value = gain; s.connect(f).connect(g).connect(dest); s.start(c.currentTime + when);
  }
  /** One brass coin/token: inharmonic metallic partials + tiny strike. */
  function brass(when, gain, pitch = 1, dest) {
    const base = (2350 + Math.random() * 500) * pitch;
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
    unlock() { unlocked = true; ac(); syncBed(); },

    /** Brass token dropping into the slot: heavy slot "clunk" + token ring + short rattle. */
    playTokenDrop() {
      note("tokenDrop");
      const c = ready(); if (!c) return;
      try {
        partial(190, 0.09, 0.22, 0, "sine", sfxBus, 80);          // slot clunk
        click(0.02, 0.16, 0, 1400, sfxBus);
        brass(0.035, 0.2, 0.82, sfxBus);                          // token ring (lower, heavier than coins)
        [0.12, 0.19, 0.245, 0.29, 0.325].forEach((w, i) => brass(w, 0.09 / (1 + i * 0.35), 0.9 + i * 0.04, sfxBus)); // rattle settling
      } catch { /* */ }
    },
    /** 2–3 crisp brass coin clinks (bet / ante / small win). */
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
        [784, 988, 1175, 1568].forEach((f, i) => partial(f, 0.5, 0.05, 0.05 + i * 0.09, "triangle", sfxBus)); // soft brass sparkle
      } catch { /* */ }
    },

    setFairground(p) {
      if (typeof p.fairOn === "boolean") state.fairOn = p.fairOn;
      if (typeof p.fairVol === "number") state.fairVol = Math.max(0, Math.min(1, p.fairVol));
      lsSet(key, state); unlocked = true;
      if (bed && ctx) bed.out.gain.setTargetAtTime(fairTarget(), ctx.currentTime, 0.2);
      syncBed(); listeners.forEach((l) => l());
    },
    toggleFairground() { api.setFairground({ fairOn: !state.fairOn }); return state.fairOn; },
    /** Ask for the bed on this screen; returns cleanup. */
    attach() { wanted = true; syncBed(); return () => { wanted = false; stopBed(); }; },
    fairTargetDb() { const t = fairTarget(); return t > 0 ? 20 * Math.log10(t) : -Infinity; },
  };

  // Bed trim: fairVol 0.5 -> ~0.05 peak gain (~-26 dB), kept well under SFX.
  function fairTarget() { return state.fairVol * 0.1; }

  function buildBed() {
    const c = ctx; const out = c.createGain(); out.gain.value = 0; out.connect(fairBus);
    const nodes = [], sources = [];
    // Warm, muffled distance: lowpass everything.
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400; lp.Q.value = 0.6; lp.connect(out);
    // Slow swell so it breathes like a distant fair.
    const swell = c.createGain(); swell.gain.value = 0.8; swell.connect(lp);
    const lfo = c.createOscillator(), lfoG = c.createGain(); lfo.frequency.value = 0.07; lfoG.gain.value = 0.2; lfo.connect(lfoG).connect(swell.gain); lfo.start(); sources.push(lfo); nodes.push(lfoG);
    // Pier murmur: looped filtered noise.
    const len = c.sampleRate * 4, nb = c.createBuffer(1, len, c.sampleRate), nd = nb.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; nd[i] = last * 3.5; }
    const noise = c.createBufferSource(); noise.buffer = nb; noise.loop = true;
    const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 520; bp.Q.value = 0.5;
    const ng = c.createGain(); ng.gain.value = 0.35; noise.connect(bp).connect(ng).connect(swell); noise.start(); sources.push(noise); nodes.push(bp, ng);
    // Gentle original carousel-organ waltz in 3/4 (I - IV - V - I), soft reed-like tones, very quiet.
    const chords = [[261.6, 329.6, 392], [349.2, 440, 523.3], [392, 493.9, 587.3], [261.6, 329.6, 392]];
    const tune = [523.3, 659.3, 587.3, 523.3, 493.9, 523.3, 587.3, 659.3, 698.5, 659.3, 587.3, 523.3];
    let step = 0;
    const beat = 0.62;
    const organ = (f, dur, g, detune) => {
      const t = c.currentTime + 0.02; const o = c.createOscillator(), gn = c.createGain();
      o.type = "triangle"; o.frequency.value = f; o.detune.value = detune;
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g, t + 0.12); gn.gain.setValueAtTime(g, t + dur * 0.6); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn).connect(swell); o.start(t); o.stop(t + dur + 0.05);
    };
    const tickBed = () => {
      if (!bed) return;
      const bar = Math.floor(step / 3) % 4, b = step % 3;
      if (b === 0) organ(chords[bar][0] / 2, beat * 0.9, 0.16, 0);
      else chords[bar].forEach((f) => { organ(f, beat * 0.7, 0.045, -6); organ(f, beat * 0.7, 0.045, 6); });
      organ(tune[step % tune.length], beat * 1.3, 0.07, 3);
      step++;
    };
    tickBed();
    const timer = setInterval(tickBed, beat * 1000);
    out.gain.setTargetAtTime(fairTarget(), c.currentTime, 1.2); // slow fade-in
    nodes.push(lp, swell);
    return { out, nodes, sources, timer };
  }
  function stopBed() {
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
    const c = ac(); if (!c || bed) return;
    if (c.state !== "running") { c.resume().then(() => syncBed()).catch(() => {}); return; }
    try { bed = buildBed(); stats.bedStarts++; } catch { bed = null; }
    listeners.forEach((l) => l());
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    hidden = document.hidden;
    const onFirst = () => { unlocked = true; ac(); syncBed(); };
    window.addEventListener("pointerdown", onFirst, { passive: true });
    window.addEventListener("touchend", onFirst, { passive: true });
    window.addEventListener("keydown", onFirst);
    document.addEventListener("visibilitychange", () => { hidden = document.hidden; syncBed(); });
    window.addEventListener("pagehide", () => { hidden = true; stopBed(); });
    window.addEventListener("pageshow", () => { hidden = document.hidden; syncBed(); });
    // Empty plug-in voice-lap registry (shared across the page).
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

/** Plain-DOM helper: a "🎡 Fairground" on/off button (optionally with a volume slider beside it). */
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
