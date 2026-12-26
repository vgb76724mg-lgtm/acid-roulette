// Acid Roulette — 1-tap Pub Table House Bots: the same 6 British pub regulars as Per'poker Face (JS47).
// Free play-money Acid Chips only. No real money, no deposits, no cash-outs.
import { isValidBetKey, getBetDef, WHEEL_SEQUENCE } from "./engine.js";

/** Names no house bot may ever take (case-insensitive, plain). Reserved for the owner. */
export const RESERVED_BOT_NAMES = ["gav", "gavin"];
export function isReservedBotName(name) {
  return RESERVED_BOT_NAMES.includes(String(name || "").trim().toLowerCase());
}

export const PUB_PACES = ["snappy", "pub", "chill"];
// Gap between each pub regular dropping their chips during the betting window.
export const PUB_PACE_MS = { snappy: 350, pub: 800, chill: 1500 };
export const PUB_OWNER_PIN = "4444";
export const PUB_MAX = 5;

export const PUB_REGULARS = [
  { key: "pub_kev", name: "Big Kev", style: "steady", color: "#2e7d32", tagline: "Steady — Red/Black, Even/Odd, Dozens",
    lines: {
      bet: ["Steady on. Red for me.", "Even money, nice and steady.", "Right then, chips down."],
      win: ["Lovely. Get that down you!", "Steady wins it."],
      near: ["One pocket off. Typical.", "So close, that."],
      loss: ["Ah well, next spin.", "No bother, pint's still cold."],
    } },
  { key: "pub_brenda", name: "Brenda", style: "cheeky", color: "#d81b60", tagline: "Cheeky — lucky numbers & Corners",
    lines: {
      bet: ["Ooh, lucky number, love!", "Cheeky little corner!", "Go on then, a cheeky one!"],
      win: ["Get in! Told ya!", "Ooh, lovely jubbly!"],
      near: ["Ooh, nearly, chuck!", "So close I could taste it!"],
      loss: ["Well I never!", "Cheeky wheel, that!"],
    } },
  { key: "pub_dave", name: "Dodgy Dave", style: "loose", color: "#6d4c41", tagline: "Loose — bold straight-ups, splits & 0",
    lines: {
      bet: ["Trust me, mate. Straight up.", "Zero's due, honest.", "Nothing dodgy, just a split."],
      win: ["Told you it was legit!", "Pleasure doing business."],
      near: ["Somebody's been peeking…", "That ball was nudged, mate."],
      loss: ["Didn't fancy it anyway.", "Rigged, that. Probably."],
    } },
  { key: "pub_nigel", name: "Posh Nigel", style: "tight", color: "#3949ab", tagline: "Tight & grumpy — cautious outside bets",
    lines: {
      bet: ["A modest outside bet. Naturally.", "Black, and do keep up.", "Careful stakes, obviously."],
      win: ["As expected. Quite.", "Standards, people."],
      near: ["Outrageous. Simply outrageous.", "A whisker. How tiresome."],
      loss: ["Dreadful wheel.", "I shall be writing to the landlord."],
    } },
  { key: "pub_pat", name: "Auntie Pat", style: "fearless", color: "#8e24aa", tagline: "Fearless — chunky chips on Red & favourites",
    lines: {
      bet: ["Red, duck — Auntie's feeling it!", "Chunky chips, duck!", "Come on then, love!"],
      win: ["Ooh, get Auntie, duck!", "Lovely, poppet!"],
      near: ["Nearly, duck! Nearly!", "Cheeky beggar of a ball!"],
      loss: ["Never mind, duck!", "Auntie's seen worse at bingo!"],
    } },
  { key: "pub_sid", name: "Sparky Sid", style: "wildcard", color: "#f9a825", tagline: "Wildcard — straight-ups, streets & dozens",
    lines: {
      bet: ["Spark it up — street!", "Live wire straight-up!", "Let's see what lights up!"],
      win: ["Fully charged!", "Lit up like Blackpool!"],
      near: ["Short circuit! So close!", "Blew a fuse there!"],
      loss: ["Tripped the switch.", "Power cut!"],
    } },
];

export const PUB_KEYS = new Set(PUB_REGULARS.map((p) => p.key));
export function isPubBotKey(k) { return !!k && PUB_KEYS.has(k); }
export function pubRegular(key) { return PUB_REGULARS.find((p) => p.key === key) || null; }

/** Roster with reserved names stripped, so a bot can never sit down as plain Gav / Gavin. */
export function safePubRoster() {
  return PUB_REGULARS.filter((p) => !isReservedBotName(p.name));
}

export function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * Shuffle-bag: draw the next regular not already seated. Every regular gets a turn before any repeats,
 * so all 6 rotate in across fills. Returns the regular or null.
 */
export function drawFromBag(bag, seatedKeys, rng = Math.random) {
  const seated = new Set(seatedKeys);
  for (let tries = 0; tries < 3; tries++) {
    while (bag.length) {
      const key = bag.shift();
      const reg = pubRegular(key);
      if (reg && !seated.has(key) && !isReservedBotName(reg.name)) return reg;
    }
    bag.push(...shuffle(safePubRoster().map((p) => p.key), rng));
    if (safePubRoster().every((p) => seated.has(p.key))) return null;
  }
  return null;
}

const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
const STRAIGHTS = Array.from({ length: 37 }, (_, n) => "straight:" + n);
export function pickPubLine(reg, kind, rng = Math.random) {
  const arr = (reg && reg.lines[kind]) || (reg && reg.lines.bet) || [""];
  return pick(arr, rng);
}

