// Acid Roulette — Unit & 5,000-Spin Fuzz Test Suite
import assert from "node:assert/strict";
import {
  WHEEL_SEQUENCE,
  RED_NUMBERS,
  BLACK_NUMBERS,
  BET_REGISTRY,
  getNumberColor,
  getNumberMeta,
  expandRacetrackBet,
  evaluateBets,
  generateAcidSurge,
  spinWheelNumber,
  computeHotCold,
  STARTING_CHIPS,
  planRepeatBet,
  sumBets,
} from "./engine.js";

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("PASS  " + name);
  } catch (err) {
    failed++;
    console.error("FAIL  " + name + " — " + err.message);
  }
}

// 1. Exact European Single-Zero Wheel Sequence & Colours
test("Exact 37-pocket European Single-Zero clockwise wheel sequence", () => {
  const expected = [
    0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,
    5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26,
  ];
  assert.deepEqual([...WHEEL_SEQUENCE], expected);
  assert.equal(WHEEL_SEQUENCE.length, 37);
  assert.equal(new Set(WHEEL_SEQUENCE).size, 37);
});

test("True European pocket colours (1 green, 18 red, 18 black, alternating around 0)", () => {
  assert.equal(getNumberColor(0), "green");
  assert.equal(RED_NUMBERS.size, 18);
  assert.equal(BLACK_NUMBERS.size, 18);
  // Every adjacent pair away from 0 alternates red/black on a European wheel
  for (let i = 1; i < WHEEL_SEQUENCE.length - 1; i++) {
    const c1 = getNumberColor(WHEEL_SEQUENCE[i]);
    const c2 = getNumberColor(WHEEL_SEQUENCE[i + 1]);
    assert.notEqual(c1, c2, `Adjacent pockets ${WHEEL_SEQUENCE[i]} and ${WHEEL_SEQUENCE[i + 1]} should alternate`);
  }
  assert.equal(getNumberColor(32), "red");
  assert.equal(getNumberColor(26), "black");
  assert.equal(getNumberMeta(17).callout, "17 BLACK · ODD · 1–18");
  assert.equal(getNumberMeta(0).callout, "0 GREEN · ZERO");
});

// 2. Inside Bet Payouts (Acid Surge OFF)
test("Straight Up pays 35:1 (36x return) when Acid Surge is OFF", () => {
  const res = evaluateBets({ "straight:17": 100 }, 17, { acidSurge: false });
  assert.equal(res.totalStaked, 100);
  assert.equal(res.totalReturn, 3600);
  assert.equal(res.netProfit, 3500);
  const miss = evaluateBets({ "straight:17": 100 }, 0, { acidSurge: false });
  assert.equal(miss.totalReturn, 0);
  assert.equal(miss.netProfit, -100);
});

test("Split pays 17:1 (18x return)", () => {
  const res = evaluateBets({ "split:14-17": 50 }, 17, { acidSurge: false });
  assert.equal(res.totalReturn, 900);
  assert.equal(res.netProfit, 850);
  const res0 = evaluateBets({ "split:0-2": 25 }, 0, { acidSurge: false });
  assert.equal(res0.totalReturn, 450);
});

test("Street pays 11:1 (12x return)", () => {
  const res = evaluateBets({ "street:13-14-15": 100 }, 14, { acidSurge: false });
  assert.equal(res.totalReturn, 1200);
  assert.equal(res.netProfit, 1100);
});

test("Corner pays 8:1 (9x return) including First Four 0-1-2-3", () => {
  const res = evaluateBets({ "corner:13-14-16-17": 100 }, 16, { acidSurge: false });
  assert.equal(res.totalReturn, 900);
  const ff = evaluateBets({ "corner:0-1-2-3": 100 }, 0, { acidSurge: false });
  assert.equal(ff.totalReturn, 900);
});

test("Six-Line pays 5:1 (6x return)", () => {
  const res = evaluateBets({ "sixline:13-14-15-16-17-18": 100 }, 18, { acidSurge: false });
  assert.equal(res.totalReturn, 600);
  assert.equal(res.netProfit, 500);
});

// 3. Outside Bet Payouts
test("Dozens and Columns pay 2:1 (3x return) and lose on 0", () => {
  assert.equal(evaluateBets({ "dozen:2": 100 }, 17).totalReturn, 300);
  assert.equal(evaluateBets({ "dozen:2": 100 }, 0).totalReturn, 0);
  assert.equal(evaluateBets({ "column:2": 100 }, 17).totalReturn, 300);
  assert.equal(evaluateBets({ "column:2": 100 }, 0).totalReturn, 0);
});

