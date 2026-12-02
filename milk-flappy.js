/* MILKeX — Flappy Mimì (tema chiaro): la mucca Mimì vola tra le barriere di potenziale.
   Un tocco (o Spazio / ↑) e Mimì sale; tra un muro e l'altro arrivano gli alieni di Nightmare before the exam.
   Ogni tanto compare una ψ: presa, per qualche secondo Mimì passa attraverso i muri per effetto tunnel
   (si smaterializza nella stessa nuvola quantistica del suo salto nel tema chiaro).
   Usa il disegno di Mimì di milk-cow.js (MX_COW) e gli alieni di milk-game.js (MX_ALIEN). */
(() => {
  if (window.MX_FLAPPY_OPEN) return;
  const css = document.createElement("style");
  css.textContent = `
.mxfl{background:#f6f1e8!important;cursor:pointer}
html.mxflappy .gamebtn{display:none!important}
.mxfl .flhud{position:absolute;left:0;right:0;top:0;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;padding:12px 18px;padding-top:calc(12px + env(safe-area-inset-top));
  font-family:"Latin Modern","CMU Serif",Georgia,serif;font-size:18px;color:#2a2236;pointer-events:none}
.mxfl .flhud>span:last-child{justify-self:end}
.mxfl .flhud b{font-weight:400;font-size:24px;color:#db6a2c}
.mxfl .flhud .tun{display:flex;align-items:center;gap:8px;padding:4px 12px;border-radius:999px;background:rgba(122,79,208,.12);border:1px solid rgba(122,79,208,.35);color:#5b36b0;font-style:italic;opacity:0;transition:opacity .25s}
.mxfl .flhud .tun.on{opacity:1}
.mxfl .flhud .tun i{display:block;width:70px;height:4px;border-radius:2px;background:rgba(122,79,208,.2);overflow:hidden}
.mxfl .flhud .tun i b{display:block;height:100%;background:#7a4fd0}
.mxfl .flx{position:absolute;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));width:46px;height:46px;border-radius:14px;border:1px solid rgba(42,34,54,.15);background:#fffcf6;
  color:#2a2236;font-size:22px;line-height:1;cursor:pointer;box-shadow:0 6px 16px -8px rgba(42,34,54,.4);z-index:3}
.mxfl .flover{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;padding:12px;box-sizing:border-box}
.mxfl .flover>div{pointer-events:auto;max-width:min(520px,100%);max-height:100%;overflow:auto;box-sizing:border-box;text-align:center;padding:26px 30px;border-radius:24px;
  background:#fffcf6;border:1px solid rgba(42,34,54,.12);box-shadow:0 24px 60px -20px rgba(42,34,54,.45);color:#2a2236;font-family:"Latin Modern","CMU Serif",Georgia,serif;cursor:default}
.mxfl .flover .kick{font-family:"Geist Mono",ui-monospace,monospace;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#7a4fd0}
.mxfl .flover h2{font-weight:400;font-size:44px;margin:4px 0 0;line-height:1.05}
.mxfl .flover h2 em{color:#db6a2c}
.mxfl .flover .sub{font-style:italic;font-size:20px;color:#7a4fd0;margin:2px 0 10px}
.mxfl .flover p{font-style:italic;font-size:16px;line-height:1.45;color:#4a4256;margin:8px 0 12px}
.mxfl .flover .leg{display:grid;grid-template-columns:auto 1fr;gap:8px 12px;text-align:left;align-items:center;margin:4px auto 14px;max-width:400px;font-size:15px}
.mxfl .flover .leg span{font-style:italic;color:#6a6276;font-size:14px}
.mxfl .flover .big{font-size:40px;color:#db6a2c}
.mxfl .flover button{margin-top:6px;border:0;border-radius:999px;padding:11px 28px;background:#db6a2c;color:#fff;font:inherit;font-size:18px;cursor:pointer;box-shadow:0 8px 20px -8px rgba(219,106,44,.7)}
@media (max-width:699px){.mxfl .flover>div{padding:18px 16px}.mxfl .flover h2{font-size:34px}.mxfl .flover .sub{font-size:17px}.mxfl .flover p{font-size:14px}.mxfl .flhud{font-size:15px;padding:10px 12px}.mxfl .flhud b{font-size:19px}}`;
  document.head.append(css);

  const box = document.createElement("div"); box.className = "mxgame mxfl"; box.hidden = true;
  box.innerHTML = '<canvas></canvas><div class="flhud"><span>Punti <b id="flS">0</b></span><span class="tun" id="flT">effetto tunnel <i><b></b></i></span><span>Record <b id="flR">0</b></span></div>' +
    '<div class="flover" id="flO"></div><button class="flx" type="button" title="Chiudi (Esc)" aria-label="Chiudi il gioco">×</button>';
  document.body.append(box);
  const cv = box.querySelector("canvas"), c = cv.getContext("2d"), over = box.querySelector("#flO");
  const LOW = matchMedia("(pointer:coarse)").matches || innerWidth < 700;
  let W = 0, H = 0, D = 1, CS = 1.4;
  const size = () => { D = Math.min(LOW ? 1.5 : 2, devicePixelRatio || 1); W = box.clientWidth || innerWidth; H = box.clientHeight || innerHeight; cv.width = W * D; cv.height = H * D; CS = H < 560 ? 1.05 : H < 760 ? 1.25 : 1.45; };
  addEventListener("resize", () => { if (!box.hidden) size(); });
  const rec = () => { try { return +localStorage.getItem("milkex.flappy") || 0; } catch { return 0; } };

  let G = null, raf = 0;
  const POSE = { p: 0, walk: 0, crouch: 0, lie: 0, graze: 0, chew: 0, closed: 0, moo: 0, air: -1, tilt: 0 };
  function newGame() {
    G = { y: H * .45, vy: 0, x: Math.max(90, W * .28), walls: [], aliens: [], psi: [], score: 0, last: 0, t0: 0, over: false, started: false,
      tunnel: 0, fogK: 0, boom: [], nextWall: 0, nextAlien: 0, nextPsi: 0, deadT: 0, flapT: -1e9,
      dots: Array.from({ length: LOW ? 40 : 80 }, () => [Math.random() * W, Math.random() * H, Math.random() * 6.28]) };
    hud();
  }
  const speed = () => Math.min(.34, .17 + G.score * .006) * (W < 700 ? .85 : 1);
  const gapH = () => Math.max(150 * CS / 1.25, Math.min(250, H * .34) - G.score * 2.2);
  function hud() {
    box.querySelector("#flS").textContent = G.score; box.querySelector("#flR").textContent = Math.max(rec(), G.score);
  }
  function flap() {
    if (!G || G.over) return;
    if (!G.started) { G.started = true; over.innerHTML = ""; }
    G.vy = -.5 * Math.sqrt(H / 700); G.flapT = performance.now();
  }
  // muri: barriere di potenziale con il varco; il varco si stringe piano con i punti
  function addWall(t) {
    const gh = gapH(), m = 70, top = m + Math.random() * Math.max(10, H - 2 * m - gh);
    G.walls.push({ x: W + 40, w: Math.max(56, Math.min(80, W * .07)), top, bot: top + gh, done: false, id: t });
  }
  function frame(t) {
    if (box.hidden) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(34, t - (G.last || t)); G.last = t;
    c.setTransform(D, 0, 0, D, 0, 0);
    // sfondo: carta millimetrata color latte, come il tema chiaro
    c.fillStyle = "#f6f1e8"; c.fillRect(0, 0, W, H);
    const off = (G.started && !G.over ? (t * speed() * .5) : 0) % 24;
    c.strokeStyle = "rgba(29,23,38,.05)"; c.lineWidth = 1; c.beginPath();
    for (let x = -off; x < W; x += 24) { c.moveTo(x, 0); c.lineTo(x, H); }
    for (let y = 0; y < H; y += 24) { c.moveTo(0, y); c.lineTo(W, y); }
    c.stroke();
    for (const d of G.dots) { const a = .15 + .1 * Math.sin(t * .002 + d[2]); c.fillStyle = `rgba(122,79,208,${a})`; c.beginPath(); c.arc((((d[0] - t * .02) % W) + W) % W, d[1], 1.4, 0, 6.283); c.fill(); }
    const v = speed();
    if (G.started && !G.over) {
      // fisica di Mimì
      G.vy += .0016 * Math.sqrt(H / 700) * dt; G.y += G.vy * dt;
      if (G.y < 40) { G.y = 40; G.vy = Math.max(0, G.vy); }
      // muri
      if (t > G.nextWall) { addWall(t); G.nextWall = t + Math.max(260, Math.min(430, W * .42)) / v; }
      for (const w of G.walls) w.x -= v * dt;
      G.walls = G.walls.filter(w => w.x + w.w > -20);
      // alieni: dal terzo muro, ogni tanto
      if (G.score >= 2 && t > G.nextAlien) {
        G.aliens.push({ x: W + 50, y0: 90 + Math.random() * (H - 200), ph: Math.random() * 6, i: Math.floor(Math.random() * (window.MX_ALIEN_N || 15)), amp: 30 + Math.random() * 40 });
        G.nextAlien = t + Math.max(2600, 7000 - G.score * 150) + Math.random() * 2500;
      }
      for (const a of G.aliens) { a.x -= v * 1.3 * dt; a.y = a.y0 + Math.sin(t * .002 + a.ph) * a.amp; }
      G.aliens = G.aliens.filter(a => a.x > -60);
      // ψ: l'abilità dell'effetto tunnel
      if (t > G.nextPsi) {
        const w = G.walls.find(w => w.x > W * .6);
        G.psi.push({ x: W + 30, y: w ? (w.top + w.bot) / 2 : H / 2, ph: Math.random() * 6 });
        G.nextPsi = t + 9000 + Math.random() * 7000;
      }
      for (const p of G.psi) p.x -= v * dt;
      G.psi = G.psi.filter(p => p.x > -40 && !p.got);
      // collisioni: Mimì è circa un cerchio attorno al corpo
      const cx = G.x + 2 * CS, cy = G.y - 24 * CS, r = 13 * CS;
      let inWall = false;
      for (const w of G.walls) {
        const overlapX = cx + r > w.x && cx - r < w.x + w.w;
        if (overlapX && (cy - r < w.top || cy + r > w.bot)) { inWall = true; if (!(G.tunnel > t)) return die(t, "muro"); }
        if (!w.done && w.x + w.w < cx - r) { w.done = true; G.score++; if (G.tunnel > t && w.tun) G.score++; hud(); }
        if (overlapX && G.tunnel > t && (cy - r < w.top || cy + r > w.bot)) w.tun = true;
      }
      for (const a of G.aliens) if (Math.hypot(a.x - cx, a.y - cy) < r + 18) return die(t, "alieno");
      for (const p of G.psi) if (Math.hypot(p.x - cx, p.y - cy) < r + 18) { p.got = true; G.tunnel = Math.max(G.tunnel, t) + 6500; G.boom.push({ x: p.x, y: p.y, t, c: "#7a4fd0", n: "effetto tunnel!" }); }
      if (G.y > H - 6) return die(t, "terra");
      // smaterializzazione: dentro il muro Mimì è solo nuvola quantistica
      G.fogK += ((inWall ? 1 : 0) - G.fogK) * Math.min(1, dt / 90);
    } else if (!G.started) { G.y = H * .45 + Math.sin(t * .004) * 10; }
    else if (G.over) { G.vy += .0016 * dt; G.y = Math.min(H - 4, G.y + G.vy * dt); }
    // disegno: muri
    for (const w of G.walls) drawWall(w, t);
    for (const p of G.psi) drawPsi(p, t);
    for (const a of G.aliens) window.MX_ALIEN && window.MX_ALIEN(c, a.x, a.y, a.i, t, G.x, W < 700 ? 1.15 : 1.35);
    drawMimi(t);
    // effetti
    G.boom = G.boom.filter(e => {
      const u = (t - e.t) / 900; if (u >= 1) return false;
      c.globalAlpha = 1 - u; c.fillStyle = e.c;
      for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283, rr = u * 40; c.fillRect(e.x + Math.cos(a) * rr - 2, e.y + Math.sin(a) * rr - 2, 4, 4); }
      if (e.n) { c.font = "italic 16px 'Latin Modern',serif"; c.textAlign = "center"; c.fillText(e.n, e.x, e.y - 24 - u * 24); }
      c.globalAlpha = 1; return true;
    });
    // barra dell'effetto tunnel
    const tun = box.querySelector("#flT"), left = Math.max(0, G.tunnel - t);
    tun.classList.toggle("on", left > 0 && !G.over); tun.querySelector("b").style.width = Math.min(100, left / 65) + "%";
  }
  function drawWall(w, t) {
    for (const [y0, y1, cap] of [[-10, w.top, w.top], [w.bot, H + 10, w.bot]]) {
      if (y1 <= y0) continue;
      const g = c.createLinearGradient(w.x, 0, w.x + w.w, 0);
      g.addColorStop(0, "#8b62e0"); g.addColorStop(.5, "#a184ec"); g.addColorStop(1, "#6f47c8");
      c.fillStyle = g; c.fillRect(w.x, y0, w.w, y1 - y0);
      c.fillStyle = "rgba(255,255,255,.12)"; for (let y = y0 - ((t * .02) % 16); y < y1; y += 16) c.fillRect(w.x + 6, Math.max(y0, y), w.w - 12, 2);
      c.strokeStyle = "#2a2236"; c.lineWidth = 1.4; c.strokeRect(w.x, y0, w.w, y1 - y0);
      // bordo verso il varco: arancione, come la soglia del potenziale
      c.fillStyle = "#db6a2c"; c.fillRect(w.x - 4, cap - (cap === w.top ? 10 : 0), w.w + 8, 10);
      c.strokeRect(w.x - 4, cap - (cap === w.top ? 10 : 0), w.w + 8, 10);
    }
    c.fillStyle = "rgba(255,255,255,.9)"; c.font = "italic 18px 'Latin Modern',serif"; c.textAlign = "center";
    if (w.top > 60) c.fillText("V₀", w.x + w.w / 2, w.top - 24);
    if (H - w.bot > 60) c.fillText("V₀", w.x + w.w / 2, w.bot + 34);
  }
  function drawPsi(p, t) {
    const y = p.y + Math.sin(t * .003 + p.ph) * 8, R = 20 + Math.sin(t * .006) * 2;
    const g = c.createRadialGradient(p.x, y, 2, p.x, y, R + 14);
    g.addColorStop(0, "rgba(255,236,160,.95)"); g.addColorStop(.5, "rgba(240,136,74,.55)"); g.addColorStop(1, "rgba(122,79,208,0)");
    c.fillStyle = g; c.beginPath(); c.arc(p.x, y, R + 14, 0, 6.283); c.fill();
    c.fillStyle = "#fffcf6"; c.strokeStyle = "#7a4fd0"; c.lineWidth = 2; c.beginPath(); c.arc(p.x, y, R, 0, 6.283); c.fill(); c.stroke();
    c.fillStyle = "#7a4fd0"; c.font = "italic 26px 'Latin Modern',serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("ψ", p.x, y + 1); c.textBaseline = "alphabetic";
    p.y0 = y;
  }
  function drawMimi(t) {
    if (!window.MX_COW) return;
    const s = POSE; s.p = t * .012; s.air = G.vy < 0 ? -.8 : .6; s.tilt = Math.max(-.45, Math.min(.6, G.vy * 1.4));
    s.moo = Math.max(0, 1 - (t - G.flapT) / 260) * .8;
    const k = G.fogK || 0, dead = G.over;
    c.save(); c.translate(G.x, G.y); c.scale(CS, CS);
    if (G.tunnel > t && !dead) {   // alone quantistico finché dura l'abilità
      const a = .25 + .15 * Math.sin(t * .01);
      const g = c.createRadialGradient(2, -24, 4, 2, -24, 34); g.addColorStop(0, `rgba(255,236,160,${a})`); g.addColorStop(1, "rgba(122,79,208,0)");
      c.fillStyle = g; c.beginPath(); c.arc(2, -24, 34, 0, 6.283); c.fill();
    }
    c.globalAlpha = Math.max(0, 1 - k * 1.1);
    if (c.globalAlpha > .02) window.MX_COW.draw(c, t, s, dead);
    c.globalAlpha = 1;
    if (k > .02) window.MX_COW.fog(c, t, 0, 0, k, 1, false);
    c.restore();
  }
  function die(t, why) {
    G.over = true; G.vy = -.25; G.deadT = t;
    G.boom.push({ x: G.x, y: G.y - 24 * CS, t, c: "#db6a2c" });
    const best = rec(), isRec = G.score > best;
    if (isRec) { try { localStorage.setItem("milkex.flappy", G.score); } catch { } }
    hud();
    const msg = { muro: "Mimì ha sbattuto contro una barriera di potenziale.", alieno: "Un concetto che fa paura ha preso Mimì.", terra: "Mimì è collassata a terra." }[why];
    setTimeout(() => {
      if (!G || !G.over) return;
      over.innerHTML = `<div><div class="kick">${isRec ? "nuovo record" : "misura effettuata"}</div><h2>${isRec ? "Record!" : "Decoerenza"}</h2>
        <div class="sub">${msg}</div><div class="big">${G.score}</div><p>record personale ${Math.max(best, G.score)}</p>
        <button id="flAgain">Gioca ancora</button></div>`;
      over.querySelector("#flAgain").onclick = e => { e.stopPropagation(); startScreen(true); };
    }, 700);
  }
  function startScreen(quick) {
    newGame();
    over.innerHTML = quick ? "" : `<div><div class="kick">MILKeX · laboratorio</div><h2>Flappy <em>Mimì</em></h2><div class="sub">e l'effetto tunnel</div>
      <p>Tocca lo schermo (o premi Spazio) e Mimì sale. Passa nei varchi delle barriere di potenziale ed evita gli alieni dei concetti che fanno paura.</p>
      <div class="leg"><b style="font-size:26px;color:#7a4fd0">ψ</b><span>Prendila: per qualche secondo Mimì attraversa i muri per effetto tunnel (e ogni muro attraversato vale doppio).</span></div>
      <button id="flGo">Inizia</button></div>`;
    if (!quick) over.querySelector("#flGo").onclick = e => { e.stopPropagation(); over.innerHTML = ""; flap(); };
  }
  const isPanel = e => e.target.closest(".flover>div, .flx");
  box.addEventListener("pointerdown", e => { if (isPanel(e)) return; e.preventDefault(); if (G && G.over) { if (performance.now() - G.deadT > 900 && !over.innerHTML) startScreen(true); return; } flap(); });
  box.querySelector(".flx").onclick = e => { e.stopPropagation(); close(); };
  addEventListener("keydown", e => {
    if (box.hidden) return;
    if (e.key === "Escape") return close();
    if (e.key === " " || e.key === "ArrowUp") { e.preventDefault(); if (!G.over) flap(); else if (over.querySelector("#flAgain")) startScreen(true); }
  });
  function close() {
    if (box.hidden) return;
    cancelAnimationFrame(raf); box.hidden = true; box.classList.remove("mini");
    document.documentElement.classList.remove("mxplaying", "mxmini", "mxflappy"); document.documentElement.style.overflow = "";
  }
  window.MX_FLAPPY_CLOSE = close;
  window.MX_FLAPPY_OPEN = (mini) => {
    box.classList.toggle("mini", !!mini); document.documentElement.classList.add("mxplaying", "mxflappy"); document.documentElement.classList.toggle("mxmini", !!mini);
    if (!mini) document.documentElement.style.overflow = "hidden";
    box.hidden = false; size(); startScreen(false); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  };
})();
