import { installVenueIo } from "./aoaVenueSide.js";
import { qrSvgPath } from "../public/js/qr.js";
// Acid Roulette — Express + Socket.IO Server (FREE PLAY-MONEY ACID CHIPS ONLY)
import express from "express";
import { mountTraffic } from "./aoaTrafficRelay.js"; // anonymous Players & Traffic relay (JS47)
import { createServer } from "node:http";
import { Server } from "socket.io";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { attachSocketIO, roomCount, aoaTrafficSnapshot, roomCodes } from "./rooms.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, "../public");

const app = express();

app.get("/api/aoa-room-venue", (req, res) => { const code = String(req.query.room || "").toUpperCase(); const v = (globalThis.__aoaRoomVenue && globalThis.__aoaRoomVenue.get(code)) || ""; res.set("Cache-Control", "no-store").json({ ok: true, venue: v }); });
app.disable("x-powered-by");

app.get("/healthz", (_req, res) => {
  res.json({ ok: true, game: "acid-roulette", rooms: roomCount(), realMoney: false });
});


// Spaced-out emoji feedback votes (in-memory, capped 200) + best-effort JSONL log on disk.
const feedbackVotes = [];
const FEEDBACK_MOODS = ["love", "happy", "meh", "poor", "angry"];
app.post("/api/feedback", express.json({ limit: "4kb" }), (req, res) => {
  const b = req.body && typeof req.body === "object" ? req.body : {};
  const mood = String(b.mood || "");
  if (!FEEDBACK_MOODS.includes(mood) && !(mood === "note" && String(b.note == null ? "" : b.note).trim())) return res.status(400).json({ ok: false, error: "bad mood" });
  const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const entry = { ts: new Date().toISOString(), game: "acid-roulette", mood, note: str(b.note, 180), page: str(b.page, 60), rounds: Math.max(0, Math.min(100000, parseInt(b.rounds, 10) || 0)) };
  feedbackVotes.push(entry);
  if (feedbackVotes.length > 200) feedbackVotes.splice(0, feedbackVotes.length - 200);
  import("node:fs").then((fs) => { try { fs.appendFileSync(process.env.FEEDBACK_LOG || "/tmp/acid_roulette_feedback.jsonl", JSON.stringify(entry) + "\n"); } catch {} }).catch(() => {});
  res.json({ ok: true });
});
app.get("/api/feedback", (_q, res) => {
  const summary = { love: 0, happy: 0, meh: 0, poor: 0, angry: 0, note: 0 };
  for (const v of feedbackVotes) summary[v.mood]++;
  res.set("Cache-Control", "no-store").json({ count: feedbackVotes.length, summary, recent: feedbackVotes.slice(-50).reverse() });
});

// 1-tap "Save to Contacts" card (vCard 3.0, CRLF line endings for iOS Contacts). Public Hub link only (JS47).
const AOA_VCARD = [
  "BEGIN:VCARD",
  "VERSION:3.0",
  "N:;Arcades on Acid — Acid Roulette;;;",
  "FN:Arcades on Acid — Acid Roulette",
  "ORG:Arcades on Acid",
  "URL:https://arcades-on-acid-hub.onrender.com/?game=roulette",
  "NOTE:Acid Roulette & free pub arcade games — tap the link to pick your game! (JS47)",
  "END:VCARD",
  ""
].join("\r\n");
mountTraffic(app, "roulette", aoaTrafficSnapshot); // anonymous Players & Traffic (JS47)

// Local join QR for the in-game Txt-a-friend pop-up (item 6, JS47)
app.get("/qr.svg", (req, res) => {
  const text = String(req.query.text || "").slice(0, 300);
  if (!text) return res.status(400).send("missing text");
  const { size, d } = qrSvgPath(text);
  res.type("image/svg+xml").set("Cache-Control", "no-store").send('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + " " + size + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="' + d + '"/></svg>');
});


// Hello TV (item 10 fold-in, JS47): public list of room codes currently open, for the Hub "Live TV game on right now" shortcut.
app.get("/api/live-tv", (_req, res) => {
  let rooms = [];
  try { rooms = roomCodes(); } catch { rooms = []; }
  res.set("Cache-Control", "no-store").json({ rooms });
});
app.get("/arcades-on-acid.vcf", (_req, res) => {
  res.setHeader("Content-Type", "text/vcard; charset=utf-8");
  res.setHeader("Content-Disposition", 'inline; filename="arcades-on-acid.vcf"');
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.send(AOA_VCARD);
});
app.use(express.static(publicDir, { index: false, maxAge: "10m" }));

app.get(["/", "/play", "/tv", "/hand"], (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"));
});

app.use((_req, res) => {
  res.status(404).send("Not found");
});

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: false },
  maxHttpBufferSize: 256 * 1024,
});

attachSocketIO(io);

const port = Number(process.env.PORT || 3004);
installVenueIo(io, app);
httpServer.listen(port, "0.0.0.0", () => {
  console.log("Acid Roulette (free play-money) listening on :" + port);
});