test("Even-money outside bets (1-18, 19-36, Even, Odd, Red, Black) pay 1:1 and lose on 0", () => {
  assert.equal(evaluateBets({ low: 100, odd: 100, black: 100 }, 17).totalReturn, 600);
  assert.equal(evaluateBets({ high: 100, even: 100, red: 100 }, 32).totalReturn, 600);
  assert.equal(evaluateBets({ low: 100, high: 100, even: 100, odd: 100, red: 100, black: 100 }, 0).totalReturn, 0);
});

// 4. Acid Surge ON vs OFF
test("Acid Surge ON: surged straight-up pays boosted multiplier, non-surged pays 29:1 (30x), splits unchanged", () => {
  const surge = { 17: 250, 0: 100 };
  const hitSurge = evaluateBets({ "straight:17": 10 }, 17, { acidSurge: true, surgeMultipliers: surge });
  assert.equal(hitSurge.totalReturn, 2500);
  assert.equal(hitSurge.surgeHit?.multiplier, 250);

  const hitNormal = evaluateBets({ "straight:5": 10 }, 5, { acidSurge: true, surgeMultipliers: surge });
  assert.equal(hitNormal.totalReturn, 300); // 29:1 + stake
  assert.equal(hitNormal.surgeHit, null);

  // Non-straight bets unaffected by Acid Surge
  const splitHit = evaluateBets({ "split:14-17": 10 }, 17, { acidSurge: true, surgeMultipliers: surge });
  assert.equal(splitHit.totalReturn, 180); // 17:1 + stake
});

test("generateAcidSurge returns 1–3 distinct valid numbers with valid multipliers", () => {
  for (let i = 0; i < 200; i++) {
    const s = generateAcidSurge();
    const keys = Object.keys(s).map(Number);
    assert.ok(keys.length >= 1 && keys.length <= 3);
    for (const k of keys) {
      assert.ok(k >= 0 && k <= 36);
      assert.ok([50, 100, 150, 250].includes(s[k]));
    }
  }
});

// 5. Racetrack Call Bets
test("Racetrack call bets (Voisins, Tiers, Orphelins, Zero, ±2 Neighbours) expand to valid canonical bets", () => {
  const v = expandRacetrackBet("voisins");
  assert.equal(v.reduce((s, x) => s + x.units, 0), 9);
  for (const x of v) assert.ok(BET_REGISTRY.has(x.betKey));

  const t = expandRacetrackBet("tiers");
  assert.equal(t.reduce((s, x) => s + x.units, 0), 6);
  for (const x of t) assert.ok(BET_REGISTRY.has(x.betKey));

  const o = expandRacetrackBet("orphelins");
  assert.equal(o.reduce((s, x) => s + x.units, 0), 5);
  for (const x of o) assert.ok(BET_REGISTRY.has(x.betKey));

  const z = expandRacetrackBet("zero");
  assert.equal(z.reduce((s, x) => s + x.units, 0), 4);
  for (const x of z) assert.ok(BET_REGISTRY.has(x.betKey));

  // Neighbours of 0 on European wheel: 3, 26, 0, 32, 15
  const nb = expandRacetrackBet("neighbours", 0);
  assert.deepEqual(nb.map((x) => x.betKey), [
    "straight:3", "straight:26", "straight:0", "straight:32", "straight:15",
  ]);
});

// 6. Hot & Cold calculator
test("Hot & Cold calculator ranks most/least frequent numbers and percentages accurately", () => {
  const hist = [17, 17, 17, 32, 32, 0, 17, 8, 23, 32];
  const hc = computeHotCold(hist);
  assert.equal(hc.hot[0].number, 17);
  assert.equal(hc.hot[0].count, 4);
  assert.equal(hc.hot[1].number, 32);
  assert.equal(hc.cold.length, 4);
  assert.equal(hc.cold[0].count, 0);
  assert.equal(hc.stats.total, 10);
  assert.equal(hc.stats.greenPct, 10);
});