// Canonical inside-bet keys (validated against the engine registry at generation time)
const ALL_SPLITS = [];
const ALL_STREETS = [];
const ALL_CORNERS = [];
for (let row = 0; row < 12; row++) {
  const a = row * 3 + 1, b = a + 1, c = a + 2;
  for (const k of [`split:${a}-${b}`, `split:${b}-${c}`]) if (isValidBetKey(k)) ALL_SPLITS.push(k);
  if (row < 11) for (const k of [`split:${a}-${a + 3}`, `split:${b}-${b + 3}`, `split:${c}-${c + 3}`]) if (isValidBetKey(k)) ALL_SPLITS.push(k);
  ALL_STREETS.push(`street:${a}-${b}-${c}`);
  if (row < 11) { ALL_CORNERS.push(`corner:${a}-${b}-${a + 3}-${b + 3}`, `corner:${b}-${c}-${b + 3}-${c + 3}`); }
}
for (const z of [1, 2, 3]) ALL_SPLITS.push("split:0-" + z);
ALL_CORNERS.push("corner:0-1-2-3");

/**
 * Personality-driven fun-chip bets for one betting window. Returns { [betKey]: amount }.
 * Never stakes more than the bot holds; amounts are multiples of 25.
 */
export function generatePubBets(reg, chips, rng = Math.random) {
  const bets = {};
  let budget = Math.min(chips, Math.max(50, Math.floor(chips * 0.16)));
  const add = (key, amt) => {
    if (!isValidBetKey(key) || amt < 25) return;
    amt = Math.min(amt, Math.floor(budget / 25) * 25);
    if (amt < 25) return;
    bets[key] = (bets[key] || 0) + amt;
    budget -= amt;
  };
  const lucky = () => "straight:" + Math.floor(rng() * 37);
  switch (reg.style) {
    case "steady": { // Big Kev: Red/Black, Even/Odd, Dozens
      add(rng() < 0.5 ? "red" : "black", 100);
      if (rng() < 0.6) add(pick(["even", "odd", "low", "high"], rng), 50);
      if (rng() < 0.5) add("dozen:" + (1 + Math.floor(rng() * 3)), 50);
      break;
    }
    case "cheeky": { // Brenda: lucky numbers + corners
      add(lucky(), 25);
      if (rng() < 0.6) add(lucky(), 25);
      add(pick(ALL_CORNERS, rng), 50);
      if (rng() < 0.4) add(pick(ALL_CORNERS, rng), 25);
      break;
    }
    case "loose": { // Dodgy Dave: bold straight-ups & splits, chases 0
      add(lucky(), 50 + 25 * Math.floor(rng() * 3));
      add(pick(ALL_SPLITS, rng), 50);
      if (rng() < 0.55) add(rng() < 0.6 ? "straight:0" : pick(["split:0-1", "split:0-2", "split:0-3"], rng), 25);
      break;
    }
    case "tight": { // Posh Nigel: cautious small outside bets
      add(pick(["red", "black", "even", "odd", "low", "high"], rng), 50);
      if (rng() < 0.35) add("dozen:" + (1 + Math.floor(rng() * 3)), 25);
      break;
    }
    case "fearless": { // Auntie Pat: chunky chips on Red + favourite numbers
      add("red", 200);
      add("straight:" + pick([7, 17, 21, 3], rng), 50);
      if (rng() < 0.5) add(lucky(), 50);
      break;
    }
    default: { // Sparky Sid: unpredictable mix of straight-ups, streets, dozens
      const roll = rng();
      if (roll < 0.34) { add(lucky(), 50); add(pick(ALL_STREETS, rng), 50); }
      else if (roll < 0.67) { add(pick(ALL_STREETS, rng), 75); add("dozen:" + (1 + Math.floor(rng() * 3)), 50); }
      else { add(lucky(), 25); add(lucky(), 25); add("dozen:" + (1 + Math.floor(rng() * 3)), 75); if (rng() < 0.5) add(pick(["column:1", "column:2", "column:3"], rng), 25); }
      break;
    }
  }
  if (!Object.keys(bets).length && chips >= 25) add("red", 25);
  return bets;
}

/** Near-miss: lost, but the ball landed on a wheel neighbour of a number the bot backed. */
export function isNearMiss(bets, winningNumber) {
  const idx = WHEEL_SEQUENCE.indexOf(winningNumber);
  if (idx < 0) return false;
  const len = WHEEL_SEQUENCE.length;
  const neigh = new Set([WHEEL_SEQUENCE[(idx + 1) % len], WHEEL_SEQUENCE[(idx - 1 + len) % len]]);
  for (const [k, amt] of Object.entries(bets || {})) {
    if (!(Number(amt) > 0)) continue;
    const def = getBetDef(k);
    if (!def) continue;
    if (def.type === "straight" || def.type === "split") {
      for (const n of def.numbers) if (neigh.has(n)) return true;
    }
  }
  return false;
}

/** Short human label for a bet key, e.g. "straight:17" -> "17", "dozen:2" -> "2nd 12". */
export function betLabel(k) {
  const def = getBetDef(k);
  if (!def) return k;
  if (def.type === "straight") return String(def.numbers[0]);
  return def.label.replace(/\s*\(.*\)$/, "");
}

export function describeBets(bets) {
  return Object.entries(bets || {}).filter(([, v]) => Number(v) > 0).map(([k, v]) => betLabel(k) + " " + Number(v)).join(" · ");
}
