// Acid Roulette — European Single-Zero Engine (100% FREE PLAY-MONEY ACID CHIPS ONLY)
// Zero real money, zero cash-out, zero external casino trademarks.

export const WHEEL_SEQUENCE = Object.freeze([
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
]);

export const RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export const BLACK_NUMBERS = new Set([
  2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35,
]);

export const CHIP_VALUES = Object.freeze([10, 25, 100, 500, 1000]);
export const STARTING_CHIPS = 5000;
export const SURGE_MULTIPLIERS = Object.freeze([50, 100, 150, 250]);

export function getNumberColor(n) {
  if (n === 0) return "green";
  if (RED_NUMBERS.has(n)) return "red";
  if (BLACK_NUMBERS.has(n)) return "black";
  throw new Error("Invalid roulette number: " + n);
}

export function getNumberMeta(n) {
  if (!Number.isInteger(n) || n < 0 || n > 36) {
    throw new Error("Invalid roulette number: " + n);
  }
  const color = getNumberColor(n);
  if (n === 0) {
    return {
      number: 0,
      color: "green",
      parity: null,
      range: null,
      dozen: null,
      column: null,
      callout: "0 GREEN · ZERO",
    };
  }
  const parity = n % 2 === 0 ? "even" : "odd";
  const range = n <= 18 ? "1-18" : "19-36";
  const dozen = Math.ceil(n / 12);
  const column = ((n - 1) % 3) + 1;
  return {
    number: n,
    color,
    parity,
    range,
    dozen,
    column,
    callout: `${n} ${color.toUpperCase()} · ${parity.toUpperCase()} · ${range.replace("-", "–")}`,
  };
}

// Build complete canonical bet registry so every valid inside & outside bet is validated in O(1)
function buildBetRegistry() {
  const reg = new Map();
  const add = (key, type, numbers, baseOdds, label) => {
    const sorted = [...numbers].sort((a, b) => a - b);
    reg.set(key, {
      key,
      type,
      numbers: Object.freeze(sorted),
      numberSet: new Set(sorted),
      baseOdds, // profit per 1 unit staked (total return = (baseOdds + 1) * stake)
      label,
    });
  };

  // Straight Up (0..36): 35:1 (or 29:1 non-surged when Acid Surge ON)
  for (let n = 0; n <= 36; n++) {
    add(`straight:${n}`, "straight", [n], 35, `Straight ${n}`);
  }

  // Splits (17:1): 0-1, 0-2, 0-3 + horizontal & vertical adjacent pairs on 3x12 grid
  for (const z of [1, 2, 3]) {
    add(`split:0-${z}`, "split", [0, z], 17, `Split 0/${z}`);
  }
  for (let row = 0; row < 12; row++) {
    const a = row * 3 + 1;
    const b = row * 3 + 2;
    const c = row * 3 + 3;
    // Same-row splits (within street)
    add(`split:${a}-${b}`, "split", [a, b], 17, `Split ${a}/${b}`);
    add(`split:${b}-${c}`, "split", [b, c], 17, `Split ${b}/${c}`);
    // Adjacent-row splits (along column)
    if (row < 11) {
      add(`split:${a}-${a + 3}`, "split", [a, a + 3], 17, `Split ${a}/${a + 3}`);
      add(`split:${b}-${b + 3}`, "split", [b, b + 3], 17, `Split ${b}/${b + 3}`);
      add(`split:${c}-${c + 3}`, "split", [c, c + 3], 17, `Split ${c}/${c + 3}`);
    }
  }

  // Streets (11:1): 0-1-2, 0-2-3, and each 3-number row 1-2-3 .. 34-35-36
  add("street:0-1-2", "street", [0, 1, 2], 11, "Street 0/1/2");
  add("street:0-2-3", "street", [0, 2, 3], 11, "Street 0/2/3");
  for (let row = 0; row < 12; row++) {
    const a = row * 3 + 1;
    const b = a + 1;
    const c = a + 2;
    add(`street:${a}-${b}-${c}`, "street", [a, b, c], 11, `Street ${a}–${c}`);
  }

  // Corners (8:1): First Four 0-1-2-3, plus every 2x2 square on the 3x12 grid
  add("corner:0-1-2-3", "corner", [0, 1, 2, 3], 8, "First Four 0–3");
  for (let row = 0; row < 11; row++) {
    const a = row * 3 + 1;
    const b = row * 3 + 2;
    const c = row * 3 + 3;
    add(`corner:${a}-${b}-${a + 3}-${b + 3}`, "corner", [a, b, a + 3, b + 3], 8, `Corner ${a}/${b}/${a + 3}/${b + 3}`);
    add(`corner:${b}-${c}-${b + 3}-${c + 3}`, "corner", [b, c, b + 3, c + 3], 8, `Corner ${b}/${c}/${b + 3}/${c + 3}`);
  }

  // Six-Lines (5:1): every pair of adjacent streets
  for (let row = 0; row < 11; row++) {
    const a = row * 3 + 1;
    const nums = [a, a + 1, a + 2, a + 3, a + 4, a + 5];
    add(`sixline:${nums.join("-")}`, "sixline", nums, 5, `Six-Line ${a}–${a + 5}`);
  }

  // Dozens (2:1)
  add("dozen:1", "dozen", Array.from({ length: 12 }, (_, i) => i + 1), 2, "1st 12");
  add("dozen:2", "dozen", Array.from({ length: 12 }, (_, i) => i + 13), 2, "2nd 12");
  add("dozen:3", "dozen", Array.from({ length: 12 }, (_, i) => i + 25), 2, "3rd 12");

  // Columns (2:1)
  add("column:1", "column", Array.from({ length: 12 }, (_, i) => i * 3 + 1), 2, "Col 1 (2:1)");
  add("column:2", "column", Array.from({ length: 12 }, (_, i) => i * 3 + 2), 2, "Col 2 (2:1)");
  add("column:3", "column", Array.from({ length: 12 }, (_, i) => i * 3 + 3), 2, "Col 3 (2:1)");

  // Even-money outside bets (1:1)
  add("low", "even_money", Array.from({ length: 18 }, (_, i) => i + 1), 1, "1–18");
  add("high", "even_money", Array.from({ length: 18 }, (_, i) => i + 19), 1, "19–36");
  add("even", "even_money", Array.from({ length: 18 }, (_, i) => (i + 1) * 2), 1, "EVEN");
  add("odd", "even_money", Array.from({ length: 18 }, (_, i) => i * 2 + 1), 1, "ODD");
  add("red", "even_money", [...RED_NUMBERS], 1, "RED");
  add("black", "even_money", [...BLACK_NUMBERS], 1, "BLACK");

  return reg;
}

