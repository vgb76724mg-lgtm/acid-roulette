// Acid Roulette — 100% Original Procedural WebAudio Sound Engine + Soft Casino Lounge Loop
const KEY = "ar_audio_v1";
function jit(span = 0.06) { return 1 + (Math.random() * 2 - 1) * span; }

let saved = { volume: 0.7, musicOn: true, muted: false };
try {
  const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
  if (typeof raw.volume === "number" && isFinite(raw.volume)) saved.volume = Math.max(0, Math.min(1, raw.volume));
  if (typeof raw.musicOn === "boolean") saved.musicOn = raw.musicOn;
  if (typeof raw.muted === "boolean") saved.muted = raw.muted;
} catch { /* */ }
function persist() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* */ } }

let ctx = null;
let master = null;
let musicGain = null;
let musicFilter = null;
let enabled = true; // room-level sound switch
let unlocked = false;
let musicTimer = null;
let musicStep = 0;

function effectiveOn() { return enabled && !saved.muted && saved.volume > 0.001; }

function applyGains() {
  if (master) master.gain.value = effectiveOn() ? saved.volume : 0;
  if (musicGain) musicGain.gain.value = effectiveOn() && saved.musicOn ? 0.13 : 0;
  if (landGate && ctx) {
    const t = ctx.currentTime;
    landGate.gain.cancelScheduledValues(t);
    landGate.gain.setValueAtTime(effectiveOn() ? saved.volume : 0, t);
  }
}

function getCtx(force = false) {
  if (!force && !effectiveOn()) return null;
  if (!ctx && typeof window !== "undefined") {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      ctx = new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
      musicFilter = ctx.createBiquadFilter();
      musicFilter.type = "lowpass";
      musicFilter.frequency.value = 1950;
      musicGain = ctx.createGain();
      musicFilter.connect(musicGain).connect(master);
      applyGains();
    }
  }
  if (ctx && ctx.state === "suspended" && unlocked) {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function getAudioContext() { return getCtx(true); }
export function getAudioSettings() { return { ...saved, enabled, muted: !enabled || saved.muted }; }

export function unlockAudio() {
  unlocked = true;
  const c = getCtx(true);
  if (c && c.state === "suspended") c.resume().catch(() => {});
  applyGains();
  if (effectiveOn() && saved.musicOn) startCasinoLounge();
}

export function setMasterVolume(v) {
  saved.volume = Math.max(0, Math.min(1, Number(v) || 0));
  if (saved.volume > 0) saved.muted = false;
  persist();
  applyGains();
  if (effectiveOn() && saved.musicOn && unlocked) startCasinoLounge();
  else stopCasinoLounge();
}

export function setLocalMuted(m) {
  saved.muted = !!m;
  persist();
  applyGains();
  if (effectiveOn() && saved.musicOn && unlocked) startCasinoLounge();
  else stopCasinoLounge();
}

export function setMusicEnabled(on) {
  saved.musicOn = !!on;
  persist();
  applyGains();
  if (effectiveOn() && saved.musicOn && unlocked) startCasinoLounge();
  else stopCasinoLounge();
}

if (typeof window !== "undefined") {
  const onFirst = () => unlockAudio();
  window.addEventListener("pointerdown", onFirst, { passive: true });
  window.addEventListener("touchend", onFirst, { passive: true });
  window.addEventListener("keydown", onFirst);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopCasinoLounge();
    else if (unlocked && effectiveOn() && saved.musicOn) startCasinoLounge();
  });
}

