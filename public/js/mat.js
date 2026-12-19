// Acid Roulette — Interactive European Betting Mat + Racetrack Neighbours
import { WHEEL_SEQUENCE, pocketColor } from "./wheel.js?v=r5";

export function formatChipShort(val) {
  if (val >= 10000) return (val / 1000).toFixed(0) + "K";
  if (val >= 1000) return (val / 1000).toFixed(val % 1000 === 0 ? 0 : 1) + "K";
  return String(val);
}

export function chipColorClass(val) {
  if (val >= 1000) return "chip-1000";
  if (val >= 500) return "chip-500";
  if (val >= 100) return "chip-100";
  if (val >= 25) return "chip-25";
  return "chip-10";
}

function renderChipBadge(amount) {
  if (!amount || amount <= 0) return "";
  return `<span class="felt-chip ${chipColorClass(amount)}">${formatChipShort(amount)}</span>`;
}

/**
 * Renders the European Roulette Betting Mat.
 * orientation = "horizontal" (desktop) | "vertical" (portrait phone, 0 horizontal overflow)
 */
export function renderBettingMat(container, {
  orientation = "horizontal",
  bets = {},
  surgeMultipliers = {},
  winningNumber = null,
  disabled = false,
  onPlaceBet,
}) {
  const isVert = orientation === "vertical";
  const cls = isVert ? "mat-wrap mat-vertical" : "mat-wrap mat-horizontal";

  // Build inside grid HTML
  // Desktop horizontal: 3 rows (top=3,6..36, mid=2,5..35, bot=1,4..34), 12 columns
  // Mobile vertical: 12 rows (row 0 = 1,2,3 ... row 11 = 34,35,36), 3 columns
  let gridHtml = "";

  if (!isVert) {
    // HORIZONTAL CLASSIC LAYOUT
    // Top row: [0] [3..36 / 2..35 / 1..34] [2:1 col3 / col2 / col1]
    gridHtml += `<div class="mat-top-grid">`;

    // Zero cell spanning 3 rows
    const zWin = winningNumber === 0 ? " is-winner" : "";
    const zSurge = surgeMultipliers[0] ? `<span class="surge-pill">⚡${surgeMultipliers[0]}×</span>` : "";
    gridHtml += `
      <div class="mat-zero cell-green${zWin}${surgeMultipliers[0] ? " is-surged" : ""}" data-bet="straight:0" data-testid="bet-straight-0">
        <span class="num-lbl">0</span>
        ${zSurge}
        ${renderChipBadge(bets["straight:0"])}
        <button type="button" class="hz hz-zero-split-top" data-bet="split:0-3" title="Split 0/3">${renderChipBadge(bets["split:0-3"])}</button>
        <button type="button" class="hz hz-zero-split-mid" data-bet="split:0-2" title="Split 0/2">${renderChipBadge(bets["split:0-2"])}</button>
        <button type="button" class="hz hz-zero-split-bot" data-bet="split:0-1" title="Split 0/1">${renderChipBadge(bets["split:0-1"])}</button>
        <button type="button" class="hz hz-zero-corner" data-bet="corner:0-1-2-3" title="First Four 0-1-2-3">${renderChipBadge(bets["corner:0-1-2-3"])}</button>
      </div>
    `;

    // 3x12 number grid
    gridHtml += `<div class="mat-nums-h">`;
    // Visual rows: r=0 -> col 3 (3,6..36), r=1 -> col 2 (2,5..35), r=2 -> col 1 (1,4..34)
    for (let r = 0; r < 3; r++) {
      const colMod = 3 - r; // 3, 2, 1
      for (let c = 0; c < 12; c++) {
        const n = c * 3 + colMod;
        const color = pocketColor(n);
        const isWin = winningNumber === n ? " is-winner" : "";
        const surge = surgeMultipliers[n];
        const surgeBadge = surge ? `<span class="surge-pill">⚡${surge}×</span>` : "";

        // Hit zones on right/bottom edges for Split, Corner, Street, Six-Line
        let hitZones = "";
        // Horizontal split with right neighbor (n and n+3)
        if (c < 11) {
          const sk = `split:${n}-${n + 3}`;
          hitZones += `<button type="button" class="hz hz-right" data-bet="${sk}" title="Split ${n}/${n + 3}">${renderChipBadge(bets[sk])}</button>`;
        }
        // Vertical split with cell below (n-1 and n)
        if (r < 2) {
          const lo = n - 1;
          const sk = `split:${lo}-${n}`;
          hitZones += `<button type="button" class="hz hz-bottom" data-bet="${sk}" title="Split ${lo}/${n}">${renderChipBadge(bets[sk])}</button>`;
        }
        // Corner at bottom-right intersection (lo, n, lo+3, n+3)
        if (r < 2 && c < 11) {
          const lo = n - 1;
          const ck = `corner:${lo}-${n}-${lo + 3}-${n + 3}`;
          hitZones += `<button type="button" class="hz hz-br" data-bet="${ck}" title="Corner ${lo}/${n}/${lo + 3}/${n + 3}">${renderChipBadge(bets[ck])}</button>`;
        }
        // Street on bottom edge of bottom row (r===2: n is 1,4,7..34)
        if (r === 2) {
          const stk = `street:${n}-${n + 1}-${n + 2}`;
          hitZones += `<button type="button" class="hz hz-street" data-bet="${stk}" title="Street ${n}–${n + 2}">${renderChipBadge(bets[stk])}</button>`;
          if (c < 11) {
            const sixk = `sixline:${n}-${n + 1}-${n + 2}-${n + 3}-${n + 4}-${n + 5}`;
            hitZones += `<button type="button" class="hz hz-sixline" data-bet="${sixk}" title="Six-Line ${n}–${n + 5}">${renderChipBadge(bets[sixk])}</button>`;
          }
        }

        gridHtml += `
          <div class="mat-cell cell-${color}${isWin}${surge ? " is-surged" : ""}" data-bet="straight:${n}" data-testid="bet-straight-${n}">
            <span class="num-lbl">${n}</span>
            ${surgeBadge}
            ${renderChipBadge(bets["straight:" + n])}
            ${hitZones}
          </div>
        `;
      }
    }
    gridHtml += `</div>`;

    // 2:1 Columns on right
    gridHtml += `
      <div class="mat-cols-h">
        <div class="mat-outside" data-bet="column:3" data-testid="bet-column-3"><span>2:1</span>${renderChipBadge(bets["column:3"])}</div>
        <div class="mat-outside" data-bet="column:2" data-testid="bet-column-2"><span>2:1</span>${renderChipBadge(bets["column:2"])}</div>
        <div class="mat-outside" data-bet="column:1" data-testid="bet-column-1"><span>2:1</span>${renderChipBadge(bets["column:1"])}</div>
      </div>
    `;
    gridHtml += `</div>`; // end mat-top-grid

    // Dozens row
    gridHtml += `
      <div class="mat-dozens-h">
        <div class="mat-outside" data-bet="dozen:1" data-testid="bet-dozen-1"><span>1st 12</span>${renderChipBadge(bets["dozen:1"])}</div>
        <div class="mat-outside" data-bet="dozen:2" data-testid="bet-dozen-2"><span>2nd 12</span>${renderChipBadge(bets["dozen:2"])}</div>
        <div class="mat-outside" data-bet="dozen:3" data-testid="bet-dozen-3"><span>3rd 12</span>${renderChipBadge(bets["dozen:3"])}</div>
      </div>
    `;

    // Even-money row
    gridHtml += `
      <div class="mat-even-h">
        <div class="mat-outside" data-bet="low" data-testid="bet-low"><span>1–18</span>${renderChipBadge(bets["low"])}</div>
        <div class="mat-outside" data-bet="even" data-testid="bet-even"><span>EVEN</span>${renderChipBadge(bets["even"])}</div>
        <div class="mat-outside outside-red" data-bet="red" data-testid="bet-red"><span>◆ RED</span>${renderChipBadge(bets["red"])}</div>
        <div class="mat-outside outside-black" data-bet="black" data-testid="bet-black"><span>◆ BLACK</span>${renderChipBadge(bets["black"])}</div>
        <div class="mat-outside" data-bet="odd" data-testid="bet-odd"><span>ODD</span>${renderChipBadge(bets["odd"])}</div>
        <div class="mat-outside" data-bet="high" data-testid="bet-high"><span>19–36</span>${renderChipBadge(bets["high"])}</div>
      </div>
    `;
  } else {
    // VERTICAL PORTRAIT PHONE LAYOUT (390x844, 0 horizontal overflow, big thumb cells!)
    // Quick Outside Bar on top for fast thumb taps + Vertical 0 + 12x3 Numbers + 2:1 Columns
    gridHtml += `
      <div class="mat-even-v">
        <div class="mat-outside outside-red" data-bet="red" data-testid="bet-red"><span>RED</span>${renderChipBadge(bets["red"])}</div>
        <div class="mat-outside outside-black" data-bet="black" data-testid="bet-black"><span>BLACK</span>${renderChipBadge(bets["black"])}</div>
        <div class="mat-outside" data-bet="even" data-testid="bet-even"><span>EVEN</span>${renderChipBadge(bets["even"])}</div>
        <div class="mat-outside" data-bet="odd" data-testid="bet-odd"><span>ODD</span>${renderChipBadge(bets["odd"])}</div>
        <div class="mat-outside" data-bet="low" data-testid="bet-low"><span>1–18</span>${renderChipBadge(bets["low"])}</div>
        <div class="mat-outside" data-bet="high" data-testid="bet-high"><span>19–36</span>${renderChipBadge(bets["high"])}</div>
      </div>
      <div class="mat-dozens-v">
        <div class="mat-outside" data-bet="dozen:1" data-testid="bet-dozen-1"><span>1st 12</span>${renderChipBadge(bets["dozen:1"])}</div>
        <div class="mat-outside" data-bet="dozen:2" data-testid="bet-dozen-2"><span>2nd 12</span>${renderChipBadge(bets["dozen:2"])}</div>
        <div class="mat-outside" data-bet="dozen:3" data-testid="bet-dozen-3"><span>3rd 12</span>${renderChipBadge(bets["dozen:3"])}</div>
      </div>
    `;

    const zWin = winningNumber === 0 ? " is-winner" : "";
    const zSurge = surgeMultipliers[0] ? `<span class="surge-pill">⚡${surgeMultipliers[0]}×</span>` : "";
    gridHtml += `
      <div class="mat-zero-v cell-green${zWin}${surgeMultipliers[0] ? " is-surged" : ""}" data-bet="straight:0" data-testid="bet-straight-0">
        <span class="num-lbl">0</span>
        ${zSurge}
        ${renderChipBadge(bets["straight:0"])}
      </div>
      <div class="mat-nums-v">
    `;

    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 3; col++) {
        const n = row * 3 + col + 1;
        const color = pocketColor(n);
        const isWin = winningNumber === n ? " is-winner" : "";
        const surge = surgeMultipliers[n];
        const surgeBadge = surge ? `<span class="surge-pill">⚡${surge}×</span>` : "";

        let hitZones = "";
        if (col < 2) {
          const sk = `split:${n}-${n + 1}`;
          hitZones += `<button type="button" class="hz hz-right" data-bet="${sk}" title="Split ${n}/${n + 1}">${renderChipBadge(bets[sk])}</button>`;
        }
        if (row < 11) {
          const sk = `split:${n}-${n + 3}`;
          hitZones += `<button type="button" class="hz hz-bottom" data-bet="${sk}" title="Split ${n}/${n + 3}">${renderChipBadge(bets[sk])}</button>`;
        }
        if (col < 2 && row < 11) {
          const ck = `corner:${n}-${n + 1}-${n + 3}-${n + 4}`;
          hitZones += `<button type="button" class="hz hz-br" data-bet="${ck}" title="Corner">${renderChipBadge(bets[ck])}</button>`;
        }

        gridHtml += `
          <div class="mat-cell cell-${color}${isWin}${surge ? " is-surged" : ""}" data-bet="straight:${n}" data-testid="bet-straight-${n}">
            <span class="num-lbl">${n}</span>
            ${surgeBadge}
            ${renderChipBadge(bets["straight:" + n])}
            ${hitZones}
          </div>
        `;
      }
    }
    gridHtml += `</div>`;
    gridHtml += `
      <div class="mat-cols-v">
        <div class="mat-outside" data-bet="column:1" data-testid="bet-column-1"><span>2:1</span>${renderChipBadge(bets["column:1"])}</div>
        <div class="mat-outside" data-bet="column:2" data-testid="bet-column-2"><span>2:1</span>${renderChipBadge(bets["column:2"])}</div>
        <div class="mat-outside" data-bet="column:3" data-testid="bet-column-3"><span>2:1</span>${renderChipBadge(bets["column:3"])}</div>
      </div>
    `;
  }

  container.innerHTML = `<div class="${cls}${disabled ? " is-disabled" : ""}">${gridHtml}</div>`;

  // Delegate clicks cleanly (hit-zone buttons stop propagation so they win over parent cell)
  container.onclick = (e) => {
    if (disabled) return;
    const hz = e.target.closest("[data-bet]");
    if (!hz) return;
    e.stopPropagation();
    const betKey = hz.getAttribute("data-bet");
    if (betKey && onPlaceBet) onPlaceBet(betKey);
  };
}

