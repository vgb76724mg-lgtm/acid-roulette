// Acid Roulette — 100% Original Procedural WebAudio Sound Engine
let ctx = null;
let enabled = true;

function getCtx() {
  if (!enabled) return null;
  if (!ctx && typeof window !== "undefined") {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

let landGate = null;
let landPending = []; // { until, nodes } for scheduled landing sounds not yet finished

export function setSoundEnabled(v) {
  enabled = !!v;
  if (landGate && ctx) {
    const t = ctx.currentTime;
    landGate.gain.cancelScheduledValues(t);
    landGate.gain.setValueAtTime(enabled ? 1 : 0, t);
  }
}

/** Stop any scheduled-but-not-yet-played landing sound (used if the result snaps in early). */
export function cancelBallDropClank() {
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const p of landPending) {
    for (const n of p.nodes) { try { n.stop(t); } catch { /* already stopped */ } }
  }
  landPending = [];
}

export function playChipClink(pitchBoost = 0) {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1650 + pitchBoost * 140, now);
  osc.frequency.exponentialRampToValueAtTime(2400 + pitchBoost * 180, now + 0.045);
  gain.gain.setValueAtTime(0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  osc.connect(gain).connect(c.destination);
  osc.start(now);
  osc.stop(now + 0.08);
}

export function playWheelTick(intensity = 0.6) {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  // Crisp wooden fret click
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
  osc.frequency.exponentialRampToValueAtTime(160, now + 0.028);
  gain.gain.setValueAtTime(0.06 * intensity, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
  osc.connect(gain).connect(c.destination);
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

// Shared limiter bus so the landing stays punchy but never clips (<= -1 dBFS).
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
    landGate.gain.value = enabled ? 1 : 0;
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

/** One crisp wood + brass fret click (high-Q noise burst + resonant pings, 15-35 ms decay). */
function fretClick(c, dest, t, level, pitch = 1) {
  noiseBurst(c, dest, t, 0.022, 1400 * pitch, 7, level * 0.9);
  noiseBurst(c, dest, t, 0.016, 4200 * pitch, 9, level * 0.55);
  ping(c, dest, t, 1400 * pitch, 0.035, level * 0.32);
  ping(c, dest, t, 2800 * pitch, 0.026, level * 0.22);
  ping(c, dest, t, 4200 * pitch, 0.016, level * 0.12);
}

/**
 * Classic roulette ball landing. leadSec = seconds from now until the ball visually rests
 * in its pocket (t = 0.94 of the spin). 3-4 accelerating fret clicks lead in over up to
 * ~0.45 s, the pocket clank-click lands exactly at leadSec, and a micro-settle tick
 * follows 55 ms later. Returns true if scheduled.
 */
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
  const pattern = [0, 0.19, 0.31, 0.385]; // accelerating gaps 190 / 120 / 75 ms
  if (window > 0.06) {
    const scale = window / 0.45;
    const start = land - window;
    pattern.forEach((off, i) => {
      const lvl = 0.42 * (1 - i * 0.1);
      fretClick(c, dest, start + off * scale, lvl, 0.96 + i * 0.04 + Math.random() * 0.03);
    });
  }
  // Final resting pocket clank-click: wooden pocket thud + crisp metallic fret clank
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
  // tiny micro-settle tick 55 ms later
  fretClick(c, dest, land + 0.055, 0.2, 1.08);
  trackNodes = null;
  landPending.push({ until: land + 0.2, nodes });
  return true;
}

export function playBallDrop() {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  [0, 0.075, 0.14].forEach((offset, i) => {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(780 - i * 140, now + offset);
    osc.frequency.exponentialRampToValueAtTime(210, now + offset + 0.05);
    gain.gain.setValueAtTime(0.08 / (i + 1), now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.055);
    osc.connect(gain).connect(c.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.06);
  });
}

export function playAcidSurgeZap() {
  const c = getCtx();
  if (!c) return;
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
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.19);
  });
}

export function playWinFanfare(big = false) {
  const c = getCtx();
  if (!c) return;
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
    osc.connect(gain).connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.36);
  });
}
