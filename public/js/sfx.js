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

export function setSoundEnabled(v) {
  enabled = !!v;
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
