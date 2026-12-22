// Test del χ²: quiz a tempo sulle domande generate dall'AI per un progetto.
// Lo stesso file serve l'app sul computer (quiz.html) e MILKeX Mobile: cambia solo da dove si leggono e dove si salvano i dati.
//   MX_CHI(root, { load, saveResult, saveQuestions?, genUrl?, katex?, key?, openSection? })
//   load()       → { questions: [...], results: [...] }
//   saveResult(r) salva un quiz svolto; saveQuestions(lista) salva tutte le domande dopo le modifiche nella sezione Domande
//   openSection({ file, line, title, chapter, num }) apre gli appunti al paragrafo consigliato; tornando indietro il quiz
//   riapre la stessa schermata (lo stato si salva in sessionStorage sotto la chiave key)
// Un'opzione può essere un grafico: "plot:{json}" con x:[a,b], y:[c,d], f:"espressione in x", V:"potenziale" (grigio),
// walls:[x…] (pareti), spike:x (delta), ticks:[x…] (tacche numerate). Le espressioni usano solo funzioni matematiche note.
(function () {
  const KX_CDN = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/";
  const MACROS = { "\\ket": "\\left|#1\\right\\rangle", "\\bra": "\\left\\langle#1\\right|", "\\braket": "\\left\\langle#1\\middle|#2\\right\\rangle",
    "\\R": "\\mathbb{R}", "\\C": "\\mathbb{C}", "\\N": "\\mathbb{N}", "\\Z": "\\mathbb{Z}", "\\dd": "\\mathrm{d}",
    "\\abs": "\\left|#1\\right|", "\\comm": "\\left[#1,#2\\right]", "\\ave": "\\left\\langle#1\\right\\rangle", "\\ip": "\\left\\langle#1\\middle|#2\\right\\rangle",
    "\\mel": "\\left\\langle#1\\middle|#2\\middle|#3\\right\\rangle", "\\ketbra": "\\left|#1\\right\\rangle\\!\\left\\langle#2\\right|",
    "\\Id": "\\mathbb{I}", "\\Tr": "\\operatorname{Tr}", "\\ii": "i", "\\vp": "\\vec P", "\\vs": "\\vec\\sigma", "\\norm": "\\left\\|#1\\right\\|",
    // \neq di KaTeX sovrappone due glifi e su alcuni telefoni si sfalsa: meglio il carattere ≠ già pronto
    "\\neq": "\\mathrel{\\char\"2260}", "\\ne": "\\mathrel{\\char\"2260}" };
  const TIMES = [30, 45, 60, 90], COUNTS = [5, 10, 20, 30];
  let kxP = null;
  function loadKatex(base) {
    if (window.katex) return Promise.resolve();
    if (kxP) return kxP;
    // prima la copia che sta con l'app (anche senza rete), poi il sito esterno; dopo 6 secondi il quiz si apre comunque
    // e le formule rimaste in LaTeX si disegnano appena KaTeX arriva
    const from = [base || (window.ROOT || "/") + "vendor/katex/", KX_CDN];
    kxP = new Promise(res => {
      const go = i => {
        if (i >= from.length) { kxP = null; return res(); }   // alla prossima apertura si riprova
        const s = document.createElement("script"); s.src = from[i] + "katex.min.js";
        s.onerror = () => { s.remove(); go(i + 1); };
        s.onload = () => {
          if (!window.katex) return s.onerror();
          const l = document.createElement("link"); l.rel = "stylesheet"; l.href = from[i] + "katex.min.css"; l.onload = l.onerror = res; document.head.append(l);   // il quiz si apre quando c'è anche lo stile, altrimenti le formule appaiono doppie
          document.querySelectorAll("[data-kxraw]").forEach(x => { const d = x.dataset.kxraw === "1"; delete x.dataset.kxraw; draw(x, x.textContent, d); });
        };
        document.head.append(s);
      };
      go(0); setTimeout(res, 6000);
    });
    return kxP;
  }
  function el(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "html") e.innerHTML = v;
      else e.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
    return e;
  }
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const draw = (s, src, disp) => { try { katex.render(src, s, { throwOnError: false, displayMode: !!disp, macros: { ...MACROS } }); } catch { s.textContent = src; if (!window.katex) s.dataset.kxraw = disp ? "1" : "0"; } return s; };
  const tex = (src, disp) => draw(el("span"), src, disp);
  // testo con formule: $…$, $$…$$, \(…\), \[…\] con KaTeX; **grassetto** e *corsivo*
  function rich(text, tag = "span", cls) {
    const out = el(tag, cls ? { class: cls } : {});
    const parts = String(text || "").split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g);
    for (const p of parts) {
      if (!p) continue;
      const m = /^(\$\$|\$|\\\(|\\\[)/.exec(p);
      if (m) { out.append(tex(p.slice(m[1].length, p.length - m[1].length), m[1] === "$$" || m[1] === "\\[")); continue; }
      out.append(el("span", { html: esc(p).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*\s][^*]*?)\*/g, "<em>$1</em>").replace(/\n/g, "<br>") }));
    }
    return out;
  }
  // titoli delle sezioni scritti in LaTeX: tiene le formule, toglie i comandi (e le note tipo \nota{(non richiesto)})
  function title(t) {
    // \texorpdfstring{TeX}{testo}: solo la parte TeX (altrimenti "1/2" compariva due volte)
    let x = String(t || "").replace(/\\nota\{[^{}]*\}/g, "").replace(/\\texorpdfstring\{((?:[^{}]|\{[^{}]*\})*)\}\{(?:[^{}]|\{[^{}]*\})*\}/g, "$1");
    for (let i = 0; i < 4; i++) x = x.replace(/\\(?:textbf|bf|emph|textit|it|footnote|small|text[a-z]*)\{([^{}]*)\}/g, "$1");
    const parts = x.split(/(\$[^$]+\$)/g).map(p => p.startsWith("$") ? p : p.replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?\{([^{}]*)\}/g, "$1")
      .replace(/\\(?:quad|qquad|,|;|!)/g, " ").replace(/\\([&%#_])/g, "$1").replace(/\\[a-zA-Z]+\*?/g, "").replace(/[{}]/g, "").replace(/~/g, " ").replace(/---/g, "—").replace(/--/g, "–"));
    return parts.join("").replace(/\s+/g, " ").trim() || "Senza titolo";
  }
  const fmtT = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const fmtD = t => new Date(t * 1000).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }) + " · " +
    new Date(t * 1000).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  const vote = (c, n) => n ? Math.round(30 * c / n) : 0;
  const num = (x, d = 1) => x.toFixed(d).replace(".", ",");
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // test del χ² contro "tiro a indovinare": giuste osservate vs attese a caso (1/2 per vero/falso, 1/4 per le multiple), 1 grado di libertà
  function chi2(qs, ok) {
    let E = 0; qs.forEach(q => E += 1 / q.options.length);
    const n = qs.length, O = ok;
    if (!n || E <= 0 || E >= n) return null;
    const x = (O - E) ** 2 / E + ((n - O) - (n - E)) ** 2 / (n - E);
    const z = Math.sqrt(x / 2), t = 1 / (1 + 0.3275911 * z);   // erfc (Abramowitz–Stegun)
    const p = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z);
    return { x, p, E, better: O > E };
  }

  // ---------------------------------------------------------------- grafici nelle risposte
  const isPlot = o => typeof o === "string" && o.startsWith("plot:");
  const MATH = ["sin", "cos", "tan", "exp", "sqrt", "abs", "sign", "log", "tanh", "cosh", "sinh", "min", "max", "pow"];
  function compileF(src) {
    let e = String(src || "");
    if (!e || !/^[\w\s.+\-*/^()<>=?:&|!,]*$/.test(e)) return null;
    for (const w of e.match(/[A-Za-z_]\w*/g) || []) if (w !== "x" && w !== "pi" && !MATH.includes(w)) return null;
    for (let i = 0; i < 6 && e.includes("^"); i++) e = e.replace(/(\w*\([^()]*\)|[\w.]+)\^(\w*\([^()]*\)|[\w.]+)/g, "pow($1,$2)");
    try { return new Function("x", `const {${MATH.join(",")}}=Math,pi=Math.PI;return (${e});`); } catch { return null; }
  }
  let clipN = 0;
  function plotSvg(o) {
    let s; try { s = JSON.parse(o.slice(5)); } catch { return "<svg></svg>"; }
    const W = 240, H = 140, P = 8, [x0, x1] = s.x || [-1, 1], [y0, y1] = s.y || [-1.2, 1.2];
    const X = x => P + (x - x0) / (x1 - x0) * (W - 2 * P), Y = y => H - P - (y - y0) / (y1 - y0) * (H - 2 * P);
    const path = (f, N = 360) => {
      let d = "", pen = false;
      for (let i = 0; i <= N; i++) {
        const x = x0 + (x1 - x0) * i / N; let y; try { y = +f(x); } catch { y = NaN; }
        if (!isFinite(y)) { pen = false; continue; }
        y = Math.max(y0 - (y1 - y0), Math.min(y1 + (y1 - y0), y));
        d += (pen ? "L" : "M") + X(x).toFixed(1) + " " + Y(y).toFixed(1); pen = true;
      }
      return d;
    };
    const id = "mxqc" + (++clipN);
    let g = `<defs><clipPath id="${id}"><rect x="${P}" y="${P}" width="${W - 2 * P}" height="${H - 2 * P}"/></clipPath></defs>`;
    if (y0 < 0 && y1 > 0) g += `<line class="ax" x1="${P}" x2="${W - P}" y1="${Y(0)}" y2="${Y(0)}"/>`;
    if (x0 < 0 && x1 > 0) g += `<line class="ax" y1="${P}" y2="${H - P}" x1="${X(0)}" x2="${X(0)}"/>`;
    const V = s.V && compileF(s.V);
    if (V) { const d = path(V, 600); g += `<path class="pot" d="${d}L${W - P} ${H - P}L${P} ${H - P}Z"/><path class="potl" d="${d}"/>`; }
    for (const w of s.walls || []) g += `<rect class="wall" x="${X(w) - (w <= x0 ? 0 : 5)}" y="${P}" width="5" height="${H - 2 * P}"/>`;
    if (s.spike != null) g += `<line class="potl" x1="${X(s.spike)}" x2="${X(s.spike)}" y1="${Y(0)}" y2="${H - P}"/><path class="potf" d="M${X(s.spike) - 4} ${H - P - 6}L${X(s.spike)} ${H - P}L${X(s.spike) + 4} ${H - P - 6}Z"/>`;
    for (const t of s.ticks || []) g += `<line class="ax" x1="${X(t)}" x2="${X(t)}" y1="${Y(0) - 3}" y2="${Y(0) + 3}"/><text x="${X(t)}" y="${Y(0) + 13}">${+t}</text>`;
    const f = compileF(s.f);
    if (f) g += `<path class="fn" clip-path="url(#${id})" d="${path(f)}"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="grafico">${g}</svg>`;
  }
  const opt = (o, cls) => isPlot(o) ? el("span", { class: "plot" + (cls ? " " + cls : ""), html: plotSvg(o) }) : rich(o, "span", cls);
  // il simbolo χ² disegnato in SVG, così è centrato davvero in ogni riquadro
  const CHI = `<svg viewBox="0 0 40 40" aria-hidden="true"><text x="17.25" y="26.6" text-anchor="middle" class="c1">χ</text><text x="28.25" y="15.1" text-anchor="middle" class="c2">2</text></svg>`;

  const CSS = `
.mxq{--ok:#3fb27f;--ko:#e5534b;--grid:color-mix(in srgb,var(--text) 6%,transparent);--mono:ui-monospace,"Geist Mono","GeistMono","Cascadia Mono",Consolas,monospace;
  --serif:"Latin Modern Roman","lmroman10","CMU Serif",Georgia,serif;color:var(--text);max-width:62em;margin:0 auto;padding:0 0 3em;font-size:calc(clamp(15px,.55vw + 8px,22px) * var(--ui,1))}
.mxq *{box-sizing:border-box}
.mxq .mono{font-family:var(--mono);font-variant-numeric:tabular-nums}
.mxq .paper{background-color:var(--panel);background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:14px 14px;background-position:-1px -1px}
/* animazioni: un'entrata morbida della schermata; cambiando scheda si muove solo il contenuto, con dissolvenza */
@keyframes mxqIn{from{transform:translateY(10px);opacity:0}to{transform:none;opacity:1}}
@keyframes mxqSlideF{from{transform:translateX(18px);opacity:0}to{transform:none;opacity:1}}
@keyframes mxqSlideB{from{transform:translateX(-18px);opacity:0}to{transform:none;opacity:1}}
@keyframes mxqPop{from{transform:scale(.95);opacity:0}to{transform:none;opacity:1}}
.mxq.in>*{animation:mxqIn .45s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0)*35ms)}
.mxq .st>*{animation:mxqIn .4s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(60ms + var(--i,0)*30ms)}
.mxq .panes{position:relative;transition:height .36s cubic-bezier(.2,.8,.2,1)}
.mxq .pane{transition:opacity .3s ease}
.mxq .pane.leaving{opacity:0;pointer-events:none}
.mxq .pane.over{position:absolute;top:0;left:0;right:0;opacity:0}
.mxq .pane.over.show{opacity:1}
.mxq .qcard.fwd{animation:mxqSlideF .3s cubic-bezier(.2,.8,.2,1) both}.mxq .qcard.bwd{animation:mxqSlideB .3s cubic-bezier(.2,.8,.2,1) both}
:root.noanim .mxq *,:root.noanim .mxq.in>*{animation:none!important;transition:none!important}
:root.bglite .mxq.in>*,:root.bglite .mxq .st>*{animation-duration:.25s;animation-delay:0s}
@media (prefers-reduced-motion:reduce){.mxq *,.mxq.in>*{animation:none!important}}
/* intestazione */
.mxq .qhead{display:flex;align-items:center;gap:1em;margin:0 0 1.25em}
.mxq .chi{flex:none;width:3.4em;height:3.4em;border-radius:.9em;display:grid;place-items:center;border:1px solid var(--border);overflow:hidden}
.mxq .chi svg{width:100%;height:100%;display:block}
.mxq .chi .c1{font:italic 25px var(--serif);fill:var(--text)}.mxq .chi .c2{font:13px var(--serif);fill:var(--accent)}
.mxq .qhead h2{margin:0;font:500 1.6em/1.15 var(--serif)}
.mxq .qhead small{display:block;color:var(--muted);font-size:.88em;margin-top:.2em}
.mxq .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:.75em;margin:0 0 1.25em}
.mxq .stat{border:1px solid var(--border);border-radius:.85em;padding:.8em 1em .85em}
.mxq .stat span{display:flex;justify-content:space-between;gap:.5em;color:var(--muted);font-size:.8em}
.mxq .phelp{border:1px dashed var(--border);border-radius:.7em;padding:.55em .85em;font-size:.88em;color:var(--muted)}
.mxq .phelp summary{cursor:pointer;color:var(--accent);font-weight:500}
.mxq .phelp p,.mxq .phelp ul{margin:.6em 0;line-height:1.55}.mxq .phelp li{margin:.2em 0}
.mxq .phelp code{font:.92em var(--mono);color:var(--text);background:var(--grid);padding:.08em .35em;border-radius:.3em}
.mxq .phelp .steps{margin:.6em 0;padding-left:1.3em;line-height:1.55}.mxq .phelp .steps li{margin:.3em 0}.mxq .phelp .steps b{color:var(--text);font-weight:500}
.mxq .phelp .lbl2{margin:1em 0 .4em;color:var(--text);font-weight:500}
.mxq .phelp .ptab{border-collapse:collapse;width:100%;font-size:.95em}.mxq .phelp .ptab th{text-align:left;font-weight:500;color:var(--muted);padding:.3em .5em;border-bottom:1px solid var(--border)}
.mxq .phelp .ptab td{padding:.35em .5em;border-bottom:1px solid var(--grid);vertical-align:top}
.mxq .phelp .exs{display:grid;grid-template-columns:repeat(auto-fill,minmax(11em,1fr));gap:.5em;margin-top:.4em}
.mxq .phelp .ex{display:flex;flex-direction:column;gap:.3em;padding:.45em;border:1px solid var(--border);border-radius:.6em;background:var(--panel);color:var(--text);cursor:pointer;font:inherit;text-align:left}
.mxq .phelp .ex:hover{border-color:var(--accent)}.mxq .phelp .ex svg{width:100%;height:auto;display:block}.mxq .phelp .ex b{font-weight:500;font-size:.92em}
.mxq .stat span i{font:italic 1.35em/1 var(--serif);color:var(--accent);letter-spacing:.02em}.mxq .stat span i em{font-style:normal}
.mxq .stat b{display:block;font:500 1.55em/1.1 var(--mono);margin-top:.3em;font-variant-numeric:tabular-nums}
.mxq .stat b small{font-size:.6em;color:var(--muted);font-weight:400}
.mxq .tabs{display:flex;gap:.2em;padding:.25em;border:1px solid var(--border);border-radius:.8em;background:var(--panel);margin:0 0 1.25em;overflow-x:auto;scrollbar-width:none;position:relative}
.mxq .tabs .ind{position:absolute;top:.25em;bottom:.25em;left:0;width:0;border-radius:.6em;background:var(--panel2);box-shadow:inset 0 -2px 0 var(--accent);transition:transform .35s cubic-bezier(.2,.8,.2,1),width .35s cubic-bezier(.2,.8,.2,1)}
.mxq .tabs button{flex:1;position:relative;background:none;border:0;padding:.55em .8em;border-radius:.6em;cursor:pointer;color:var(--muted);white-space:nowrap;font-size:.94em;transition:color .25s}
.mxq .tabs button.on{color:var(--text)}
.mxq .tabs b{font:400 .78em var(--mono);color:var(--muted);margin-left:.4em}
.mxq .box{border:1px solid var(--border);border-radius:1em;padding:1.25em;background:var(--panel)}
.mxq .box + .box{margin-top:1em}
.mxq h3{margin:0 0 .75em;font-size:1.02em;font-weight:500}
.mxq .lbl{display:flex;align-items:baseline;gap:.5em;color:var(--muted);font-size:.82em;margin:1.15em 0 .55em}
.mxq .lbl:first-child{margin-top:0}
.mxq .lbl i{font:italic .95em var(--serif);color:var(--accent);opacity:.85}
.mxq .chips{display:flex;flex-wrap:wrap;gap:.45em}
.mxq .chip{display:inline-flex;align-items:center;gap:.5em;padding:.42em .75em;border-radius:.55em;border:1px solid var(--border);background:var(--panel);cursor:pointer;font-size:.9em;color:var(--text);text-align:left;transition:border-color .15s,background .15s}
.mxq .chip i{font:400 .75em var(--mono);font-style:normal;color:var(--muted)}
.mxq .chip u{text-decoration:none;font:400 .75em var(--mono);color:var(--muted)}
.mxq .chip:hover{border-color:color-mix(in srgb,var(--accent) 55%,var(--border))}
.mxq .chip.on{border-color:var(--accent);background:var(--accent-soft)}
.mxq .chip.on u{color:var(--accent)}
.mxq .seg{display:inline-flex;border:1px solid var(--border);border-radius:.6em;overflow:hidden;max-width:100%;overflow-x:auto}
.mxq .seg button{background:var(--panel);border:0;padding:.45em .85em;cursor:pointer;color:var(--text);font:400 .88em var(--mono);white-space:nowrap}
.mxq .seg button + button{border-left:1px solid var(--border)}
.mxq .seg button.on{background:var(--accent-soft);box-shadow:inset 0 -2px 0 var(--accent)}
.mxq .seg button:disabled{opacity:.35;cursor:default}
.mxq .row{display:flex;align-items:center;gap:.75em;flex-wrap:wrap}
.mxq .end{justify-content:flex-end}
.mxq .btn{display:inline-flex;align-items:center;gap:.45em;border:1px solid var(--border);background:var(--panel);color:var(--text);border-radius:.6em;padding:.55em 1em;cursor:pointer;font-size:.94em;transition:border-color .15s,transform .15s}
.mxq .btn:hover{border-color:var(--accent)}
.mxq .btn:active{transform:scale(.97)}
.mxq .btn.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:500}
:root[data-theme="dark"] .mxq .btn.pri{color:#1f1a2e}
.mxq .btn.danger{color:var(--ko)}.mxq .btn.danger:hover{border-color:var(--ko)}
.mxq .btn.big{padding:.75em 1.4em;font-size:1em}
.mxq .btn:disabled{opacity:.45;cursor:default}
.mxq .note{color:var(--muted);font-size:.86em;line-height:1.5}
.mxq .sum{display:flex;align-items:center;gap:1em;flex-wrap:wrap;margin-top:1.25em;padding-top:1em;border-top:1px dashed var(--border)}
.mxq .sum .eq{font:400 .9em var(--mono);color:var(--muted)}
.mxq .sum .eq b{color:var(--text);font-weight:500}
.mxq .empty{text-align:center;padding:2.5em 1em}
.mxq .empty .chi{margin:0 auto 1em;width:4.2em;height:4.2em}
.mxq .empty p{color:var(--muted);max-width:30em;margin:.5em auto 1.25em}
/* svolgimento */
.mxq .run{max-width:52em;margin:0 auto}
.mxq.running .qtext{font-size:1.2em}.mxq.running .opt{font-size:1.05em;padding:.95em 1.1em}
.mxq .runtop{display:flex;align-items:center;gap:.9em;margin:0 0 .9em}
.mxq .runtop .n{font:400 .9em var(--mono);color:var(--muted)}
.mxq .runtop .n b{color:var(--text);font-weight:500}
.mxq .clock{margin-left:auto;display:flex;align-items:center;gap:.5em;font:500 1.12em/1 var(--mono);font-variant-numeric:tabular-nums;padding:.35em .7em .35em .4em;border-radius:.6em;border:1px solid var(--border);background:var(--panel)}
.mxq .clock svg{width:1.35em;height:1.35em;transform:rotate(-90deg)}
.mxq .clock circle{fill:none;stroke-width:3.5}
.mxq .clock .tr{stroke:var(--panel2)}.mxq .clock .fl{stroke:var(--accent);stroke-linecap:round;transition:stroke-dasharray .25s linear}
.mxq .clock.low{color:var(--ko);border-color:var(--ko)}.mxq .clock.low .fl{stroke:var(--ko)}
.mxq .bar{height:3px;border-radius:2px;background:var(--panel2);overflow:hidden;margin:0 0 1.1em}
.mxq .bar i{display:block;height:100%;background:var(--accent);transition:width .35s cubic-bezier(.2,.8,.2,1)}
.mxq .qcard{border:1px solid var(--border);border-radius:1em;padding:1.4em 1.5em 1.5em;position:relative}
.mxq .qtopic{color:var(--muted);font-size:.84em;margin:0 0 .75em;display:flex;gap:.6em;align-items:center;flex-wrap:wrap}
.mxq .qtype{font:400 .72em var(--mono);color:var(--accent);border:1px solid color-mix(in srgb,var(--accent) 45%,transparent);border-radius:.35em;padding:.1em .4em;text-transform:lowercase}
.mxq .qno{position:absolute;top:1.1em;right:1.25em;font:400 .78em var(--mono);color:var(--muted)}
.mxq .qtext{font-size:1.12em;line-height:1.6;margin:0 0 1.25em}
.mxq .opts{display:grid;gap:.55em}
.mxq .opts.vf{grid-template-columns:1fr 1fr}
.mxq .opts.plots{grid-template-columns:1fr 1fr}
.mxq .opt{display:flex;align-items:flex-start;gap:.8em;width:100%;text-align:left;padding:.8em .95em;border-radius:.75em;border:1px solid var(--border);background:var(--panel);color:var(--text);cursor:pointer;font-size:1em;line-height:1.45;transition:border-color .15s,background .15s,transform .12s}
.mxq .opt:hover{border-color:color-mix(in srgb,var(--accent) 60%,var(--border))}
.mxq .opt:active{transform:scale(.985)}
.mxq .opt .k{flex:none;min-width:1.7em;height:1.6em;border-radius:.4em;border:1px solid var(--border);display:grid;place-items:center;font:500 .78em var(--mono);color:var(--muted);margin-top:-.05em}
.mxq .opt.on{border-color:var(--accent);background:var(--accent-soft)}
.mxq .opt.on .k{background:var(--accent);border-color:var(--accent);color:#1f1a2e}
.mxq .opts.vf .opt{justify-content:center;align-items:center;font-size:1.02em}
.mxq .opts.plots .opt{flex-direction:column;gap:.4em;padding:.6em}
.mxq .plot{display:block;width:100%;border-radius:.5em;border:1px solid var(--border);background-color:var(--panel);background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:12px 12px}
.mxq .plot svg{display:block;width:100%;height:auto}
.mxq .plot .ax{stroke:var(--muted);stroke-width:1;opacity:.45}
.mxq .plot .pot{fill:var(--muted);opacity:.1}.mxq .plot .potl{fill:none;stroke:var(--muted);stroke-width:1.2;opacity:.55;stroke-dasharray:4 3}.mxq .plot .potf{fill:var(--muted);opacity:.55}
.mxq .plot .wall{fill:var(--muted);opacity:.35}
.mxq .plot text{font:9px var(--mono);fill:var(--muted);text-anchor:middle}
.mxq .plot .fn{fill:none;stroke:var(--accent);stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}
.mxq .plot.bad .fn{stroke:var(--ko)}.mxq .plot.good .fn{stroke:var(--ok)}
.mxq .nav{display:flex;flex-wrap:wrap;gap:.35em;margin:1.1em 0}
.mxq .nav button{width:2.1em;height:2.1em;border-radius:.45em;border:1px solid var(--border);background:var(--panel);color:var(--muted);cursor:pointer;font:400 .78em var(--mono);transition:border-color .15s,background .15s}
.mxq .nav button.done{background:var(--panel2);color:var(--text)}
.mxq .nav button.cur{border-color:var(--accent);color:var(--text);box-shadow:0 0 0 1px var(--accent)}
.mxq kbd{font:400 .72em var(--mono);border:1px solid var(--border);border-bottom-width:2px;border-radius:.3em;padding:.02em .35em;color:var(--muted)}
/* esito */
.mxq .score{display:grid;grid-template-columns:auto 1fr;gap:1.6em;align-items:center}
.mxq .ring{width:11.5em;height:11.5em;position:relative}
.mxq .ring svg{width:100%;height:100%}
.mxq .ring .arc{transition:stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)}
.mxq .ring div{position:absolute;inset:0;display:grid;place-items:center;text-align:center}
.mxq .ring b{display:block;font:500 2.3em/1 var(--mono)}
.mxq .ring small{display:block;color:var(--muted);font:400 .78em var(--mono);margin-top:.2em}
.mxq .verdict{font:500 1.45em/1.2 var(--serif);margin:0 0 .9em}
.mxq .facts{display:grid;grid-template-columns:repeat(3,auto);gap:.15em 1.75em;justify-content:start}
.mxq .facts span{color:var(--muted);font-size:.78em}
.mxq .facts b{font:500 1.15em var(--mono)}
.mxq .chi2{margin-top:1.1em;padding:.8em .95em;border-radius:.7em;border:1px solid var(--border);background:var(--panel);font-size:.9em;line-height:1.55}
.mxq .chi2 .f{display:flex;flex-wrap:wrap;align-items:center;gap:.4em 1em;margin-bottom:.35em;font-size:1em}
.mxq .chi2 .pv{font:500 .85em var(--mono);padding:.12em .45em;border-radius:.35em;background:var(--panel2)}
.mxq .chi2 .pv.sig{color:var(--ok)}
.mxq .rv{border:1px solid var(--border);border-radius:.85em;padding:1em 1.1em;background:var(--panel)}
.mxq .rv + .rv{margin-top:.6em}
.mxq .rv .qtext{font-size:1em;margin:.1em 0 .75em}
.mxq .rvh{display:flex;align-items:center;gap:.5em;font-size:.8em;color:var(--muted);margin-bottom:.4em;flex-wrap:wrap}
.mxq .rvh .tag{font:500 .72em var(--mono);padding:.08em .4em;border-radius:.3em;text-transform:lowercase}
.mxq .rvh .tag.ok{color:var(--ok);background:color-mix(in srgb,var(--ok) 14%,transparent)}
.mxq .rvh .tag.ko{color:var(--ko);background:color-mix(in srgb,var(--ko) 14%,transparent)}
.mxq .dot{width:.55em;height:.55em;border-radius:50%;flex:none;background:var(--muted)}
.mxq .dot.ok{background:var(--ok)}.mxq .dot.ko{background:var(--ko)}
.mxq .ans{display:grid;grid-template-columns:auto minmax(0,1fr);gap:.45em .9em;font-size:.96em;align-items:start}
.mxq .ans em{font:normal .74em var(--mono);color:var(--muted);text-transform:lowercase;padding-top:.3em}
.mxq .ans .bad{color:var(--ko)}
.mxq .ans .good{color:var(--ok)}
.mxq .ans .plot{max-width:15em}
.mxq .why{margin-top:.8em;padding:.75em .9em;border-left:2px solid var(--accent);background:var(--panel2);border-radius:0 .55em .55em 0;font-size:.94em;line-height:1.6}
.mxq .why small{display:block;color:var(--muted);font:400 .74em var(--mono);margin-top:.45em}
.mxq .rvx{margin-left:auto;background:none;border:0;color:var(--muted);cursor:pointer;font-size:.78em;text-decoration:underline}
.mxq details.rv summary{cursor:pointer;list-style:none;display:flex;gap:.75em;align-items:center;flex-wrap:wrap}
.mxq details.rv summary::-webkit-details-marker{display:none}
.mxq details.rv[open] summary{margin-bottom:.8em}
.mxq .att b{font-weight:500}
.mxq .att .v{margin-left:auto;font:500 1.1em var(--mono)}
.mxq .chart{display:flex;align-items:flex-end;gap:4px;height:5.5em;margin:.4em 0 .5em;position:relative;border-bottom:1px solid var(--border)}
.mxq .chart .th{position:absolute;left:0;right:0;border-top:1px dashed color-mix(in srgb,var(--accent) 50%,transparent)}
.mxq .chart .th span{position:absolute;right:0;top:-1.05em;font:400 .68em var(--mono);color:var(--accent)}
.mxq .chart i{flex:1;max-width:1.5em;background:color-mix(in srgb,var(--text) 22%,transparent);border-radius:3px 3px 0 0;min-height:3px;transform-origin:bottom;animation:mxqGrow .6s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0)*30ms)}
.mxq .chart i.last{background:var(--accent)}
@keyframes mxqGrow{from{transform:scaleY(0)}to{transform:none}}
.mxq .axis{display:flex;justify-content:space-between;color:var(--muted);font:.72em var(--mono)}
.mxq .gap{display:grid;grid-template-columns:2.6em minmax(0,1fr) 8em 3em;gap:.75em;align-items:center;padding:.55em 0;border-top:1px solid var(--border)}
.mxq .gap:first-of-type{border-top:0}
.mxq .gap .no{font:400 .8em var(--mono);color:var(--muted)}
.mxq .gap .t{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mxq .gap .tr{height:6px;border-radius:3px;background:var(--panel2);overflow:hidden}
.mxq .gap .tr i{display:block;height:100%;background:color-mix(in srgb,var(--text) 35%,transparent)}
.mxq .gap .tr i.weak{background:var(--ko)}
.mxq .gap b{text-align:right;font:500 .88em var(--mono)}
.mxq .grp{margin:1.5em 0 .6em;font-size:.95em;font-weight:500;display:flex;gap:.5em;align-items:baseline}
.mxq .grp i{font:400 .76em var(--mono);font-style:normal;color:var(--muted)}
/* consigli di studio */
.mxq .adv{border-color:color-mix(in srgb,var(--accent) 40%,var(--border))}
.mxq .adv h3{display:flex;align-items:center;gap:.55em}
.mxq .adv h3 i{font:italic 1.05em var(--serif);color:var(--accent)}
.mxq .adv .note{margin:-.35em 0 .7em}
.mxq .sec{display:grid;grid-template-columns:3.2em minmax(0,1fr) auto 1.2em;gap:.8em;align-items:center;width:100%;text-align:left;padding:.7em .75em;margin:0 -.75em;border:0;border-radius:.6em;background:none;color:var(--text);font-size:.95em;cursor:default}
.mxq .sec + .sec{border-top:1px solid var(--border);border-radius:0}
.mxq button.sec.go{cursor:pointer;width:calc(100% + 1.5em)}
.mxq button.sec.go:hover{background:var(--panel2);border-radius:.6em}
.mxq button.sec.go:hover + .sec{border-top-color:transparent}
.mxq .sec .no{font:500 .85em var(--mono);color:var(--accent)}
.mxq .sec .t{min-width:0}
.mxq .sec .t small{display:block;color:var(--muted);font-size:.78em;margin-top:.12em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mxq .sec .c{font:400 .78em var(--mono);color:var(--ko);white-space:nowrap}
.mxq .sec .ar{color:var(--muted);font-size:1.1em;line-height:1;transition:transform .15s}
.mxq button.sec.go:hover .ar{transform:translateX(3px);color:var(--accent)}
/* sezione Domande */
.mxq .qtools{display:flex;gap:.6em;flex-wrap:wrap;align-items:center;margin:0 0 1em}
.mxq .qtools input,.mxq .qtools select,.mxq .qf input,.mxq .qf select,.mxq .qf textarea{font:inherit;font-size:.92em;color:var(--text);background:var(--panel);border:1px solid var(--border);border-radius:.55em;padding:.5em .7em}
.mxq .qtools input{flex:1;min-width:12em}
.mxq .qtools select{max-width:18em}
.mxq .qrow{border:1px solid var(--border);border-radius:.8em;background:var(--panel);margin-top:.5em;overflow:hidden}
.mxq .qrow>.h{display:grid;grid-template-columns:3em auto minmax(0,1fr) auto;gap:.75em;align-items:center;padding:.7em .9em;cursor:pointer}
.mxq .qrow>.h:hover{background:var(--panel2)}
.mxq .qrow .no{font:400 .8em var(--mono);color:var(--muted)}
.mxq .qrow .t{min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.45}
.mxq .qrow .ed{font-size:.8em;color:var(--muted)}
.mxq .qrow.open{border-color:var(--accent)}
.mxq .qf{padding:1em;border-top:1px solid var(--border);display:grid;gap:.8em;animation:mxqIn .3s cubic-bezier(.2,.8,.2,1) both}
.mxq .qf label{display:grid;gap:.3em;font-size:.82em;color:var(--muted)}
.mxq .qf textarea{min-height:4.5em;resize:vertical;line-height:1.45;font-family:var(--mono);font-size:.86em}
.mxq .qf .two{display:grid;grid-template-columns:1fr 1fr;gap:.8em}
.mxq .qf .oo{display:grid;grid-template-columns:auto minmax(0,1fr);gap:.45em .6em;align-items:center}
.mxq .qf .oo input[type=radio]{accent-color:var(--accent);width:1.1em;height:1.1em}
.mxq .qf .oo input[type=text]{font-family:var(--mono);font-size:.86em}
.mxq .qf .pv{border:1px dashed var(--border);border-radius:.7em;padding:.9em}
.mxq .qf .pv .qtext{margin-bottom:.6em}
.mxq .qf .pv .opts{pointer-events:none}
@media (max-width:640px){
  .mxq .qf .two{grid-template-columns:1fr}.mxq .qrow>.h{grid-template-columns:2.4em minmax(0,1fr) auto}.mxq .qrow>.h .qtype{display:none}
  .mxq .stats{gap:.5em}.mxq .stat{padding:.65em .7em}.mxq .stat b{font-size:1.25em}
  .mxq .box{padding:1em}.mxq .qcard{padding:1.1em 1.05em 1.15em}.mxq .qtext{font-size:1.04em}
  .mxq .score{grid-template-columns:1fr;justify-items:center;text-align:center}.mxq .facts{justify-content:center}
  .mxq .gap{grid-template-columns:2.2em minmax(0,1fr) 4em 2.6em;gap:.5em}
  .mxq .opts.plots{gap:.45em}.mxq .opts.plots .opt{padding:.45em}
  .mxq .sec{grid-template-columns:2.7em minmax(0,1fr) auto 1em;gap:.55em}
  .mxq .hidem{display:none}
}`;

  const css = () => { if (!document.getElementById("mxq-css")) document.head.append(el("style", { id: "mxq-css" }, CSS)); };
  // per l'anteprima delle domande generate (ai.html): un'opzione-grafico già disegnata, o null se è testo
  window.MX_QUIZ_PLOT = o => { if (!isPlot(o)) return null; css(); return el("span", { class: "mxq", style: "display:block;max-width:15em;margin:0;padding:0" }, el("span", { class: "plot", html: plotSvg(o) })); };
  window.MX_CHI = function (root, src) {
    css();
    let Q = [], R = [], tab = "new", timer = 0, view = { tab: "new" };
    const TABS = ["new", "res", "err", "edit"];
    const pref = (() => { try { return JSON.parse(localStorage.getItem("mxq.pref") || "{}"); } catch { return {}; } })();
    const savePref = () => { try { localStorage.setItem("mxq.pref", JSON.stringify(pref)); } catch { } };
    pref.count = pref.count || 10; pref.secs = pref.secs || 45; pref.types = pref.types || "all";
    let picked = new Set();   // argomenti scelti (vuoto = tutto il programma)
    const box = el("div", { class: "mxq" });
    root.replaceChildren(box);
    const chiBadge = () => el("div", { class: "chi paper", html: CHI });

    // stato della schermata, per tornarci dopo aver aperto gli appunti
    const SK = "mxq.state." + (src.key || location.pathname);
    function scroller() {
      for (let e = box.parentElement; e && e !== document.body; e = e.parentElement) {
        const o = getComputedStyle(e).overflowY;
        if ((o === "auto" || o === "scroll") && e.scrollHeight > e.clientHeight) return e;
      }
      return document.scrollingElement || document.documentElement;
    }
    const toTop = () => { const s = scroller(); s && s.scrollTo && s.scrollTo({ top: 0 }); };
    // mette le schermate nel riquadro con l'animazione di MILKeX (dir < 0: torna indietro)
    function paint(nodes) {
      shell = null; box.classList.remove("running");
      box.replaceChildren(...nodes.filter(Boolean));
      [...box.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 8)));
      box.classList.remove("in"); void box.offsetWidth; box.classList.add("in");
    }
    let shell = null;   // intestazione, numeri e schede restano fermi: cambiando scheda si sostituisce solo il contenuto
    const stagger = (cls, kids) => { const d = el("div", { class: cls ? cls + " st" : "st" }, ...kids); [...d.children].forEach((c, i) => c.style.setProperty("--i", Math.min(i, 12))); return d; };

    function topics() {
      const m = new Map();
      for (const q of Q) {
        const k = q.topic || "Altro";
        if (!m.has(k)) m.set(k, { name: k, n: 0, pos: q.pos ?? 1e9, file: q.file || "", num: String(q.num || "").split(".")[0] });
        const t = m.get(k); t.n++; t.pos = Math.min(t.pos, q.pos ?? 1e9);
      }
      return [...m.values()].sort((a, b) => a.file.localeCompare(b.file) || a.pos - b.pos);
    }
    // storia di ogni domanda: quante volte giusta/sbagliata e l'ultima risposta
    function history() {
      const hst = new Map();
      for (const r of R) for (const a of r.answers || []) {
        const x = hst.get(a.id) || { ok: 0, ko: 0, last: null, lastA: null, t: 0 };
        a.ok ? x.ok++ : x.ko++; x.last = a.ok; x.lastA = a.a; x.t = r.time; hst.set(a.id, x);
      }
      return hst;
    }
    const toReview = () => { const hs = history(); return Q.filter(q => { const x = hs.get(q.id); return x && x.last === false; }); };

    const tabList = () => [["new", "Nuovo quiz"], ["res", "Risultati", R.length], ["err", "Errori", toReview().length], src.saveQuestions ? ["edit", "Domande", Q.length] : null].filter(Boolean);
    function statsEl() {
      const avg = R.length ? R.reduce((s, r) => s + vote(r.correct, r.n), 0) / R.length : null;
      const stat = (label, sym, val, unit) => el("div", { class: "stat" }, el("span", {}, label, el("i", {}, sym)), el("b", {}, val, unit ? el("small", {}, unit) : null));
      return el("div", { class: "stats" },
        stat("Domande", "N", String(Q.length)),
        stat("Quiz svolti", "n", String(R.length)),
        stat("Voto medio", [el("em", {}, "⟨"), "v", el("em", {}, "⟩")], avg == null ? "—" : num(avg), avg == null ? null : "/30"));
    }
    function tabsEl() {
      const ind = el("span", { class: "ind" });
      const t = el("div", { class: "tabs", role: "tablist" }, ind, ...tabList().map(([k, l, n]) =>
        el("button", { class: tab === k ? "on" : null, role: "tab", "data-k": k, onclick: () => { if (tab === k) return; const d = TABS.indexOf(k) - TABS.indexOf(tab); tab = k; render(d); } }, l, n ? el("b", {}, String(n)) : null)));
      return t;
    }
    function moveInd(anim) {
      if (!shell) return;
      const b = shell.tabs.querySelector(`button[data-k="${tab}"]`), ind = shell.tabs.querySelector(".ind"); if (!b || !ind) return;
      shell.tabs.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
      if (!anim) ind.style.transition = "none";
      ind.style.width = b.offsetWidth + "px"; ind.style.transform = `translateX(${b.offsetLeft}px)`;
      if (!anim) { void ind.offsetWidth; ind.style.transition = ""; }
    }
    function render(dir = 0) {
      clearInterval(timer);
      view = { tab };
      if (!Q.length && tab !== "edit") { shell = null; return paint([src.compact ? null : headEl(), emptyState()]); }
      const v = tab === "res" ? resultsView() : tab === "err" ? errorsView() : tab === "edit" ? editView() : newView();
      if (!shell || !shell.tabs.isConnected || !dir) {
        const pane = el("div", { class: "pane" }, v), holder = el("div", { class: "panes" }, pane);
        const h = src.compact ? null : headEl(), st = statsEl(), tb = tabsEl();
        paint([h, st, tb, holder]);
        shell = { stats: st, tabs: tb, pane, holder };
        requestAnimationFrame(() => moveInd(false));
        return;
      }
      // stessa schermata: si aggiornano i numeri, l'indicatore scivola sulla scheda e il contenuto si dissolve nel nuovo
      // i numeri si toccano solo se sono cambiati (niente sobbalzi)
      const st = statsEl(); if (st.textContent !== shell.stats.textContent) { shell.stats.replaceWith(st); shell.stats = st; }
      shell.tabs.querySelectorAll("button").forEach(b => { const x = tabList().find(t => t[0] === b.dataset.k); const n = x && x[2]; let c = b.querySelector("b"); if (n) { if (!c) b.append(c = el("b")); if (c.textContent !== String(n)) c.textContent = String(n); } else if (c) c.remove(); });
      moveInd(true);
      // dissolvenza incrociata: il nuovo contenuto compare sopra al vecchio mentre l'altezza scivola alla nuova
      const H = shell.holder, old = shell.pane, pane = el("div", { class: "pane over" }, v);
      H.querySelectorAll(".pane.leaving").forEach(x => x.remove());
      H.style.height = H.offsetHeight + "px";
      old.classList.add("leaving");
      H.append(pane); shell.pane = pane;
      requestAnimationFrame(() => {
        H.style.height = pane.offsetHeight + "px";
        pane.classList.add("show");
      });
      clearTimeout(H._t);
      H._t = setTimeout(() => { old.remove(); pane.classList.remove("over", "show"); H.style.height = ""; }, 380);
    }
    const headEl = (title2, sub) => el("div", { class: "qhead" }, chiBadge(), el("div", {}, el("h2", {}, title2 || "Test del χ²"), el("small", {}, sub || "Quiz a tempo sugli argomenti del progetto")));
    addEventListener("resize", () => moveInd(false));
    function emptyState() {
      return el("div", { class: "box empty" }, chiBadge(), el("h3", {}, "Ancora nessuna domanda"),
        el("p", {}, src.genUrl
          ? "Le domande le scrive Claude a partire dai tuoi appunti e dalla biblioteca di MILKeX: scegli un capitolo e quante domande vuoi."
          : "Le domande si creano con MILKeX sul computer, dal Test del χ² negli strumenti AI. Appena le aggiungi compaiono anche qui."),
        el("div", { class: "row", style: "justify-content:center" },
          src.genUrl ? el("a", { class: "btn pri big", href: src.genUrl }, "Genera le domande") : null,
          src.saveQuestions ? el("button", { class: "btn big", onclick: () => { tab = "edit"; edOpen = "new"; render(); } }, "Scrivine una a mano") : null));
    }

    // ---------------------------------------------------------------- consigli di studio
    // dagli errori ai paragrafi degli appunti da rileggere: [{ q, w }] → righe cliccabili
    function advice(list, intro) {
      const m = new Map();
      for (const { q, w } of list) {
        const line = q.secPos ?? q.pos, k = (q.file || "") + ":" + line;
        if (!m.has(k)) m.set(k, { file: q.file || "", line, sec: q.sec || q.topic || "Altro", chapter: q.topic || "", num: q.num || "", hasSec: q.sec != null, w: 0, n: 0 });
        const x = m.get(k); x.w += w; x.n++;
      }
      const L = [...m.values()].sort((a, b) => b.w - a.w || a.line - b.line).slice(0, 6);
      if (!L.length) return null;
      const can = !!src.openSection;
      return el("div", { class: "box adv" },
        el("h3", {}, el("i", {}, "§"), "Cosa ripassare"),
        el("div", { class: "note" }, intro + (can ? " Tocca un paragrafo per aprirlo negli appunti." : "")),
        ...L.map(x => {
          const go = () => { saveNav(); src.openSection({ file: x.file, line: x.line, title: title(x.sec), chapter: title(x.chapter), num: x.num, isChapter: !x.hasSec }); };
          return el(can ? "button" : "div", { class: "sec" + (can ? " go" : ""), onclick: can ? go : null },
            el("span", { class: "no" }, x.num ? "§" + x.num : "§"),
            el("span", { class: "t" }, rich(title(x.sec)), x.hasSec ? el("small", {}, title(x.chapter)) : null),
            el("span", { class: "c" }, `${x.w} error${x.w === 1 ? "e" : "i"}`),
            el("span", { class: "ar" }, can ? "→" : ""));
        }));
    }
    function saveNav() {
      try { sessionStorage.setItem(SK, JSON.stringify({ ...view, y: scroller().scrollTop, t: Date.now() })); } catch { }
    }

    // ---------------------------------------------------------------- nuovo quiz
    function newView() {
      const T = topics();
      const pool = () => Q.filter(q => (!picked.size || picked.has(q.topic || "Altro")) && (pref.types === "all" || (pref.types === "plot" ? q.options.some(isPlot) : q.type === pref.types)));
      const wrap = el("div");
      const draw = () => {
        const P = pool(), cnt = pref.count !== "all" && pref.count > P.length && pref.count !== COUNTS[0] ? "all" : pref.count;
        const n = Math.min(cnt === "all" ? P.length : cnt, P.length);
        const avg = P.length ? P.reduce((s, q) => s + (q.type === "vf" ? pref.secs / 2 : pref.secs), 0) / P.length : 0;
        const secs = Math.round(avg * n);
        const chip = (no, label, on, fn, count) => el("button", { class: "chip" + (on ? " on" : ""), onclick: fn }, no ? el("u", {}, no) : null, label, count != null ? el("i", {}, String(count)) : null);
        const seg = (items, cur, fn) => el("div", { class: "seg" }, ...items.map(([v, l, dis]) => el("button", { class: cur === v ? "on" : null, disabled: dis || null, onclick: () => fn(v) }, l)));
        const plots = Q.some(q => q.options.some(isPlot));
        wrap.replaceChildren(el("div", { class: "box" },
          el("div", { class: "lbl" }, el("i", {}, "Ω"), "Argomenti"),
          el("div", { class: "chips" },
            chip("", "Tutto il programma", !picked.size, () => { picked.clear(); draw(); }, Q.length),
            ...T.map(t => chip(t.num, rich(title(t.name)), picked.has(t.name), () => { picked.has(t.name) ? picked.delete(t.name) : picked.add(t.name); draw(); }, t.n))),
          el("div", { class: "lbl" }, el("i", {}, "τ"), "Tipo di domande"),
          seg([["all", "tutte"], ["vf", "vero/falso"], ["mc", "multiple"], plots ? ["plot", "grafici"] : null].filter(Boolean), pref.types, v => { pref.types = v; savePref(); draw(); }),
          el("div", { class: "lbl" }, el("i", {}, "n"), "Quante domande"),
          seg([...COUNTS.map(c => [c, String(c), c > P.length && c !== COUNTS[0]]), ["all", `tutte (${P.length})`]], cnt, v => { pref.count = v; savePref(); draw(); }),
          el("div", { class: "lbl" }, el("i", {}, "Δt"), "Tempo per domanda"),
          seg(TIMES.map(t => [t, t + " s"]), pref.secs, v => { pref.secs = v; savePref(); draw(); }),
          el("div", { class: "note", style: "margin-top:.5em" }, "Le vero o falso valgono metà tempo. Il tempo è unico per tutto il quiz: puoi tornare indietro e cambiare risposta finché non consegni."),
          el("div", { class: "sum" },
            el("span", { class: "eq" }, n ? el("span", {}, "n = ", el("b", {}, String(n)), " · T = ", el("b", {}, fmtT(secs)), " min") : "Nessuna domanda con questi filtri"),
            el("span", { style: "flex:1" }),
            el("button", { class: "btn pri big", disabled: !n || null, onclick: () => start(shuffle(P).slice(0, n), "normal") }, "Inizia il test"))));
      };
      draw();
      return wrap;
    }

    // ---------------------------------------------------------------- svolgimento
    function start(qs, mode) {
      clearInterval(timer);
      // le opzioni delle multiple si mescolano a ogni quiz (le vero/falso restano Vero, Falso)
      const items = qs.map(q => ({ q, order: q.type === "vf" ? q.options.map((_, i) => i) : shuffle(q.options.map((_, i) => i)), a: null }));
      const limit = Math.round(qs.reduce((s, q) => s + (q.type === "vf" ? pref.secs / 2 : pref.secs), 0));
      const t0 = Date.now(), C = 2 * Math.PI * 8;
      let cur = 0, over = false, last = 0;
      const arc = el("span", { html: `<svg viewBox="0 0 20 20"><circle class="tr" cx="10" cy="10" r="8"/><circle class="fl" cx="10" cy="10" r="8" stroke-dasharray="${C} ${C}"/></svg>` });
      const ctext = el("span"), clock = el("div", { class: "clock", role: "timer" }, arc, ctext), fill = el("i"), card = el("div"), nav = el("div", { class: "nav" });
      const left = () => limit - (Date.now() - t0) / 1000;
      const tick = () => {
        const l = left(); ctext.textContent = fmtT(l); clock.classList.toggle("low", l < 30);
        const fl = arc.querySelector(".fl"); fl && fl.setAttribute("stroke-dasharray", `${Math.max(0, l / limit) * C} ${C}`);
        if (l <= 0) finish(true);
      };
      const show = () => {
        const it = items[cur], q = it.q, vf = q.type === "vf", pl = q.options.some(isPlot);
        fill.style.width = (items.filter(x => x.a != null).length / items.length * 100) + "%";
        const c = el("div", { class: "qcard paper" + (cur > last ? " fwd" : cur < last ? " bwd" : "") },
          el("span", { class: "qno" }, `Q${String(cur + 1).padStart(2, "0")}`),
          el("div", { class: "qtopic" }, el("span", { class: "qtype" }, vf ? "vero/falso" : pl ? "grafico" : "multipla"), rich(title(q.topic))),
          rich(q.text, "div", "qtext"),
          el("div", { class: "opts" + (vf ? " vf" : pl ? " plots" : "") }, ...it.order.map((oi, k) => el("button", { class: "opt" + (it.a === oi ? " on" : ""), onclick: () => pick(it, oi) },
            vf ? null : el("span", { class: "k" }, "ABCD"[k] || k + 1), opt(q.options[oi])))));
        last = cur;
        card.replaceChildren(c);
        nav.replaceChildren(...items.map((x, k) => el("button", { class: (x.a != null ? "done" : "") + (k === cur ? " cur" : ""), "aria-label": "Domanda " + (k + 1), onclick: () => { cur = k; show(); } }, String(k + 1))));
        prev.disabled = cur === 0; next.disabled = cur === items.length - 1;
        numEl.replaceChildren("domanda ", el("b", {}, String(cur + 1)), ` / ${items.length}`);
      };
      // scelta: si segna e, dopo un attimo, passa alla domanda dopo
      const pick = (it, oi) => {
        it.a = oi;
        card.querySelectorAll(".opt").forEach((b, k) => b.classList.toggle("on", it.order[k] === oi));
        fill.style.width = (items.filter(x => x.a != null).length / items.length * 100) + "%";
        nav.children[cur] && nav.children[cur].classList.add("done");
        if (cur < items.length - 1) setTimeout(() => { if (!over && items[cur] === it) { cur++; show(); } }, 280);
      };
      const prev = el("button", { class: "btn", onclick: () => { cur--; show(); } }, "← Indietro");
      const next = el("button", { class: "btn", onclick: () => { cur++; show(); } }, "Avanti →");
      const numEl = el("span", { class: "n" });
      const finish = async (auto) => {
        if (over) return;
        const blank = items.filter(x => x.a == null).length;
        if (!auto && blank && !(await ask(`Ci sono ${blank} domand${blank === 1 ? "a" : "e"} senza risposta, che conteranno come sbagliate. Consegni lo stesso?`))) return;
        over = true; clearInterval(timer); document.removeEventListener("keydown", keys);
        const ok = items.filter(x => x.a === x.q.answer).length;
        const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), time: Date.now() / 1000, mode, n: items.length, correct: ok,
          secs: Math.min(limit, Math.round((Date.now() - t0) / 1000)), limit, timeout: !!auto,
          topics: picked.size && mode === "normal" ? [...picked] : [], answers: items.map(x => ({ id: x.q.id, topic: x.q.topic, a: x.a, ok: x.a === x.q.answer })) };
        R.push(r);
        let saved = true;
        try { await src.saveResult(r); } catch (e) { saved = false; }
        outcome(r, items, saved, auto);
      };
      const keys = e => {
        if (over || /input|textarea|select/i.test((e.target || {}).tagName)) return;
        const it = items[cur];
        if (e.key === "ArrowRight" && cur < items.length - 1) { cur++; show(); }
        else if (e.key === "ArrowLeft" && cur > 0) { cur--; show(); }
        else if (/^[1-4a-dA-D]$/.test(e.key) && it.q.type !== "vf") {
          const k = /\d/.test(e.key) ? +e.key - 1 : "abcd".indexOf(e.key.toLowerCase());
          if (k < it.order.length) pick(it, it.order[k]);
        } else if (it.q.type === "vf" && /^[vVfF12]$/.test(e.key)) pick(it, /[v1]/i.test(e.key) ? 0 : 1);
      };
      document.addEventListener("keydown", keys);
      view = { tab, running: true };
      paint([el("div", { class: "run" },
        el("div", { class: "runtop" }, el("button", { class: "btn", onclick: async () => { if (await ask("Abbandoni il quiz? Le risposte date finora non verranno salvate.")) { over = true; document.removeEventListener("keydown", keys); render(-1); } } }, "Esci"),
          numEl, clock),
        el("div", { class: "bar" }, fill), card, nav,
        el("div", { class: "row" }, prev, next, el("span", { class: "note hidem", style: "flex:1;text-align:center" }, el("kbd", {}, "A–D"), " sceglie · ", el("kbd", {}, "← →"), " sposta"),
          el("button", { class: "btn pri", onclick: () => finish(false) }, "Consegna")))]);
      box.classList.add("running");
      toTop();
      show(); tick(); timer = setInterval(tick, 250);
    }
    function ask(msg) {
      return new Promise(res => {
        const bg = el("div", { style: "position:fixed;inset:0;z-index:9999;background:rgba(10,6,18,.55);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:grid;place-items:center;padding:1em" });
        const done = v => { bg.remove(); res(v); };
        bg.append(el("div", { class: "mxq", style: "max-width:26em;padding:0;margin:0;animation:mxqPop .25s cubic-bezier(.2,.8,.2,1) both" }, el("div", { class: "box" }, el("p", { style: "margin:0 0 1em;line-height:1.5" }, msg),
          el("div", { class: "row end" }, el("button", { class: "btn", onclick: () => done(false) }, "Annulla"), el("button", { class: "btn pri", onclick: () => done(true) }, "Sì")))));
        bg.addEventListener("click", e => { if (e.target === bg) done(false); });
        document.body.append(bg);
      });
    }

    // ---------------------------------------------------------------- esito e revisione
    function reviewCard(q, a, open) {
      const ok = a === q.answer, blank = a == null;
      return el("div", { class: "rv" },
        el("div", { class: "rvh" }, el("span", { class: "tag " + (ok ? "ok" : "ko") }, ok ? "giusta" : blank ? "senza risposta" : "sbagliata"),
          q.num ? el("span", { class: "mono" }, "§" + q.num) : null, rich(title(q.sec || q.topic))),
        rich(q.text, "div", "qtext"),
        el("div", { class: "ans" },
          !ok && !blank ? [el("em", {}, "la tua"), opt(q.options[a], "bad")] : null,
          el("em", {}, ok ? "risposta" : "giusta"), opt(q.options[q.answer], "good")),
        q.explain && (!ok || open) ? el("div", { class: "why" }, rich(q.explain), q.source ? el("small", {}, "fonte: " + q.source) : null) : null);
    }
    function scoreBox(r) {
      const pct = r.n ? r.correct / r.n : 0, v = vote(r.correct, r.n), Rr = 50, C = 2 * Math.PI * Rr;
      // quadrante: arco del voto e tacca della sufficienza (18/30)
      const ticks = Array.from({ length: 31 }, (_, i) => { if (i === 18) return ""; const a = (i / 30) * 2 * Math.PI - Math.PI / 2, r1 = i % 6 ? 57 : 55;
        return `<line x1="${60 + r1 * Math.cos(a)}" y1="${60 + r1 * Math.sin(a)}" x2="${60 + 59 * Math.cos(a)}" y2="${60 + 59 * Math.sin(a)}" stroke="var(--muted)" stroke-opacity=".4" stroke-width=".8"/>`; }).join("");
      // la sufficienza: una tacca piena che attraversa l'anello, con il suo numero
      const a18 = 18 / 30 * 2 * Math.PI - Math.PI / 2, P = r => `${60 + r * Math.cos(a18)} ${60 + r * Math.sin(a18)}`;
      const t18 = `<path d="M${P(44)}L${P(58)}" stroke="var(--panel)" stroke-width="4" stroke-linecap="round"/><path d="M${P(44)}L${P(58)}" stroke="var(--text)" stroke-width="1.8" stroke-linecap="round"/>` +
        `<text x="${60 + 67 * Math.cos(a18)}" y="${60 + 67 * Math.sin(a18) + 3}" text-anchor="middle" style="font:600 9px var(--mono);fill:var(--text)">18</text>`;
      const ring = el("div", { class: "ring", html: `<svg viewBox="-14 -14 148 148">${ticks}<circle cx="60" cy="60" r="${Rr}" fill="none" stroke="var(--panel2)" stroke-width="8"/><circle class="arc" cx="60" cy="60" r="${Rr}" fill="none" stroke="${v >= 18 ? "var(--accent)" : "var(--ko)"}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 60 60)"/>${t18}</svg><div><span><b>${v}</b><small>/30</small></span></div>` });
      requestAnimationFrame(() => requestAnimationFrame(() => { const c = ring.querySelector(".arc"); c && c.setAttribute("stroke-dashoffset", String(C * (1 - pct))); }));
      return el("div", { class: "score" }, ring,
        el("div", {},
          el("div", { class: "verdict" }, v >= 28 ? "Ottimo lavoro" : v >= 24 ? "Bene" : v >= 18 ? "Sufficiente" : "Da ripassare"),
          el("div", { class: "facts" },
            el("span", {}, "giuste"), el("span", {}, "percentuale"), el("span", {}, "tempo"),
            el("b", {}, `${r.correct}/${r.n}`), el("b", {}, Math.round(pct * 100) + "%"), el("b", {}, fmtT(r.secs) + (r.timeout ? " ⏱" : "")))));
    }
    function chiLine(qs, ok) {
      const c = chi2(qs, ok);
      if (!c) return null;
      const p = c.p < 0.001 ? "p < 0,001" : "p = " + num(c.p, 3);
      const msg = !c.better ? "Hai fatto meno di quanto ci si aspetterebbe rispondendo a caso: ripassa questi argomenti con calma."
        : c.p < 0.05 ? "Il risultato non si spiega col caso: conosci davvero questi argomenti." : "Non abbastanza da escludere che tu abbia tirato a indovinare: c'è margine per migliorare.";
      return el("div", { class: "chi2" },
        el("div", { class: "f" }, tex(`\\chi^2=\\sum\\frac{(O-E)^2}{E}=${num(c.x, 2).replace(",", "{,}")}`), el("span", { class: "pv" + (c.better && c.p < 0.05 ? " sig" : "") }, p),
          el("span", { class: "note" }, `attese a caso: ${num(c.E)} giuste`)),
        el("span", { class: "note" }, msg));
    }
    function outcome(r, items, saved, auto, back) {
      view = { rid: r.id };
      const wrong = items.filter(x => x.a !== x.q.answer), right = items.filter(x => x.a === x.q.answer);
      paint([
        el("div", { class: "qhead" }, chiBadge(), el("div", {}, el("h2", {}, back ? "Esito del quiz" : auto ? "Tempo scaduto" : "Quiz consegnato"),
          el("small", {}, back ? fmtD(r.time) : saved ? "Risultato salvato" : "Risultato non salvato: controlla la connessione"))),
        el("div", { class: "box paper" }, scoreBox(r), chiLine(items.map(x => x.q), r.correct)),
        wrong.length ? el("div", { style: "margin-top:1em" }, advice(wrong.map(x => ({ q: x.q, w: 1 })), "In base agli errori di questo quiz, MILKeX ti consiglia di rileggere questi paragrafi.")) : null,
        wrong.length ? el("div", { class: "grp" }, "Da rivedere", el("i", {}, `${wrong.length} domand${wrong.length === 1 ? "a" : "e"}`)) : null,
        wrong.length ? stagger("", wrong.map(x => reviewCard(x.q, x.a))) : null,
        right.length ? el("details", { class: "rv", style: "margin-top:1em" }, el("summary", {}, el("span", { class: "dot ok" }), `Risposte giuste (${right.length})`),
          ...right.map(x => reviewCard(x.q, x.a, true))) : null,
        el("div", { class: "row end", style: "margin-top:1.25em" },
          el("button", { class: "btn", onclick: () => { tab = "res"; render(-1); toTop(); } }, "Tutti i risultati"),
          wrong.length ? el("button", { class: "btn", onclick: () => start(wrong.map(x => x.q), "errors") }, "Rifai solo le sbagliate") : null,
          el("button", { class: "btn pri", onclick: () => { tab = "new"; render(-1); toTop(); } }, "Nuovo quiz"))], back ? -1 : 1);
      if (!back) toTop();
    }
    // riapre l'esito di un quiz salvato (tornando dagli appunti)
    function outcomeOf(r) {
      const byId = new Map(Q.map(q => [q.id, q]));
      const items = (r.answers || []).filter(a => byId.has(a.id)).map(a => ({ q: byId.get(a.id), a: a.a }));
      outcome(r, items, true, r.timeout, true);
    }

    // ---------------------------------------------------------------- risultati precedenti
    function resultsView() {
      if (!R.length) return el("div", { class: "box empty" }, el("h3", {}, "Nessun quiz svolto"), el("p", {}, "Qui troverai il voto e la revisione di ogni quiz, dal computer e dal telefono."));
      const byId = new Map(Q.map(q => [q.id, q]));
      const last = R.slice(-24);
      const chart = el("div", { class: "box" }, el("h3", {}, "Andamento del voto"),
        el("div", { class: "chart" }, el("div", { class: "th", style: "bottom:60%" }, el("span", {}, "18")),
          ...last.map((r, i) => el("i", { class: i === last.length - 1 ? "last" : null, title: `${vote(r.correct, r.n)}/30 · ${fmtD(r.time)}`, style: `height:${Math.max(4, vote(r.correct, r.n) / 30 * 100)}%;--i:${i}` }))),
        el("div", { class: "axis" }, el("span", {}, fmtD(last[0].time).split(" · ")[0]), el("span", {}, `ultimi ${last.length} quiz`)));
      const list = R.slice().reverse().map(r => {
        const tps = r.mode === "errors" ? "Ripasso degli errori" : r.topics && r.topics.length ? r.topics.map(t => title(t)).join(", ") : "Tutto il programma";
        const v = vote(r.correct, r.n);
        const d = el("details", { class: "rv att" },
          el("summary", {}, el("span", { class: "dot " + (v >= 18 ? "ok" : "ko") }),
            el("div", { style: "min-width:0;flex:1" }, el("b", {}, fmtD(r.time)), el("div", { class: "note" }, `${tps} · ${r.correct}/${r.n} giuste · ${fmtT(r.secs)}` + (r.device === "telefono" ? " · telefono" : ""))),
            el("span", { class: "v" }, v + "/30")));
        let filled = false;
        d.addEventListener("toggle", () => {
          if (!d.open || filled) return; filled = true;
          const known = (r.answers || []).filter(a => byId.has(a.id));
          d.append(el("div", { class: "row", style: "margin-bottom:.7em" }, el("button", { class: "btn", onclick: () => outcomeOf(r) }, "Apri l'esito e i consigli →")));
          d.append(...known.filter(a => !a.ok).map(a => reviewCard(byId.get(a.id), a.a)));
          const good = known.filter(a => a.ok);
          if (good.length) d.append(el("div", { class: "note", style: "margin-top:.6em" }, `Più ${good.length} rispost${good.length === 1 ? "a giusta" : "e giuste"}.`));
          if (known.length < (r.answers || []).length) d.append(el("div", { class: "note", style: "margin-top:.3em" }, "Alcune domande di questo quiz sono state tolte dal Test."));
        });
        return d;
      });
      return el("div", {}, chart, el("div", { class: "grp" }, "Tutti i quiz", el("i", {}, String(R.length))), stagger("", list));
    }

    // ---------------------------------------------------------------- errori e lacune
    function errorsView() {
      const hs = history(), T = topics();
      const stat = T.map(t => {
        let ok = 0, ko = 0;
        Q.filter(q => (q.topic || "Altro") === t.name).forEach(q => { const x = hs.get(q.id); if (x) { ok += x.ok; ko += x.ko; } });
        return { ...t, ok, ko, tot: ok + ko, acc: ok + ko ? ok / (ok + ko) : null };
      }).filter(s => s.tot);
      if (!stat.length) return el("div", { class: "box empty" }, el("h3", {}, "Ancora nessun dato"), el("p", {}, "Dopo il primo quiz qui vedrai gli argomenti dove sbagli di più, i paragrafi da ripassare e le domande da rifare."));
      stat.sort((a, b) => a.acc - b.acc);
      const rev = toReview(), fixed = Q.filter(q => { const x = hs.get(q.id); return x && x.ko && x.last === true; }).length;
      const gaps = el("div", { class: "box" }, el("h3", {}, "Dove sbagli di più"),
        el("div", { class: "note", style: "margin:-.4em 0 .6em" }, "Percentuale di risposte giuste per capitolo, su tutti i quiz svolti."),
        ...stat.map(s => el("div", { class: "gap" }, el("span", { class: "no" }, s.num ? "§" + s.num : ""), el("div", { class: "t" }, rich(title(s.name))),
          el("div", { class: "tr", title: `${s.ok} giuste su ${s.tot}` }, el("i", { class: s.acc < 0.6 ? "weak" : null, style: `width:${Math.round(s.acc * 100)}%` })),
          el("b", {}, Math.round(s.acc * 100) + "%"))));
      const adv = rev.length ? advice(rev.map(q => ({ q, w: hs.get(q.id).ko })), "Dai tuoi errori in tutti i quiz, i paragrafi degli appunti che conviene rileggere.") : null;
      const head = el("div", { class: "row", style: "margin:1.5em 0 .4em" },
        el("div", { style: "flex:1" }, el("div", { class: "grp", style: "margin:0" }, "Domande da ripassare", el("i", {}, String(rev.length))),
          el("div", { class: "note" }, fixed ? `Hai già recuperato ${fixed} domand${fixed === 1 ? "a sbagliata" : "e sbagliate"} in passato.` : "Le domande che hai sbagliato l'ultima volta che le hai viste.")),
        rev.length ? el("button", { class: "btn pri", onclick: () => start(shuffle(rev).slice(0, 30), "errors") }, "Quiz sugli errori") : null);
      const byT = new Map();
      rev.forEach(q => { const k = q.topic || "Altro"; byT.has(k) || byT.set(k, []); byT.get(k).push(q); });
      const groups = T.filter(t => byT.has(t.name)).flatMap(t => [
        el("div", { class: "grp" }, t.num ? el("span", { class: "mono", style: "color:var(--accent)" }, "§" + t.num) : null, rich(title(t.name)), el("i", {}, String(byT.get(t.name).length))),
        ...byT.get(t.name).map(q => { const x = hs.get(q.id); const c = reviewCard(q, x.lastA), hd = c.querySelector(".rvh"); hd.insertBefore(el("span", { class: "mono" }, `×${x.ko}`), hd.querySelector(".rvx")); return c; })]);
      return el("div", {}, gaps, adv ? el("div", { style: "margin-top:1em" }, adv) : null, head, ...(rev.length ? groups : [el("div", { class: "box note" }, "Nessuna domanda in sospeso: l'ultima volta le hai fatte tutte giuste.")]));
    }

    // ---------------------------------------------------------------- sezione Domande: vedere, correggere, aggiungere, eliminare
    let edFilter = "", edTopic = "", edOpen = null;
    function editView() {
      const T = topics(), list = el("div"), files = Q.map(q => q.file).filter(Boolean);
      const mainFile = files.sort((a, b) => files.filter(f => f === b).length - files.filter(f => f === a).length)[0] || "";
      const search = el("input", { type: "search", placeholder: "Cerca nel testo delle domande", value: edFilter });
      const sel = el("select", {}, el("option", { value: "" }, "Tutti i capitoli"), ...T.map(t => el("option", { value: t.name }, (t.num ? t.num + ". " : "") + title(t.name))));
      sel.value = edTopic;
      const draw = () => {
        const f = edFilter.toLowerCase();
        const qs = Q.filter(q => (!edTopic || q.topic === edTopic) && (!f || (q.text + " " + q.options.join(" ") + " " + (q.explain || "")).toLowerCase().includes(f)));
        const order = new Map(T.map((t, i) => [t.name, i]));
        qs.sort((a, b) => (order.get(a.topic) ?? 99) - (order.get(b.topic) ?? 99) || (a.secPos ?? a.pos ?? 0) - (b.secPos ?? b.pos ?? 0));
        list.replaceChildren(
          ...(edOpen === "new" ? [row(null)] : []),
          ...qs.map(q => row(q)),
          qs.length ? null : el("div", { class: "box note", style: "margin-top:.5em" }, "Nessuna domanda con questi filtri."));
      };
      search.oninput = () => { edFilter = search.value.trim(); draw(); };
      sel.onchange = () => { edTopic = sel.value; draw(); };
      function row(q) {
        const isNew = !q, open = isNew || edOpen === q.id;
        const r = el("div", { class: "qrow" + (open ? " open" : "") });
        if (!isNew) r.append(el("div", { class: "h", onclick: () => { edOpen = edOpen === q.id ? null : q.id; draw(); } },
          el("span", { class: "no" }, q.num ? "§" + q.num : ""),
          el("span", { class: "qtype" }, q.type === "vf" ? "vero/falso" : q.options.some(isPlot) ? "grafico" : "multipla"),
          rich(q.text, "span", "t"), el("span", { class: "ed" }, open ? "chiudi" : "modifica")));
        if (open) r.append(form(q));
        return r;
      }
      function form(q0) {
        const q = q0 ? JSON.parse(JSON.stringify(q0)) : { type: "mc", topic: edTopic || (T[0] && T[0].name) || "Altro", text: "", options: ["", "", "", ""], answer: 0, explain: "", source: "" };
        const f = el("div", { class: "qf" });
        const topicSel = el("select", {}, ...T.map(t => el("option", { value: t.name }, (t.num ? t.num + ". " : "") + title(t.name))));
        if (!T.some(t => t.name === q.topic)) topicSel.append(el("option", { value: q.topic }, title(q.topic)));
        topicSel.value = q.topic;
        const typeSel = el("select", {}, el("option", { value: "mc" }, "Risposta multipla"), el("option", { value: "vf" }, "Vero o falso"));
        typeSel.value = q.type;
        const text = el("textarea", { rows: 3 }); text.value = q.text;
        const explain = el("textarea", { rows: 3 }); explain.value = q.explain || "";
        const source = el("input", { type: "text", placeholder: "es. appunti, oppure Libro — 3.2, p. 44" }); source.value = q.source || "";
        const oo = el("div", { class: "oo" }), pv = el("div", { class: "pv" });
        const name = "ans" + Math.random().toString(36).slice(2, 7);
        const drawOpts = () => {
          if (q.type === "vf") { q.options = ["Vero", "Falso"]; if (q.answer > 1) q.answer = 0; }
          else if (q.options.length !== 4) q.options = (q.options.length === 2 && q.options[0] === "Vero" ? ["", "", "", ""] : q.options.concat(["", "", "", ""]).slice(0, 4));
          oo.replaceChildren(...q.options.flatMap((o, i) => {
            const rb = el("input", { type: "radio", name, title: "Risposta giusta", onchange: () => { q.answer = i; preview(); } }); rb.checked = q.answer === i;
            if (q.type === "vf") return [rb, el("span", {}, o)];
            const inp = el("input", { type: "text", placeholder: `Risposta ${"ABCD"[i]} (anche $formule$ o plot:{…})` }); inp.value = o;
            inp.oninput = () => { q.options[i] = inp.value; preview(); };
            return [rb, inp];
          }));
          preview();
        };
        const preview = () => {
          q.text = text.value; q.explain = explain.value;
          pv.replaceChildren(el("div", { class: "lbl", style: "margin-top:0" }, "Anteprima"), rich(q.text || "…", "div", "qtext"),
            el("div", { class: "opts" + (q.type === "vf" ? " vf" : q.options.some(isPlot) ? " plots" : "") }, ...q.options.map((o, i) =>
              el("div", { class: "opt" + (i === q.answer ? " on" : "") }, q.type === "vf" ? null : el("span", { class: "k" }, "ABCD"[i]), opt(o || "…")))),
            q.explain ? el("div", { class: "why" }, rich(q.explain)) : null);
        };
        const EX = [
          ["Stato fondamentale nella buca infinita", 'plot:{"x":[-0.2,1.2],"y":[-0.3,1.3],"walls":[0,1],"f":"x>=0&&x<=1?sin(pi*x):0"}'],
          ["Gaussiana dell'oscillatore armonico", 'plot:{"x":[-3,3],"y":[-0.2,1.2],"V":"0.1*x^2","f":"exp(-x^2/2)"}'],
          ["Gradino di potenziale con tacche", 'plot:{"x":[-3,3],"y":[-1.3,1.3],"V":"x>0?0.6:0","f":"x<0?cos(3*x):0.6*exp(-x)","ticks":[0]}'],
          ["Buca a delta", 'plot:{"x":[-3,3],"y":[-0.2,1.2],"spike":0,"f":"exp(-abs(x))"}']];
        const putEx = c => {
          const i = q.options.findIndex(o => !String(o).trim());
          if (i < 0) return flash("Svuota prima una delle risposte: l'esempio va nella prima casella libera");
          q.options[i] = c; drawOpts(); flash("Esempio inserito nella risposta " + "ABCD"[i]);
        };
        const C = t => el("code", {}, t);
        const row = (want, what, ex) => el("tr", {}, el("td", {}, want), el("td", {}, C(what)), el("td", {}, C(ex)));
        const help = el("details", { class: "phelp" }, el("summary", {}, "Come mettere un grafico come risposta"),
          el("ol", { class: "steps" },
            el("li", {}, el("b", {}, "Parti da un esempio."), " Cliccane uno qui sotto: finisce nella prima risposta vuota e il grafico compare nell'anteprima in fondo."),
            el("li", {}, el("b", {}, "Cambia la formula."), " Nel testo inserito cerca ", C('"f":"…"'), " e scrivi tra le virgolette la funzione che vuoi disegnare. L'anteprima si aggiorna mentre scrivi."),
            el("li", {}, el("b", {}, "Ripeti per le altre risposte"), " (A, B, C, D): una sola è quella giusta, le altre sono grafici sbagliati ma plausibili.")),
          el("div", { class: "exs" }, ...EX.map(([t, c]) => el("button", { type: "button", class: "ex", title: "Inserisci nella prima risposta vuota", onclick: () => putEx(c) },
            el("span", { class: "plot", html: plotSvg(c) }), el("b", {}, t)))),
          el("p", { class: "lbl2" }, "Cosa puoi scrivere dentro le graffe { }, separando le voci con la virgola"),
          el("table", { class: "ptab" },
            el("tr", {}, el("th", {}, "Vuoi…"), el("th", {}, "Scrivi"), el("th", {}, "Esempio")),
            row("la curva (obbligatoria)", '"f":"formula in x"', '"f":"exp(-x^2)"'),
            row("scegliere quanto x si vede", '"x":[min,max]', '"x":[-3,3]'),
            row("scegliere quanto y si vede", '"y":[min,max]', '"y":[-1,1.5]'),
            row("un potenziale grigio sotto", '"V":"formula in x"', '"V":"x^2/4"'),
            row("pareti di una buca infinita", '"walls":[punti]', '"walls":[0,1]'),
            row("una delta in un punto", '"spike":punto', '"spike":0'),
            row("numeri sull'asse x", '"ticks":[punti]', '"ticks":[-1,1]')),
          el("p", { class: "lbl2" }, "Come scrivere le formule"),
          el("ul", {},
            el("li", {}, "Moltiplicazione sempre col ", C("*"), ": ", C("2*x"), ", non ", C("2x"), ". Potenza col ", C("^"), ": ", C("x^2"), "."),
            el("li", {}, "Funzioni: ", C("sin cos tan exp log sqrt abs"), ", e ", C("pi"), " per π."),
            el("li", {}, "Una formula diversa a seconda della zona: ", C("condizione ? se vera : se falsa"), ". Es. ", C("x>0 ? exp(-x) : 1"), " vale exp(−x) a destra di 0 e 1 a sinistra.")),
          el("p", {}, "Se il grafico non compare nell'anteprima, di solito manca una virgoletta, una virgola o un ", C("*"), "."));
        const syncHelp = () => { help.hidden = q.type === "vf"; };
        typeSel.onchange = () => { q.type = typeSel.value; drawOpts(); syncHelp(); };
        syncHelp();
        text.oninput = preview; explain.oninput = preview;
        const save = async () => {
          q.topic = topicSel.value; q.text = text.value.trim(); q.explain = explain.value.trim(); q.source = source.value.trim();
          q.options = q.options.map(o => String(o).trim());
          if (!q.text || q.options.some(o => !o)) return alert("Scrivi il testo della domanda e tutte le risposte.");
          const t = T.find(x => x.name === q.topic);
          if (!q0 || q0.topic !== q.topic || q0.text !== q.text) { delete q.sec; delete q.secPos; delete q.num; q.pos = t ? t.pos : q.pos; }
          q.file = q.file || (t && t.file) || mainFile;
          if (!q0) { q.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); q.created = Date.now() / 1000; }
          const next = q0 ? Q.map(x => x.id === q0.id ? q : x) : Q.concat([q]);
          await commit(next, q0 ? "Domanda salvata" : "Domanda aggiunta");
        };
        const del = async () => {
          if (!(await ask("Eliminare questa domanda dal Test del χ²? Non comparirà più nei quiz e non si può annullare."))) return;
          await commit(Q.filter(x => x.id !== q0.id), "Domanda eliminata");
        };
        f.append(el("div", { class: "two" }, el("label", {}, "Capitolo", topicSel), el("label", {}, "Tipo", typeSel)),
          el("label", {}, "Testo della domanda (formule tra $…$)", text),
          el("label", {}, q.type === "vf" ? "Risposta giusta" : "Risposte: il pallino segna quella giusta", oo),
          help,
          el("label", {}, "Spiegazione (si legge dopo aver sbagliato)", explain),
          el("label", {}, "Fonte", source), pv,
          el("div", { class: "row" }, q0 ? el("button", { class: "btn danger", onclick: del }, "Elimina") : null, el("span", { style: "flex:1" }),
            el("button", { class: "btn", onclick: () => { edOpen = null; draw(); } }, "Annulla"),
            el("button", { class: "btn pri", onclick: save }, q0 ? "Salva" : "Aggiungi")));
        drawOpts();
        return f;
      }
      async function commit(next, msg) {
        try {
          const r = await src.saveQuestions(next);
          Q = r && Array.isArray(r.questions) ? r.questions : next;
          edOpen = null; flash(msg);
          const st = statsEl(); if (shell) { shell.stats.replaceWith(st); shell.stats = st; const c = shell.tabs.querySelector('button[data-k="edit"] b'); if (c) c.textContent = String(Q.length); }
          draw();
        } catch (e) { alert("Non riesco a salvare: " + (e.message || e)); }
      }
      draw();
      return el("div", {},
        el("div", { class: "qtools" }, search, sel, el("button", { class: "btn pri", onclick: () => { edOpen = "new"; draw(); } }, "+ Nuova domanda")),
        el("div", { class: "note", style: "margin:-.3em 0 .4em" }, "Tocca una domanda per correggerla o eliminarla. Le modifiche valgono per i prossimi quiz, sul computer e sul telefono."),
        list);
    }
    function flash(msg) {
      const t = el("div", { class: "mxq", style: "position:fixed;left:50%;bottom:1.5em;transform:translateX(-50%);z-index:9999;margin:0;padding:0;width:auto;animation:mxqIn .3s both" },
        el("div", { class: "box", style: "padding:.6em 1em" }, msg));
      document.body.append(t); setTimeout(() => t.remove(), 1800);
    }

    box.append(el("div", { class: "note", style: "padding:2em 0;text-align:center" }, "Carico le domande…"));
    Promise.all([src.load(), loadKatex(src.katex)]).then(([d]) => {
      Q = (d.questions || []).filter(q => q && q.text && Array.isArray(q.options));
      R = (d.results || []).slice().sort((a, b) => a.time - b.time);
      // tornando dagli appunti: la stessa schermata, allo stesso punto
      let st = null;
      try { st = JSON.parse(sessionStorage.getItem(SK) || "null"); sessionStorage.removeItem(SK); } catch { }
      if (st && Date.now() - st.t < 6 * 3600e3) {
        const r = st.rid && R.find(x => x.id === st.rid);
        if (r) outcomeOf(r); else { tab = TABS.includes(st.tab) ? st.tab : "new"; render(-1); }
        requestAnimationFrame(() => { const s = scroller(); s && s.scrollTo({ top: st.y || 0 }); });
        return;
      }
      render();
    }).catch(e => box.replaceChildren(el("div", { class: "box empty" }, el("h3", {}, "Non riesco a caricare il Test"), el("p", {}, e.message || String(e)))));
    // freccia "indietro" dell'app: da un quiz in corso, da un resoconto o da un'altra scheda si torna alla pagina iniziale del Test.
    // Restituisce true se l'ha gestita (altrimenti l'app esce dal Test).
    const back = () => {
      if (view.running) { root.querySelector(".runtop .btn")?.click(); return true; }   // chiede conferma come "Esci"
      if (view.rid || tab !== "new") { tab = "new"; render(-1); const s = scroller(); s && s.scrollTo({ top: 0 }); return true; }
      return false;
    };
    return { back, reload: () => src.load().then(d => { Q = d.questions || []; R = d.results || []; render(); }) };
  };
})();
