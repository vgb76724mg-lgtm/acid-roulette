// Acid Roulette — spaced-out emoji feedback pop-up (JS47). Self-contained; injects its own styles.
// Appears only after the player has actually played (bet on) 3 settled spins, then only between rounds, never mid-spin.
const MOODS = [["love", "😍", "Loved it"], ["happy", "😄", "Fun"], ["meh", "😐", "Okay"], ["poor", "😕", "Meh"], ["angry", "😡", "Grr"]];
const K_ROUNDS = "ar_fb_rounds", K_DISMISS = "ar_fb_dismiss_at", K_DONE = "ar_fb_done_at", K_LASTSPIN = "ar_fb_last_spin";
const MIN_ROUNDS = 3, H = 3600e3;
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const CSS = [
"#arFb{position:fixed;left:50%;transform:translateX(-50%) translateY(12px);bottom:calc(10px + env(safe-area-inset-bottom,0px));width:calc(100vw - 20px);max-width:360px;z-index:2147483000;background:linear-gradient(180deg,#0f2a1c,#07130e);color:#fff8e1;border:2px solid #f5c542;border-radius:16px;box-shadow:0 8px 28px rgba(0,0,0,.6);padding:10px 12px 12px;font:600 14px/1.3 system-ui,-apple-system,'Segoe UI',sans-serif;opacity:0;transition:opacity .25s,transform .25s;box-sizing:border-box}",
"#arFb.on{opacity:1;transform:translateX(-50%) translateY(0)}",
"#arFb *{box-sizing:border-box}",
"#arFb:focus-within,#arFb.typing{top:calc(10px + env(safe-area-inset-top, 0px));bottom:auto}",
"#arFb .fbHead{display:flex;align-items:center;justify-content:space-between;gap:8px}",
"#arFb .fbTitle{font:800 16px/1.2 Georgia,'Times New Roman',serif;color:#ffd970}",
"#arFb .fbX{flex:0 0 auto;width:30px;height:30px;border-radius:50%;border:1px solid #f5c542;background:transparent;color:#ffd970;font-size:18px;line-height:1;cursor:pointer;padding:0}",
"#arFb .fbNudge{font-size:12.5px;color:#ffeec2;margin:3px 0 8px}",
"#arFb .fbRow{display:grid;grid-template-columns:repeat(5,1fr);gap:5px}",
"#arFb .fbMood{min-height:56px;border-radius:12px;border:2px solid #2f5a40;background:#123322;color:#fff8e1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;padding:3px 0;font:700 11px system-ui,sans-serif}",
"#arFb .fbMood .e{font-size:26px;line-height:1.1}",
"#arFb .fbMood.sel{border-color:#ccff00;background:#1d4d33;box-shadow:0 0 0 2px rgba(204,255,0,.3)}",
"#arFb .fbNoteRow{display:flex;gap:6px;margin-top:8px}",
"#arFb .fbNote{flex:1 1 auto;min-width:0;height:38px;border-radius:10px;border:1px solid #2f5a40;background:#fffaf0;color:#1a1a1a;padding:0 9px;font:500 16px system-ui,sans-serif;-webkit-user-select:text;user-select:text;touch-action:manipulation}",
"#arFb .fbSend{flex:0 0 auto;height:38px;padding:0 14px;border-radius:10px;border:2px solid #f5c542;background:#f5c542;color:#2a1a05;font:800 14px system-ui,sans-serif;cursor:pointer}",
"#arFb .fbSend:disabled{opacity:.45;cursor:default}",
"#arFb .fbThanks{text-align:center;font:800 17px/1.3 Georgia,serif;color:#ffd970;padding:14px 4px}",
"@media (max-height:560px){#arFb .fbMood{min-height:46px}#arFb .fbMood .e{font-size:22px}}"
].join("\n");
let card = null, sel = null, openTimer = null, autoCloseTimer = null, pending = false, getPhase = () => null;
const route = location.pathname.startsWith("/tv") ? "tv" : location.pathname.startsWith("/hand") ? "hand" : location.pathname.startsWith("/play") ? "play" : "lobby";

