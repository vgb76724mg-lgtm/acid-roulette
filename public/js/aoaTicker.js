/* Arcades on Acid — news-desk ticker on every game's TV screen (JS47).
   Scrolling strip along the bottom: winners, false calls, joins/leaves, streaks, big wins, Hub tips between events.
   Players shown as "Name @ Venue" (e.g. "Chris @ Fiona's"). Variety + cooldowns so lines never repeat or spam.
   Owner switches behind PIN 4444: hide player names on false calls, hide venue names, hide the ticker. */
(function () {
  "use strict";
  if (window.__aoaTicker) return; window.__aoaTicker = true;
  var GAME = (document.currentScript && document.currentScript.getAttribute("data-game")) || "";
  var K_NONAME = "aoa_ticker_hide_false_names_v1", K_NOVENUE = "aoa_ticker_hide_venues_v1", K_OFF = "aoa_ticker_off_v1";
  function flag(k) { try { return localStorage.getItem(k) === "1"; } catch (e) { return false; } }
  function setFlag(k, v) { try { localStorage.setItem(k, v ? "1" : "0"); } catch (e) {} }
  var venues = {}; // name -> venue
  var hostVenue = "";
  var queue = [], recent = [], lastTipAt = 0, lastAnyAt = 0, tipBag = [];
  var TIPS = [
    "📺 Put the game on the big TV — open the browser and type arcades-on-acid-hub.onrender.com/tv",
    "💬 Playing with mates? Send them the room link from Txt a friend",
    "🍻 Arcades on Acid — free play, just for fun",
    "📱 Bookmark the TV page so it's one tap next time",
    "🎉 Next game starting soon — grab your phone and join in",
    "👀 Watch the ticker for winners from every table"
  ];
  function esc(s) { return String(s == null ? "" : s).replace(/[<>&"]/g, function (c) { return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" }[c]; }); }
  function who(name) {
    name = String(name || "Player").trim();
    var v = venues[name] || "";
    if (!v || flag(K_NOVENUE)) return name;
    return name + " @ " + v;
  }
  window.__aoaWho = who;
  window.__aoaVenues = function () { return venues; };

  // ---- queue with variety + cooldowns ----
  function push(text, kind, pri) {
    if (!text) return;
    var now = Date.now();
    if (recent.indexOf(text) >= 0) return; // never repeat a line recently shown
    if (queue.some(function (q) { return q.text === text; })) return;
    if (kind !== "tip" && queue.filter(function (q) { return q.kind !== "tip"; }).length >= 6) queue.shift();
    queue.push({ text: text, kind: kind || "event", pri: pri || 1 });
    queue.sort(function (a, b) { return b.pri - a.pri; });
  }
  function nextTip() {
    if (!tipBag.length) { tipBag = TIPS.slice(); for (var i = tipBag.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = tipBag[i]; tipBag[i] = tipBag[j]; tipBag[j] = t; } }
    return tipBag.pop();
  }

  // ---- DOM ----
  function css() {
    var s = document.createElement("style"); s.id = "aoaTickerCss";
    s.textContent = "#aoaTicker{position:fixed !important;left:0;right:0;bottom:0;height:clamp(44px,6.2vh,76px);z-index:9990;display:flex;align-items:stretch;overflow:hidden;background:linear-gradient(90deg,rgba(8,6,30,.78),rgba(20,10,50,.72));border-top:3px solid rgba(255,211,77,.85);box-shadow:0 -4px 24px rgba(255,60,200,.25);font-family:inherit;backdrop-filter:blur(3px)}" +
      "#aoaTicker .tkBrand{flex:0 0 auto;display:flex;align-items:center;padding:0 18px;background:linear-gradient(180deg,#ff3cc8,#8a1fd1);color:#fff;font-weight:900;font-size:clamp(18px,2.4vh,30px);letter-spacing:1px;text-shadow:0 0 8px #fff6}" +
      "#aoaTicker .tkWin{flex:1;overflow:hidden;position:relative}" +
      "#aoaTicker .tkRun{position:absolute;top:0;bottom:0;display:flex;align-items:center;white-space:nowrap;will-change:transform;color:#fff6cf;font-weight:800;font-size:clamp(22px,3.6vh,42px);text-shadow:0 0 10px rgba(255,200,80,.55),0 2px 2px #000}" +
      "#aoaTicker .tkItem{padding:0 1.2em}#aoaTicker .tkSep{color:#3cf0ff;padding:0 .4em}" +
      "#aoaVenuesPlaying{position:fixed;right:12px;top:34%;z-index:9989;min-width:180px;max-width:32vw;padding:8px 12px;border-radius:12px;background:rgba(8,6,30,.62);border:1.5px solid rgba(60,240,255,.55);color:#fff;font-size:clamp(14px,1.9vh,22px);line-height:1.3}" +
      "#aoaVenuesPlaying.aoaDock{top:auto !important;left:8px !important;right:46px !important;bottom:var(--aoaTickerOnly,52px) !important;transform:none !important;max-width:none !important;min-width:0;width:auto;display:flex;flex-wrap:wrap;gap:2px 14px;align-items:baseline;padding:3px 10px;font-size:clamp(13px,1.9vh,20px);border-radius:10px 10px 0 0}" +
      "#aoaVenuesPlaying.aoaDock[hidden]{display:none}" +
      "#aoaVenuesPlaying.aoaDock b{display:inline;margin:0 4px 0 0}#aoaVenuesPlaying.aoaDock div{display:inline}" +
      "#aoaVenuesPlaying.aoaFlow{position:static !important;order:-1;display:flex;flex-wrap:wrap;gap:2px 12px;align-items:baseline;justify-content:center;width:auto;max-width:96vw !important;margin:6px auto;padding:4px 10px;transform:none !important}" +
      "#aoaVenuesPlaying.aoaFlow[hidden]{display:none}" +
      "#aoaVenuesPlaying.aoaFlow b{display:inline;margin:0 4px 0 0}#aoaVenuesPlaying.aoaFlow div{display:inline}" +
      "#aoaVenuesPlaying b{display:block;color:#3cf0ff;font-size:.9em;letter-spacing:1px;margin-bottom:2px}#aoaVenuesPlaying .vpV{color:#ffe27a;font-weight:800}" +
      "#aoaTickerGear{position:fixed;left:6px;bottom:calc(clamp(44px,6.2vh,76px) + 6px);z-index:9991;opacity:.45;background:rgba(0,0,0,.4);color:#fff;border:1px solid #fff5;border-radius:8px;font-size:16px;padding:2px 7px}" +
      "#aoaTickerOwn{position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center}" +
      "#aoaTickerOwn .c{background:#12143a;border:2px solid #ffd34d;border-radius:16px;padding:20px 24px;color:#fff;min-width:320px;font-size:20px}#aoaTickerOwn label{display:block;margin:10px 0}#aoaTickerOwn input[type=password]{font-size:24px;width:120px;text-align:center}" +
      "body.aoaHasTicker{padding-bottom:var(--aoaTickerH,52px)}" +
      "@media (max-width:899px),(orientation:portrait){body.aoaHasTicker .tv-qr-card svg,body.aoaHasTicker .tv-qr-card canvas,body.aoaHasTicker .tv-qr-card img{max-height:22vh !important;width:auto !important}}" +
      ":root{--aoaTickerH:clamp(44px,6.2vh,76px)}" +
      "body.aoaHasTicker .drawer,body.aoaHasTicker #drawer,body.aoaHasTicker .optsMenu,body.aoaHasTicker [class*=drawer]{padding-bottom:calc(var(--aoaTickerH,52px) + 16px) !important;box-sizing:border-box}" +
      "body.aoaHasTicker .drawer,body.aoaHasTicker #drawer{height:calc(100vh - var(--aoaTickerH,52px)) !important;overflow:auto !important}" +
      ".aoaVn{display:block;font-size:.72em;font-weight:700;color:#ffe27a;white-space:nowrap;line-height:1.1}.aoaNm{display:block;line-height:1.1}" +
      ".seat .nm:has(.aoaVn),.nm:has(.aoaVn){white-space:normal;overflow:visible;text-overflow:clip;max-width:none}" +
      "#aoaTickerOwn .c{max-height:calc(100vh - var(--aoaTickerH,52px) - 20px);overflow:auto}" +
      "@media (max-width:900px){#aoaVenuesPlaying{max-width:46vw}}";
    document.head.appendChild(s);
  }
  var run, items = [], offset = 0, lastTs = 0;
  function build() {
    css();
    var bar = document.createElement("div"); bar.id = "aoaTicker";
    bar.innerHTML = '<div class="tkBrand">JS47 · LIVE</div><div class="tkWin"><div class="tkRun"></div></div>';
    document.body.appendChild(bar);
    run = bar.querySelector(".tkRun");
    var vp = document.createElement("div"); vp.id = "aoaVenuesPlaying"; vp.hidden = true; document.body.appendChild(vp);
    var g = document.createElement("button"); g.id = "aoaTickerGear"; g.type = "button"; g.textContent = "⚙"; g.title = "Ticker owner settings"; g.onclick = owner; document.body.appendChild(g);
    document.body.classList.add("aoaHasTicker");
    push(nextTip(), "tip", 0);
    requestAnimationFrame(step);
    applyOff();
  }

  function isContent(e) {
    if (!e) return false;
    if (e.closest("#aoaVenuesPlaying,#aoaTicker,#aoaTickerGear,#aoaHomeHint,.toast")) return false;
    var tag = e.tagName;
    if (/^(IMG|CANVAS|SVG|BUTTON|INPUT|SELECT|A|svg|path|rect|circle|text|image)$/i.test(tag) || e.closest("button,a")) return true;
    for (var n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.textContent.trim()) return true;
    return false;
  }
  function hitsContent(r) {
    if (r.width < 4 || r.height < 4) return false;
    var sx = Math.max(6, r.width / 14), sy = Math.max(5, r.height / 8);
    for (var y = r.top + 3; y < r.bottom - 1; y += sy) for (var x = r.left + 3; x < r.right - 1; x += sx) {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      if (isContent(document.elementFromPoint(x, y))) return true;
    }
    return false;
  }
  function placeVenues() {
    var vp = document.getElementById("aoaVenuesPlaying"); if (!vp) return 0;
    var drawerOpen = false;
    var dr = document.getElementById("drawer");
    if (dr) { var dcs = getComputedStyle(dr); var drr = dr.getBoundingClientRect(); if (dcs.display !== "none" && dcs.visibility !== "hidden" && drr.width > 10 && drr.left < innerWidth - 10 && drr.right > 10 && !dr.classList.contains("hidden")) drawerOpen = true; }
    var dock = drawerOpen;
    if (!dock && !vp.hidden) {
      vp.classList.remove("aoaDock");
      // temporarily restore the game default spot
      if (GAME === "blackjack") { vp.style.bottom = "auto"; vp.style.right = "auto"; vp.style.left = "50%"; vp.style.transform = "translateX(-50%)"; vp.style.top = "6px"; }
      else { vp.style.left = ""; vp.style.right = ""; vp.style.top = ""; vp.style.transform = ""; vp.style.bottom = ""; }
      if (GAME === "blackjack" && innerWidth < 900) dock = true;
      else { var pv = vp.style.visibility; vp.style.visibility = "hidden"; dock = hitsContent(vp.getBoundingClientRect()); vp.style.visibility = pv; }
    } else if (vp.hidden) dock = vp.classList.contains("aoaDock") && drawerOpen;
    vp.classList.toggle("aoaDock", dock);
    // portrait Bingo: the docked strip would sit on the caller bubble, so put the venues list in the page flow instead
    if ((GAME === "bingo" || GAME === "blackjack") && (innerWidth <= 820 || innerHeight > innerWidth)) {
      var ft = document.querySelector("footer.controls");
      if (GAME === "blackjack") { var tv = document.querySelector("main.tv .tvTop"); if (tv && tv.nextSibling !== vp) tv.parentNode.insertBefore(vp, tv.nextSibling); }
      else { var jn = document.querySelector("main.hall .join"); if (jn && vp.parentNode !== jn) jn.appendChild(vp); }
      vp.classList.add("aoaFlow");
      vp.classList.remove("aoaDock");
      dock = false;
    } else if ((GAME === "roulette" || GAME === "pontoon" || GAME === "poker" || GAME === "quiz") && (innerWidth <= 820 || innerHeight > innerWidth)) {
      var anchor = null;
      if (GAME === "roulette") anchor = document.querySelector("#app header.topbar, #app .topbar");
      else if (GAME === "quiz") anchor = document.querySelector("header.topbar") || document.querySelector("#hudRig");
      else anchor = document.querySelector("#root .tv");
      if (anchor) {
        if (anchor.firstChild !== vp) anchor.insertBefore(vp, anchor.firstChild);
        vp.classList.add("aoaFlow");
        vp.classList.remove("aoaDock");
        dock = false;
      }
    } else if (vp.classList.contains("aoaFlow")) { vp.classList.remove("aoaFlow"); if (vp.parentNode !== document.body) document.body.appendChild(vp); }
    if (dock && !vp.hidden) return vp.getBoundingClientRect().height + 4;
    return 0;
  }
  // Reserve ticker space (Gavin player-perspective rule): lift bottom-anchored bars/controls above the ticker.
  function tickerH() { var b = document.getElementById("aoaTicker"); return b && b.style.display !== "none" ? b.getBoundingClientRect().height : 0; }
  var lifted = [];
  function reserve() {
    var th = tickerH();
    document.documentElement.style.setProperty("--aoaTickerOnly", (th || 0) + "px");
    var vh0 = th ? placeVenues() : 0;
    var h = th + vh0;
    document.documentElement.style.setProperty("--aoaTickerH", (h || 0) + "px");
    lifted = lifted.filter(function (x) { return x.el.isConnected; });
    if (!h) { lifted.forEach(function (x) { x.el.style.bottom = x.bottom; }); return; }
    var all = document.body.querySelectorAll("*");
    var vh = innerHeight;
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.id === "aoaTicker" || el.id === "aoaVenuesPlaying" || el.id === "aoaTickerGear" || el.closest("#aoaTicker,#aoaTickerOwn")) continue;
      var cs = getComputedStyle(el);
      if (cs.position !== "fixed" && cs.position !== "sticky") continue;
      var known = lifted.find(function (x) { return x.el === el; });
      var r = el.getBoundingClientRect();
      if (!r.height || r.height > vh * 0.6) continue;
      if (!known) {
        var b = parseFloat(cs.bottom);
        var anchoredBottom = cs.bottom !== "auto" && !isNaN(b) && b < 140;
        var nearBottom = r.bottom > vh - 140 && r.top > vh * 0.5;
        if (!(anchoredBottom || nearBottom)) continue;
        if (cs.position === "fixed" && cs.top !== "auto" && !anchoredBottom) continue;
        known = { el: el, bottom: el.style.bottom, base: cs.bottom !== "auto" && !isNaN(b) ? b : 0 };
        lifted.push(known);
      }
      var want = (known.base + h) + "px";
      if (el.style.bottom !== want) el.style.bottom = want;
    }
    // shrink layout roots that fill the viewport (100vh shells ignore body padding)
    var roots = document.body.querySelectorAll("*");
    for (var j = 0; j < roots.length; j++) {
      var re = roots[j];
      if (re.id === "aoaTicker" || re.closest("#aoaTicker,#aoaTickerOwn,#aoaVenuesPlaying")) continue;
      var rcs = getComputedStyle(re);
      if (rcs.position === "fixed") continue;
      var rr = re.getBoundingClientRect();
      var marked = re.getAttribute("data-aoa-shrunk");
      if (!h) { if (marked) { re.style.height = re.getAttribute("data-aoa-h0") || ""; re.style.maxHeight = re.getAttribute("data-aoa-mh0") || ""; re.removeAttribute("data-aoa-shrunk"); } continue; }
      if (marked && re.classList.contains("tv") && GAME === "blackjack" && innerWidth < 900) { re.style.height = re.getAttribute("data-aoa-h0") || ""; re.style.maxHeight = re.getAttribute("data-aoa-mh0") || ""; re.removeAttribute("data-aoa-shrunk"); continue; }
      if (marked) { var wantH = (vh - h) + "px"; if (re.style.height !== wantH) { re.style.setProperty("height", wantH, "important"); re.style.setProperty("max-height", wantH, "important"); } continue; }
      if (rr.top > 2 || rr.height < vh - 2) continue;
      if (re.classList.contains("tv") && GAME === "blackjack" && innerWidth < 900) continue;
      if (re.parentNode !== document.body && !(re.parentNode && re.parentNode.id === "root") && !(re.parentNode && re.parentNode.parentNode === document.body)) continue;
      re.setAttribute("data-aoa-shrunk", "1");
      re.setAttribute("data-aoa-h0", re.style.height || "");
      re.setAttribute("data-aoa-mh0", re.style.maxHeight || "");
      re.style.setProperty("height", (vh - h) + "px", "important");
      re.style.setProperty("max-height", (vh - h) + "px", "important");
    }
    // side panels / stacked TV pages: keep their last controls above the ticker and reachable
    var panels = document.querySelectorAll(".tv-side, .tv-layout, main.tv, #stage");
    for (var k = 0; k < panels.length; k++) {
      var pe = panels[k];
      if (!h) { if (pe.hasAttribute("data-aoa-pad")) { pe.style.paddingBottom = ""; pe.style.overflowY = ""; pe.removeAttribute("data-aoa-pad"); } continue; }
      var pr = pe.getBoundingClientRect();
      if (pr.height < 40) continue;
      if (!pe.hasAttribute("data-aoa-pad")) pe.setAttribute("data-aoa-pad", "1");
      var pcs = getComputedStyle(pe);
      if (pe.scrollHeight > pe.clientHeight + 2 || pr.bottom > vh - h + 2) {
        pe.style.setProperty("padding-bottom", (h + 10) + "px", "important");
        if (pcs.overflowY === "hidden" || pcs.overflowY === "clip" || pcs.overflowY === "visible") pe.style.setProperty("overflow-y", "auto", "important");
        // landscape side column: scale it down so every control is visible above the ticker (no hidden scroll on a TV)
        if (pe.classList.contains("tv-side") && innerWidth > innerHeight && innerWidth >= 900) {
          pe.style.zoom = "";
          var avail = (vh - h) - pe.getBoundingClientRect().top;
          var need = pe.scrollHeight;
          if (need > avail + 2 && avail > 100) { var z = Math.max(0.6, (avail - 4) / need); pe.style.zoom = String(Math.floor(z * 100) / 100); }
        }
      }
    }
    var extra = 0;
    lifted.forEach(function (x) { var r = x.el.getBoundingClientRect(); if (r.height && r.top > vh * 0.5) extra = Math.max(extra, vh - h - r.top); });
    
    var hint = document.getElementById("aoaHomeHint"); if (hint) hint.style.bottom = (h + extra + 12) + "px";
    var hh = document.getElementById("aoaHomeHint"); if (hh && isTv()) hh.style.display = "none";
    var vp2 = document.getElementById("aoaVenuesPlaying");
    if (vp2 && GAME === "blackjack") { vp2.style.bottom = "auto"; vp2.style.right = "auto"; vp2.style.left = "50%"; vp2.style.transform = "translateX(-50%)"; vp2.style.top = "6px"; vp2.style.fontSize = "15px"; vp2.style.padding = "4px 10px"; }
    var g = document.getElementById("aoaTickerGear"); if (g) { g.style.bottom = (h + 6) + "px"; g.style.left = "auto"; g.style.right = "6px"; }
  }
  setInterval(reserve, 800);
  function applyOff() { var off = flag(K_OFF); var b = document.getElementById("aoaTicker"); if (b) b.style.display = off ? "none" : ""; document.body.classList.toggle("aoaHasTicker", !off); }
  function render() {
    run.innerHTML = items.map(function (t) { return '<span class="tkItem">' + esc(t) + '</span><span class="tkSep">◆</span>'; }).join("");
  }
  function step(ts) {
    var dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0; lastTs = ts;
    var win = run.parentNode.getBoundingClientRect().width;
    offset -= dt * Math.max(70, win / 16); // smooth, readable pace
    var w = run.scrollWidth;
    if (!items.length || offset < -w) {
      offset = win;
      var now = Date.now();
      var pick = null;
      if (queue.length && queue[0].kind !== "tip") pick = queue.shift();
      else if (queue.length && now - lastAnyAt > 4000) pick = queue.shift();
      if (!pick && now - lastTipAt > 25000) { pick = { text: nextTip(), kind: "tip" }; }
      if (pick) {
        if (pick.kind === "tip") lastTipAt = now;
        lastAnyAt = now;
        items = [pick.text];
        recent.push(pick.text); if (recent.length > 8) recent.shift();
      } else items = [];
      render();
    }
    run.style.transform = "translateX(" + offset + "px)";
    requestAnimationFrame(step);
  }

  // ---- owner panel ----
  function owner() {
    var o = document.createElement("div"); o.id = "aoaTickerOwn";
    o.innerHTML = '<div class="c"><b>Ticker — owner</b><div id="tkPinRow"><input type="password" inputmode="numeric" maxlength="4" placeholder="PIN" id="tkPin"> <button type="button" id="tkGo">OK</button></div><div id="tkOpts" hidden>' +
      '<label><input type="checkbox" id="tkNoNames"> Hide player names on false calls</label>' +
      '<label><input type="checkbox" id="tkNoVenue"> Hide venue names</label>' +
      '<label><input type="checkbox" id="tkOff"> Hide the ticker</label></div><button type="button" id="tkClose" style="margin-top:10px">Close</button></div>';
    document.body.appendChild(o);
    o.querySelector("#tkClose").onclick = function () { o.remove(); };
    o.querySelector("#tkGo").onclick = function () {
      if (o.querySelector("#tkPin").value !== "4444") { o.querySelector("#tkPin").value = ""; o.querySelector("#tkPin").placeholder = "Wrong PIN"; return; }
      o.querySelector("#tkPinRow").hidden = true; o.querySelector("#tkOpts").hidden = false;
      var a = o.querySelector("#tkNoNames"), b = o.querySelector("#tkNoVenue"), c = o.querySelector("#tkOff");
      a.checked = flag(K_NONAME); b.checked = flag(K_NOVENUE); c.checked = flag(K_OFF);
      a.onchange = function () { setFlag(K_NONAME, a.checked); };
      b.onchange = function () { setFlag(K_NOVENUE, b.checked); paintNames(); paintVenues(); };
      c.onchange = function () { setFlag(K_OFF, c.checked); applyOff(); };
    };
  }

  // ---- venues list + "Name @ Venue" on player lists ----
  function groups() {
    var g = {};
    Object.keys(venues).forEach(function (n) { var v = venues[n] || "No venue yet"; (g[v] = g[v] || []).push(n); });
    return g;
  }
  function paintVenues() {
    var vp = document.getElementById("aoaVenuesPlaying"); if (!vp) return;
    var g = groups(), keys = Object.keys(g);
    if (!keys.length || flag(K_NOVENUE)) { vp.hidden = true; return; }
    vp.hidden = false;
    vp.innerHTML = "<b>📍 VENUES PLAYING</b>" + keys.map(function (v) { return '<div><span class="vpV">' + esc(v) + ":</span> " + g[v].map(esc).join(", ") + "</div>"; }).join("");
  }
  var SEL = "#lobbyPlayers .pn, .seat-name, .player-name, .seat .name, #players .badge > span, .banker-name, .seat .name, .pname, .wName, .seat .nm, .player .name, .pl-name, [data-player-name], .playerName, .p-name, .seatName, .seat-name";
  function paintNames() {
    var els = document.querySelectorAll(SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var base = el.getAttribute("data-aoa-base");
      var suffix = ((el.textContent || "").match(/\s×\d+.*$/) || [""])[0];
      var cur;
      if (el.querySelector(":scope > .aoaVn")) { cur = el.querySelector(".aoaNm").textContent + " " + el.querySelector(".aoaVn").textContent; }
      else cur = (el.textContent || "").replace(/\s*🤖\s*$/, "").replace(/\s×\d+.*$/, "").trim();
      if (base == null || (cur.indexOf(" @ ") < 0 && cur !== base)) { base = cur; el.setAttribute("data-aoa-base", base); }
      if (!base) continue;
      var want = who(base);
      var bot = /🤖/.test(el.textContent || "");
      var txt = want + suffix + (bot ? " 🤖" : "");
      if ((el.textContent || "").replace(/\s+/g, " ").trim() !== txt.replace(/\s+/g, " ").trim() && (el.children.length === 0 || el.querySelector(":scope > .aoaVn"))) {
        var at = want.indexOf(" @ ");
        if (at > 0) { el.textContent = ""; var a1 = document.createElement("span"); a1.className = "aoaNm"; a1.textContent = want.slice(0, at); var a2 = document.createElement("span"); a2.className = "aoaVn"; a2.textContent = "@ " + want.slice(at + 3); el.appendChild(a1); el.appendChild(a2); if (suffix || bot) el.appendChild(document.createTextNode(suffix + (bot ? " 🤖" : ""))); }
        else el.textContent = txt;
      }
    }
  }
  setInterval(function () { paintNames(); }, 1000);

  // ---- game events ----
  var known = {}; // name -> true
  var wins = {}; // name -> count
  var STAGE = { 1: "One Line", 2: "Two Lines", 3: "a Full House" };
  function joined(name) { if (!name || known[name]) return; known[name] = true; setTimeout(function () { if (known[name]) push("👋 " + who(name) + " joined", "join", 1); }, 700); }
  function left(name) { if (!name || !known[name]) return; delete known[name]; push("🚪 " + who(name) + " left", "leave", 1); }
  function seePlayers(list) {
    if (!Array.isArray(list)) return;
    var now = {};
    list.forEach(function (p) {
      if (!p || p.isBot || p.isHouse || p.isPub || p.bot) return;
      var n = p.name; if (!n) return;
      now[n] = true;
      if (p.venue) venues[n] = p.venue;
      joined(n);
    });
    Object.keys(known).forEach(function (n) { if (!now[n]) left(n); });
    paintVenues(); paintNames();
  }
  function winner(name, what, big) {
    if (!name) return;
    var names = String(name).split(" & ");
    var label = names.map(who).join(" & ");
    push("🏆 " + label + " wins " + what + "!", "win", 3);
    names.forEach(function (n) { wins[n] = (wins[n] || 0) + 1; if (wins[n] >= 2) push("🔥 " + who(n) + " is on a " + wins[n] + "-win streak!", "streak", 2); });
    if (big) push("💰 Big win for " + label + "!", "big", 2);
  }
  function falseCall(name) {
    if (flag(K_NONAME) || !name) push("🙈 False call!", "false", 2);
    else push("🙈 False call from " + who(name), "false", 2);
  }
  function handle(m) {
    if (!m || typeof m !== "object") return;
    var t = m.t || m.type;
    if (GAME === "bingo" && t === "state" && m.status === "playing") { var op = document.getElementById("opener"); if (op && new URLSearchParams(location.search).get("room")) { var ob = document.getElementById("openHall"); if (ob) ob.click(); else op.remove(); } }
    if (t === "aoaVenues") {
      (m.players || []).forEach(function (p) { if (p && p.name) { if (p.venue) venues[p.name] = p.venue; else if (!(p.name in venues)) venues[p.name] = ""; } });
      hostVenue = m.hostVenue || hostVenue;
      paintVenues(); paintNames(); return;
    }
    if (GAME === "bingo") {
      if (t === "win") winner(m.name, STAGE[m.stage] || m.stageName || "a prize", m.stage >= 3);
      if (t === "falsecall" && (!m.beat || m.beat === "false_call")) falseCall(m.revealName ? m.name : "");
      if (t === "state" && Array.isArray(m.players)) seePlayers(m.players);
      if (t === "freshstart" && m.name) { known[m.name] = true; push("👋 " + who(m.name) + " joined", "join", 1); }
    } else if (GAME === "blackjack") {
      var lb = m.lobby;
      if (lb && Array.isArray(lb.players)) seePlayers(lb.players);
      var gm = lb && lb.game;
      if (gm && gm.phase === "over" && typeof gm.winner === "number" && gm.players && gm.players[gm.winner]) {
        var key = (lb.code || "") + ":" + (gm.handNo || gm.round || "") + ":" + gm.winner + ":" + (gm.pot || "");
        if (key !== handle._bj) { handle._bj = key; winner(gm.players[gm.winner].name, "the " + (gm.pot ? gm.pot + "-chip pot" : "hand"), gm.pot >= 1000); }
      }
    } else {
      var st = m.state || m;
      var room = st.room || st;
      var pls = room.players || st.players || (st.table && st.table.seats);
      if (Array.isArray(pls)) seePlayers(pls.filter(Boolean));
      var w = room.winnerName || st.winnerName || (room.winners && room.winners[0] && (room.winners[0].name || room.winners[0]));
      if (w && typeof w === "string" && handle._w !== w + (room.phase || "")) { handle._w = w + (room.phase || ""); winner(w, GAME === "quiz" ? "the quiz" : "the hand", false); }
    }
  }
  // sniff sockets
  var OA = WebSocket.prototype.addEventListener;
  function onMsg(ev) { try { var d = ev.data; if (typeof d !== "string") return; handle(JSON.parse(d)); } catch (e) {} }
  var WS0 = window.WebSocket;
  function Wrapped() { var ws = new (Function.prototype.bind.apply(WS0, [null].concat([].slice.call(arguments))))(); ws.addEventListener("message", onMsg); return ws; }
  Wrapped.prototype = WS0.prototype; Wrapped.OPEN = 1; Wrapped.CLOSED = 3; Wrapped.CONNECTING = 0; Wrapped.CLOSING = 2;
  try { window.WebSocket = Wrapped; } catch (e) {}
  function hookIo() {
    if (!window.io || window.io.__aoaTick) return;
    var orig = window.io;
    var w = function () { var s = orig.apply(this, arguments); try { s.onAny(function (ev, a) { if (a && typeof a === "object") handle(a); }); } catch (e) {} return s; };
    for (var k in orig) try { w[k] = orig[k]; } catch (e) {}
    w.__aoaTick = true; window.io = w;
  }
  hookIo(); var n = 0; var it = setInterval(function () { hookIo(); if (++n > 40) clearInterval(it); }, 200);
  void OA;
  function isTv() { return /\/tv\b/.test(location.pathname) || /^#\/?tv/.test(location.hash) || new URLSearchParams(location.search).get("tv") === "1"; }
  function maybe() { if (isTv() && !document.getElementById("aoaTicker")) build(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", maybe); else maybe();
  window.addEventListener("hashchange", maybe); setInterval(maybe, 1500);
})();