export const BET_REGISTRY = buildBetRegistry();

export function getBetDef(betKey) {
  return BET_REGISTRY.get(betKey) || null;
}

export function isValidBetKey(betKey) {
  return BET_REGISTRY.has(betKey);
}

// Racetrack call-bet expansion into canonical inside bet placements
// Returns array of { betKey, units } where amount = units * chipValue
export function expandRacetrackBet(type, centerNumber = 0) {
  if (type === "voisins") {
    return [
      { betKey: "street:0-2-3", units: 2 },
      { betKey: "split:4-7", units: 1 },
      { betKey: "split:12-15", units: 1 },
      { betKey: "split:18-21", units: 1 },
      { betKey: "split:19-22", units: 1 },
      { betKey: "corner:25-26-28-29", units: 2 },
      { betKey: "split:32-35", units: 1 },
    ];
  }
  if (type === "tiers") {
    return [
      { betKey: "split:5-8", units: 1 },
      { betKey: "split:10-11", units: 1 },
      { betKey: "split:13-16", units: 1 },
      { betKey: "split:23-24", units: 1 },
      { betKey: "split:27-30", units: 1 },
      { betKey: "split:33-36", units: 1 },
    ];
  }
  if (type === "orphelins") {
    return [
      { betKey: "straight:1", units: 1 },
      { betKey: "split:6-9", units: 1 },
      { betKey: "split:14-17", units: 1 },
      { betKey: "split:17-20", units: 1 },
      { betKey: "split:31-34", units: 1 },
    ];
  }
  if (type === "zero") {
    return [
      { betKey: "split:0-3", units: 1 },
      { betKey: "split:12-15", units: 1 },
      { betKey: "straight:26", units: 1 },
      { betKey: "split:32-35", units: 1 },
    ];
  }
  if (type === "neighbours") {
    const idx = WHEEL_SEQUENCE.indexOf(Number(centerNumber));
    if (idx === -1) return null;
    const len = WHEEL_SEQUENCE.length;
    const out = [];
    for (let offset = -2; offset <= 2; offset++) {
      const n = WHEEL_SEQUENCE[(idx + offset + len) % len];
      out.push({ betKey: `straight:${n}`, units: 1 });
    }
    return out;
  }
  return null;
}

export function generateAcidSurge(rng = Math.random) {
  // Pick 1..3 distinct numbers and assign 50x, 100x, 150x, or 250x
  const count = 1 + Math.floor(rng() * 3); // 1, 2, or 3
  const pool = [...WHEEL_SEQUENCE];
  const multipliers = {};
  const weights = [50, 50, 50, 100, 100, 150, 150, 250];
  for (let i = 0; i < count; i++) {
    const pickIdx = Math.floor(rng() * pool.length);
    const num = pool.splice(pickIdx, 1)[0];
    const mult = weights[Math.floor(rng() * weights.length)];
    multipliers[num] = mult;
  }
  return multipliers;
}

export function spinWheelNumber(rng = Math.random) {
  const idx = Math.floor(rng() * WHEEL_SEQUENCE.length);
  return WHEEL_SEQUENCE[idx];
}

