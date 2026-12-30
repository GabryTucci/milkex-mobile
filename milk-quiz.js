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
  // quante ne indovina chi risponde a caso: P[k] = probabilità di k risposte giuste. Ogni domanda ha la sua p = 1/opzioni
  // (Poisson-binomiale), quindi si aggiunge una domanda alla volta per convoluzione: è il calcolo esatto, non una gaussiana
  const caso = qs => qs.reduce((P, q) => { const p = 1 / Math.max(1, q.options.length), N = new Array(P.length + 1).fill(0); P.forEach((x, k) => { N[k] += x * (1 - p); N[k + 1] += x * p; }); return N; }, [1]);
  // da probabilità a cento studenti interi: prima la parte intera, poi uno in più a chi ha il resto maggiore (a parità, a chi è più probabile). La somma è sempre 100
  function cento(P) {
    const C = P.map(p => Math.floor(100 * p + 1e-9)), r = P.map((p, k) => [Math.round((100 * p - C[k]) * 1e9), p, k]).sort((a, b) => b[0] - a[0] || b[1] - a[1] || a[2] - b[2]);
    for (let i = 0, m = 100 - C.reduce((a, b) => a + b, 0); i < m; i++) C[r[i][2]]++;
    return C;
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
    for (const t of s.ticks || []) g += `<line class="ax" x1="${X(t)}" x2="${X(t)}" y1="${Y(0) - 3}" y2="${Y(0) + 3}"/><text x="${X(t)}" y="${Y(0) + 5}">${+t}</text>`;
    const f = compileF(s.f);
    if (f) g += `<path class="fn" clip-path="url(#${id})" d="${path(f)}"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="grafico">${g}</svg>`;
  }
  const opt = (o, cls) => isPlot(o) ? el("span", { class: "plot" + (cls ? " " + cls : ""), html: plotSvg(o) }) : rich(o, "span", cls);
  // il simbolo χ² disegnato in SVG, così è centrato davvero in ogni riquadro
  const CHI = `<svg viewBox="0 0 40 40" aria-hidden="true"><text x="17.25" y="26.6" text-anchor="middle" class="c1">χ</text><text x="28.25" y="15.1" text-anchor="middle" class="c2">2</text></svg>`;

  const CSS = `
/* Misure: la scala di BRAND.md (milk.css). MILKeX Mobile non ha quei token: qui c'è il valore di riserva.
   --fn nota 12, --fb testo 14, --fi voce 16, --fs sezione 21; --q1…--q7 spazi; --h tasti e campi, --hs comandi piccoli (col dito 44 tutti e due) */
.mxq,.mxask{--fn:var(--t-note,calc(12px*var(--ui,1)));--fb:var(--t-body,calc(14px*var(--ui,1)));--fi:var(--t-item,calc(16px*var(--ui,1)));--fs:var(--t-section,calc(21px*var(--ui,1)));
  --q1:var(--s-1,calc(4px*var(--ui,1)));--q2:var(--s-2,calc(8px*var(--ui,1)));--q3:var(--s-3,calc(12px*var(--ui,1)));--q4:var(--s-4,calc(16px*var(--ui,1)));--q5:var(--s-5,calc(24px*var(--ui,1)));--q6:var(--s-6,calc(32px*var(--ui,1)));--q7:var(--s-7,calc(48px*var(--ui,1)));
  --h:calc(36px*var(--ui,1));--hs:calc(32px*var(--ui,1))}
/* Colori: arancione solo l'azione principale (e, nell'istogramma dell'esito, dove sei tu); viola la scelta attiva e la risposta giusta; --ko il segno − di ciò che è sbagliato */
.mxq{--ok:var(--purple);--ko:var(--danger-text,#b5302a);--soft:var(--cream-2,var(--panel2));--mono:var(--font-mono,"Geist Mono",ui-monospace,Consolas,monospace);--tick:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23000' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12.5l4.5 4.5L19 7.5'/%3E%3C/svg%3E");
  --serif:var(--font-tex,"Latin Modern Roman","lmroman10","CMU Serif",Georgia,serif);color:var(--text);max-width:calc(952px*var(--ui,1));margin:0 auto;padding:0 0 var(--q7);font-size:var(--fb);line-height:1.5}
:root[data-theme="dark"] .mxq{--ko:var(--danger-text,#f47c80)}
.mxq *{box-sizing:border-box}
.mxq :is(b,strong){font-weight:500}
.mxq :is(h2,h3,.qcard,.pane):focus{outline:none}
.mxq .mono{font-family:var(--mono);font-variant-numeric:tabular-nums}
/* distanze tra i blocchi */
.mxq .up3{margin-top:var(--q3)}.mxq .up4{margin-top:var(--q4)}.mxq .up5{margin-top:var(--q5)}
/* animazioni: un'entrata morbida della schermata; cambiando scheda si muove solo il contenuto, con dissolvenza */
@keyframes mxqIn{from{transform:translateY(10px);opacity:0}to{transform:none;opacity:1}}
@keyframes mxqSlideF{from{transform:translateX(18px);opacity:0}to{transform:none;opacity:1}}
@keyframes mxqSlideB{from{transform:translateX(-18px);opacity:0}to{transform:none;opacity:1}}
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
.mxq .qhead{display:flex;align-items:center;gap:var(--q4);margin:0 0 var(--q5)}
.mxq .chi{flex:none;width:calc(48px*var(--ui,1));height:calc(48px*var(--ui,1));border-radius:8px;display:grid;place-items:center;border:1px solid var(--border);background:var(--panel);overflow:hidden}
.mxq .chi svg{width:100%;height:100%;display:block}
.mxq .chi .c1{font:italic 25px var(--serif);fill:var(--text)}.mxq .chi .c2{font:13px var(--serif);fill:var(--text)}
.mxq .qhead h2{margin:0;font:400 var(--fs)/1.25 var(--serif)}
.mxq .qhead small{display:block;color:var(--muted);font-size:var(--fn);line-height:1.4}
.mxq .stats{display:grid;grid-template-columns:repeat(3,1fr);margin:0 0 var(--q5)}
.mxq .stat{min-width:0;overflow-wrap:anywhere;padding:0 var(--q4)}.mxq .stat:first-child{padding-left:0}.mxq .stat + .stat{border-left:1px solid var(--border)}
.mxq .stat span{display:flex;justify-content:space-between;gap:var(--q2);color:var(--muted);font-size:var(--fn);line-height:1.4}
.mxq .stat span i{font:italic var(--fi)/1 var(--serif)}.mxq .stat span i em{font-style:normal}
.mxq .stat b{display:block;font:500 var(--fs)/1.25 var(--mono);margin-top:var(--q1);font-variant-numeric:tabular-nums}
.mxq .stat b small{font-size:var(--fn);color:var(--muted);font-weight:400}
/* schede */
.mxq .tabs{display:flex;gap:var(--q1);padding:var(--q1);border:1px solid var(--border);border-radius:8px;background:var(--panel);margin:0 0 var(--q4);position:relative}
.mxq .tabs .ind{position:absolute;top:var(--q1);bottom:var(--q1);left:0;width:0;border-radius:6px;background:var(--panel2);box-shadow:inset 0 -2px 0 var(--purple);transition:transform .35s cubic-bezier(.2,.8,.2,1),width .35s cubic-bezier(.2,.8,.2,1)}
.mxq .tabs button{flex:1 1 auto;min-width:var(--hs);min-height:var(--hs);position:relative;background:none;border:0;padding:0 var(--q2);border-radius:6px;cursor:pointer;color:var(--muted);font-size:var(--fb);line-height:1.3;transition:color .25s}
.mxq .tabs button.on{color:var(--text)}
.mxq .tabs b{font:400 var(--fn) var(--mono);color:var(--muted);margin-left:var(--q2)}
/* riquadri */
.mxq .box{border:1px solid var(--border);border-radius:12px;padding:var(--q5);background:var(--panel)}
.mxq .box + .box{margin-top:var(--q4)}
.mxq h3{margin:0 0 var(--q2);font-size:var(--fi);line-height:1.3;font-weight:500}
.mxq .note{color:var(--muted);font-size:var(--fn);line-height:1.5}
.mxq .row{display:flex;align-items:center;gap:var(--q2);flex-wrap:wrap}
.mxq .grow{flex:1;min-width:0}
.mxq .end{justify-content:flex-end}.mxq .mid{justify-content:center}
.mxq .empty{text-align:center;padding:var(--q7) var(--q4)}
.mxq .empty .chi{margin:0 auto var(--q4)}
.mxq .empty p{color:var(--muted);max-width:calc(420px*var(--ui,1));margin:var(--q2) auto var(--q5)}
.mxq .empty p:last-child{margin-bottom:0}
/* tasti: una sola altezza per riga. Col dito --h vale 44 */
.mxq .btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--q2);min-height:var(--h);max-width:100%;border:1px solid var(--border);background:var(--panel);color:var(--text);border-radius:8px;padding:var(--q1) var(--q4);cursor:pointer;font-size:var(--fb);font-weight:500;line-height:1.3;white-space:normal;text-align:center;text-decoration:none;transition:background-color .15s,transform .15s}
.mxq .btn:hover{background:var(--soft)}
.mxq .btn:active{transform:translateY(1px)}
.mxq .btn.pri{background:var(--btn,#b8511a);border-color:transparent;color:var(--btn-t,#fff)}
:root[data-theme="dark"] .mxq .btn.pri{background:var(--btn,#f2914f);color:var(--btn-t,#1f1a2e)}
.mxq .btn.danger{color:var(--ko)}.mxq .btn.danger:hover{border-color:var(--ko)}
.mxq .btn.big{padding-inline:var(--q5)}
.mxq .btn:is(:disabled,[aria-disabled=true]){opacity:1;background:var(--panel2)!important;border-color:var(--border)!important;color:var(--muted)!important;box-shadow:none!important;cursor:default;transform:none}
/* scelte: argomenti e valori. Tasti separati, così vanno a capo invece di scorrere di nascosto */
.mxq .lbl{display:flex;align-items:baseline;gap:var(--q2);color:var(--muted);font-size:var(--fn);line-height:1.4;margin:var(--q4) 0 var(--q2)}
.mxq .lbl:first-child{margin-top:0}
.mxq .lbl i{font:italic var(--fi)/1 var(--serif)}
.mxq :is(.chips,.seg){display:flex;flex-wrap:wrap;gap:var(--q2)}.mxq .seg{gap:var(--q1)}
.mxq :is(.chip,.seg button){display:inline-flex;align-items:center;justify-content:center;gap:var(--q2);min-width:calc(var(--h) + var(--q1));min-height:var(--hs);padding:var(--q1) var(--q3);border-radius:8px;border:1px solid var(--border);background:var(--panel);cursor:pointer;font-size:var(--fb);line-height:1.3;color:var(--text);text-align:left;transition:border-color .15s,background .15s}
.mxq .seg button{flex:none;white-space:nowrap}.mxq .seg.num button{font-family:var(--mono);font-variant-numeric:tabular-nums}
.mxq .chip :is(i,u){flex:none;text-decoration:none;font:400 var(--fn) var(--mono);font-style:normal;color:var(--muted)}
.mxq :is(.chip,.seg button):hover:not(:disabled){background:var(--soft)}
.mxq :is(.chip,.seg button).on{border-color:var(--purple);background:var(--purple-soft);box-shadow:none}
.mxq .chip.on :is(i,u){color:var(--text)}
.mxq .seg button:disabled{opacity:1;background:var(--panel2);color:var(--muted);border-style:dashed;cursor:default}
.mxq .sum{display:flex;align-items:center;justify-content:space-between;gap:var(--q4);flex-wrap:wrap;margin-top:var(--q4);padding-top:var(--q4);border-top:1px solid var(--border)}
.mxq .sum .eq{font:400 var(--fb) var(--mono);color:var(--muted)}
.mxq .sum .eq b{color:var(--text)}
/* svolgimento: Esci, numero e tempo restano fermi in alto; Consegna sta lontano da Avanti */
.mxq .run{max-width:calc(760px*var(--ui,1));margin:0 auto}
.mxq .run[inert]{opacity:.6;transition:opacity .2s .3s}
.mxq .runtop{display:flex;flex-wrap:wrap;align-items:center;gap:var(--q3);margin:0 0 var(--q3)}
.mxq .runtop .n{white-space:nowrap;font:400 var(--fb) var(--mono);color:var(--muted)}
.mxq .runtop .n b{color:var(--text)}
.mxq .clock{margin-left:auto;display:flex;align-items:center;gap:var(--q2);min-height:var(--h);font:500 var(--fi)/1 var(--mono);font-variant-numeric:tabular-nums;padding:0 var(--q3) 0 var(--q2);border-radius:8px;border:1px solid var(--border);background:var(--panel)}
.mxq .clock>span{display:block}
.mxq .clock svg{display:block;width:calc(20px*var(--ui,1));height:calc(20px*var(--ui,1));transform:rotate(-90deg)}
.mxq .clock circle{fill:none;stroke-width:3.5}
.mxq .clock .tr{stroke:var(--panel2)}.mxq .clock .fl{stroke:var(--muted);stroke-linecap:round;transition:stroke-dasharray .25s linear}
.mxq .clock.low{color:var(--ko);border-color:var(--ko)}.mxq .clock.low .fl{stroke:var(--ko)}
.mxq .qbar{--t:calc(100%/var(--n,10));height:6px;background:var(--border);overflow:hidden;margin:0 0 var(--q4);-webkit-mask:repeating-linear-gradient(90deg,#000 0 calc(var(--t) - 2px),transparent calc(var(--t) - 2px) var(--t));mask:repeating-linear-gradient(90deg,#000 0 calc(var(--t) - 2px),transparent calc(var(--t) - 2px) var(--t))}   /* una tacca per domanda (non .bar: in MILKeX Mobile è la barra in alto) */
.mxq .qbar i{display:block;height:100%;background:var(--purple);transition:width .35s cubic-bezier(.2,.8,.2,1)}
.mxq .qcard{border:1px solid var(--border);background:var(--panel);border-radius:12px;padding:var(--q5);position:relative}
.mxq .qtopic{color:var(--muted);font-size:var(--fn);line-height:1.4;margin:0 0 var(--q3);padding-right:var(--q7);display:flex;gap:var(--q2);align-items:center;flex-wrap:wrap}
.mxq .qtype{flex:none;font:400 var(--fn)/1.4 var(--mono);color:var(--muted);text-transform:lowercase}
.mxq .qno{position:absolute;top:var(--q5);right:var(--q5);font:400 var(--fn)/1.4 var(--mono);color:var(--muted)}
.mxq .qtext{font-size:var(--fi);line-height:1.5;margin:0 0 var(--q4);overflow-wrap:anywhere}
/* durante il quiz la domanda è composta come sul foglio d'esame, nel carattere delle formule: si stacca dalle risposte, che restano in Geist */
.mxq .qcard .qtext{font:400 var(--fs)/1.4 var(--serif);margin-bottom:var(--q5);max-width:62ch}.mxq .qcard .qtext .katex{font-size:1em}.mxq .qcard .qtext :is(b,strong){font-family:KaTeX_Main,var(--serif);font-weight:700}
.mxq .katex-display{overflow:auto hidden;margin:var(--q2) 0}
.mxq .opts{display:grid;gap:var(--q2)}
.mxq .opts:is(.vf,.plots){grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.mxq .opt{display:flex;align-items:flex-start;gap:var(--q3);width:100%;min-width:0;min-height:44px;text-align:left;padding:var(--q3) var(--q4);border-radius:8px;border:1px solid var(--border);background:var(--panel);color:var(--text);cursor:pointer;font-size:var(--fi);line-height:1.5;overflow-wrap:anywhere;transition:border-color .15s,background .15s,transform .12s}
.mxq .opt:hover{background:var(--soft)}
.mxq .opt:active{transform:translateY(1px)}
.mxq .opt .k{flex:none;width:1.5em;height:1.5em;border-radius:4px;border:1px solid var(--border);display:grid;place-items:center;font:500 var(--fn) var(--mono);width:calc(24px*var(--ui,1));height:calc(24px*var(--ui,1));color:var(--muted)}
.mxq .opt.on{border-color:var(--purple);background:var(--purple-soft)}
.mxq .opt.on .k{background:var(--purple);border-color:var(--purple);color:var(--panel)}
.mxq .opts.vf .opt{justify-content:center;align-items:center}
.mxq .opts.vf .opt::before{content:"";flex:none;width:8px;height:8px;box-shadow:0 0 0 1px var(--muted)}.mxq .opts.vf .opt.on::before{background:var(--purple);box-shadow:none}
.mxq .opts.plots .opt{flex-direction:column;gap:var(--q2);padding:var(--q2)}
.mxq .nav{display:flex;flex-wrap:wrap;gap:var(--q1);margin:var(--q4) 0;max-height:calc(4.5*var(--hs) + 4*var(--q1));overflow-y:auto;overscroll-behavior:contain}   /* con molte domande scorre da solo: la quinta riga tagliata a metà fa capire che continua */
.mxq .nav button{flex:none;width:var(--hs);height:var(--hs);padding:0;border-radius:6px;border:1px solid var(--border);background:var(--panel);color:var(--muted);cursor:pointer;font:400 var(--fn) var(--mono);transition:border-color .15s,background .15s}
.mxq .nav button.done{background:var(--purple-soft);color:var(--text)}
.mxq .nav button.cur{border-color:var(--purple);color:var(--text);box-shadow:inset 0 0 0 1px var(--purple)}
.mxq .nav button:focus-visible{outline-offset:-2px}
.mxq .hand{margin-left:auto}
.mxq kbd{font:400 var(--fn) var(--mono);border:1px solid var(--border);border-bottom-width:2px;border-radius:4px;padding:0 var(--q1);color:var(--muted)}
/* grafici nelle risposte. Il disegno è largo 240 e si adatta al riquadro: i numeri dell'asse si ingrandiscono quando è stretto, per restare sopra i 12px */
.mxq .plot{display:block;width:100%;container-type:inline-size;border-radius:6px;border:1px solid var(--border);background:var(--panel)}
.mxq .opt .plot{border:0;background:none}
.mxq .plot svg{display:block;width:100%;height:auto}
.mxq .plot .ax{stroke:var(--muted);stroke-width:1;opacity:.45}
.mxq .plot .pot{fill:var(--muted);opacity:.1}.mxq .plot .potl{fill:none;stroke:var(--muted);stroke-width:1.2;opacity:.55;stroke-dasharray:4 3}.mxq .plot .potf{fill:var(--muted);opacity:.55}
.mxq .plot .wall{fill:var(--muted);opacity:.35}
.mxq .plot text{font:9px var(--mono);fill:var(--muted);text-anchor:middle;dominant-baseline:hanging}
@container (max-width:319px){.mxq .plot text{font-size:12px}}
@container (max-width:239px){.mxq .plot text{font-size:16px}}
@container (max-width:179px){.mxq .plot text{font-size:21px}}
@container (max-width:137px){.mxq .plot text{font-size:27px}}
.mxq .plot .fn{fill:none;stroke:var(--accent);stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}
.mxq .plot.bad .fn{stroke:var(--ko)}.mxq .plot.good .fn{stroke:var(--ok)}
/* esito: prima il voto, poi i cento studenti che tirano a caso (voteFig) */
.mxq .score{display:grid;grid-template-columns:calc(232px*var(--ui,1)) minmax(0,1fr);gap:var(--q6);align-items:start}
.mxq .vote b{font:500 calc(36px*var(--ui,1))/1.1 var(--mono);font-variant-numeric:tabular-nums}
.mxq .vote small{font:400 var(--fi) var(--mono);color:var(--muted)}
.mxq .hist{margin:0;min-width:0}
.mxq .hist figcaption{color:var(--muted);font-size:var(--fb);line-height:1.5;margin:0 0 var(--q3)}
.mxq .hplot{font-size:var(--fn);height:calc(216px*var(--ui,1))}   /* altezza fissa: il disegno arriva quando si conosce la larghezza e la pagina non salta */
.mxq .hplot svg{display:block;overflow:visible}
.mxq .hplot :is(path,rect,line){shape-rendering:crispEdges}
.mxq .hplot path{fill:color-mix(in srgb,var(--muted) 72%,var(--panel))}.mxq .hplot .su{fill:var(--purple)}.mxq .hplot .tu{fill:var(--accent)}
.mxq .hplot .bs{fill:var(--border)}
.mxq .hplot line{stroke:var(--muted);stroke-dasharray:4 4}
.mxq .hplot text{font:400 var(--fn) var(--mono);fill:var(--muted);text-anchor:middle;font-variant-numeric:tabular-nums}
.mxq .hplot text.w{font-family:inherit}.mxq .hplot text.io.w{font-size:var(--fb)}
.mxq .hplot text.io{font-weight:500;fill:var(--accent-text,var(--accent));stroke:var(--panel);stroke-width:6px;paint-order:stroke}
.mxq .hplot.nasce path{animation:mxqFade .2s ease both;animation-delay:calc(var(--i)*14ms)}
@keyframes mxqFade{from{opacity:0}}
.mxq .verdict{font:400 var(--fs)/1.25 var(--serif);margin:var(--q1) 0 var(--q4)}
.mxq .facts{display:flex;flex-wrap:wrap;gap:var(--q2) var(--q5)}
.mxq .facts span{display:block;color:var(--muted);font-size:var(--fn);line-height:1.4}
.mxq .facts b{font:500 var(--fi)/1.3 var(--mono);font-variant-numeric:tabular-nums}
.mxq .chi2{margin-top:var(--q4);padding-top:var(--q4);border-top:1px solid var(--border)}
.mxq .chi2 .f{display:flex;flex-wrap:wrap;align-items:center;gap:var(--q2) var(--q4);margin-bottom:var(--q1)}
.mxq .chi2 .pv{font:500 var(--fb)/1.4 var(--mono)}
.mxq .chi2 .pv.sig{color:var(--ok)}
/* revisione */
.mxq .rv{border:1px solid var(--border);border-radius:8px;padding:var(--q4);background:var(--panel)}
.mxq .rv + .rv{margin-top:var(--q2)}
.mxq .rv .qtext{font-size:var(--fb);margin:0 0 var(--q3)}
.mxq .rvh{display:flex;align-items:center;gap:var(--q2);font-size:var(--fn);line-height:1.4;color:var(--muted);margin-bottom:var(--q2);flex-wrap:wrap}
.mxq .rvh .tag{margin:0;padding:0;background:none;font:500 var(--fn)/1.4 var(--mono);text-transform:lowercase;color:var(--ok)}.mxq .rvh .tag.ko{color:var(--ko)}
.mxq :is(.tag.ok,.ans .good:not(.plot))::before{content:"";display:inline-block;width:1.15em;height:1.15em;margin-right:.35em;vertical-align:-.2em;background:currentColor;-webkit-mask:var(--tick) 50%/contain no-repeat;mask:var(--tick) 50%/contain no-repeat}
.mxq :is(.tag.ko,.ans .bad:not(.plot))::before{content:"\\2212";margin-right:.35em;font:500 1em var(--mono)}
.mxq .dot{width:8px;height:8px;flex:none;box-shadow:inset 0 0 0 1px var(--muted)}.mxq .dot.ok{background:var(--ok);box-shadow:none}   /* pieno = sufficiente, vuoto = no */
.mxq .ans{display:grid;grid-template-columns:auto minmax(0,1fr);gap:var(--q2) var(--q3);align-items:baseline;overflow-wrap:anywhere}
.mxq .ans em{font:normal var(--fn) var(--mono);color:var(--muted);text-transform:lowercase}
.mxq .ans .bad{color:var(--ko)}
.mxq .ans .good{color:var(--ok);font-weight:500}
.mxq .ans .plot{max-width:calc(240px*var(--ui,1))}
.mxq .why{position:relative;margin-top:var(--q3);padding:var(--q3) var(--q4) var(--q3) 32px;background:var(--panel2);border-radius:8px}
.mxq .why::before{content:"";position:absolute;left:12px;top:calc(var(--q3) + .75em - 4px);width:8px;height:8px;background:var(--purple)}
.mxq .why small{display:block;color:var(--muted);font:400 var(--fn)/1.4 var(--mono);margin-top:var(--q2)}
.mxq details.rv{padding-block:0}
.mxq details.rv summary{cursor:pointer;list-style:none;display:flex;gap:var(--q3);align-items:center;min-height:44px;margin:0 calc(-1*var(--q4));padding:var(--q2) var(--q4);border-radius:8px}
.mxq details.rv summary::-webkit-details-marker{display:none}
.mxq details.rv summary:hover{background:var(--panel2)}
.mxq details.rv summary::after{content:"";flex:none;width:7px;height:7px;margin:-4px 2px 0 0;border:solid var(--muted);border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}
.mxq details.rv[open] summary::after{transform:rotate(225deg);margin-top:4px}
.mxq details.rv[open]{padding-bottom:var(--q4)}
.mxq details.rv[open] summary{margin-bottom:var(--q2)}
.mxq .att .v{margin-left:auto;font:500 var(--fi) var(--mono);font-variant-numeric:tabular-nums}
/* una tacca ogni 3 voti: il 18 cade tra la sesta e la settima. Viola dalla sufficienza in su, come nell'istogramma */
.mxq .trend{max-width:max(calc(240px*var(--ui,1)),calc(var(--n)*36px + 32px))}
.mxq .chart{--c:calc(10px*var(--ui,1));display:flex;align-items:flex-end;gap:4px;height:calc(10*var(--c));margin:var(--q4) 0 var(--q2);padding-right:32px;position:relative;border-bottom:1px solid var(--border)}
.mxq .chart .th{position:absolute;left:0;right:0;border-top:1px dashed var(--muted)}
.mxq .chart .th span{position:absolute;right:0;bottom:1px;font:400 var(--fn)/1.2 var(--mono);color:var(--muted)}
.mxq .chart i{flex:1;max-width:32px;background:color-mix(in srgb,var(--muted) 72%,var(--panel));min-height:3px;-webkit-mask:repeating-linear-gradient(0deg,#000 0 calc(var(--c) - 2px),transparent calc(var(--c) - 2px) var(--c));mask:repeating-linear-gradient(0deg,#000 0 calc(var(--c) - 2px),transparent calc(var(--c) - 2px) var(--c));transform-origin:bottom;animation:mxqGrow .6s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i,0)*30ms)}
.mxq .chart i.su{background:var(--purple)}
@keyframes mxqGrow{from{transform:scaleY(0)}to{transform:none}}
.mxq .axis{display:flex;justify-content:space-between;color:var(--muted);font:400 var(--fn)/1.4 var(--mono)}
.mxq .gap{display:grid;grid-template-columns:calc(40px*var(--ui,1)) minmax(0,1fr) calc(128px*var(--ui,1)) calc(40px*var(--ui,1));gap:var(--q3);align-items:center;padding:var(--q2) 0;border-top:1px solid var(--border)}
.mxq .note + .gap{border-top:0;margin-top:var(--q2)}
.mxq .gap .no{font:400 var(--fn) var(--mono);color:var(--muted)}
.mxq .gap .t{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mxq .gap .tr{height:8px;background:var(--border);overflow:hidden;-webkit-mask:repeating-linear-gradient(90deg,#000 0 6px,transparent 6px 8px);mask:repeating-linear-gradient(90deg,#000 0 6px,transparent 6px 8px)}
.mxq .gap .tr i{display:block;height:100%;background:var(--muted)}
.mxq .gap .tr i.weak{background:var(--ko)}
.mxq .gap b{text-align:right;font:500 var(--fn) var(--mono)}
.mxq .grp{margin:var(--q5) 0 var(--q2);font-weight:500;display:flex;gap:var(--q2);align-items:baseline}
.mxq .row .grp{margin:0}
.mxq .grp i{font:400 var(--fn) var(--mono);font-style:normal;color:var(--muted)}
/* consigli di studio */
.mxq .adv h3{display:flex;align-items:baseline;gap:var(--q2)}
.mxq .adv h3 i{font:italic var(--fi) var(--serif);color:var(--muted)}
.mxq .adv .note{margin:0 0 var(--q2)}
.mxq .sec{display:grid;grid-template-columns:calc(40px*var(--ui,1)) minmax(0,1fr) auto 1em;gap:var(--q3);align-items:center;width:100%;min-height:44px;text-align:left;padding:var(--q2) var(--q3);margin:0 calc(-1*var(--q3));border:0;border-radius:8px;background:none;color:var(--text);font-size:var(--fb);line-height:1.4;cursor:default}
.mxq .sec + .sec{border-top:1px solid var(--border);border-radius:0}
.mxq button.sec.go{cursor:pointer;width:calc(100% + 2*var(--q3))}
.mxq button.sec.go:hover{background:var(--panel2);border-radius:8px}
.mxq button.sec.go:hover + .sec{border-top-color:transparent}
.mxq .sec .no{font:400 var(--fn) var(--mono);color:var(--muted)}
.mxq .sec .t{min-width:0}
.mxq .sec .t small{display:block;color:var(--muted);font-size:var(--fn);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mxq .sec .c{font:400 var(--fn) var(--mono);color:var(--text);white-space:nowrap}
.mxq .sec .ar{color:var(--muted);transition:transform .15s}
.mxq button.sec.go:hover .ar{transform:translateX(3px);color:var(--purple)}
/* sezione Domande */
.mxq .qtools{display:flex;gap:var(--q2);flex-wrap:wrap;align-items:center;margin:0 0 var(--q2)}
.mxq :is(.qtools,.qf) :is(input:not([type=radio]),select,textarea){min-width:0;height:var(--h);font:inherit;font-size:var(--fb);color:var(--text);background-color:var(--panel);border:1px solid var(--line-2,var(--border));border-radius:8px;padding:0 var(--q3)}
.mxq :is(.qtools,.qf) ::placeholder{color:var(--muted);opacity:1}
.mxq :is(.qtools,.qf) :is(input:not([type=radio]),select,textarea):focus{outline:2px solid var(--purple);outline-offset:-1px}
.mxq .qf [aria-invalid=true]{border-color:var(--ko)}
.mxq .qtools input{flex:1 1 calc(200px*var(--ui,1))}
.mxq .qtools select{flex:0 1 auto;max-width:calc(280px*var(--ui,1));text-overflow:ellipsis}
.mxq .qrow{border:1px solid var(--border);border-radius:8px;background:var(--panel);margin-top:var(--q2)}
.mxq .qrow>.h{display:grid;grid-template-columns:calc(40px*var(--ui,1)) calc(80px*var(--ui,1)) minmax(0,1fr) auto;gap:var(--q3);align-items:center;width:100%;min-height:44px;padding:var(--q2) var(--q4);border:0;border-radius:7px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.mxq .qrow>.h:hover{background:var(--panel2)}.mxq .qrow>.h:focus-visible{outline-offset:-2px}
.mxq .qrow .qtype{justify-self:start}
.mxq .qrow .no{font:400 var(--fn) var(--mono);color:var(--muted)}
.mxq .qrow .t{min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;line-height:1.5}
.mxq .qrow .ed{font-size:var(--fn);color:var(--muted)}
.mxq .qrow.open{border-color:var(--purple)}
/* con un modulo aperto il principale è Salva, non "Nuova domanda" */
.mxq div:has(>div>.qrow.open)>.qtools .btn.pri{background:var(--panel)!important;border-color:var(--border)!important;color:var(--text)!important;box-shadow:none!important}
.mxq div:has(>div>.qrow.open)>.qtools .btn.pri:hover{background:var(--soft)!important}
.mxq .qf{padding:var(--q4);border-top:1px solid var(--border);display:grid;grid-template-columns:minmax(0,1fr);gap:var(--q4);animation:mxqIn .3s cubic-bezier(.2,.8,.2,1) both}
.mxq .qf:first-child{border-top:0}
.mxq .qf :is(.fl,fieldset){display:grid;grid-template-columns:minmax(0,1fr);gap:var(--q1);min-width:0;margin:0;padding:0;border:0}
.mxq .qf :is(.fl>span,legend){padding:0;font-size:var(--fn);line-height:1.4;color:var(--muted)}
.mxq .qf legend{margin-bottom:var(--q1)}
.mxq .qf .fl>*{width:100%}
.mxq .qf textarea{min-height:calc(76px*var(--ui,1));height:auto;padding:var(--q2) var(--q3);resize:vertical;line-height:1.5}
.mxq .qf :is(textarea,.oo input:not([type=radio])){font-family:var(--mono)}
.mxq .qf .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--q4)}
.mxq .qf .oo{display:grid;grid-template-columns:auto minmax(0,1fr);gap:var(--q1) var(--q1);align-items:center}
.mxq .qf .oo.vf{grid-template-columns:auto;justify-content:start}
.mxq .qf .oo label{display:flex;align-items:center;gap:var(--q2);min-width:calc(var(--h) + var(--q2));min-height:var(--h);padding-right:var(--q2);font-size:var(--fb);color:var(--text);cursor:pointer}
.mxq .qf .oo input[type=radio]{-webkit-appearance:none;appearance:none;display:grid;place-items:center;flex:none;width:16px;height:16px;margin:0;border:1px solid var(--muted);border-radius:50%;background:var(--panel);cursor:pointer}
.mxq .qf .oo input[type=radio]:checked{border-color:var(--purple)}.mxq .qf .oo input[type=radio]:checked::before{content:"";width:8px;height:8px;background:var(--purple)}
.mxq .qf .pv{border:1px solid var(--border);border-radius:8px;padding:var(--q4)}
.mxq .qf .pv .opts{pointer-events:none}
.mxq .qf .err{color:var(--danger-text,var(--ko))}.mxq .qf .err:empty{display:none}
/* guida ai grafici, dentro il modulo */
.mxq .phelp{border:1px solid var(--border);border-radius:8px;padding:0 var(--q4);color:var(--muted)}
.mxq .phelp summary{cursor:pointer;color:var(--purple);font-weight:500;padding:var(--q2) 0}
.mxq .phelp :is(p,ul,.steps){margin:var(--q2) 0}.mxq .phelp li{margin:var(--q1) 0}.mxq .phelp :is(ul,.steps){padding-left:var(--q5)}
.mxq .phelp code{font:400 var(--fn) var(--mono);color:var(--text);background:var(--panel2);padding:1px var(--q1);border-radius:4px;overflow-wrap:anywhere}
.mxq .phelp .steps b{color:var(--text)}
.mxq .phelp .lbl2{margin:var(--q4) 0 var(--q2);color:var(--text);font-weight:500}
.mxq .phelp .ptab{border-collapse:collapse;width:100%;font-size:var(--fn);line-height:1.5}.mxq .phelp .ptab th{text-align:left;font-weight:500;color:var(--muted);padding:var(--q1) var(--q2) var(--q1) 0;border-bottom:1px solid var(--border)}
.mxq .phelp .ptab td{padding:var(--q1) var(--q2) var(--q1) 0;border-bottom:1px solid var(--border);vertical-align:top}
.mxq .phelp .exs{display:grid;grid-template-columns:repeat(auto-fill,minmax(calc(136px*var(--ui,1)),1fr));gap:var(--q2)}
.mxq .phelp .ex{display:flex;flex-direction:column;gap:var(--q1);padding:var(--q2);border:1px solid var(--border);border-radius:8px;background:var(--panel);color:var(--text);cursor:pointer;font:inherit;font-size:var(--fn);line-height:1.4;text-align:left}
.mxq .phelp .ex:hover{background:var(--soft)}
/* conferma: le classi modal… prendono l'aspetto delle finestre comuni; qui c'è solo ciò che in MILKeX Mobile manca */
.mxask{z-index:9999}
.mxask .modal{width:min(calc(420px*var(--ui,1)),100% - 32px);max-height:calc(100% - 32px);color:var(--text)}
.mxask p{margin:0;font-size:var(--fb);line-height:1.5}
.mxask .mfoot{flex-wrap:wrap;gap:var(--q3)}
.mxask .btn{min-width:calc(88px*var(--ui,1));min-height:var(--h);border-radius:8px;font-size:var(--fb);font-weight:500}
.mxask .btn.primary{background:var(--btn);color:var(--btn-t);border-color:transparent}
.mxask .btn.danger.solid{background:#c0392b;color:#fff;border-color:transparent}
.mxask .modal:focus{outline:none}
/* avviso di riserva, se la pagina non ha il suo */
.mxq.flash{position:fixed;left:16px;right:16px;bottom:24px;z-index:9999;width:fit-content;padding:var(--q2) var(--q4);border-radius:8px;background:var(--text);color:var(--bg)}
@media (max-width:640px){
  .mxq :is(.box,.qcard){padding:var(--q4)}.mxq .qno{top:var(--q4);right:var(--q4)}.mxq .empty{padding-block:var(--q6)}
  .mxq .stat{padding-inline:var(--q3)}.mxq .stat:first-child{padding-left:0}
  .mxq .qf .two{grid-template-columns:minmax(0,1fr)}.mxq .qrow>.h{grid-template-columns:calc(36px*var(--ui,1)) minmax(0,1fr) auto;gap:var(--q2);padding-inline:var(--q3)}.mxq .qrow>.h .qtype{display:none}
  .mxq .score{grid-template-columns:minmax(0,1fr);gap:var(--q5)}
  .mxq .gap{grid-template-columns:calc(28px*var(--ui,1)) minmax(0,1fr) calc(56px*var(--ui,1)) calc(36px*var(--ui,1));gap:var(--q2)}
  .mxq .sec{grid-template-columns:calc(32px*var(--ui,1)) minmax(0,1fr) auto 1em;gap:var(--q2)}
  .mxq .qtools input{flex-basis:100%}.mxq .qtools select{flex:1 1 calc(130px*var(--ui,1))}
}
/* telefono stretto: nelle schede il conteggio va sotto il nome */
@media (max-width:480px){
  .mxq .tabs button{padding:var(--q1) 2px}.mxq .tabs b{display:block;margin:0;line-height:1.3}
  .mxq .runtop .n,.mxq .sum .eq{font-size:var(--fn)}.mxq .sum{flex-wrap:nowrap}.mxq .sum .btn{flex:none}
  .mxq .run .btn{padding-inline:var(--q3)}.mxq .seg button{padding-inline:var(--q2)}.mxq .stat{padding-inline:var(--q2)}.mxq .stat span{gap:var(--q1)}
}
@media (max-width:640px),(pointer:coarse){.mxq .hidem{display:none}}
@media (max-width:760px),(pointer:coarse){
  .mxq,.mxask{--h:44px;--hs:44px}.mxq .nav{max-height:calc(2.5*var(--hs) + 2*var(--q1))}   /* due righe e mezza: Consegna resta vicino */
  .mxq :is(.qtools,.qf) :is(input:not([type=radio]),select,textarea){font-size:max(16px,var(--fi))}   /* sotto i 16px iPhone ingrandisce la pagina */
  .mxq .phelp summary{padding:var(--q3) 0}
  /* Inizia il test resta in vista sotto le scelte, che scorrono. Solo in MILKeX: nell'app del telefono il foglio ha un margine in fondo e la striscia resterebbe sollevata */
  .mxq.pag .sum{position:sticky;bottom:0;z-index:1;margin:var(--q4) calc(-1*var(--q4)) calc(-1*var(--q4));padding:var(--q3) var(--q4) calc(var(--q3) + env(safe-area-inset-bottom));background:var(--panel);border-radius:0 0 12px 12px}
}`;

  const CSS_ID = x => window.CSS && window.CSS.escape ? window.CSS.escape(x) : x;
  const css = () => { if (!document.getElementById("mxq-css")) document.head.append(el("style", { id: "mxq-css" }, CSS)); };
  // per l'anteprima delle domande generate (ai.html): un'opzione-grafico già disegnata, o null se è testo
  window.MX_QUIZ_PLOT = o => { if (!isPlot(o)) return null; css(); return el("span", { class: "mxq", style: "display:block;max-width:calc(240px*var(--ui,1));margin:0;padding:0" }, el("span", { class: "plot", html: plotSvg(o) })); };
  window.MX_CHI_CASO = { caso, cento };   // per le prove
  window.MX_CHI = function (root, src) {
    css();
    let Q = [], R = [], tab = "new", timer = 0, view = { tab: "new" };
    const TABS = ["new", "res", "err", "edit"];
    const pref = (() => { try { return JSON.parse(localStorage.getItem("mxq.pref") || "{}"); } catch { return {}; } })();
    const savePref = () => { try { localStorage.setItem("mxq.pref", JSON.stringify(pref)); } catch { } };
    pref.count = pref.count || 10; pref.secs = pref.secs || 45; pref.types = pref.types || "all";
    let picked = new Set();   // argomenti scelti (vuoto = tutto il programma)
    const box = el("div", { class: "mxq" + (src.compact ? " pag" : "") });
    root.replaceChildren(box);
    const chiBadge = () => el("div", { class: "chi", html: CHI });

    // stato della schermata, per tornarci dopo aver aperto gli appunti
    const SK = "mxq.state." + (src.key || location.pathname);
    function scroller() {
      for (let e = box.parentElement; e && e !== document.body; e = e.parentElement) {
        const o = getComputedStyle(e).overflowY;
        if ((o === "auto" || o === "scroll") && e.scrollHeight > e.clientHeight) return e;
      }
      return document.scrollingElement || document.documentElement;
    }
    const focusOn = x => { if (!x) return; if (!x.matches("button,a,input,select,textarea")) x.tabIndex = -1; x.focus({ preventScroll: true }); };
    const toTop = () => { const s = scroller(); s && s.scrollTo && s.scrollTo({ top: 0 }); };
    // mette le schermate nel riquadro con l'animazione di MILKeX (dir < 0: torna indietro)
    // focus: se era in ciò che sparisce, passa a "to" (o alla scheda aperta, o al titolo), altrimenti da tastiera si ripartirebbe da capo
    function paint(nodes, to) {
      const had = box.contains(document.activeElement);
      shell = null; box.classList.remove("running");
      box.replaceChildren(...nodes.filter(Boolean));
      if (had || to) focusOn(to || box.querySelector("[role=tab][aria-selected=true],h2,h3"));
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
        el("button", { class: tab === k ? "on" : null, type: "button", role: "tab", id: "mxq-t-" + k, "aria-controls": "mxq-pane", "aria-selected": String(tab === k), tabindex: tab === k ? "0" : "-1", "data-k": k,
          onclick: () => { if (tab === k) return; const d = TABS.indexOf(k) - TABS.indexOf(tab); tab = k; render(d); } }, l, n ? el("b", {}, String(n)) : null)));
      t.addEventListener("keydown", e => {
        const L = [...t.querySelectorAll("button")], i = L.indexOf(document.activeElement);
        const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: L.length - 1 }[e.key];
        if (i < 0 || j == null || e.ctrlKey || e.altKey || e.metaKey) return;
        e.preventDefault(); const x = L[(j + L.length) % L.length]; x.focus(); x.click();
      });
      return t;
    }
    function moveInd(anim) {
      if (!shell) return;
      const b = shell.tabs.querySelector(`button[data-k="${tab}"]`), ind = shell.tabs.querySelector(".ind"); if (!b || !ind) return;
      shell.tabs.querySelectorAll("button").forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; });
      if (!anim) ind.style.transition = "none";
      ind.style.width = b.offsetWidth + "px"; ind.style.transform = `translateX(${b.offsetLeft}px)`;
      if (!anim) { void ind.offsetWidth; ind.style.transition = ""; }
    }
    const panel = (cls, v) => el("div", { class: cls, id: "mxq-pane", role: "tabpanel", "aria-labelledby": "mxq-t-" + tab }, v);
    function render(dir = 0) {
      clearInterval(timer);
      view = { tab };
      if (!Q.length && tab !== "edit") { shell = null; return paint([src.compact ? null : headEl(), emptyState()]); }
      const v = tab === "res" ? resultsView() : tab === "err" ? errorsView() : tab === "edit" ? editView() : newView();
      if (!shell || !shell.tabs.isConnected || !dir) {
        const pane = panel("pane", v), holder = el("div", { class: "panes" }, pane);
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
      const H = shell.holder, old = shell.pane, pane = panel("pane over", v);
      H.querySelectorAll(".pane.leaving").forEach(x => x.remove());
      H.style.height = H.offsetHeight + "px";
      old.classList.add("leaving"); old.inert = true; old.removeAttribute("id"); old.removeAttribute("role");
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
        el("div", { class: "row mid" },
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
        // si ridisegna tutto a ogni scelta: data-f serve a ritrovare il tasto che aveva il focus
        const focused = wrap.contains(document.activeElement) && document.activeElement.dataset.f;
        const lbl = (id, sym, t) => el("div", { class: "lbl", id: "mxq-l-" + id }, el("i", { "aria-hidden": "true" }, sym), t);
        const chip = (key, no, label, on, fn, count) => el("button", { class: "chip" + (on ? " on" : ""), type: "button", "aria-pressed": String(on), "data-f": "c" + key, onclick: fn }, no ? el("u", {}, no) : null, label, count != null ? el("i", {}, String(count)) : null);
        const seg = (id, items, cur, fn) => el("div", { class: "seg" + (id === "t" ? "" : " num"), role: "group", "aria-labelledby": "mxq-l-" + id }, ...items.map(([v, l, dis]) => el("button", { class: cur === v ? "on" : null, type: "button", "aria-pressed": String(cur === v), "data-f": id + v,
          disabled: dis || null, title: dis ? `Con questi filtri ci sono solo ${P.length} domande` : null, onclick: () => fn(v) }, l)));
        const plots = Q.some(q => q.options.some(isPlot));
        wrap.replaceChildren(el("div", { class: "box" },
          lbl("a", "Ω", "Argomenti"),
          el("div", { class: "chips", role: "group", "aria-labelledby": "mxq-l-a" },
            chip("", "", "Tutto il programma", !picked.size, () => { picked.clear(); draw(); }, Q.length),
            ...T.map(t => chip(t.name, t.num, rich(title(t.name)), picked.has(t.name), () => { picked.has(t.name) ? picked.delete(t.name) : picked.add(t.name); draw(); }, t.n))),
          lbl("t", "τ", "Tipo di domande"),
          seg("t", [["all", "tutte"], ["vf", "vero/falso"], ["mc", "multiple"], plots ? ["plot", "grafici"] : null].filter(Boolean), pref.types, v => { pref.types = v; savePref(); draw(); }),
          lbl("n", "n", "Quante domande"),
          seg("n", [...COUNTS.map(c => [c, String(c), c > P.length && c !== COUNTS[0]]), ["all", `tutte (${P.length})`]], cnt, v => { pref.count = v; savePref(); draw(); }),
          lbl("s", "Δt", "Tempo per domanda"),
          seg("s", TIMES.map(t => [t, t + " s"]), pref.secs, v => { pref.secs = v; savePref(); draw(); }),
          el("div", { class: "note up3" }, "Le vero o falso valgono metà tempo. Il tempo è unico per tutto il quiz: puoi tornare indietro e cambiare risposta finché non consegni."),
          el("div", { class: "sum" },
            el("span", { class: "eq" }, n ? el("span", {}, "n = ", el("b", {}, String(n)), " · T = ", el("b", {}, fmtT(secs)), " min") : "Nessuna domanda con questi filtri"),
            el("button", { class: "btn pri big", type: "button", disabled: !n || null, onclick: () => start(shuffle(P).slice(0, n), "normal") }, "Inizia il test"))));
        if (focused != null) { const x = [...wrap.querySelectorAll("[data-f]")].find(b => b.dataset.f === focused); x && x.focus({ preventScroll: true }); }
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
      const ctext = el("span"), clock = el("div", { class: "clock", role: "timer" }, arc, ctext), fill = el("i"), card = el("div"), nav = el("div", { class: "nav", role: "group", "aria-label": "Vai alla domanda" });
      const left = () => limit - (Date.now() - t0) / 1000;
      const tick = () => {
        const l = left(); ctext.textContent = fmtT(l); clock.classList.toggle("low", l < 30);
        const fl = arc.querySelector(".fl"); fl && fl.setAttribute("stroke-dasharray", `${Math.max(0, l / limit) * C} ${C}`);
        if (l <= 0) finish(true);
      };
      nav.append(...items.map((x, k) => el("button", { type: "button", onclick: () => { cur = k; show(); } }, String(k + 1))));
      const paintNav = () => items.forEach((x, k) => {
        const b = nav.children[k], done = x.a != null, on = k === cur;
        b.className = (done ? "done" : "") + (on ? " cur" : ""); b.setAttribute("aria-label", `Domanda ${k + 1}, ${done ? "risposta data" : "senza risposta"}`);
        on ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current");
        if (on && nav.scrollHeight > nav.clientHeight) { const t = b.offsetTop - nav.offsetTop; if (t < nav.scrollTop || t + b.offsetHeight > nav.scrollTop + nav.clientHeight) nav.scrollTop = t - b.offsetHeight; }
      });
      const show = () => {
        const it = items[cur], q = it.q, vf = q.type === "vf", pl = q.options.some(isPlot);
        fill.style.width = (items.filter(x => x.a != null).length / items.length * 100) + "%";
        const act = document.activeElement, had = card.contains(act);
        const c = el("div", { class: "qcard" + (cur > last ? " fwd" : cur < last ? " bwd" : ""), role: "group", tabindex: "-1", "aria-label": `Domanda ${cur + 1} di ${items.length}` },
          el("span", { class: "qno" }, `Q${String(cur + 1).padStart(2, "0")}`),
          el("div", { class: "qtopic" }, el("span", { class: "qtype" }, vf ? "vero/falso" : pl ? "grafico" : "multipla"), rich(title(q.topic))),
          rich(q.text, "div", "qtext"),
          el("div", { class: "opts" + (vf ? " vf" : pl ? " plots" : "") }, ...it.order.map((oi, k) => el("button", { class: "opt" + (it.a === oi ? " on" : ""), type: "button", "aria-pressed": String(it.a === oi), onclick: () => pick(it, oi) },
            vf ? null : el("span", { class: "k" }, "ABCD"[k] || k + 1), opt(q.options[oi])))));
        last = cur;
        card.replaceChildren(c);
        paintNav();
        khint.textContent = vf ? "V/F" : "A–D";
        prev.disabled = cur === 0; next.disabled = cur === items.length - 1;
        // la risposta premuta è sparita, o Avanti è arrivato in fondo: il focus va sulla domanda nuova
        if (had || act === prev && prev.disabled || act === next && next.disabled) c.focus({ preventScroll: true });
        numEl.replaceChildren("domanda ", el("b", {}, String(cur + 1)), ` / ${items.length}`);
      };
      // scelta: si segna e, dopo un attimo, passa alla domanda dopo
      const pick = (it, oi) => {
        it.a = oi;
        card.querySelectorAll(".opt").forEach((b, k) => { const on = it.order[k] === oi; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
        fill.style.width = (items.filter(x => x.a != null).length / items.length * 100) + "%";
        paintNav();
        if (cur < items.length - 1) setTimeout(() => { if (!over && items[cur] === it) { cur++; show(); } }, 280);
      };
      const prev = el("button", { class: "btn", type: "button", onclick: () => { cur--; show(); } }, "← Indietro");
      const next = el("button", { class: "btn", type: "button", onclick: () => { cur++; show(); } }, "Avanti →");
      const numEl = el("span", { class: "n" }), khint = el("kbd");
      const finish = async (auto) => {
        if (over) return;
        const blank = items.filter(x => x.a == null).length;
        if (!auto && blank && !(await ask("Consegni lo stesso?", `Ci sono ${blank} domand${blank === 1 ? "a" : "e"} senza risposta, che conteranno come sbagliate.`, "Consegna"))) return;
        if (over) return;   // il tempo è scaduto mentre la conferma era aperta: il quiz è già stato consegnato
        over = true; if (asking) asking(false);
        const run = box.querySelector(".run"); if (run) run.inert = true;   // mentre si salva non si cambia più niente
        clearInterval(timer); document.removeEventListener("keydown", keys);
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
        if (over || asking || document.querySelector("#mxguide,#mxtour-card") || /input|textarea|select/i.test((e.target || {}).tagName)) return;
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
        el("div", { class: "runtop" }, el("button", { class: "btn", type: "button", onclick: async () => { if (!over && await ask("Abbandoni il quiz?", "Le risposte date finora non verranno salvate.", "Abbandona", true) && !over) { over = true; document.removeEventListener("keydown", keys); render(-1); } } }, "Esci"),
          numEl, clock),
        el("div", { class: "qbar", style: "--n:" + items.length }, fill), card, nav,
        el("div", { class: "row" }, prev, next, el("span", { class: "note hidem" }, khint, " sceglie · ", el("kbd", {}, "← →"), " sposta"),
          el("button", { class: "btn pri hand", type: "button", onclick: () => finish(false) }, "Consegna")))]);
      box.classList.add("running");
      toTop();
      show(); focusOn(card.firstChild); tick(); timer = setInterval(tick, 250);
    }
    // conferma: il focus entra e resta dentro, Esc annulla, alla chiusura torna dov'era. Se l'azione cancella qualcosa (danger) si parte da Annulla.
    // Sta qui, e non in modal() di common.js, perché MILKeX Mobile non ha common.js. asking(false) la chiude da fuori.
    let asking = null;
    function ask(title2, msg, verb, danger) {
      if (asking) asking(false);
      return new Promise(res => {
        const prev = document.activeElement;
        const no = el("button", { class: "btn", type: "button", onclick: () => done(false) }, "Annulla");
        const yes = el("button", { class: "btn " + (danger ? "danger solid" : "primary"), type: "button", onclick: () => done(true) }, verb);
        const m = el("div", { class: "modal size-s", role: "dialog", "aria-modal": "true", "aria-labelledby": "mxask-t", "aria-describedby": "mxask-m", tabindex: "-1" },
          el("h3", { id: "mxask-t" }, title2), el("div", { class: "mbody" }, el("p", { id: "mxask-m" }, msg)), el("div", { class: "mfoot" }, no, yes));
        const bg = el("div", { class: "modal-back mxask" }, m);
        const onKey = e => {
          if (e.key === "Escape" && !e.isComposing) { e.preventDefault(); e.stopPropagation(); done(false); }
          else if (e.key === "Tab") {
            e.preventDefault(); const x = document.activeElement;   // due soli tasti: ci si alterna
            (x === no ? yes : x === yes ? no : e.shiftKey ? yes : no).focus();
          }
        };
        const done = asking = v => {
          asking = null; document.removeEventListener("keydown", onKey, true); bg.remove();
          if (prev && prev.isConnected && prev !== document.body) prev.focus({ preventScroll: true });
          res(v);
        };
        bg.addEventListener("mousedown", e => { if (e.target === bg) done(false); });
        document.addEventListener("keydown", onKey, true);
        document.body.append(bg);
        (danger ? no : m).focus();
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
    // LA FIGURA DEL VOTO: cento studenti che rispondono a caso alle stesse domande, un quadretto ciascuno, messi in colonna per risposte giuste.
    // r è il risultato (r.correct giuste su r.n), v il voto in trentesimi, qs le domande del quiz.
    // Viola chi arriva a 18, arancione la colonna dove sei tu: resta segnata anche se lì a caso non arriva nessuno.
    function voteFig(r, v, qs) {
      const n = r.n, k = r.correct;
      if (!n || qs.length !== n) return el("figure", { class: "hist" }, el("figcaption", {}, "Il confronto con chi risponde a caso manca: alcune domande di questo quiz sono state tolte dal Test."));
      const C = cento(caso(qs)), s = C.findIndex((_, i) => vote(i, n) >= 18), su = C.slice(s).reduce((a, b) => a + b, 0);
      const cap = el("figcaption"), plot = el("div", { class: "hplot", role: "img",
        "aria-label": `Istogramma di cento studenti che rispondono a caso. Risposte giuste e studenti: ${C.map((c, i) => c ? `${i} giuste, ${c}` : "").filter(Boolean).join("; ")}. La sufficienza è da ${s} giuste. Tu: ${k} su ${n}, voto ${v}; a caso ci arrivano in ${C[k]}.` });
      const say = g => cap.textContent = `Cento studenti che rispondono a caso: ${su === 0 ? "nessuno arriva" : su === 1 ? "1 arriva" : su + " arrivano"} alla sufficienza.` + (g > 1 ? ` Ogni colonna vale ${g} risposte.` : "");
      let last = 0;
      const draw = W => {
        const fs = parseFloat(getComputedStyle(plot).fontSize) || 12, u = fs / 12, H = Math.round(132 * u), top = Math.round(46 * u), base = top + H;
        // colonne larghe una o più file di quadretti: il passo p è il più grande che sta in altezza e lascia aria tra le colonne.
        // Sotto i 5px un quadretto non si distingue: solo allora si raggruppano 2, 5, 10… risultati, con la sufficienza sempre su un bordo
        let B, bw, p = 0, q = 1;
        for (const g of [1, 2, 5, 10, 20, 50, 100, 200, 500]) {
          B = []; for (let a = s % g ? s % g - g : 0; a <= n; a += g) { const x = Math.max(0, a), y = Math.min(n, a + g - 1); B.push({ a: x, b: y, c: C.slice(x, y + 1).reduce((i, j) => i + j, 0) }); }
          bw = Math.min(W / B.length, 96 * u); B.g = g;
          const m = Math.max(...B.map(b => b.c));
          for (p = Math.round(12 * u); p >= 5; p--) { q = Math.ceil(m / Math.floor(H / p)); if (q * p + Math.max(2, p * .4) <= bw) break; }
          if (p >= 5) break;
        }
        say(B.g);
        const L = p > 7 ? p - 2 : p - 1, w = q * p - (p - L), X = i => Math.round((i + .5) * bw - w / 2), WW = Math.round(bw * B.length), me = B.findIndex(b => k >= b.a && k <= b.b), si = B.findIndex(b => b.a === s);
        let g = `<rect class="bs" x="0" y="${base}" width="${WW}" height="1"/>`;
        B.forEach((b, i) => {
          let d = ""; for (let j = 0; j < b.c; j++) d += `M${X(i) + j % q * p} ${base - 2 - L - Math.floor(j / q) * p}h${L}v${L}h${-L}z`;
          if (d) g += `<path class="${i === me ? "tu" : b.a >= s ? "su" : ""}" style="--i:${Math.min(i, 24)}" d="${d}"/>`;
        });
        // sufficienza: il bordo sinistro della prima colonna che vale almeno 18
        const sx = Math.round(si * bw), ch = fs * .6, T = ["sufficienza 18/30", "18/30"].find(t => t.length * ch + 6 < WW - sx || t.length * ch + 6 < sx) || "18/30", right = T.length * ch + 6 < WW - sx;
        g += `<line x1="${sx + .5}" x2="${sx + .5}" y1="0" y2="${base + 5}"/><text class="w" x="${sx + (right ? 6 : -6)}" y="${fs * .85}" style="text-anchor:${right ? "start" : "end"}">${T}</text>`;
        // tu: freccia a gradini sopra la colonna, o sull'asse se è vuota
        const mx = Math.round((me + .5) * bw), y = base - Math.ceil(B[me].c / q) * p - Math.round(4 * u), t = Math.max(3, Math.round(3 * u));
        g += `<path class="tu" style="--i:24" d="M${mx - Math.max(w / 2, 3 * t)} ${base}h${Math.max(w, 6 * t)}v${t}h${-Math.max(w, 6 * t)}z${[2.5, 1.5, .5].map((a, i) => `M${mx - a * t} ${y - (3 - i) * t}h${2 * a * t}v${t}h${-2 * a * t}z`).join("")}"/><text class="io w" x="${mx}" y="${y - 3 * t - 4 * u}">tu</text>`;
        // numeri dell'asse: prima il tuo, poi 0 e n, poi gli altri che ci stanno
        const step = [1, 2, 5, 10, 20, 25, 50, 100, 200].find(z => z * bw / B.g >= String(n).length * ch + 8) || n, put = [], at = z => { const i = B.findIndex(b => z >= b.a && z <= b.b); return z === k ? mx : (i + (z - B[i].a + .5) / (B[i].b - B[i].a + 1)) * bw; };
        for (const z of [k, 0, n, ...Array.from({ length: Math.floor(n / step) }, (_, i) => (i + 1) * step)]) {
          const x = at(z), h = String(z).length * ch / 2 + 3; if (put.some(o => Math.abs(o[0] - x) < o[1] + h)) continue;
          put.push([x, h]); g += `<text${z === k ? ' class="io"' : ""} x="${Math.round(x)}" y="${base + 6 * u + fs}">${z}</text>`;
        }
        g += `<text class="w" x="${WW}" y="${base + 8 * u + fs * 2.3}" style="text-anchor:end">risposte giuste</text>`;
        plot.innerHTML = `<svg width="${WW}" height="${Math.round(216 * u)}" aria-hidden="true">${g}</svg>`;
        plot.classList.toggle("nasce", !last); last = W;
      };
      say(1);
      // il disegno è in pixel dello schermo: si rifà quando cambia la larghezza
      if (window.ResizeObserver) new ResizeObserver(([e]) => { const W = Math.floor(e.contentRect.width); if (W > 40 && W !== last) draw(W); }).observe(plot); else requestAnimationFrame(() => draw(plot.clientWidth || 320));
      return el("figure", { class: "hist" }, cap, plot);
    }
    function scoreBox(r, qs) {
      const pct = r.n ? r.correct / r.n : 0, v = vote(r.correct, r.n), fact = (l, x) => el("div", {}, el("span", {}, l), el("b", {}, x));
      return el("div", { class: "score" },
        el("div", {}, el("div", { class: "vote" }, el("b", {}, String(v)), el("small", {}, "/30")),
          el("div", { class: "verdict" }, v >= 28 ? "Ottimo lavoro" : v >= 24 ? "Bene" : v >= 18 ? "Sufficiente" : "Da ripassare"),
          el("div", { class: "facts" }, fact("giuste", `${r.correct}/${r.n}`), fact("percentuale", Math.round(pct * 100) + "%"), fact(r.timeout ? "tempo scaduto" : "tempo", fmtT(r.secs)))), voteFig(r, v, qs));
    }
    function chiLine(qs, ok, n) {
      if (qs.length !== n) return null;   // domande tolte dal Test: le attese non si possono più calcolare (voteFig lo scrive)
      const c = chi2(qs, ok);
      if (!c) return null;
      const p = c.p < 0.001 ? "p < 0,001" : "p = " + num(c.p, 3);
      const msg = Math.abs(ok - c.E) < 0.5 ? "Hai fatto quanto ci si aspetta rispondendo a caso: ripassa questi argomenti con calma."
        : !c.better ? "Hai fatto meno di quanto ci si aspetterebbe rispondendo a caso: ripassa questi argomenti con calma."
        : c.p < 0.05 ? "Il risultato non si spiega col caso: conosci davvero questi argomenti." : "Non abbastanza da escludere che tu abbia tirato a indovinare: c'è margine per migliorare.";
      return el("div", { class: "chi2" },
        el("div", { class: "f" }, tex(`\\chi^2=\\sum\\frac{(O-E)^2}{E}=${num(c.x, 2).replace(",", "{,}")}`), el("span", { class: "pv" + (c.better && c.p < 0.05 ? " sig" : "") }, p),
          el("span", { class: "note" }, `attese a caso: ${num(c.E)} giuste`)),
        el("span", { class: "note" }, msg));
    }
    function outcome(r, items, saved, auto, back) {
      view = { rid: r.id };
      const wrong = items.filter(x => x.a !== x.q.answer), right = items.filter(x => x.a === x.q.answer);
      const h2 = el("h2", {}, back ? "Esito del quiz" : auto ? "Tempo scaduto" : "Quiz consegnato");
      paint([
        el("div", { class: "qhead" }, chiBadge(), el("div", {}, h2,
          el("small", {}, back ? fmtD(r.time) : saved ? "Risultato salvato" : "Risultato non salvato: controlla la connessione"))),
        el("div", { class: "box" }, scoreBox(r, items.map(x => x.q)), chiLine(items.map(x => x.q), r.correct, r.n)),
        wrong.length ? el("div", { class: "up4" }, advice(wrong.map(x => ({ q: x.q, w: 1 })), "In base agli errori di questo quiz, MILKeX ti consiglia di rileggere questi paragrafi.")) : null,
        wrong.length ? el("div", { class: "grp" }, "Da rivedere", el("i", {}, `${wrong.length} domand${wrong.length === 1 ? "a" : "e"}`)) : null,
        wrong.length ? stagger("", wrong.map(x => reviewCard(x.q, x.a))) : null,
        right.length ? el("details", { class: "rv up4" }, el("summary", {}, el("span", { class: "dot ok" }), `Risposte giuste (${right.length})`),
          ...right.map(x => reviewCard(x.q, x.a, true))) : null,
        el("div", { class: "row end up5" },
          el("button", { class: "btn", onclick: () => { tab = "res"; render(-1); toTop(); } }, "Tutti i risultati"),
          wrong.length ? el("button", { class: "btn", onclick: () => start(wrong.map(x => x.q), "errors") }, "Rifai solo le sbagliate") : null,
          el("button", { class: "btn pri", onclick: () => { tab = "new"; render(-1); toTop(); } }, "Nuovo quiz"))], h2);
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
        el("div", { class: "trend", style: "--n:" + last.length }, el("div", { class: "chart" }, el("div", { class: "th", style: "bottom:60%" }, el("span", {}, "18")),
          ...last.map((r, i) => el("i", { class: vote(r.correct, r.n) >= 18 ? "su" : null, title: `${vote(r.correct, r.n)}/30 · ${fmtD(r.time)}`, style: `height:${Math.max(4, vote(r.correct, r.n) / 30 * 100)}%;--i:${i}` }))),
        el("div", { class: "axis" }, el("span", {}, fmtD(last[0].time).split(" · ")[0]), el("span", {}, last.length === 1 ? "1 quiz" : `ultimi ${last.length} quiz`))));
      const list = R.slice().reverse().map(r => {
        const tps = r.mode === "errors" ? "Ripasso degli errori" : r.topics && r.topics.length ? r.topics.map(t => title(t)).join(", ") : "Tutto il programma";
        const v = vote(r.correct, r.n);
        const d = el("details", { class: "rv att" },
          el("summary", {}, el("span", { class: "dot " + (v >= 18 ? "ok" : "ko") }),
            el("div", { class: "grow" }, el("b", {}, fmtD(r.time)), el("div", { class: "note" }, `${tps} · ${r.correct}/${r.n} giuste · ${fmtT(r.secs)}` + (r.device === "telefono" ? " · telefono" : ""))),
            el("span", { class: "v" }, v + "/30")));
        let filled = false;
        d.addEventListener("toggle", () => {
          if (!d.open || filled) return; filled = true;
          const known = (r.answers || []).filter(a => byId.has(a.id));
          d.append(el("div", { class: "row" }, el("button", { class: "btn", type: "button", onclick: () => outcomeOf(r) }, "Apri l'esito e i consigli →")));
          const ko = known.filter(a => !a.ok); if (ko.length) d.append(el("div", { class: "up3" }, ...ko.map(a => reviewCard(byId.get(a.id), a.a))));
          const good = known.filter(a => a.ok);
          if (good.length) d.append(el("div", { class: "note up3" }, `Più ${good.length} rispost${good.length === 1 ? "a giusta" : "e giuste"}.`));
          if (known.length < (r.answers || []).length) d.append(el("div", { class: "note" }, "Alcune domande di questo quiz sono state tolte dal Test."));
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
        el("div", { class: "note" }, "Percentuale di risposte giuste per capitolo, su tutti i quiz svolti."),
        ...stat.map(s => el("div", { class: "gap" }, el("span", { class: "no" }, s.num ? "§" + s.num : ""), el("div", { class: "t" }, rich(title(s.name))),
          el("div", { class: "tr", title: `${s.ok} giuste su ${s.tot}` }, el("i", { class: s.acc < 0.6 ? "weak" : null, style: `width:${Math.round(s.acc * 100)}%` })),
          el("b", {}, Math.round(s.acc * 100) + "%"))));
      const adv = rev.length ? advice(rev.map(q => ({ q, w: hs.get(q.id).ko })), "Dai tuoi errori in tutti i quiz, i paragrafi degli appunti che conviene rileggere.") : null;
      const head = el("div", { class: "row up5" },
        el("div", { class: "grow" }, el("div", { class: "grp" }, "Domande da ripassare", el("i", {}, String(rev.length))),
          el("div", { class: "note" }, fixed ? `Hai già recuperato ${fixed} domand${fixed === 1 ? "a sbagliata" : "e sbagliate"} in passato.` : "Le domande che hai sbagliato l'ultima volta che le hai viste.")),
        rev.length ? el("button", { class: "btn pri", onclick: () => start(shuffle(rev).slice(0, 30), "errors") }, "Quiz sugli errori") : null);
      const byT = new Map();
      rev.forEach(q => { const k = q.topic || "Altro"; byT.has(k) || byT.set(k, []); byT.get(k).push(q); });
      const groups = T.filter(t => byT.has(t.name)).flatMap(t => [
        el("div", { class: "grp" }, t.num ? el("i", {}, "§" + t.num) : null, rich(title(t.name)), el("i", {}, String(byT.get(t.name).length))),
        ...byT.get(t.name).map(q => { const x = hs.get(q.id); const c = reviewCard(q, x.lastA), hd = c.querySelector(".rvh"); hd.insertBefore(el("span", { class: "mono" }, `×${x.ko}`), hd.querySelector(".rvx")); return c; })]);
      return el("div", {}, gaps, adv ? el("div", { class: "up4" }, adv) : null, head, ...(rev.length ? groups : [el("div", { class: "box note" }, "Nessuna domanda in sospeso: l'ultima volta le hai fatte tutte giuste.")]));
    }

    // ---------------------------------------------------------------- sezione Domande: vedere, correggere, aggiungere, eliminare
    let edFilter = "", edTopic = "", edOpen = null;
    function editView() {
      const T = topics(), list = el("div"), files = Q.map(q => q.file).filter(Boolean);
      const mainFile = files.sort((a, b) => files.filter(f => f === b).length - files.filter(f => f === a).length)[0] || "";
      const search = el("input", { type: "search", placeholder: "Cerca nel testo delle domande", "aria-label": "Cerca nel testo delle domande", value: edFilter });
      const sel = el("select", { "aria-label": "Capitolo" }, el("option", { value: "" }, "Tutti i capitoli"), ...T.map(t => el("option", { value: t.name }, (t.num ? t.num + ". " : "") + title(t.name))));
      sel.value = edTopic;
      const draw = () => {
        const f = edFilter.toLowerCase();
        const qs = Q.filter(q => (!edTopic || q.topic === edTopic) && (!f || (q.text + " " + q.options.join(" ") + " " + (q.explain || "")).toLowerCase().includes(f)));
        const order = new Map(T.map((t, i) => [t.name, i]));
        qs.sort((a, b) => (order.get(a.topic) ?? 99) - (order.get(b.topic) ?? 99) || (a.secPos ?? a.pos ?? 0) - (b.secPos ?? b.pos ?? 0));
        list.replaceChildren(
          ...(edOpen === "new" ? [row(null)] : []),
          ...qs.map(q => row(q)),
          qs.length ? null : el("div", { class: "box note up3" }, "Nessuna domanda con questi filtri."));
      };
      const addB = el("button", { class: "btn pri", type: "button", onclick: () => { edOpen = "new"; draw(); const t = list.querySelector("textarea"); t && t.focus(); } }, "+ Nuova domanda");
      // il tasto della riga di una domanda (o "Nuova domanda", se la riga non c'è): lì torna il focus quando l'elenco si ridisegna
      const rowB = id => list.querySelector(`.h[data-q="${CSS_ID(id)}"]`) || addB;
      search.oninput = () => { edFilter = search.value.trim(); draw(); };
      sel.onchange = () => { edTopic = sel.value; draw(); };
      function row(q) {
        const isNew = !q, open = isNew || edOpen === q.id;
        const r = el("div", { class: "qrow" + (open ? " open" : "") });
        if (!isNew) r.append(el("button", { class: "h", type: "button", "data-q": q.id, "aria-expanded": String(open), onclick: () => { edOpen = edOpen === q.id ? null : q.id; draw(); rowB(q.id).focus({ preventScroll: true }); } },
          el("span", { class: "no" }, q.num ? "§" + q.num : ""),
          el("span", { class: "qtype" }, q.type === "vf" ? "vero/falso" : q.options.some(isPlot) ? "grafico" : "multipla"),
          rich(q.text, "span", "t"), el("span", { class: "ed" }, open ? "chiudi" : "modifica")));
        if (open) r.append(form(q));
        return r;
      }
      function form(q0) {
        const q = q0 ? JSON.parse(JSON.stringify(q0)) : { type: "mc", topic: edTopic || (T[0] && T[0].name) || "Altro", text: "", options: ["", "", "", ""], answer: 0, explain: "", source: "" };
        const f = el("div", { class: "qf" });
        const err = el("div", { class: "err", role: "alert" }), fl = (t, x) => el("label", { class: "fl" }, el("span", {}, t), x);
        const topicSel = el("select", {}, ...T.map(t => el("option", { value: t.name }, (t.num ? t.num + ". " : "") + title(t.name))));
        if (!T.some(t => t.name === q.topic)) topicSel.append(el("option", { value: q.topic }, title(q.topic)));
        topicSel.value = q.topic;
        const typeSel = el("select", {}, el("option", { value: "mc" }, "Risposta multipla"), el("option", { value: "vf" }, "Vero o falso"));
        typeSel.value = q.type;
        const text = el("textarea", { rows: 3 }); text.value = q.text;
        const explain = el("textarea", { rows: 3 }); explain.value = q.explain || "";
        const source = el("input", { type: "text", placeholder: "es. appunti, oppure Libro — 3.2, p. 44" }); source.value = q.source || "";
        const oo = el("div", { class: "oo" }), leg = el("legend"), pv = el("div", { class: "pv" });
        const name = "ans" + Math.random().toString(36).slice(2, 7);
        const drawOpts = () => {
          if (q.type === "vf") { q.options = ["Vero", "Falso"]; if (q.answer > 1) q.answer = 0; }
          else if (q.options.length !== 4) q.options = (q.options.length === 2 && q.options[0] === "Vero" ? ["", "", "", ""] : q.options.concat(["", "", "", ""]).slice(0, 4));
          const vf = q.type === "vf";
          leg.textContent = vf ? "Risposta giusta" : "Risposte: il pallino segna quella giusta"; oo.classList.toggle("vf", vf);
          oo.replaceChildren(...q.options.flatMap((o, i) => {
            const rb = el("input", { type: "radio", name, title: vf ? null : "Risposta giusta", "aria-label": vf ? null : `La ${"ABCD"[i]} è giusta`, onchange: () => { q.answer = i; preview(); } }); rb.checked = q.answer === i;
            if (vf) return [el("label", {}, rb, o)];
            const inp = el("input", { type: "text", "aria-label": "Risposta " + "ABCD"[i], placeholder: `Risposta ${"ABCD"[i]} (anche $formule$ o plot:{…})` }); inp.value = o;
            inp.oninput = () => { q.options[i] = inp.value; preview(); };
            return [el("label", {}, rb, "ABCD"[i]), inp];
          }));
          preview();
        };
        const preview = () => {
          q.text = text.value; q.explain = explain.value;
          pv.replaceChildren(el("div", { class: "lbl" }, "Anteprima"), rich(q.text || "…", "div", "qtext"),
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
          const vuoti = [text, ...oo.querySelectorAll("input[type=text]")].filter(x => { const v = !x.value.trim(); v ? x.setAttribute("aria-invalid", "true") : x.removeAttribute("aria-invalid"); return v; });
          if (vuoti.length) { err.textContent = "Scrivi il testo della domanda e tutte le risposte."; return vuoti[0].focus(); }
          const t = T.find(x => x.name === q.topic);
          if (!q0 || q0.topic !== q.topic || q0.text !== q.text) { delete q.sec; delete q.secPos; delete q.num; q.pos = t ? t.pos : q.pos; }
          q.file = q.file || (t && t.file) || mainFile;
          if (!q0) { q.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); q.created = Date.now() / 1000; }
          const next = q0 ? Q.map(x => x.id === q0.id ? q : x) : Q.concat([q]);
          await commit(next, q0 ? "Domanda salvata" : "Domanda aggiunta", err, q.id);
        };
        const del = async () => {
          if (!(await ask("Eliminare questa domanda dal Test del χ²?", "Non comparirà più nei quiz e non si può annullare.", "Elimina", true))) return;
          await commit(Q.filter(x => x.id !== q0.id), "Domanda eliminata", err);
        };
        f.append(el("div", { class: "two" }, fl("Capitolo", topicSel), fl("Tipo", typeSel)),
          fl("Testo della domanda (formule tra $…$)", text),
          el("fieldset", {}, leg, oo),
          help,
          fl("Spiegazione (si legge dopo aver sbagliato)", explain),
          fl("Fonte", source), pv, err,
          el("div", { class: "row" }, q0 ? el("button", { class: "btn danger", type: "button", onclick: del }, "Elimina") : null, el("span", { class: "grow" }),
            el("button", { class: "btn", type: "button", onclick: () => { edOpen = null; draw(); rowB(q0 && q0.id).focus({ preventScroll: true }); } }, "Annulla"),
            el("button", { class: "btn pri", type: "button", onclick: save }, q0 ? "Salva" : "Aggiungi")));
        drawOpts();
        return f;
      }
      // un salvataggio alla volta; se non riesce il modulo resta aperto con ciò che è stato scritto e l'errore sopra i tasti
      let saving = false;
      async function commit(next, msg, err, id) {
        if (saving) return;
        saving = true; err.textContent = "";
        const bs = [...err.parentNode.querySelectorAll(".btn")]; bs.forEach(b => b.setAttribute("aria-disabled", "true"));
        try {
          const r = await src.saveQuestions(next);
          Q = r && Array.isArray(r.questions) ? r.questions : next;
          edOpen = null; flash(msg);
          const st = statsEl(); if (shell) { shell.stats.replaceWith(st); shell.stats = st; const c = shell.tabs.querySelector('button[data-k="edit"] b'); if (c) c.textContent = String(Q.length); }
          draw(); rowB(id).focus({ preventScroll: true });
        } catch (e) { err.textContent = "Non riesco a salvare: " + (e.message || e); }
        finally { saving = false; bs.forEach(b => b.removeAttribute("aria-disabled")); }
      }
      draw();
      return el("div", {},
        el("div", { class: "qtools" }, search, sel, addB),
        el("div", { class: "note" }, "Tocca una domanda per correggerla o eliminarla. Le modifiche valgono per i prossimi quiz, sul computer e sul telefono."),
        list);
    }
    // l'avviso della pagina che ospita il quiz (computer e telefono hanno il loro); altrimenti uno semplice
    function flash(msg) {
      if (typeof window.toast === "function") return window.toast(msg);
      const t = el("div", { class: "mxq flash", role: "status" }, msg);
      document.body.append(t); setTimeout(() => t.remove(), 2200);
    }

    box.append(el("div", { class: "empty note", role: "status" }, "Carico le domande…"));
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
      if (asking) { asking(false); return true; }   // con la conferma aperta "indietro" vuol dire Annulla
      if (view.running) { root.querySelector(".runtop .btn")?.click(); return true; }   // chiede conferma come "Esci"
      if (view.rid || tab !== "new") { tab = "new"; render(-1); const s = scroller(); s && s.scrollTo({ top: 0 }); return true; }
      return false;
    };
    return { back, dentro: () => !!(asking || view.running || view.rid || tab !== "new"), reload: () => src.load().then(d => { Q = d.questions || []; R = d.results || []; render(); }) };
  };
})();