/** 100% original soft Casino Lounge loop: warm Rhodes/pad 7th chords, upright bass, soft brush pulse (~84 BPM). */
function startCasinoLounge() {
  return; // Acid Roulette: background music removed (Gavin, 26 Dec 2026)
  if (musicTimer || !unlocked) return;
  const c = getCtx(true);
  if (!c || !musicFilter) return;
  // Smooth casino lounge progression: Dm9 -> G13 -> Cmaj9 -> A7alt
  const bars = [
    { bass: [73.42, 110.0, 98.0, 82.41],   chord: [293.66, 349.23, 440.0, 523.25], bell: [659.25, null, 587.33, null] },
    { bass: [98.0, 123.47, 146.83, 123.47],chord: [246.94, 329.63, 349.23, 440.0], bell: [587.33, null, null, 523.25] },
    { bass: [130.81, 164.81, 196.0, 164.81],chord:[261.63, 329.63, 392.0, 493.88], bell: [659.25, null, 783.99, null] },
    { bass: [110.0, 138.59, 164.81, 130.81],chord:[220.0, 277.18, 329.63, 392.0],  bell: [null, 554.37, 493.88, null] },
  ];
  const lTone = (freq, dur, type, gain, when = 0) => {
    if (!ctx || !musicFilter) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(musicFilter); o.start(t); o.stop(t + dur + 0.04);
  };
  const brush = (when = 0, gain = 0.035) => {
    if (!ctx || !musicFilter) return;
    const s = ctx.createBufferSource(); s.buffer = getNoise(ctx);
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3400; f.Q.value = 1.1;
    const g = ctx.createGain();
    const t = ctx.currentTime + when;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0002, t + 0.11);
    s.connect(f).connect(g).connect(musicFilter);
    s.start(t, Math.random() * 0.4); s.stop(t + 0.13);
  };
  const tick = () => {
    if (!effectiveOn() || !saved.musicOn || !ctx || ctx.state !== "running") return;
    const bar = bars[Math.floor(musicStep / 4) % bars.length];
    const beat = musicStep % 4;
    // Soft Rhodes chord pad on beat 0 (and light comp on beat 2)
    if (beat === 0) bar.chord.forEach((f, i) => lTone(f, 1.55, "sine", 0.06, i * 0.018));
    else if (beat === 2) bar.chord.slice(1).forEach((f, i) => lTone(f, 0.55, "sine", 0.032, i * 0.012));
    // Warm walking upright bass
    lTone(bar.bass[beat], 0.46, "triangle", 0.19, 0);
    // Gentle brushed cymbal shimmer on beats 1 & 3
    if (beat === 1 || beat === 3) brush(0, 0.038);
    // Sparse Rhodes chime
    const b = bar.bell[beat];
    if (b) lTone(b, 0.65, "sine", 0.042, 0.04);
    musicStep++;
  };
  tick();
  musicTimer = setInterval(tick, 360); // ~83 BPM smooth lounge
}

function stopCasinoLounge() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}

let landGate = null;
let landPending = [];

export function setSoundEnabled(v) {
  enabled = !!v;
  applyGains();
  if (effectiveOn() && saved.musicOn && unlocked) startCasinoLounge();
  else stopCasinoLounge();
}

export function cancelBallDropClank() {
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const p of landPending) {
    for (const n of p.nodes) { try { n.stop(t); } catch { /* already stopped */ } }
  }
  landPending = [];
}

