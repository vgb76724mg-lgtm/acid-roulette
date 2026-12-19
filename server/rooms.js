// Player profile characters: only our own /avatars/<key>.png files are accepted as character picks.
const PROFILE_CHAR_AVATARS = new Set(["oldbo", "kim", "macron", "prichard", "karen", "tinfoil", "alice", "tiggy_kid"].map((k) => "/avatars/" + k + ".png"));
export function isProfileCharAvatar(a) { return typeof a === "string" && PROFILE_CHAR_AVATARS.has(a); }

// Acid Roulette — Room & Socket.IO State Manager (FREE PLAY-MONEY ACID CHIPS ONLY)
import {
  STARTING_CHIPS,
  isValidBetKey,
  expandRacetrackBet,
  generateAcidSurge,
  spinWheelNumber,
  evaluateBets,
  getNumberMeta,
  computeHotCold,
  planRepeatBet,
} from "./roulette/engine.js";
import { CAST_BOTS, generateBotBets, pickBotLine } from "./roulette/bots.js";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const rooms = new Map();

export const DEFAULT_FUSE_BOARD = Object.freeze({
  spinSpeed: "dramatic", // dramatic | normal | quick
  acidSurge: true,
  autoSpin: "manual",    // manual | 15s | 25s
  soundEnabled: true,
  botsEnabled: true,
});

const SPIN_DURATIONS = {
  dramatic: 5400,
  normal: 3600,
  quick: 2000,
};

function getSpinDurationMs(speed) {
  const envOverride = Number(process.env.AR_SPIN_MS || 0);
  if (envOverride > 0) return envOverride;
  return SPIN_DURATIONS[speed] || SPIN_DURATIONS.dramatic;
}

function getResultHoldMs() {
  const envOverride = Number(process.env.AR_RESULT_MS || 0);
  if (envOverride > 0) return envOverride;
  return 4800;
}