// 7. 5,000-Spin Distribution & Balance Conservation Fuzz Test
test("5,000-spin fuzz test: fair single-zero distribution & exact chip balance conservation", () => {
  let seed = 133742;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const counts = new Array(37).fill(0);
  let chips = STARTING_CHIPS * 100; // 500,000 bankroll for 5,000 spins
  let totalWagered = 0;
  let totalReturned = 0;
  let redWins = 0;
  let blackWins = 0;
  let zeroHits = 0;

  for (let i = 0; i < 5000; i++) {
    const acidSurge = i % 2 === 0;
    const surge = acidSurge ? generateAcidSurge(rng) : {};
    const bets = {
      red: 25,
      "dozen:1": 25,
      "straight:17": 10,
      "split:0-2": 10,
      "corner:13-14-16-17": 10,
    };
    const stake = Object.values(bets).reduce((a, b) => a + b, 0);
    chips -= stake;
    totalWagered += stake;

    const winNum = spinWheelNumber(rng);
    counts[winNum]++;
    const color = getNumberColor(winNum);
    if (color === "red") redWins++;
    else if (color === "black") blackWins++;
    else zeroHits++;

    const res = evaluateBets(bets, winNum, { acidSurge, surgeMultipliers: surge });
    assert.equal(res.totalStaked, stake);
    assert.equal(res.netProfit, res.totalReturn - stake);
    chips += res.totalReturn;
    totalReturned += res.totalReturn;
  }

  // Exact balance conservation check
  assert.equal(chips, STARTING_CHIPS * 100 - totalWagered + totalReturned);

  // Every pocket hit reasonably close to 5000/37 ≈ 135.1
  for (let n = 0; n <= 36; n++) {
    assert.ok(counts[n] >= 80 && counts[n] <= 200, `Pocket ${n} hit ${counts[n]} times (out of bounds)`);
  }
  assert.ok(redWins > 2100 && redWins < 2750, "Red count in fair range: " + redWins);
  assert.ok(blackWins > 2100 && blackWins < 2750, "Black count in fair range: " + blackWins);
  assert.ok(zeroHits > 80 && zeroHits < 200, "Zero count in fair range: " + zeroHits);
  console.log(`      [5,000-spin stats] Red=${redWins} Black=${blackWins} Zero=${zeroHits} RTP=${((totalReturned / totalWagered) * 100).toFixed(2)}%`);
});

// Repeat Bet planner (standard roulette Repeat: only when table is empty)
test("Repeat Bet: disabled/refused before first spin (no saved previous bet)", () => {
  const r = planRepeatBet({ phase: "betting", chips: 5000, currentBets: {}, lastBets: {} });
  assert.equal(r.ok, false);
  assert.equal(r.code, "none");
});

test("Repeat Bet: re-places the exact previous-spin bets when current bets are empty", () => {
  const last = { "straight:17": 100, red: 250, "split:4-7": 25 };
  const r = planRepeatBet({ phase: "betting", chips: 4000, currentBets: {}, lastBets: last });
  assert.equal(r.ok, true);
  assert.deepEqual(r.bets, last);
  assert.equal(r.total, 375);
  r.bets.red = 1;
  assert.equal(last.red, 250, "returned bets must be a copy");
});

test("Repeat Bet: refused while the player already has bets down (no double-stake)", () => {
  const r = planRepeatBet({ phase: "betting", chips: 4000, currentBets: { black: 25 }, lastBets: { red: 250 } });
  assert.equal(r.ok, false);
  assert.equal(r.code, "has_bets");
});

test("Repeat Bet: refused with a clear message when chips are insufficient", () => {
  const r = planRepeatBet({ phase: "betting", chips: 300, currentBets: {}, lastBets: { red: 500, "straight:0": 100 } });
  assert.equal(r.ok, false);
  assert.equal(r.code, "chips");
  assert.match(r.error, /Not enough Acid Chips/);
  assert.match(r.error, /600/);
  const exact = planRepeatBet({ phase: "betting", chips: 600, currentBets: {}, lastBets: { red: 500, "straight:0": 100 } });
  assert.equal(exact.ok, true);
});

test("Repeat Bet: refused while spinning or showing the result", () => {
  for (const phase of ["spinning", "result"]) {
    const r = planRepeatBet({ phase, chips: 5000, currentBets: {}, lastBets: { red: 100 } });
    assert.equal(r.ok, false);
    assert.equal(r.code, "closed");
  }
});

test("Repeat Bet: ignores invalid keys / zero amounts in saved bets; sumBets totals stakes", () => {
  const r = planRepeatBet({ phase: "betting", chips: 5000, currentBets: {}, lastBets: { red: 100, "bogus:key": 999, black: 0 } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.bets, { red: 100 });
  assert.equal(sumBets({ a: 10, b: 25 }), 35);
  assert.equal(sumBets(null), 0);
});


console.log(`\nUnit/Fuzz Summary: ${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