/** Pitch-varied (±6%) chip clink. */
export function playChipClink(pitchBoost = 0) {
  const c = getCtx();
  if (!c || !master) return;
  const j = jit(0.06);
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime((1650 + pitchBoost * 140) * j, now);
  osc.frequency.exponentialRampToValueAtTime((2400 + pitchBoost * 180) * j, now + 0.045);
  gain.gain.setValueAtTime(0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  osc.connect(gain).connect(master);
  osc.start(now);
  osc.stop(now + 0.08);
}

export function playWheelTick(intensity = 0.6) {
  const c = getCtx();
  if (!c || !master) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
  osc.frequency.exponentialRampToValueAtTime(160, now + 0.028);
  gain.gain.setValueAtTime(0.06 * intensity, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
  osc.connect(gain).connect(master);
  osc.start(now);
  osc.stop(now + 0.032);
}

// ---- Final ball drop: rim/fret rattle -> pocket clank-click (100% original synthesis) ----
let noiseBuf = null;
let trackNodes = null;
function getNoise(c) {
  if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

let landBus = null;
function getLandBus(c) {
  if (!landBus || landBus.context !== c) {
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -6;
    comp.knee.value = 3;
    comp.ratio.value = 12;
    comp.attack.value = 0.001;
    comp.release.value = 0.08;
    const out = c.createGain();
    out.gain.value = 0.85;
    landGate = c.createGain();
    landGate.gain.value = effectiveOn() ? saved.volume : 0;
    comp.connect(out).connect(landGate).connect(c.destination);
    landBus = comp;
  }
  return landBus;
}

function noiseBurst(c, dest, t, dur, freq, q, gain) {
  const s = c.createBufferSource();
  s.buffer = getNoise(c);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  s.connect(f).connect(g).connect(dest);
  if (trackNodes) trackNodes.push(s);
  s.start(t, Math.random() * 0.5);
  s.stop(t + dur + 0.01);
}

function ping(c, dest, t, freq, dur, gain, type = "sine") {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.0015);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(g).connect(dest);
  if (trackNodes) trackNodes.push(o);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function fretClick(c, dest, t, level, pitch = 1) {
  noiseBurst(c, dest, t, 0.022, 1400 * pitch, 7, level * 0.9);
  noiseBurst(c, dest, t, 0.016, 4200 * pitch, 9, level * 0.55);
  ping(c, dest, t, 1400 * pitch, 0.035, level * 0.32);
  ping(c, dest, t, 2800 * pitch, 0.026, level * 0.22);
  ping(c, dest, t, 4200 * pitch, 0.016, level * 0.12);
}

export function playBallDropClank(leadSec = 0) {
  const c = getCtx();
  if (!c) return false;
  const dest = getLandBus(c);
  const nodes = [];
  trackNodes = nodes;
  landPending = landPending.filter((p) => p.until > c.currentTime);
  const now = c.currentTime + 0.005;
  const lead = Math.max(0, Number(leadSec) || 0);
  const land = now + lead;
  const window = Math.min(0.45, Math.max(0, lead - 0.02));
  const pattern = [0, 0.19, 0.31, 0.385];
  if (window > 0.06) {
    const scale = window / 0.45;
    const start = land - window;
    pattern.forEach((off, i) => {
      const lvl = 0.42 * (1 - i * 0.1);
      fretClick(c, dest, start + off * scale, lvl, 0.96 + i * 0.04 + Math.random() * 0.03);
    });
  }
  const thud = c.createOscillator();
  const tg = c.createGain();
  thud.type = "sine";
  thud.frequency.setValueAtTime(420, land);
  thud.frequency.exponentialRampToValueAtTime(260, land + 0.09);
  tg.gain.setValueAtTime(0.0001, land);
  tg.gain.linearRampToValueAtTime(0.75, land + 0.002);
  tg.gain.exponentialRampToValueAtTime(0.0005, land + 0.13);
  thud.connect(tg).connect(dest);
  nodes.push(thud);
  thud.start(land);
  thud.stop(land + 0.15);
  noiseBurst(c, dest, land, 0.03, 1100, 3, 0.5);
  noiseBurst(c, dest, land, 0.018, 1900, 8, 0.7);
  noiseBurst(c, dest, land, 0.014, 3600, 9, 0.5);
  ping(c, dest, land, 1900, 0.045, 0.34);
  ping(c, dest, land, 3600, 0.028, 0.2);
  ping(c, dest, land, 330, 0.08, 0.22, "triangle");
  fretClick(c, dest, land + 0.055, 0.2, 1.08);
  trackNodes = null;
  landPending.push({ until: land + 0.2, nodes });
  return true;
}

export function playBallDrop() {
  const c = getCtx();
  if (!c || !master) return;
  const now = c.currentTime;
  [0, 0.075, 0.14].forEach((offset, i) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(780 - i * 140, now + offset);
    osc.frequency.exponentialRampToValueAtTime(210, now + offset + 0.05);
    gain.gain.setValueAtTime(0.08 / (i + 1), now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
    osc.connect(gain).connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + 0.06);
  });
}

export function playAcidSurgeZap() {
  const c = getCtx();
  if (!c || !master) return;
  const now = c.currentTime;
  [440, 660, 880, 1320].forEach((freq, i) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sawtooth";
    const t = now + i * 0.055;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.15, t + 0.14);
    gain.gain.setValueAtTime(0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.19);
  });
}

export function playWinFanfare(big = false) {
  const c = getCtx();
  if (!c || !master) return;
  const now = c.currentTime;
  const notes = big ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] : [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = big ? "triangle" : "sine";
    const t = now + i * 0.08;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.36);
  });
}