function makeRoomCode() {
  for (let i = 0; i < 50; i++) {
    let code = "";
    for (let j = 0; j < 4; j++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return "ACID";
}

function seedInitialHistory() {
  // Seed 12 realistic European spins so Hot & Cold + History marquee look alive on open
  const out = [];
  for (let i = 0; i < 12; i++) out.push(spinWheelNumber());
  return out;
}

function createBotPlayers(count = 5) {
  return CAST_BOTS.slice(0, count).map((b) => ({
    id: b.id,
    name: b.name,
    avatar: b.avatar,
    isBot: true,
    botDef: b,
    chips: STARTING_CHIPS,
    bets: {},
    betStack: [],
    lastBets: {},
    lastWin: 0,
    lastProfit: 0,
    lastSurgeHit: null,
    speech: "",
    connected: true,
  }));
}

function totalBetAmount(bets) {
  let s = 0;
  for (const v of Object.values(bets || {})) s += Number(v) || 0;
  return s;
}

function createRoom(io, mode = "solo") {
  const code = makeRoomCode();
  const bots = createBotPlayers(mode === "tv" ? 4 : 5);
  const room = {
    code,
    mode,
    phase: "betting", // betting | spinning | result
    spinCount: 0,
    settings: { ...DEFAULT_FUSE_BOARD },
    players: new Map(),
    bots,
    history: seedInitialHistory(),
    currentSpin: null,
    spinTimer: null,
    resultTimer: null,
    autoSpinTimer: null,
    autoSpinEndsAt: null,
    createdAt: Date.now(),
    // OLL-352: invited friends who land mid-spin while 2+ humans play wait (😠) for the next betting round.
    waitingNext: new Map(), // playerId -> spinId they arrived during
    notice: null,
  };

  // Bots place opening bets
  placeAllBotBets(room);
  rooms.set(code, room);
  return room;
}

function placeAllBotBets(room) {
  if (!room.settings.botsEnabled) {
    for (const bot of room.bots) {
      bot.bets = {};
      bot.speech = "";
    }
    return;
  }
  for (const bot of room.bots) {
    if (bot.chips < 500) bot.chips = STARTING_CHIPS;
    const bets = generateBotBets(bot.botDef, bot.chips);
    const cost = totalBetAmount(bets);
    bot.chips -= cost;
    bot.bets = bets;
    bot.lastWin = 0;
    bot.lastProfit = 0;
    bot.lastSurgeHit = null;
    bot.speech = Math.random() < 0.45 ? pickBotLine(bot.botDef, "bet") : "";
  }
}

function serializePlayer(p, room) {
  return {
    waitingNext: !!(room && room.waitingNext && room.waitingNext.has(p.id) && room.phase !== "betting"),
    id: p.id,
    name: p.name,
    avatar: p.avatar || null,
    isBot: !!p.isBot,
    chips: p.chips,
    bets: p.bets,
    totalBet: totalBetAmount(p.bets),
    hasLastBets: Object.keys(p.lastBets || {}).length > 0,
    canUndo: (p.betStack || []).length > 0,
    lastWin: p.lastWin || 0,
    lastProfit: p.lastProfit || 0,
    lastSurgeHit: p.lastSurgeHit || null,
    speech: p.speech || "",
  };
}

function buildRoomSnapshot(room) {
  const humans = [...room.players.values()].filter((p) => p.connected);
  const activeBots = room.settings.botsEnabled ? room.bots : [];
  const allPlayers = [...humans, ...activeBots].map((p) => serializePlayer(p, room));
  const hotCold = computeHotCold(room.history);

  // Aggregate table chips across all players for TV/play felt overview if needed
  return {
    code: room.code,
    mode: room.mode,
    phase: room.phase,
    spinCount: room.spinCount,
    settings: { ...room.settings },
    players: allPlayers,
    history: room.history.slice(0, 20),
    hotCold,
    currentSpin: room.currentSpin,
    autoSpinEndsAt: room.autoSpinEndsAt,
    notice: room.notice && Date.now() - room.notice.at < 6000 ? room.notice.text : null,
    realMoney: false,
  };
}

function broadcastRoom(io, room) {
  io.to("room:" + room.code).emit("room:state", buildRoomSnapshot(room));
}

function clearAutoSpin(room) {
  if (room.autoSpinTimer) {
    clearTimeout(room.autoSpinTimer);
    room.autoSpinTimer = null;
  }
  room.autoSpinEndsAt = null;
}

function scheduleAutoSpinIfNeeded(io, room) {
  clearAutoSpin(room);
  if (room.phase !== "betting") return;
  const mode = room.settings.autoSpin;
  if (mode !== "15s" && mode !== "25s") return;
  const delayMs = mode === "15s" ? 15000 : 25000;
  room.autoSpinEndsAt = Date.now() + delayMs;
  room.autoSpinTimer = setTimeout(() => {
    room.autoSpinTimer = null;
    room.autoSpinEndsAt = null;
    if (room.phase === "betting" && rooms.has(room.code)) {
      triggerSpin(io, room);
    }
  }, delayMs);
}

function triggerSpin(io, room) {
  if (room.phase !== "betting") return;
  clearAutoSpin(room);
  room.phase = "spinning";
  room.spinCount++;

  const surgeMultipliers = room.settings.acidSurge ? generateAcidSurge() : {};
  const winningNumber = spinWheelNumber();
  const meta = getNumberMeta(winningNumber);
  const durationMs = getSpinDurationMs(room.settings.spinSpeed);

  // Save each human's current bets as lastBets if they placed anything
  for (const p of room.players.values()) {
    if (totalBetAmount(p.bets) > 0) {
      p.lastBets = { ...p.bets };
    }
    p.lastWin = 0;
    p.lastProfit = 0;
    p.lastSurgeHit = null;
  }

  room.currentSpin = {
    spinId: room.spinCount,
    winningNumber,
    meta,
    surgeMultipliers,
    acidSurge: room.settings.acidSurge,
    startedAt: Date.now(),
    durationMs,
  };

  broadcastRoom(io, room);

  if (room.spinTimer) clearTimeout(room.spinTimer);
  room.spinTimer = setTimeout(() => {
    room.spinTimer = null;
    settleSpin(io, room);
  }, durationMs);
}

function settleSpin(io, room) {
  if (!room.currentSpin) return;
  const { winningNumber, surgeMultipliers, acidSurge } = room.currentSpin;
  room.phase = "result";
  room.history.unshift(winningNumber);
  if (room.history.length > 100) room.history.length = 100;

  // Settle humans
  for (const p of room.players.values()) {
    const res = evaluateBets(p.bets, winningNumber, { acidSurge, surgeMultipliers });
    p.chips += res.totalReturn;
    p.lastWin = res.totalReturn;
    p.lastProfit = res.netProfit;
    p.lastSurgeHit = res.surgeHit;
  }

  // Settle bots + reactions
  if (room.settings.botsEnabled) {
    for (const bot of room.bots) {
      const res = evaluateBets(bot.bets, winningNumber, { acidSurge, surgeMultipliers });
      bot.chips += res.totalReturn;
      bot.lastWin = res.totalReturn;
      bot.lastProfit = res.netProfit;
      bot.lastSurgeHit = res.surgeHit;
      if (res.surgeHit || res.totalReturn >= 1000) {
        bot.speech = pickBotLine(bot.botDef, "bigWin");
      } else if (res.totalReturn > 0) {
        bot.speech = pickBotLine(bot.botDef, "win");
      } else if (Math.random() < 0.45) {
        bot.speech = pickBotLine(bot.botDef, "loss");
      } else {
        bot.speech = "";
      }
    }
  }

  broadcastRoom(io, room);

  if (room.resultTimer) clearTimeout(room.resultTimer);
  room.resultTimer = setTimeout(() => {
    room.resultTimer = null;
    if (!rooms.has(room.code)) return;
    startNextBettingRound(io, room);
  }, getResultHoldMs());
}

function startNextBettingRound(io, room) {
  room.phase = "betting";
  room.waitingNext.clear(); // waiting friends are in from this round
  for (const p of room.players.values()) {
    p.bets = {};
    p.betStack = [];
  }
  placeAllBotBets(room);
  scheduleAutoSpinIfNeeded(io, room);
  broadcastRoom(io, room);
}

// OLL-352: friend lands mid-spin at a 1 human + House Players table -> refund unsettled bets, fresh betting round now.
function freshRestartForFriend(io, room, name) {
  if (room.spinTimer) { clearTimeout(room.spinTimer); room.spinTimer = null; }
  if (room.resultTimer) { clearTimeout(room.resultTimer); room.resultTimer = null; }
  clearAutoSpin(room);
  const unsettled = room.phase === "spinning"; // bets are deducted when placed; settled (paid out) only in "result"
  for (const p of [...room.players.values(), ...room.bots]) {
    if (unsettled) p.chips += totalBetAmount(p.bets);
    p.bets = {};
    p.betStack = [];
    p.lastWin = 0;
    p.lastProfit = 0;
    p.lastSurgeHit = null;
  }
  room.currentSpin = null;
  room.waitingNext.clear();
  room.notice = { text: "🔄 " + name + " joined — fresh round" + (unsettled ? ", bets refunded!" : "!"), at: Date.now() };
  startNextBettingRound(io, room);
}

function cleanupRoomIfEmpty(room) {
  const anyHuman = [...room.players.values()].some((p) => p.connected);
  if (!anyHuman && !room.tvConnected) {
    if (room.spinTimer) clearTimeout(room.spinTimer);
    if (room.resultTimer) clearTimeout(room.resultTimer);
    clearAutoSpin(room);
    rooms.delete(room.code);
  }
}

export function roomCount() {
  return rooms.size;
}

export function attachSocketIO(io) {
  io.on("connection", (socket) => {
    let currentRoom = null;
    let playerId = null;
    let isTvClient = false;

    const getPlayer = () => (currentRoom && playerId ? currentRoom.players.get(playerId) : null);

    socket.on("room:create", (payload = {}, cb) => {
      const mode = payload.mode === "tv" ? "tv" : "solo";
      const room = createRoom(io, mode);
      currentRoom = room;
      socket.join("room:" + room.code);

      if (mode === "tv") {
        isTvClient = true;
        room.tvConnected = true;
      } else {
        playerId = socket.id;
        room.players.set(playerId, {
          id: playerId,
          name: (() => { const n = String(payload.name || "").trim().slice(0, 18); return !n || /^(you|mate|player|guest)( \d+)?$/i.test(n) ? "Player 1" : n; })(), // OLL-352: friends never see another player labelled "You"
          avatar: payload.avatar || null,
          isBot: false,
          chips: STARTING_CHIPS,
          bets: {},
          betStack: [],
          lastBets: {},
          lastWin: 0,
          lastProfit: 0,
          lastSurgeHit: null,
          speech: "",
          connected: true,
        });
      }

      scheduleAutoSpinIfNeeded(io, room);
      const snap = buildRoomSnapshot(room);
      if (typeof cb === "function") cb({ ok: true, code: room.code, playerId, state: snap });
      broadcastRoom(io, room);
    });

    socket.on("room:join", (payload = {}, cb) => {
      const code = String(payload.code || "").trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        if (typeof cb === "function") cb({ ok: false, error: "Room not found. Check the 4-letter TV code." });
        return;
      }
      currentRoom = room;
      socket.join("room:" + room.code);

      if (payload.asTv) {
        isTvClient = true;
        room.tvConnected = true;
      } else {
        const humansBefore = [...room.players.values()].filter((p) => p.connected).length;
        const midSpin = room.phase === "spinning" || room.phase === "result";
        playerId = socket.id;
        let nm = String(payload.name || "Player").trim().slice(0, 18) || "Player";
        if (payload.invite && /^(you|mate|player|guest)( \d+)?$/i.test(nm)) { // invited friend with no nickname: friendly guest name
          const taken = new Set([...room.players.values()].map((p) => p.name));
          let k = 2; while (taken.has("Mate " + k)) k++;
          nm = "Mate " + k;
        }
        room.players.set(playerId, {
          id: playerId,
          name: nm,
          avatar: payload.avatar || null,
          isBot: false,
          chips: STARTING_CHIPS,
          bets: {},
          betStack: [],
          lastBets: {},
          lastWin: 0,
          lastProfit: 0,
          lastSurgeHit: null,
          speech: "",
          connected: true,
        });
      }

      let restarted = false;
      if (!payload.asTv && payload.invite) {
        const humansBefore = [...room.players.values()].filter((p) => p.connected && p.id !== playerId).length;
        const midSpin = room.phase === "spinning" || room.phase === "result";
        if (midSpin && humansBefore === 1) { freshRestartForFriend(io, room, room.players.get(playerId).name); restarted = true; }
        else if (midSpin && humansBefore >= 2) room.waitingNext.set(playerId, room.spinCount);
      }
      const snap = buildRoomSnapshot(room);
      if (typeof cb === "function") cb({ ok: true, code: room.code, playerId, state: snap, restarted });
      if (!restarted) broadcastRoom(io, room);
    });

    socket.on("player:update", (payload = {}) => {
      const p = getPlayer();
      if (!p || !currentRoom) return;
      if (typeof payload.name === "string" && payload.name.trim()) {
        p.name = payload.name.trim().slice(0, 18);
      }
      if (typeof payload.avatar === "string" && ((payload.avatar.startsWith("data:image/") && payload.avatar.length < 180000) || isProfileCharAvatar(payload.avatar))) {
        p.avatar = payload.avatar;
      } else if (payload.avatar === null) {
        p.avatar = null;
      }
      broadcastRoom(io, currentRoom);
    });

    socket.on("bet:place", (payload = {}, cb) => {
      const p = getPlayer();
      if (!p || !currentRoom || currentRoom.phase !== "betting") {
        if (typeof cb === "function") cb({ ok: false, error: "Betting is closed during spin." });
        return;
      }
      const betKey = String(payload.betKey || "");
      const amount = Math.floor(Number(payload.amount) || 0);
      if (!isValidBetKey(betKey) || amount <= 0) {
        if (typeof cb === "function") cb({ ok: false, error: "Invalid bet." });
        return;
      }
      if (p.chips < amount) {
        if (typeof cb === "function") cb({ ok: false, error: "Not enough Acid Chips — tap Free Rebuy!" });
        return;
      }
      p.chips -= amount;
      p.bets[betKey] = (p.bets[betKey] || 0) + amount;
      p.betStack.push([{ betKey, amount }]);
      broadcastRoom(io, currentRoom);
      if (typeof cb === "function") cb({ ok: true });
    });

    socket.on("bet:racetrack", (payload = {}, cb) => {
      const p = getPlayer();
      if (!p || !currentRoom || currentRoom.phase !== "betting") {
        if (typeof cb === "function") cb({ ok: false, error: "Betting is closed during spin." });
        return;
      }
      const chipValue = Math.floor(Number(payload.chipValue) || 0);
      const expansion = expandRacetrackBet(payload.type, payload.number);
      if (!expansion || chipValue <= 0) {
        if (typeof cb === "function") cb({ ok: false, error: "Invalid racetrack bet." });
        return;
      }
      const totalCost = expansion.reduce((s, item) => s + item.units * chipValue, 0);
      if (p.chips < totalCost) {
        if (typeof cb === "function") cb({ ok: false, error: `Need ${totalCost} Acid Chips for this call bet.` });
        return;
      }
      const batch = [];
      for (const item of expansion) {
        const amt = item.units * chipValue;
        p.chips -= amt;
        p.bets[item.betKey] = (p.bets[item.betKey] || 0) + amt;
        batch.push({ betKey: item.betKey, amount: amt });
      }
      p.betStack.push(batch);
      broadcastRoom(io, currentRoom);
      if (typeof cb === "function") cb({ ok: true, totalCost });
    });

    socket.on("bet:undo", () => {
      const p = getPlayer();
      if (!p || !currentRoom || currentRoom.phase !== "betting") return;
      const batch = p.betStack.pop();
      if (!batch) return;
      for (const { betKey, amount } of batch) {
        const cur = p.bets[betKey] || 0;
        const refund = Math.min(cur, amount);
        p.chips += refund;
        if (cur - refund <= 0) delete p.bets[betKey];
        else p.bets[betKey] = cur - refund;
      }
      broadcastRoom(io, currentRoom);
    });

    socket.on("bet:clear", () => {
      const p = getPlayer();
      if (!p || !currentRoom || currentRoom.phase !== "betting") return;
      const refund = totalBetAmount(p.bets);
      if (refund <= 0) return;
      p.chips += refund;
      p.bets = {};
      p.betStack = [];
      broadcastRoom(io, currentRoom);
    });

    // Repeat Bet: re-places the exact bets from this player's previous spin (only when the table is empty)
    socket.on("bet:rebet", (cb) => {
      const reply = (res) => { if (typeof cb === "function") cb(res); };
      const p = getPlayer();
      if (!p || !currentRoom) return reply({ ok: false, code: "no_player", error: "Join a table first." });
      const plan = planRepeatBet({
        phase: currentRoom.phase,
        chips: p.chips,
        currentBets: p.bets,
        lastBets: p.lastBets,
      });
      if (!plan.ok) return reply(plan);
      const batch = [];
      for (const [betKey, amount] of Object.entries(plan.bets)) {
        p.chips -= amount;
        p.bets[betKey] = amount;
        batch.push({ betKey, amount });
      }
      p.betStack.push(batch);
      broadcastRoom(io, currentRoom);
      reply({ ok: true, total: plan.total });
    });

    socket.on("bet:double", (cb) => {
      const p = getPlayer();
      if (!p || !currentRoom || currentRoom.phase !== "betting") return;
      const entries = Object.entries(p.bets).filter(([, v]) => v > 0);
      if (entries.length === 0) {
        if (typeof cb === "function") cb({ ok: false, error: "Place a bet first." });
        return;
      }
      const needed = entries.reduce((s, [, v]) => s + v, 0);
      if (p.chips < needed) {
        if (typeof cb === "function") cb({ ok: false, error: "Not enough Acid Chips to 2× Double." });
        return;
      }
      const batch = [];
      for (const [betKey, amount] of entries) {
        p.chips -= amount;
        p.bets[betKey] = (p.bets[betKey] || 0) + amount;
        batch.push({ betKey, amount });
      }
      p.betStack.push(batch);
      broadcastRoom(io, currentRoom);
      if (typeof cb === "function") cb({ ok: true });
    });

    socket.on("player:rebuy", () => {
      const p = getPlayer();
      if (!p || !currentRoom) return;
      if (p.chips < STARTING_CHIPS) {
        p.chips = STARTING_CHIPS;
        broadcastRoom(io, currentRoom);
      }
    });

    socket.on("spin:start", () => {
      if (!currentRoom) return;
      if (currentRoom.phase === "result") {
        // Allow immediate next round if user hits Spin during result hold
        if (currentRoom.resultTimer) {
          clearTimeout(currentRoom.resultTimer);
          currentRoom.resultTimer = null;
        }
        startNextBettingRound(io, currentRoom);
        return;
      }
      if (currentRoom.phase === "betting") {
        triggerSpin(io, currentRoom);
      }
    });

    socket.on("settings:update", (patch = {}) => {
      if (!currentRoom) return;
      const s = currentRoom.settings;
      if (["dramatic", "normal", "quick"].includes(patch.spinSpeed)) s.spinSpeed = patch.spinSpeed;
      if (typeof patch.acidSurge === "boolean") s.acidSurge = patch.acidSurge;
      if (["manual", "15s", "25s"].includes(patch.autoSpin)) s.autoSpin = patch.autoSpin;
      if (typeof patch.soundEnabled === "boolean") s.soundEnabled = patch.soundEnabled;
      if (typeof patch.botsEnabled === "boolean") {
        const changed = s.botsEnabled !== patch.botsEnabled;
        s.botsEnabled = patch.botsEnabled;
        if (changed && currentRoom.phase === "betting") placeAllBotBets(currentRoom);
      }
      scheduleAutoSpinIfNeeded(io, currentRoom);
      broadcastRoom(io, currentRoom);
    });

    socket.on("settings:reset", () => {
      if (!currentRoom) return;
      currentRoom.settings = { ...DEFAULT_FUSE_BOARD };
      if (currentRoom.phase === "betting") placeAllBotBets(currentRoom);
      scheduleAutoSpinIfNeeded(io, currentRoom);
      broadcastRoom(io, currentRoom);
    });

    socket.on("emoji:send", (payload = {}) => {
      if (!currentRoom) return;
      const emoji = String(payload.emoji || "").slice(0, 8);
      if (!emoji) return;
      const p = getPlayer();
      io.to("room:" + currentRoom.code).emit("emoji:burst", {
        id: Date.now() + "-" + Math.random().toString(36).slice(2, 6),
        playerId: p ? p.id : "tv",
        playerName: p ? p.name : "Host",
        emoji,
      });
    });

    socket.on("disconnect", () => {
      if (!currentRoom) return;
      if (isTvClient) {
        currentRoom.tvConnected = false;
      }
      if (playerId && currentRoom.players.has(playerId)) {
        currentRoom.players.get(playerId).connected = false;
      }
      broadcastRoom(io, currentRoom);
      // Grace period before removing empty room
      const r = currentRoom;
      setTimeout(() => cleanupRoomIfEmpty(r), 15000);
    });
  });
}
