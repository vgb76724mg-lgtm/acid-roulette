// Acid Roulette — High-FPS HTML5 Canvas European Single-Zero Wheel
import { playWheelTick, playBallDropClank, cancelBallDropClank } from "./sfx.js?v=r5";

export const WHEEL_SEQUENCE = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

export const BALL_SETTLE_T = 0.94; // ball rests in its pocket from here (radius 0.61)

const RED_SET = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);

export function pocketColor(n) {
  if (n === 0) return "green";
  return RED_SET.has(n) ? "red" : "black";
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutQuart(t) {
  return 1 - Math.pow(1 - t, 4);
}

export class RouletteWheel {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.rotorAngle = -Math.PI / 2;
    this.ballAngle = -Math.PI / 2;
    this.ballRadiusFrac = 0.87;
    this.ballVisible = false;
    this.spinning = false;
    this.spinData = null;
    this.winningNumber = null;
    this.winningMeta = null;
    this.surgeMultipliers = {};
    this.lastTickSlot = -1;
    this.droppedSoundPlayed = false;
    this.rafId = null;
    this.lastFrame = performance.now();
    this.pulsePhase = 0;

    this._loop = this._loop.bind(this);
    this.rafId = requestAnimationFrame(this._loop);
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }

  setSurgeMultipliers(mults) {
    this.surgeMultipliers = mults || {};
  }

  startSpin({ spinId, winningNumber, meta, surgeMultipliers, startedAt, durationMs }) {
    if (this.spinData && this.spinData.spinId === spinId) return;
    const pocketIdx = WHEEL_SEQUENCE.indexOf(winningNumber);
    const slice = (Math.PI * 2) / 37;
    const now = performance.now();
    const elapsedServer = Math.max(0, Date.now() - (startedAt || Date.now()));
    const remaining = Math.max(400, (durationMs || 5200) - elapsedServer);

    const startRotor = this.rotorAngle;
    // Rotor spins smoothly clockwise 2.2..3.0 full turns
    const rotorDelta = Math.PI * 2 * (2.2 + (winningNumber % 5) * 0.16);
    const endRotor = startRotor + rotorDelta;

    // Final world angle of the winning pocket's center
    const targetPocketWorld = endRotor + (pocketIdx + 0.5) * slice;

    // Ball launches counter-clockwise 5..7 turns and lands EXACTLY in targetPocketWorld
    const startBall = this.ballAngle;
    const rawDiff = targetPocketWorld - startBall;
    const normDiff = ((rawDiff % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const ccwTurns = 6;
    const endBall = startBall + normDiff - Math.PI * 2 * ccwTurns;

    this.spinData = {
      spinId,
      winningNumber,
      meta,
      startTime: now,
      duration: remaining,
      startRotor,
      endRotor,
      startBall,
      endBall,
      pocketIdx,
    };
    this.surgeMultipliers = surgeMultipliers || {};
    this.spinning = true;
    this.ballVisible = true;
    this.winningNumber = null;
    this.winningMeta = null;
    this.droppedSoundPlayed = false;
    this.lastTickSlot = -1;
    // Schedule the rim-drop fret rattle + final pocket clank-click so the clank lands
    // exactly when the ball visually settles in its pocket (t = 0.94 of the spin).
    const lead = (remaining * BALL_SETTLE_T) / 1000;
    this.droppedSoundPlayed = lead > 0.03 ? playBallDropClank(lead) : false;
  }

  showResult(winningNumber, meta, surgeMultipliers) {
    if (this.spinning && this.spinData) {
      // Result snapped the ball into its pocket early (clock skew / late join clamp).
      const sd = this.spinData;
      const t = (performance.now() - sd.startTime) / sd.duration;
      if (t < BALL_SETTLE_T - 0.03) {
        cancelBallDropClank(); // drop the pre-scheduled rattle/clank, the ball is snapping in now
        playBallDropClank(0);
      }
      this.droppedSoundPlayed = true;
    }
    this.winningNumber = winningNumber;
    this.winningMeta = meta;
    this.surgeMultipliers = surgeMultipliers || this.surgeMultipliers;
    this.spinning = false;
    this.ballVisible = true;
    const pocketIdx = WHEEL_SEQUENCE.indexOf(winningNumber);
    const slice = (Math.PI * 2) / 37;
    this.ballAngle = this.rotorAngle + (pocketIdx + 0.5) * slice;
    this.ballRadiusFrac = 0.61;
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.pulsePhase += dt * 4.2;

    if (this.spinning && this.spinData) {
      const sd = this.spinData;
      const t = Math.min(1, (now - sd.startTime) / sd.duration);
      const rotorEase = easeOutCubic(t);
      const ballEase = easeOutQuart(t);

      this.rotorAngle = sd.startRotor + (sd.endRotor - sd.startRotor) * rotorEase;
      this.ballAngle = sd.startBall + (sd.endBall - sd.startBall) * ballEase;

      // Outer wooden track -> deflector bounce -> drop into pocket at t=0.72..0.94
      if (t < 0.68) {
        this.ballRadiusFrac = 0.88 - t * 0.04;
      } else if (t < 0.94) {
        const dropT = (t - 0.68) / 0.26;
        const bounce = Math.abs(Math.sin(dropT * Math.PI * 3.5)) * (1 - dropT) * 0.055;
        this.ballRadiusFrac = 0.85 - dropT * 0.24 + bounce;
        if (!this.droppedSoundPlayed && dropT > 0.15) {
          // Fallback if audio was muted/locked when the spin started
          this.droppedSoundPlayed = playBallDropClank(Math.max(0, ((BALL_SETTLE_T - t) * sd.duration) / 1000));
        }
      } else {
        this.ballRadiusFrac = 0.61;
      }

      // Tick sound as ball crosses pockets relative to rotor
      const rel = (((this.ballAngle - this.rotorAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const slot = Math.floor((rel / (Math.PI * 2)) * 37);
      if (slot !== this.lastTickSlot && t < 0.92) {
        this.lastTickSlot = slot;
        if (t < 0.5 ? slot % 2 === 0 : true) {
          playWheelTick(1 - t * 0.55);
        }
      }

      if (t >= 1) {
        this.spinning = false;
        this.winningNumber = sd.winningNumber;
        this.winningMeta = sd.meta;
        const slice = (Math.PI * 2) / 37;
        this.ballAngle = this.rotorAngle + (sd.pocketIdx + 0.5) * slice;
        this.ballRadiusFrac = 0.61;
      }
    } else {
      // Gentle luxury idle rotation
      const idleSpeed = 0.18;
      this.rotorAngle += idleSpeed * dt;
      if (this.ballVisible && this.winningNumber !== null) {
        const pocketIdx = WHEEL_SEQUENCE.indexOf(this.winningNumber);
        const slice = (Math.PI * 2) / 37;
        this.ballAngle = this.rotorAngle + (pocketIdx + 0.5) * slice;
        this.ballRadiusFrac = 0.61;
      }
    }

    this._draw();
    this.rafId = requestAnimationFrame(this._loop);
  }

  _draw() {
    const canvas = this.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssSize = Math.max(180, Math.floor(Math.min(rect.width || 360, rect.height || 360)));
    const targetPx = Math.floor(cssSize * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);
    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const R = cssSize * 0.48;

    ctx.clearRect(0, 0, cssSize, cssSize);

    // 1. Outer mahogany rim with specular polish
    const rimGrad = ctx.createRadialGradient(cx - R * 0.25, cy - R * 0.25, R * 0.6, cx, cy, R);
    rimGrad.addColorStop(0, "#7c3f1d");
    rimGrad.addColorStop(0.55, "#4a200c");
    rimGrad.addColorStop(0.88, "#2b1106");
    rimGrad.addColorStop(1, "#120702");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();

    // Brass outer trim ring
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.985, 0, Math.PI * 2);
    ctx.strokeStyle = "#d9a94e";
    ctx.lineWidth = Math.max(2, R * 0.018);
    ctx.stroke();

    // 2. Ball track (sloped satin wood)
    const trackGrad = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R * 0.92);
    trackGrad.addColorStop(0, "#2c1308");
    trackGrad.addColorStop(0.5, "#592b13");
    trackGrad.addColorStop(1, "#2a1005");
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.92, 0, Math.PI * 2);
    ctx.fillStyle = trackGrad;
    ctx.fill();

    // 8 Brass diamond deflectors around the track
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const dx = cx + Math.cos(a) * R * 0.84;
      const dy = cy + Math.sin(a) * R * 0.84;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(a);
      ctx.fillStyle = "#f0c96e";
      ctx.beginPath();
      ctx.moveTo(R * 0.025, 0);
      ctx.lineTo(0, R * 0.045);
      ctx.lineTo(-R * 0.025, 0);
      ctx.lineTo(0, -R * 0.045);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. Rotating Number Ring + Pockets
    const slice = (Math.PI * 2) / 37;
    const outerNumR = R * 0.79;
    const pocketOuterR = R * 0.65;
    const pocketInnerR = R * 0.54;

    for (let i = 0; i < 37; i++) {
      const num = WHEEL_SEQUENCE[i];
      const a0 = this.rotorAngle + i * slice;
      const a1 = a0 + slice;
      const aMid = (a0 + a1) / 2;
      const col = pocketColor(num);
      const isWinner = !this.spinning && this.winningNumber === num;
      const surgeMult = this.surgeMultipliers[num];

      // Number ring sector
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * pocketInnerR, cy + Math.sin(a0) * pocketInnerR);
      ctx.arc(cx, cy, outerNumR, a0, a1);
      ctx.arc(cx, cy, pocketInnerR, a1, a0, true);
      ctx.closePath();

      if (col === "green") ctx.fillStyle = isWinner ? "#22e57b" : "#118a43";
      else if (col === "red") ctx.fillStyle = isWinner ? "#ff3b30" : "#b91c1c";
      else ctx.fillStyle = isWinner ? "#303642" : "#14161c";
      ctx.fill();

      // Acid Surge neon glow on pocket
      if (surgeMult) {
        const alpha = 0.32 + 0.25 * Math.sin(this.pulsePhase + i);
        ctx.fillStyle = `rgba(204, 255, 0, ${alpha.toFixed(2)})`;
        ctx.fill();
      }

      // Winner pulsing gold rim
      if (isWinner) {
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = Math.max(2.5, R * 0.02);
        ctx.stroke();
      } else {
        // Metallic fret divider
        ctx.strokeStyle = "rgba(235, 198, 118, 0.72)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Crisp radial number
      ctx.save();
      ctx.translate(cx + Math.cos(aMid) * (R * 0.725), cy + Math.sin(aMid) * (R * 0.725));
      ctx.rotate(aMid + Math.PI / 2);
      // Bigger, heavier pocket numbers with a dark outline + soft shadow for crisp contrast on iPhone
      const numPx = Math.max(11, Math.round(R * 0.098));
      ctx.font = `900 ${numPx}px system-ui, -apple-system, "Segoe UI", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(0, 0, 0, 0.82)";
      ctx.lineWidth = Math.max(2, numPx * 0.2);
      ctx.strokeText(String(num), 0, 0);
      ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
      ctx.shadowBlur = Math.max(1.5, numPx * 0.18);
      ctx.fillStyle = surgeMult ? "#e2ff4d" : "#ffffff";
      ctx.fillText(String(num), 0, 0);
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    // Inner pocket brass separator ring
    ctx.beginPath();
    ctx.arc(cx, cy, pocketOuterR, 0, Math.PI * 2);
    ctx.strokeStyle = "#e3b75f";
    ctx.lineWidth = Math.max(1.5, R * 0.012);
    ctx.stroke();

    // 4. Inner Green/Mahogany Cone + Brass Turret
    const coneGrad = ctx.createRadialGradient(cx - R * 0.12, cy - R * 0.12, R * 0.05, cx, cy, pocketInnerR);
    coneGrad.addColorStop(0, "#1d4d35");
    coneGrad.addColorStop(0.65, "#0d2b1d");
    coneGrad.addColorStop(1, "#071810");
    ctx.beginPath();
    ctx.arc(cx, cy, pocketInnerR, 0, Math.PI * 2);
    ctx.fillStyle = coneGrad;
    ctx.fill();
    ctx.strokeStyle = "#d9a94e";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Spinning brass turret cross
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.rotorAngle);
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(R * 0.3, 0);
      ctx.strokeStyle = "#e8be65";
      ctx.lineWidth = Math.max(3, R * 0.025);
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(R * 0.3, 0, R * 0.036, 0, Math.PI * 2);
      ctx.fillStyle = "#f9dc8c";
      ctx.fill();
    }
    ctx.restore();

    // Center hub jewel or winning number badge
    const hubR = R * 0.27;
    if (!this.spinning && this.winningNumber !== null) {
      const wCol = pocketColor(this.winningNumber);
      ctx.beginPath();
      ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
      ctx.fillStyle = wCol === "green" ? "#118a43" : wCol === "red" ? "#c81e1e" : "#151820";
      ctx.fill();
      ctx.strokeStyle = this.surgeMultipliers[this.winningNumber] ? "#ccff00" : "#ffd166";
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.font = `900 ${Math.round(hubR * 1.12)}px system-ui, -apple-system, sans-serif`;
      // Align BEFORE any text draw: the old dark stroke was drawn with default left/alphabetic
      // alignment, which left a faint offset duplicate of the winning number up-right of the hub.
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowBlur = 0;
      ctx.fillText(String(this.winningNumber), cx, cy - (this.surgeMultipliers[this.winningNumber] ? hubR * 0.14 : 0));

      if (this.surgeMultipliers[this.winningNumber]) {
        ctx.fillStyle = "#ccff00";
        ctx.font = `900 ${Math.round(hubR * 0.42)}px system-ui, sans-serif`;
        ctx.fillText(`⚡${this.surgeMultipliers[this.winningNumber]}×`, cx, cy + hubR * 0.48);
      }
    } else {
      const hubGrad = ctx.createRadialGradient(cx - 4, cy - 4, 2, cx, cy, hubR * 0.72);
      hubGrad.addColorStop(0, "#fff2bd");
      hubGrad.addColorStop(0.5, "#d8a43c");
      hubGrad.addColorStop(1, "#7c5412");
      ctx.beginPath();
      ctx.arc(cx, cy, hubR * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = hubGrad;
      ctx.fill();
    }

    // 5. Ivory Ball
    if (this.ballVisible) {
      const bx = cx + Math.cos(this.ballAngle) * (R * this.ballRadiusFrac);
      const by = cy + Math.sin(this.ballAngle) * (R * this.ballRadiusFrac);
      const br = Math.max(4.5, R * 0.036);

      // Soft drop shadow
      ctx.beginPath();
      ctx.arc(bx + 2, by + 2.5, br, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.fill();

      const ballGrad = ctx.createRadialGradient(bx - br * 0.35, by - br * 0.35, br * 0.1, bx, by, br);
      ballGrad.addColorStop(0, "#ffffff");
      ballGrad.addColorStop(0.7, "#f0efe6");
      ballGrad.addColorStop(1, "#b8b4a6");
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = ballGrad;
      ctx.fill();
    }

    ctx.restore();
  }
}