/**
 * Evaluate a player's bets map ({ [betKey]: amount }) against winningNumber.
 * - acidSurge OFF: Straight-up pays 35:1 (total return 36x stake).
 * - acidSurge ON:
 *   - Straight-up on a surged number pays surgeMultiplier (e.g. 100x total return = 99:1 profit + stake).
 *   - Straight-up on a non-surged number pays 29:1 (total return 30x stake).
 * - All non-straight bets (Split 17:1, Street 11:1, Corner 8:1, Six-Line 5:1, Dozen/Col 2:1, Even-money 1:1) unchanged.
 */
export function evaluateBets(bets, winningNumber, { acidSurge = false, surgeMultipliers = {} } = {}) {
  let totalStaked = 0;
  let totalReturn = 0;
  let surgeHit = null;
  const winningBets = [];

  for (const [betKey, rawAmount] of Object.entries(bets || {})) {
    const amount = Number(rawAmount) || 0;
    if (amount <= 0) continue;
    const def = BET_REGISTRY.get(betKey);
    if (!def) continue;
    totalStaked += amount;

    if (def.numberSet.has(winningNumber)) {
      let ret = 0;
      let multUsed = def.baseOdds + 1;
      if (def.type === "straight" && acidSurge) {
        const sm = surgeMultipliers && surgeMultipliers[winningNumber];
        if (sm) {
          multUsed = sm;
          ret = amount * sm;
          surgeHit = { number: winningNumber, multiplier: sm };
        } else {
          multUsed = 30; // 29:1 profit + 1x stake
          ret = amount * 30;
        }
      } else {
        ret = amount * (def.baseOdds + 1);
      }
      totalReturn += ret;
      winningBets.push({
        betKey,
        label: def.label,
        stake: amount,
        totalReturn: ret,
        profit: ret - amount,
        multiplier: multUsed,
      });
    }
  }

  return {
    totalStaked,
    totalReturn,
    netProfit: totalReturn - totalStaked,
    surgeHit,
    winningBets,
  };
}

export function computeHotCold(history) {
  const counts = new Array(37).fill(0);
  const lastSeen = new Array(37).fill(-1);
  let red = 0;
  let black = 0;
  let green = 0;

  // history[0] is most recent
  for (let i = 0; i < history.length; i++) {
    const n = history[i];
    if (n < 0 || n > 36) continue;
    counts[n]++;
    if (lastSeen[n] === -1) lastSeen[n] = i;
    const c = getNumberColor(n);
    if (c === "red") red++;
    else if (c === "black") black++;
    else green++;
  }

  const all = Array.from({ length: 37 }, (_, n) => ({
    number: n,
    color: getNumberColor(n),
    count: counts[n],
    lastSeen: lastSeen[n] === -1 ? 9999 : lastSeen[n],
  }));

  const hot = [...all]
    .sort((a, b) => b.count - a.count || a.lastSeen - b.lastSeen || a.number - b.number)
    .slice(0, 4);

  const cold = [...all]
    .sort((a, b) => a.count - b.count || b.lastSeen - a.lastSeen || a.number - b.number)
    .slice(0, 4);

  const total = history.length || 1;
  return {
    hot,
    cold,
    stats: {
      total: history.length,
      redPct: Math.round((red / total) * 100),
      blackPct: Math.round((black / total) * 100),
      greenPct: Math.round((green / total) * 100),
    },
  };
}

// ---------- Repeat Bet (standard roulette "Repeat": re-place last spin's bets) ----------
export function sumBets(bets) {
  let s = 0;
  for (const v of Object.values(bets || {})) s += Number(v) || 0;
  return s;
}

/**
 * Decide whether a Repeat Bet may be placed, and what it places.
 * Rules (safe, no accidental double-stake):
 *  - betting must be open
 *  - there must be a saved previous-spin bet
 *  - current bets must be empty (if bets are already down, Repeat is refused; use Clear first or 2x Double)
 *  - player must have enough chips for the full previous bet
 * Returns { ok: true, bets: {...}, total } or { ok: false, code, error }.
 */
export function planRepeatBet({ phase, chips, currentBets, lastBets }) {
  if (phase !== "betting") {
    return { ok: false, code: "closed", error: "Betting is closed during the spin." };
  }
  const prev = Object.entries(lastBets || {}).filter(([k, v]) => Number(v) > 0 && isValidBetKey(k));
  if (prev.length === 0) {
    return { ok: false, code: "none", error: "No previous bet to repeat yet — spin once first." };
  }
  if (sumBets(currentBets) > 0) {
    return { ok: false, code: "has_bets", error: "Clear your current bets first to use Repeat Bet." };
  }
  const total = prev.reduce((s, [, v]) => s + Number(v), 0);
  if ((Number(chips) || 0) < total) {
    return {
      ok: false,
      code: "chips",
      error: `Not enough Acid Chips to Repeat Bet — needs ${total.toLocaleString("en-GB")}, you have ${(Number(chips) || 0).toLocaleString("en-GB")}.`,
    };
  }
  const bets = {};
  for (const [k, v] of prev) bets[k] = Number(v);
  return { ok: true, bets, total };
}
