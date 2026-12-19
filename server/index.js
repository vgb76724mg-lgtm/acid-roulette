// Acid Roulette — Express + Socket.IO Server (FREE PLAY-MONEY ACID CHIPS ONLY)
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { attachSocketIO, roomCount } from "./rooms.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, "../public");

const app = express();
app.disable("x-powered-by");

app.get("/healthz", (_req, res) => {
  res.json({ ok: true, game: "acid-roulette", rooms: roomCount(), realMoney: false });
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
httpServer.listen(port, "0.0.0.0", () => {
  console.log("Acid Roulette (free play-money) listening on :" + port);
});
