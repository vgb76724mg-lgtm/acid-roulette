// Arcades on Acid — venue side-channel (JS47). Attaches each player's "Where are you playing?" venue to their socket,
// remembers the host's venue per room (joiners inherit it as a prefill), and sends TVs the list {name, venue}.
// Works beside the game's own handlers: reads incoming messages and watches outgoing ones for the room code.
const RUDE = ["fuck", "shit", "cunt", "bitch", "bastard", "wank", "twat", "dick", "cock", "piss", "slut", "whore", "bollock", "arse", "nigg", "fag", "prick", "knob"];
export function cleanVenue(v) {
  let s = String(v || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 24);
  const t = s.toLowerCase().replace(/[^a-z]/g, "").replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s");
  if (RUDE.some((w) => t.includes(w))) return "";
  return s;
}
const roomVenue = new Map(); // code -> host venue
globalThis.__aoaRoomVenue = roomVenue;
const roomMembers = new Map(); // code -> Set of sockets/io sockets

function members(code) { if (!roomMembers.has(code)) roomMembers.set(code, new Set()); return roomMembers.get(code); }
function list(code) {
  const out = [];
  for (const s of members(code)) {
    if (s.__aoaGone) continue;
    if (s.__aoaRole === "tv" || !s.__aoaName) continue;
    out.push({ name: s.__aoaName, venue: s.__aoaVenue || "" });
  }
  return out;
}
function pushTvs(code, send) {
  const payload = { t: "aoaVenues", type: "aoaVenues", code, hostVenue: roomVenue.get(code) || "", players: list(code) };
  for (const s of members(code)) { if (s.__aoaRole === "tv" && !s.__aoaGone) { try { send(s, payload); } catch {} } }
}

function codeFrom(m) {
  if (!m || typeof m !== "object") return "";
  const c = m.code || m.room && (typeof m.room === "string" ? m.room : m.room.code) || m.lobby && m.lobby.code || m.state && m.state.code;
  return typeof c === "string" && /^[A-Z0-9]{4}$/i.test(c) ? c.toUpperCase() : "";
}

export function installVenueWs(wss, app, game) {
  if (app && !app.__aoaVenueRoute) {
    app.__aoaVenueRoute = true;
    app.get("/api/aoa-room-venue", (req, res) => {
      const code = String(req.query.room || "").toUpperCase();
      res.set("Cache-Control", "no-store").json({ ok: true, venue: roomVenue.get(code) || "" });
    });
  }
  wss.on("connection", (ws) => {
    const send = (s, p) => { if (s.readyState === 1) s.send(JSON.stringify(p)); };
    const origSend = ws.send;
    ws.send = function (data, ...rest) {
      try {
        const m = JSON.parse(typeof data === "string" ? data : Buffer.isBuffer(data) ? data.toString() : "");
        const t = m.t || m.type;
        const code = codeFrom(m);
        if (code && ["hosted", "joined", "welcome", "state", "tv", "tickets"].includes(t)) {
          if (ws.__aoaCode !== code) { ws.__aoaCode = code; members(code).add(ws); }
          if (t === "hosted" || t === "tv" || (t === "welcome" && m.role === "tv")) ws.__aoaRole = "tv";
          if (t === "joined" || t === "tickets") { if (m.name) ws.__aoaName = m.name; }
          if (m.lobby && ws.__aoaRole !== "tv") { /* lobby */ }
          if (t === "welcome" && m.role !== "tv") ws.__aoaRole = "player";
          if (ws.__aoaRole !== "tv" && ws.__aoaVenue && !roomVenue.has(code)) roomVenue.set(code, ws.__aoaVenue);
          setTimeout(() => pushTvs(code, send), 50);
        }
        if (t === "state" && m.name && !ws.__aoaName) ws.__aoaName = m.name;
        if (t === "tickets" && m.name) ws.__aoaName = m.name;
      } catch {}
      return origSend.call(this, data, ...rest);
    };
    ws.on("message", (raw) => {
      let m; try { m = JSON.parse(String(raw)); } catch { return; }
      if (!m || typeof m !== "object") return;
      if (typeof m.aoaVenue === "string") ws.__aoaVenue = cleanVenue(m.aoaVenue);
      if (typeof m.name === "string" && m.name.trim() && m.t !== "host") ws.__aoaName = m.name.trim().slice(0, 16);
      const t = m.t || m.type;
      if (t === "host" || t === "tvHost" || t === "tvWatch" || m.mode === "tv") ws.__aoaRole = "tv";
      if (t === "aoaVenue") { ws.__aoaVenue = cleanVenue(m.venue); }
      setTimeout(() => {
        const code = ws.__aoaCode;
        if (!code) return;
        if (ws.__aoaRole !== "tv" && ws.__aoaVenue && !roomVenue.has(code)) roomVenue.set(code, ws.__aoaVenue);
        // joiner with no venue inherits the host's venue
        if (ws.__aoaRole !== "tv" && !ws.__aoaVenue && roomVenue.get(code)) ws.__aoaVenue = roomVenue.get(code);
        pushTvs(code, send);
      }, 80);
    });
    ws.on("close", () => { ws.__aoaGone = true; if (ws.__aoaCode) { members(ws.__aoaCode).delete(ws); setTimeout(() => pushTvs(ws.__aoaCode, send), 50); } });
  });
}

export function installVenueIo(io, app) {
  if (app && !app.__aoaVenueRoute) {
    app.__aoaVenueRoute = true;
    app.get("/api/aoa-room-venue", (req, res) => {
      const code = String(req.query.room || "").toUpperCase();
      res.set("Cache-Control", "no-store").json({ ok: true, venue: roomVenue.get(code) || "" });
    });
  }
  io.on("connection", (socket) => {
    const send = (s, p) => s.emit("aoaVenues", p);
    socket.onAny((ev, ...args) => {
      for (const a of args) {
        if (a && typeof a === "object") {
          if (typeof a.aoaVenue === "string") socket.__aoaVenue = cleanVenue(a.aoaVenue);
          if (typeof a.name === "string" && a.name.trim()) socket.__aoaName = a.name.trim().slice(0, 16);
          if (a.asTv || a.mode === "tv") socket.__aoaRole = "tv";
        }
      }
      if (ev === "room:create" && args[0] && args[0].mode === "tv") socket.__aoaRole = "tv";
      setTimeout(() => {
        let code = "";
        for (const r of socket.rooms) if (String(r).startsWith("room:")) code = String(r).slice(5).toUpperCase();
        if (!code) return;
        socket.__aoaCode = code; members(code).add(socket);
        if (socket.__aoaRole !== "tv" && socket.__aoaVenue && !roomVenue.has(code)) roomVenue.set(code, socket.__aoaVenue);
        if (socket.__aoaRole !== "tv" && !socket.__aoaVenue && roomVenue.get(code)) socket.__aoaVenue = roomVenue.get(code);
        pushTvs(code, send);
      }, 120);
    });
    socket.on("disconnect", () => { socket.__aoaGone = true; if (socket.__aoaCode) { members(socket.__aoaCode).delete(socket); pushTvs(socket.__aoaCode, send); } });
  });
}