function build() {
  if (card) return card;
  const st = document.createElement("style"); st.id = "arFbStyle"; st.textContent = CSS; document.head.appendChild(st);
  card = document.createElement("div"); card.id = "arFb"; card.hidden = true;
  card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "Quick feedback"); card.setAttribute("data-testid", "feedback-popup");
  document.body.appendChild(card);
  return card;
}
function form() {
  sel = null;
  card.innerHTML = "<div class='fbHead'><div class='fbTitle'>How's Acid Roulette feeling?</div><button type='button' class='fbX' aria-label='Close feedback'>×</button></div>"
    + "<div class='fbNudge'>Tap a face — takes 2 secs &amp; helps us polish the wheel!</div>"
    + "<div class='fbRow'>" + MOODS.map(([m, e, l]) => "<button type='button' class='fbMood' data-mood='" + m + "' aria-pressed='false'><span class='e'>" + e + "</span><span>" + l + "</span></button>").join("") + "</div>"
    + "<div class='fbNoteRow'><input class='fbNote' type='text' enterkeyhint='send' maxlength='180' placeholder='Quick note? (optional)' aria-label='Quick note (optional)'><button type='button' class='fbSend' disabled>Send</button></div>";
  const send = card.querySelector(".fbSend");
  card.querySelector(".fbX").onclick = () => close(true);
  card.querySelectorAll(".fbMood").forEach(b => b.onclick = () => {
    sel = b.dataset.mood;
    card.querySelectorAll(".fbMood").forEach(x => { x.classList.toggle("sel", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    syncSend();
  });
  const inp = card.querySelector(".fbNote");
  const syncSend = () => { send.disabled = !(sel || (inp.value || "").trim()); };
  inp.addEventListener("input", syncSend);
  inp.addEventListener("focus", () => card.classList.add("typing"));
  inp.addEventListener("blur", () => card.classList.remove("typing"));
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); syncSend(); if (!send.disabled) submit(); } });
  send.onclick = submit;
}
async function submit() {
  const note = (card.querySelector(".fbNote").value || "").trim().slice(0, 180);
  if (!sel && !note) return;
  const mood = sel || "note";
  ls.set(K_DONE, String(Date.now()));
  try {
    await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mood, note, page: location.pathname, rounds: parseInt(ls.get(K_ROUNDS) || "0", 10) || 0 }) });
  } catch {}
  card.innerHTML = "<div class='fbThanks'>Thanks! Feedback sent 🙌</div>";
  clearTimeout(autoCloseTimer); autoCloseTimer = setTimeout(() => close(false), 1300);
}
function modalOpen() {
  return Array.from(document.querySelectorAll(".modal-backdrop, [role='dialog']:not(#arFb)")).some(m => !m.hidden && m.offsetParent !== null);
}
function open() {
  if (route === "tv" || route === "lobby") return;
  clearTimeout(openTimer); clearTimeout(autoCloseTimer);
  ls.set(K_DISMISS, String(Date.now())); // OLL-357: 24h cooldown starts the moment it shows
  build(); form(); card.hidden = false;
  requestAnimationFrame(() => card.classList.add("on"));
}
function close(dismissed) {
  clearTimeout(autoCloseTimer);
  if (!card || card.hidden) return;
  if (dismissed) ls.set(K_DISMISS, String(Date.now()));
  card.classList.remove("on");
  setTimeout(() => { if (card && !card.classList.contains("on")) card.hidden = true; }, 260);
}
function cooledDown() {
  const now = Date.now();
  if (now - (+ls.get(K_DISMISS) || 0) < 24 * H) return false;
  if (now - (+ls.get(K_DONE) || 0) < 72 * H) return false;
  return true;
}
// Only show between rounds (result or betting), never while the ball is spinning or a menu is open.
function tryShow() {
  clearTimeout(openTimer);
  if (!pending || route === "tv" || route === "lobby") return;
  openTimer = setTimeout(() => {
    if (!pending) return;
    const ph = getPhase();
    if (ph === "spinning" || modalOpen() || document.hidden) { tryShow(); return; }
    if (card && !card.hidden) return;
    pending = false;
    open();
  }, 2200);
}
// Called on every room:state. Counts each settled spin once, and only if this player had chips on the table.
function onState(state, me) {
  if (route === "tv" || route === "lobby" || !state) return;
  getPhase = () => state.phase;
  if (state.phase === "result" && state.currentSpin) {
    const id = String(state.code || "") + ":" + state.currentSpin.spinId;
    if (ls.get(K_LASTSPIN) !== id) {
      ls.set(K_LASTSPIN, id);
      if (me && me.totalBet > 0) {
        const n = (parseInt(ls.get(K_ROUNDS) || "0", 10) || 0) + 1;
        ls.set(K_ROUNDS, String(n));
        if ((n === MIN_ROUNDS || (n > MIN_ROUNDS && (n - MIN_ROUNDS) % 4 === 0)) && cooledDown()) pending = true;
      }
    }
  }
  if (pending && state.phase !== "spinning") tryShow();
  if (card && !card.hidden && state.phase === "spinning" && !card.querySelector(".fbThanks")) {
    // OLL-357: player spun again while the card was up: tuck it away for good (24h cooldown already stamped on open) — never re-pop on the next spin
    pending = false;
    card.classList.remove("on"); card.hidden = true;
  }
}
window.__arFeedback = { open, close: () => close(true), onState, rounds: () => parseInt(ls.get(K_ROUNDS) || "0", 10) || 0 };
