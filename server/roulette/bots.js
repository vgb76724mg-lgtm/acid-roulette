// Acid Roulette — Original Cast Bots (Free Play-Money Acid Chips)
import { expandRacetrackBet, WHEEL_SEQUENCE } from "./engine.js";

export const CAST_BOTS = [
  {
    id: "bot-oldbo",
    name: "Old Bo",
    avatar: "/avatars/oldbo.png",
    style: "voisins",
    bio: "Loves Red & Voisins",
    lines: {
      bet: ["Stick it on Red, lad!", "Voisins du Zéro — classic!", "Spin that beauty!"],
      win: ["BOOM! Drinks on Old Bo!", "Never doubted the wheel!", "Pure gold, son!"],
      bigWin: ["ACID SURGE! Call the papers!", "WHAT A HIT! Ring the bell!"],
      loss: ["Rigged! Spin it again!", "One pocket off!"],
    },
  },
  {
    id: "bot-karen",
    name: "Karen",
    avatar: "/avatars/karen.png",
    style: "corners",
    bio: "Corner hunter & 13 fan",
    lines: {
      bet: ["I demand 13 right now!", "Corners only, darling.", "Where's the manager of this wheel?"],
      win: ["Told you! Pay up!", "Finally some service!"],
      bigWin: ["FASCINATING! 100% skill!", "MY LUCKY NUMBER!"],
      loss: ["I'm speaking to the croupier!", "Unbelievable!"],
    },
  },
  {
    id: "bot-kim",
    name: "Kim",
    avatar: "/avatars/kim.png",
    style: "highroller",
    bio: "Chases big Surge numbers",
    lines: {
      bet: ["All aboard the 19–36 rocket!", "Maximum Acid Chips!", "Launch the ball!"],
      win: ["Supreme victory!", "Easy Acid Chips!"],
      bigWin: ["NUCLEAR SURGE HIT!!", "Bow to the High Roller!"],
      loss: ["Tactical reload...", "Next spin is mine."],
    },
  },
  {
    id: "bot-macron",
    name: "Macron",
    avatar: "/avatars/macron.png",
    style: "tiers",
    bio: "Tiers du Cylindre connoisseur",
    lines: {
      bet: ["Tiers du Cylindre, magnifique!", "Un petit split, s'il vous plaît."],
      win: ["Oh là là! C'est parfait!", "Trés chic!"],
      bigWin: ["INCROYABLE! Champagne!", "Vive la Roulette!"],
      loss: ["Sacrebleu!", "C'est la vie..."],
    },
  },
  {
    id: "bot-prichard",
    name: "Prichard",
    avatar: "/avatars/prichard.png",
    style: "black",
    bio: "Steady Black & Columns",
    lines: {
      bet: ["Always bet on Black.", "Column 2 looks overdue."],
      win: ["Textbook play.", "Clean as a whistle."],
      bigWin: ["Staggering return!", "Put that on the board!"],
      loss: ["Variance, mate.", "Hold the line."],
    },
  },
  {
    id: "bot-tinfoil",
    name: "Tinfoil Guy",
    avatar: "/avatars/tinfoil.png",
    style: "zero",
    bio: "Zero & Neighbours mystic",
    lines: {
      bet: ["Zero is vibrating today!", "The magnets favour 26!"],
      win: ["THE SIGNAL WAS REAL!", "I KNEW IT!"],
      bigWin: ["THE MATRIX BROKE! SURGE!!", "TINFOIL NEVER LIES!"],
      loss: ["They switched the ball!", "5G interference!"],
    },
  },
];

export function pickBotLine(botDef, category, rng = Math.random) {
  const arr = botDef.lines[category] || botDef.lines.bet;
  return arr[Math.floor(rng() * arr.length)];
}

export function generateBotBets(botDef, chips, rng = Math.random) {
  const bets = {};
  let budget = Math.min(chips, Math.max(100, Math.floor(chips * 0.14)));
  const addBet = (key, amt) => {
    if (amt <= 0 || amt > budget) return;
    bets[key] = (bets[key] || 0) + amt;
    budget -= amt;
  };

  if (botDef.style === "voisins") {
    addBet("red", 100);
    const ex = expandRacetrackBet("voisins");
    for (const item of ex) addBet(item.betKey, item.units * 25);
  } else if (botDef.style === "corners") {
    addBet("straight:13", 50);
    addBet("corner:13-14-16-17", 100);
    addBet("dozen:2", 100);
  } else if (botDef.style === "highroller") {
    addBet("high", 200);
    const pick = WHEEL_SEQUENCE[Math.floor(rng() * WHEEL_SEQUENCE.length)];
    addBet(`straight:${pick}`, 100);
    addBet("straight:17", 50);
  } else if (botDef.style === "tiers") {
    const ex = expandRacetrackBet("tiers");
    for (const item of ex) addBet(item.betKey, item.units * 25);
    addBet("dozen:3", 100);
  } else if (botDef.style === "black") {
    addBet("black", 150);
    addBet("column:2", 100);
  } else {
    const ex = expandRacetrackBet("zero");
    for (const item of ex) addBet(item.betKey, item.units * 25);
    addBet("straight:0", 50);
  }
  return bets;
}