/**
 * Renders the European Racetrack (Voisins, Tiers, Orphelins, Zero + ±2 Neighbours)
 */
export function renderRacetrack(container, {
  chipValue = 25,
  disabled = false,
  winningNumber = null,
  surgeMultipliers = {},
  onPlaceRacetrack,
}) {
  // Split European wheel sequence into top and bottom rows of the oval
  const topNums = WHEEL_SEQUENCE.slice(0, 19);
  const botNums = [...WHEEL_SEQUENCE.slice(19)].reverse();

  const renderNumBtn = (n) => {
    const col = pocketColor(n);
    const isWin = winningNumber === n ? " is-winner" : "";
    const surge = surgeMultipliers[n] ? " is-surged" : "";
    return `<button type="button" class="rt-num cell-${col}${isWin}${surge}" data-rt="neighbours" data-num="${n}" data-testid="rt-nb-${n}" title="±2 Neighbours of ${n} (5 chips)">${n}</button>`;
  };

  container.innerHTML = `
    <div class="racetrack-wrap${disabled ? " is-disabled" : ""}" data-testid="racetrack-panel">
      <div class="rt-hint">Tap a Call Bet section or any number below for <strong>±2 Neighbours</strong> (5 chips × ${chipValue})</div>
      <div class="rt-oval">
        <div class="rt-row">${topNums.map(renderNumBtn).join("")}</div>
        <div class="rt-sections">
          <button type="button" class="rt-sec" data-rt="tiers" data-testid="rt-tiers">
            <strong>TIERS</strong><span>6 chips · ${6 * chipValue}</span>
          </button>
          <button type="button" class="rt-sec" data-rt="orphelins" data-testid="rt-orphelins">
            <strong>ORPHELINS</strong><span>5 chips · ${5 * chipValue}</span>
          </button>
          <button type="button" class="rt-sec" data-rt="voisins" data-testid="rt-voisins">
            <strong>VOISINS DU ZÉRO</strong><span>9 chips · ${9 * chipValue}</span>
          </button>
          <button type="button" class="rt-sec rt-sec-zero" data-rt="zero" data-testid="rt-zero">
            <strong>ZERO</strong><span>4 chips · ${4 * chipValue}</span>
          </button>
        </div>
        <div class="rt-row">${botNums.map(renderNumBtn).join("")}</div>
      </div>
    </div>
  `;

  container.onclick = (e) => {
    if (disabled) return;
    const btn = e.target.closest("[data-rt]");
    if (!btn) return;
    const type = btn.getAttribute("data-rt");
    const num = btn.getAttribute("data-num");
    if (onPlaceRacetrack) onPlaceRacetrack(type, num !== null ? Number(num) : 0);
  };
}
