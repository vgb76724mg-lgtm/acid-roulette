const BASE = "/audio/voices/";
const CLIPS = {
  oldbo: [BASE + "oldbo_1.mp3", BASE + "oldbo_2.mp3", BASE + "oldbo_3.mp3"],
  karen: [BASE + "karen_1.mp3", BASE + "karen_2.mp3", BASE + "karen_3.mp3"]
};
const VOICE_COOLDOWN_MS = 14e3;
class VoiceSprinkle {
  unlocked = false;
  lastAt = 0;
  lastClip = "";
  bags = /* @__PURE__ */ new Map();
  pool = /* @__PURE__ */ new Map();
  playing = null;
  played = [];
  // test hook: clips actually started
  constructor() {
    if (typeof window === "undefined") return;
    const unlock = () => this.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true, capture: true });
    window.addEventListener("touchend", unlock, { passive: true, capture: true });
    window.addEventListener("keydown", unlock, { capture: true });
  }
  /** Called from a user gesture: prime each clip so later programmatic play is allowed on iOS. */
  unlock() {
    if (this.unlocked || typeof Audio === "undefined") return;
    this.unlocked = true;
    try {
      for (const list of Object.values(CLIPS)) for (const src of list) {
        const a = new Audio(src);
        a.preload = "auto";
        this.pool.set(src, a);
      }
    } catch {
    }
  }
  draw(ch) {
    let bag = this.bags.get(ch) || [];
    if (!bag.length) {
      bag = CLIPS[ch].slice();
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag.length > 1 && bag[0] === this.lastClip) [bag[0], bag[1]] = [bag[1], bag[0]];
      this.bags.set(ch, bag);
    }
    return bag.shift();
  }
  pickChar(prefer) {
    if (prefer === "oldbo" || prefer === "karen") return prefer;
    return Math.random() < 0.5 ? "oldbo" : "karen";
  }
  /** Try to play one clip. Returns the clip URL if playback started, else null. Never throws. */
  sprinkle(o) {
    try {
      if (!this.unlocked || typeof Audio === "undefined") return null;
      if (o.isMuted() || o.getVolume() <= 1e-3) return null;
      const now = Date.now();
      if (now - this.lastAt < VOICE_COOLDOWN_MS) return null;
      if (o.chance !== void 0 && Math.random() > o.chance) return null;
      if (this.playing && !this.playing.paused && !this.playing.ended) return null;
      const src = this.draw(this.pickChar(o.prefer));
      const a = this.pool.get(src) || new Audio(src);
      this.pool.set(src, a);
      this.lastAt = now;
      this.lastClip = src;
      a.volume = Math.max(0, Math.min(1, o.getVolume()));
      try {
        a.currentTime = 0;
      } catch {
      }
      this.playing = a;
      const p = a.play();
      if (p && typeof p.then === "function") p.then(() => {
        this.played.push(src);
      }).catch(() => {
      });
      else this.played.push(src);
      return src;
    } catch {
      return null;
    }
  }
}
const voiceSprinkle = new VoiceSprinkle();
if (typeof window !== "undefined") window.__voiceSprinkle = voiceSprinkle;
export {
  VOICE_COOLDOWN_MS,
  voiceSprinkle
};
