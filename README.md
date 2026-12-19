# Acid Roulette v1 (European Single-Zero)

Standalone Node.js Express + Socket.IO European Single-Zero Roulette app on port `3004`.
**100% Free Play-Money Acid Chips only — zero real money, zero cash-out.**

## Routes
- `/play` — Instant solo table + cast bots (Old Bo, Karen, Kim, Macron, Prichard, Tinfoil Guy)
- `/tv` — Living-room TV display with big Canvas wheel, Hot/Cold board, leaderboard, and offline scannable SVG QR code
- `/hand` — Portrait phone betting pad (`390×844`, zero horizontal overflow)
- `/healthz` — Health check (`{ ok: true, game: "acid-roulette", realMoney: false }`)

## Scripts
- `npm start` — Run server on `PORT` (default `3004`)
- `npm test` — Unit & 5,000-spin fuzz tests
- `npm run e2e` — Playwright E2E suite & 4-panel montage generator
