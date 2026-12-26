// Acid Roulette — unit tests for the 1-tap Pub Table House Bots (free play-money Acid Chips only)
import assert from "node:assert/strict";
import {
  PUB_REGULARS, RESERVED_BOT_NAMES, isReservedBotName, safePubRoster, drawFromBag, generatePubBets,
  isNearMiss, describeBets, PUB_PACE_MS,
} from "./pubBots.js";
import { isValidBetKey, evaluateBets, STARTING_CHIPS, WHEEL_SEQUENCE } from "./engine.js";

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("PASS  " + name); }
  catch (err) { failed++; console.error("FAIL  " + name + " — " + err.message); }
}

test("Roster is the 6 Per'poker Face pub regulars", () => {
  assert.deepEqual(PUB_REGULARS.map((p) => p.name), ["Big Kev", "Brenda", "Dodgy Dave", "Posh Nigel", "Auntie Pat", "Sparky Sid"]);
});

test("Name block: plain Gav / Gavin (any case, padded) are reserved; regulars are not", () => {
  for (const n of ["Gav", "gavin", " GAV ", "Gavin", "gAvIn"]) assert.ok(isReservedBotName(n), n);
  for (const n of ["Gav Plasterer", "Gavin's mate", "Big Kev", ""]) assert.ok(!isReservedBotName(n), n);
  assert.deepEqual(RESERVED_BOT_NAMES, ["gav", "gavin"]);
  assert.equal(safePubRoster().length, 6);
  const sneaky = [...PUB_REGULARS, { key: "x", name: "Gavin" }].filter((p) => !isReservedBotName(p.name));
  assert.ok(!sneaky.some((p) => isReservedBotName(p.name)));
});

test("Shuffle-bag: all 6 regulars rotate in before any repeat, never duplicates seated", () => {
  for (let trial = 0; trial < 50; trial++) {
    const bag = [];
    const seen = [];
    for (let fill = 0; fill < 6; fill++) { // fill 1 bot at a time, clearing between
      const reg = drawFromBag(bag, []);
      seen.push(reg.key);
    }
    // first 6 draws cover all 6 (bag may reshuffle after empty, but within a bag no repeats)
    assert.equal(new Set(seen).size, 6, "draws: " + seen.join(","));
    const seated = [];
    const bag2 = [];
    for (let i = 0; i < 5; i++) { const r = drawFromBag(bag2, seated); assert.ok(!seated.includes(r.key)); seated.push(r.key); }
    assert.equal(new Set(seated).size, 5);
  }
});

test("Every pub regular places only valid roulette bets, within chips, multiples of 25", () => {
  for (const reg of PUB_REGULARS) {
    for (let i = 0; i < 400; i++) {
      const chips = [500, 1200, STARTING_CHIPS, 20000][i % 4];
      const bets = generatePubBets(reg, chips);
      const keys = Object.keys(bets);
      assert.ok(keys.length >= 1, reg.name + " placed nothing");
      let total = 0;
      for (const k of keys) {
        assert.ok(isValidBetKey(k), reg.name + " invalid bet " + k);
        assert.ok(bets[k] > 0 && bets[k] % 25 === 0, reg.name + " odd amount " + bets[k]);
        total += bets[k];
      }
      assert.ok(total <= chips, reg.name + " overstaked");
    }
  }
});

test("Personalities favour their signature bets", () => {
  const share = (reg, pred) => { let hit = 0; for (let i = 0; i < 500; i++) { const b = generatePubBets(reg, STARTING_CHIPS); if (Object.keys(b).some(pred)) hit++; } return hit / 500; };
  const by = Object.fromEntries(PUB_REGULARS.map((p) => [p.key, p]));
  assert.ok(share(by.pub_kev, (k) => ["red", "black", "even", "odd", "low", "high"].includes(k) || k.startsWith("dozen:")) > 0.95);
  assert.ok(share(by.pub_brenda, (k) => k.startsWith("corner:")) > 0.95);
  assert.ok(share(by.pub_dave, (k) => k.startsWith("split:")) > 0.95);
  assert.ok(share(by.pub_dave, (k) => k === "straight:0" || k.startsWith("split:0-")) > 0.4, "Dave chases 0");
  assert.ok(share(by.pub_nigel, (k) => k.startsWith("straight:") || k.startsWith("split:")) < 0.01, "Nigel stays outside");
  assert.ok(share(by.pub_pat, (k) => k === "red") > 0.99);
  assert.ok(share(by.pub_sid, (k) => k.startsWith("street:")) > 0.4);
});

test("Chip payout math: pub bets settle exactly like the engine (stake deducted, return credited)", () => {
  for (const reg of PUB_REGULARS) {
    for (let i = 0; i < 300; i++) {
      let chips = STARTING_CHIPS;
      const bets = generatePubBets(reg, chips);
      const stake = Object.values(bets).reduce((a, b) => a + b, 0);
      chips -= stake;
      const win = WHEEL_SEQUENCE[i % 37];
      const res = evaluateBets(bets, win, { acidSurge: i % 2 === 0, surgeMultipliers: { [win]: 100 } });
      chips += res.totalReturn;
      assert.equal(chips, STARTING_CHIPS - stake + res.totalReturn);
      assert.equal(res.netProfit, res.totalReturn - stake);
      assert.ok(chips >= 0);
    }
  }
  // Known payouts: Red 100 on red -> 200 back; straight 25 on 17 -> 900 back (35:1)
  assert.equal(evaluateBets({ red: 100 }, 1, {}).totalReturn, 200);
  assert.equal(evaluateBets({ "straight:17": 25 }, 17, {}).totalReturn, 900);
  assert.equal(evaluateBets({ red: 200 }, 0, {}).totalReturn, 0);
});

test("Near-miss detection: wheel neighbour of a backed straight/split counts, distant miss does not", () => {
  const idx = WHEEL_SEQUENCE.indexOf(17);
  const nb = WHEEL_SEQUENCE[(idx + 1) % 37];
  assert.ok(isNearMiss({ "straight:17": 25 }, nb));
  const far = WHEEL_SEQUENCE[(idx + 6) % 37];
  assert.ok(!isNearMiss({ "straight:17": 25 }, far));
  assert.ok(!isNearMiss({ red: 100 }, nb));
});

test("Bet summaries are readable and pace dial has 3 speeds", () => {
  assert.equal(describeBets({ red: 100, "straight:17": 25 }), "RED 100 · 17 25");
  assert.deepEqual(Object.keys(PUB_PACE_MS), ["snappy", "pub", "chill"]);
});

test("Banter lines exist for bet/win/near/loss and contain no real-money wording or owner names", () => {
  const bad = /£|\$|cash|withdraw|deposit|real money|gav|gavin/i;
  for (const reg of PUB_REGULARS) for (const kind of ["bet", "win", "near", "loss"]) {
    assert.ok(reg.lines[kind].length >= 2, reg.name + " " + kind);
    for (const l of reg.lines[kind]) assert.ok(!bad.test(l), l);
  }
});

console.log(
`Pub Bots Summary: ${passed}/${passed + failed} passed`);
if (failed) process.exit(1);
