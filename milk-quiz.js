// Test del χ²: quiz a tempo sulle domande generate dall'AI per un progetto.
// Lo stesso file serve l'app sul computer (quiz.html) e MILKeX Mobile: cambia solo da dove si leggono e dove si salvano i dati.
//   MX_QUIZ(root, { load, saveResult, removeQuestion?, genUrl?, katex? })
//   load()       → { questions: [...], results: [...] }
//   saveResult(r) salva un quiz svolto; removeQuestion(id) toglie una domanda sbagliata (solo sul computer)
(function () {
  const KX_CDN = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/";
  const MACROS = { "\\ket": "\\left|#1\\right\\rangle", "\\bra": "\\left\\langle#1\\right|", "\\braket": "\\left\\langle#1\\middle|#2\\right\\rangle",
    "\\R": "\\mathbb{R}", "\\C": "\\mathbb{C}", "\\N": "\\mathbb{N}", "\\Z": "\\mathbb{Z}", "\\dd": "\\mathrm{d}",
    "\\abs": "\\left|#1\\right|", "\\comm": "\\left[#1,#2\\right]", "\\ave": "\\left\\langle#1\\right\\rangle", "\\ip": "\\left\\langle#1\\middle|#2\\right\\rangle",
    "\\mel": "\\left\\langle#1\\middle|#2\\middle|#3\\right\\rangle", "\\ketbra": "\\left|#1\\right\\rangle\\!\\left\\langle#2\\right|",
    "\\Id": "\\mathbb{I}", "\\Tr": "\\operatorname{Tr}", "\\ii": "i", "\\vp": "\\vec P", "\\vs": "\\vec\\sigma", "\\norm": "\\left\\|#1\\right\\|" };
  const TIMES = [30, 45, 60, 90], COUNTS = [5, 10, 20, 30];
  let kxP = null;
  function loadKatex(base) {
    if (window.katex) return Promise.resolve();
    if (kxP) return kxP;
    base = base || KX_CDN;
    kxP = new Promise(res => {
      const l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + "katex.min.css"; document.head.append(l);
      const s = document.createElement("script"); s.src = base + "katex.min.js"; s.onload = res; s.onerror = res; document.head.append(s);
      setTimeout(res, 6000);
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
  // testo con formule: $…$, $$…$$, \(…\), \[…\] con KaTeX; **grassetto** e *corsivo*
  function rich(text, tag = "span", cls) {
    const out = el(tag, cls ? { class: cls } : {});
    const parts = String(text || "").split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/g);
    for (const p of parts) {
      if (!p) continue;
      const m = /^(\$\$|\$|\\\(|\\\[)/.exec(p);
      if (m) {
        const disp = m[1] === "$$" || m[1] === "\\[";
        const src = p.slice(m[1].length, p.length - m[1].length);
        const s = el("span");
        try { katex.render(src, s, { throwOnError: false, displayMode: disp, macros: { ...MACROS } }); } catch { s.textContent = p; }
        out.append(s); continue;
      }
      const s = el("span", { html: esc(p).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*\s][^*]*?)\*/g, "<em>$1</em>").replace(/\n/g, "<br>") });
      out.append(s);
    }
    return out;
  }
  // titoli delle sezioni scritti in LaTeX: tiene le formule, toglie i comandi
  function title(t) {
    let x = String(t || "");
    for (let i = 0; i < 4; i++) x = x.replace(/\\(?:textbf|bf|emph|textit|it|nota|footnote|small|text[a-z]*)\{([^{}]*)\}/g, "$1");
    const parts = x.split(/(\$[^$]+\$)/g).map(p => p.startsWith("$") ? p : p.replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?\{([^{}]*)\}/g, "$1")
      .replace(/\\(?:quad|qquad|,|;|!)/g, " ").replace(/\\([&%#_])/g, "$1").replace(/\\[a-zA-Z]+\*?/g, "").replace(/[{}]/g, "").replace(/~/g, " "));
    return parts.join("").trim() || "Senza titolo";
  }
  const fmtT = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const fmtD = t => new Date(t * 1000).toLocaleDateString("it-IT", { day: "numeric", month: "short", year: "numeric" }) + " · " +
    new Date(t * 1000).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  const vote = (c, n) => n ? Math.round(30 * c / n) : 0;
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // test del χ² contro "tiro a indovinare": giuste osservate vs attese a caso (1/2 per vero/falso, 1/4 per le multiple), 1 grado di libertà
  function chi2(qs, ok) {
    let E = 0; qs.forEach(q => E += 1 / q.options.length);
    const n = qs.length, O = ok;
    if (!n || E <= 0 || E >= n) return null;
    const x = (O - E) ** 2 / E + ((n - O) - (n - E)) ** 2 / (n - E);
    const z = Math.sqrt(x / 2), t = 1 / (1 + 0.3275911 * z);   // erfc (Abramowitz–Stegun)
    const p = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z);
    return { x, p, better: O > E };
  }

  const CSS = `
.mxq{--ok:#2f9e6b;--ko:var(--danger,#c0392b);color:var(--text);max-width:980px;margin:0 auto;padding:0 0 3rem}
.mxq *{box-sizing:border-box}
.mxq .qhead{display:flex;align-items:center;gap:1rem;margin:0 0 1.25rem}
.mxq .chi{flex:none;width:3.25rem;height:3.25rem;border-radius:.85rem;display:grid;place-items:center;background:var(--panel2);border:1px solid var(--border);
  font:500 1.65rem/1 "Latin Modern Roman","lmroman10",Georgia,serif;color:var(--text)}
.mxq .chi sup{font-size:.55em;margin-left:.05em;color:var(--accent)}
.mxq .qhead h2{margin:0;font-size:1.45rem;font-weight:500}
.mxq .qhead small{display:block;color:var(--muted);font-size:.88rem;margin-top:.15rem}
.mxq .tabs{display:flex;gap:.25rem;border-bottom:1px solid var(--border);margin:0 0 1.25rem;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}
.mxq .tabs button{background:none;border:0;padding:.65rem .9rem;cursor:pointer;color:var(--muted);border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap;font-size:.95rem}
.mxq .tabs button.on{color:var(--text);border-color:var(--accent)}
.mxq .tabs b{font-weight:500;font-variant-numeric:tabular-nums;color:var(--muted);margin-left:.35rem;font-size:.82rem}
.mxq .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:.75rem;margin:0 0 1.25rem}
.mxq .stat{background:var(--panel);border:1px solid var(--border);border-radius:.85rem;padding:.9rem 1rem}
.mxq .stat span{display:block;color:var(--muted);font-size:.82rem}
.mxq .stat b{display:block;font-size:1.6rem;font-weight:500;font-variant-numeric:tabular-nums;margin-top:.2rem}
.mxq .box{background:var(--panel);border:1px solid var(--border);border-radius:1rem;padding:1.25rem}
.mxq .box + .box{margin-top:1rem}
.mxq h3{margin:0 0 .75rem;font-size:1.02rem;font-weight:500}
.mxq .lbl{color:var(--muted);font-size:.85rem;margin:1.1rem 0 .5rem}
.mxq .lbl:first-child{margin-top:0}
.mxq .chips{display:flex;flex-wrap:wrap;gap:.5rem}
.mxq .chip{display:inline-flex;align-items:center;gap:.5rem;padding:.45rem .8rem;border-radius:2rem;border:1px solid var(--border);background:var(--panel);cursor:pointer;font-size:.92rem;color:var(--text);text-align:left}
.mxq .chip i{font-style:normal;color:var(--muted);font-size:.8rem;font-variant-numeric:tabular-nums}
.mxq .chip.on{border-color:var(--accent);background:var(--accent-soft)}
.mxq .seg{display:inline-flex;border:1px solid var(--border);border-radius:.6rem;overflow:hidden}
.mxq .seg button{background:var(--panel);border:0;padding:.45rem .85rem;cursor:pointer;color:var(--text);font-variant-numeric:tabular-nums;font-size:.92rem}
.mxq .seg button + button{border-left:1px solid var(--border)}
.mxq .seg button.on{background:var(--accent-soft);color:var(--text);box-shadow:inset 0 -2px 0 var(--accent)}
.mxq .seg button:disabled{opacity:.4;cursor:default}
.mxq .row{display:flex;align-items:center;gap:.75rem;flex-wrap:wrap}
.mxq .end{justify-content:flex-end}
.mxq .btn{display:inline-flex;align-items:center;gap:.45rem;border:1px solid var(--border);background:var(--panel);color:var(--text);border-radius:.6rem;padding:.55rem 1rem;cursor:pointer;font-size:.94rem}
.mxq .btn:hover{border-color:var(--accent)}
.mxq .btn.pri{background:var(--accent);border-color:var(--accent);color:#fff}
.mxq .btn.pri:hover{filter:brightness(1.06)}
.mxq .btn.big{padding:.75rem 1.4rem;font-size:1rem}
.mxq .btn:disabled{opacity:.45;cursor:default}
.mxq .note{color:var(--muted);font-size:.88rem}
.mxq .empty{text-align:center;padding:2.5rem 1rem}
.mxq .empty .chi{margin:0 auto 1rem;width:4rem;height:4rem;font-size:2rem}
.mxq .empty p{color:var(--muted);max-width:30rem;margin:.5rem auto 1.25rem}
/* svolgimento */
.mxq .run{max-width:760px;margin:0 auto}
.mxq .runtop{display:flex;align-items:center;gap:1rem;margin:0 0 .75rem}
.mxq .runtop .n{color:var(--muted);font-variant-numeric:tabular-nums;font-size:.92rem}
.mxq .clock{margin-left:auto;font:500 1.15rem/1 ui-monospace,"Geist Mono","GeistMono",Consolas,monospace;font-variant-numeric:tabular-nums;padding:.4rem .7rem;border-radius:.5rem;border:1px solid var(--border);background:var(--panel)}
.mxq .clock.low{color:var(--ko);border-color:var(--ko)}
.mxq .bar{height:4px;border-radius:2px;background:var(--panel2);overflow:hidden;margin:0 0 1.25rem}
.mxq .bar i{display:block;height:100%;background:var(--accent);transition:width .3s}
.mxq .qcard{background:var(--panel);border:1px solid var(--border);border-radius:1rem;padding:1.5rem}
.mxq .qtopic{color:var(--muted);font-size:.85rem;margin:0 0 .6rem;display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
.mxq .qtype{font-size:.75rem;border:1px solid var(--border);border-radius:.35rem;padding:.08rem .4rem}
.mxq .qtext{font-size:1.12rem;line-height:1.55;margin:0 0 1.25rem}
.mxq .opts{display:grid;gap:.6rem}
.mxq .opts.vf{grid-template-columns:1fr 1fr}
.mxq .opt{display:flex;align-items:flex-start;gap:.75rem;width:100%;text-align:left;padding:.85rem 1rem;border-radius:.75rem;border:1px solid var(--border);background:var(--panel);color:var(--text);cursor:pointer;font-size:1rem;line-height:1.45}
.mxq .opt:hover{border-color:var(--accent)}
.mxq .opt .k{flex:none;width:1.6rem;height:1.6rem;border-radius:50%;border:1px solid var(--border);display:grid;place-items:center;font-size:.8rem;color:var(--muted);margin-top:-.05rem}
.mxq .opt.on{border-color:var(--accent);background:var(--accent-soft)}
.mxq .opt.on .k{background:var(--accent);border-color:var(--accent);color:#fff}
.mxq .opts.vf .opt{justify-content:center;font-size:1.05rem}
.mxq .nav{display:flex;flex-wrap:wrap;gap:.35rem;margin:1.25rem 0}
.mxq .nav button{width:2rem;height:2rem;border-radius:.45rem;border:1px solid var(--border);background:var(--panel);color:var(--muted);cursor:pointer;font-size:.8rem;font-variant-numeric:tabular-nums}
.mxq .nav button.done{background:var(--panel2);color:var(--text)}
.mxq .nav button.cur{border-color:var(--accent);color:var(--text)}
/* esito */
.mxq .score{display:grid;grid-template-columns:auto 1fr;gap:1.5rem;align-items:center}
.mxq .ring{width:9rem;height:9rem;position:relative}
.mxq .ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.mxq .ring div{position:absolute;inset:0;display:grid;place-items:center;text-align:center}
.mxq .ring b{display:block;font-size:2.1rem;font-weight:500;font-variant-numeric:tabular-nums;line-height:1}
.mxq .ring small{color:var(--muted);font-size:.8rem}
.mxq .facts{display:grid;grid-template-columns:repeat(3,auto);gap:.25rem 1.75rem;justify-content:start}
.mxq .facts span{color:var(--muted);font-size:.82rem}
.mxq .facts b{font-size:1.2rem;font-weight:500;font-variant-numeric:tabular-nums}
.mxq .chi2{margin-top:1rem;padding:.75rem .9rem;border-radius:.6rem;background:var(--panel2);font-size:.9rem;line-height:1.5}
.mxq .chi2 code{font-family:ui-monospace,"Geist Mono",Consolas,monospace;font-size:.88rem}
.mxq .rv{border:1px solid var(--border);border-radius:.85rem;padding:1rem 1.1rem;background:var(--panel)}
.mxq .rv + .rv{margin-top:.6rem}
.mxq .rv .qtext{font-size:1rem;margin:.1rem 0 .7rem}
.mxq .rvh{display:flex;align-items:center;gap:.5rem;font-size:.82rem;color:var(--muted);margin-bottom:.35rem}
.mxq .dot{width:.55rem;height:.55rem;border-radius:50%;flex:none;background:var(--muted)}
.mxq .dot.ok{background:var(--ok)}.mxq .dot.ko{background:var(--ko)}
.mxq .ans{display:grid;gap:.3rem;font-size:.95rem}
.mxq .ans div{display:flex;gap:.5rem;align-items:baseline}
.mxq .ans em{font-style:normal;color:var(--muted);font-size:.82rem;flex:none;width:6.5rem}
.mxq .ans .bad{color:var(--ko);text-decoration:line-through;text-decoration-thickness:1px}
.mxq .ans .good{color:var(--ok)}
.mxq .why{margin-top:.7rem;padding:.7rem .85rem;border-left:2px solid var(--accent);background:var(--panel2);border-radius:0 .5rem .5rem 0;font-size:.94rem;line-height:1.55}
.mxq .why small{display:block;color:var(--muted);font-size:.8rem;margin-top:.35rem}
.mxq .rvx{margin-left:auto;background:none;border:0;color:var(--muted);cursor:pointer;font-size:.8rem;text-decoration:underline}
.mxq details.rv summary{cursor:pointer;list-style:none;display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}
.mxq details.rv summary::-webkit-details-marker{display:none}
.mxq details.rv[open] summary{margin-bottom:.8rem}
.mxq .att b{font-variant-numeric:tabular-nums;font-weight:500}
.mxq .att .v{margin-left:auto;font-size:1.15rem;font-variant-numeric:tabular-nums}
.mxq .spark{display:flex;align-items:flex-end;gap:3px;height:4.5rem;margin:.25rem 0 .4rem}
.mxq .spark i{flex:1;max-width:1.4rem;background:var(--border);border-radius:3px 3px 0 0;min-height:3px}
.mxq .spark i.last{background:var(--accent)}
.mxq .axis{display:flex;justify-content:space-between;color:var(--muted);font:.75rem ui-monospace,Consolas,monospace}
.mxq .gap{display:grid;grid-template-columns:minmax(0,1fr) 9rem 3.2rem;gap:.75rem;align-items:center;padding:.55rem 0;border-top:1px solid var(--border)}
.mxq .gap:first-of-type{border-top:0}
.mxq .gap .t{min-width:0;overflow:hidden;text-overflow:ellipsis}
.mxq .gap .tr{height:6px;border-radius:3px;background:var(--border);overflow:hidden}
.mxq .gap .tr i{display:block;height:100%;background:var(--muted)}
.mxq .gap .tr i.weak{background:var(--ko)}
.mxq .gap b{text-align:right;font-weight:500;font-variant-numeric:tabular-nums;font-size:.92rem}
.mxq .grp{margin:1.4rem 0 .6rem;font-size:.95rem;font-weight:500;display:flex;gap:.5rem;align-items:baseline}
.mxq .grp i{font-style:normal;color:var(--muted);font-size:.82rem;font-weight:400}
@media (max-width:640px){
  .mxq .stats{gap:.5rem}.mxq .stat{padding:.7rem .75rem}.mxq .stat b{font-size:1.3rem}
  .mxq .box{padding:1rem}.mxq .qcard{padding:1.1rem}.mxq .qtext{font-size:1.05rem}
  .mxq .score{grid-template-columns:1fr;justify-items:center;text-align:center}.mxq .facts{justify-content:center}
  .mxq .gap{grid-template-columns:minmax(0,1fr) 5rem 2.8rem}
  .mxq .ans em{width:5.2rem}
}`;

  window.MX_QUIZ = function (root, src) {
    if (!document.getElementById("mxq-css")) document.head.append(el("style", { id: "mxq-css" }, CSS));
    let Q = [], R = [], tab = "new", timer = 0;
    const pref = (() => { try { return JSON.parse(localStorage.getItem("mxq.pref") || "{}"); } catch { return {}; } })();
    const savePref = () => { try { localStorage.setItem("mxq.pref", JSON.stringify(pref)); } catch { } };
    pref.count = pref.count || 10; pref.secs = pref.secs || 45; pref.types = pref.types || "all";
    let picked = new Set();   // argomenti scelti (vuoto = tutto il programma)
    const box = el("div", { class: "mxq" });
    root.replaceChildren(box);
    const chiBadge = () => el("div", { class: "chi", "aria-hidden": "true", html: "<span>χ<sup>2</sup></span>" });

    function topics() {
      const m = new Map();
      for (const q of Q) {
        const k = q.topic || "Altro";
        if (!m.has(k)) m.set(k, { name: k, n: 0, pos: q.pos ?? 1e9, file: q.file || "" });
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

    function header(sub) {
      const avg = R.length ? R.reduce((s, r) => s + vote(r.correct, r.n), 0) / R.length : null;
      return [
        el("div", { class: "qhead" }, chiBadge(), el("div", {}, el("h2", {}, "Test del χ²"), el("small", {}, sub || "Quiz a tempo sugli argomenti del progetto"))),
        el("div", { class: "stats" },
          el("div", { class: "stat" }, el("span", {}, "Domande"), el("b", {}, String(Q.length))),
          el("div", { class: "stat" }, el("span", {}, "Quiz svolti"), el("b", {}, String(R.length))),
          el("div", { class: "stat" }, el("span", {}, "Voto medio"), el("b", {}, avg == null ? "—" : avg.toFixed(1).replace(".", ",") + "/30"))),
        el("div", { class: "tabs", role: "tablist" }, ...[["new", "Nuovo quiz"], ["res", "Risultati", R.length], ["err", "Errori", toReview().length]].map(([k, l, n]) =>
          el("button", { class: tab === k ? "on" : null, role: "tab", onclick: () => { tab = k; render(); } }, l, n ? el("b", {}, String(n)) : null)))];
    }
    function render() {
      clearInterval(timer);
      if (!Q.length) return box.replaceChildren(...header().slice(0, 1), emptyState());
      const view = tab === "res" ? resultsView() : tab === "err" ? errorsView() : newView();
      box.replaceChildren(...header(), view);
    }
    function emptyState() {
      return el("div", { class: "box empty" }, chiBadge(), el("h3", {}, "Ancora nessuna domanda"),
        el("p", {}, src.genUrl
          ? "Le domande le scrive Claude a partire dai tuoi appunti e dalla biblioteca di MILKeX: scegli un capitolo e quante domande vuoi."
          : "Le domande si creano con MILKeX sul computer, dal Test del χ² negli strumenti AI. Appena le aggiungi compaiono anche qui."),
        src.genUrl ? el("a", { class: "btn pri big", href: src.genUrl }, "Genera le domande") : null);
    }

    // ---------------------------------------------------------------- nuovo quiz
    function newView() {
      const T = topics();
      const pool = () => Q.filter(q => (!picked.size || picked.has(q.topic || "Altro")) && (pref.types === "all" || q.type === pref.types));
      const wrap = el("div");
      const draw = () => {
        const P = pool(), cnt = pref.count !== "all" && pref.count > P.length && pref.count !== COUNTS[0] ? "all" : pref.count;
        const n = Math.min(cnt === "all" ? P.length : cnt, P.length);
        const avg = P.length ? P.reduce((s, q) => s + (q.type === "vf" ? pref.secs / 2 : pref.secs), 0) / P.length : 0;
        const secs = Math.round(avg * n);
        const chip = (label, on, fn, count) => el("button", { class: "chip" + (on ? " on" : ""), onclick: fn }, label, count != null ? el("i", {}, String(count)) : null);
        const seg = (items, cur, fn) => el("div", { class: "seg" }, ...items.map(([v, l, dis]) => el("button", { class: cur === v ? "on" : null, disabled: dis || null, onclick: () => fn(v) }, l)));
        const tl = (t) => { const s = rich(title(t.name)); return s; };
        wrap.replaceChildren(el("div", { class: "box" },
          el("div", { class: "lbl" }, "Argomenti"),
          el("div", { class: "chips" },
            chip("Tutto il programma", !picked.size, () => { picked.clear(); draw(); }, Q.length),
            ...T.map(t => chip(tl(t), picked.has(t.name), () => { picked.has(t.name) ? picked.delete(t.name) : picked.add(t.name); draw(); }, t.n))),
          el("div", { class: "lbl" }, "Tipo di domande"),
          seg([["all", "Tutte"], ["vf", "Vero o falso"], ["mc", "Risposta multipla"]], pref.types, v => { pref.types = v; savePref(); draw(); }),
          el("div", { class: "lbl" }, "Quante domande"),
          seg([...COUNTS.map(c => [c, String(c), c > P.length && c !== COUNTS[0]]), ["all", `Tutte (${P.length})`]], cnt, v => { pref.count = v; savePref(); draw(); }),
          el("div", { class: "lbl" }, "Tempo per domanda"),
          seg(TIMES.map(t => [t, t + " s"]), pref.secs, v => { pref.secs = v; savePref(); draw(); }),
          el("div", { class: "note", style: "margin-top:.4rem" }, "Le vero o falso valgono metà tempo. Il tempo è unico per tutto il quiz: puoi tornare indietro e cambiare risposta finché non consegni."),
          el("div", { class: "row end", style: "margin-top:1.25rem" },
            el("span", { class: "note" }, n ? `${n} domande · ${fmtT(secs)} minuti` : "Nessuna domanda con questi filtri"),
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
      const t0 = Date.now();
      let cur = 0, over = false;
      const clock = el("div", { class: "clock", role: "timer" }), fill = el("i"), card = el("div"), nav = el("div", { class: "nav" });
      const left = () => limit - (Date.now() - t0) / 1000;
      const tick = () => { const l = left(); clock.textContent = fmtT(l); clock.classList.toggle("low", l < 30); if (l <= 0) finish(true); };
      const show = () => {
        const it = items[cur], q = it.q, vf = q.type === "vf";
        fill.style.width = (items.filter(x => x.a != null).length / items.length * 100) + "%";
        card.replaceChildren(el("div", { class: "qcard" },
          el("div", { class: "qtopic" }, el("span", { class: "qtype" }, vf ? "Vero o falso" : "Risposta multipla"), rich(title(q.topic))),
          rich(q.text, "div", "qtext"),
          el("div", { class: "opts" + (vf ? " vf" : "") }, ...it.order.map((oi, k) => el("button", { class: "opt" + (it.a === oi ? " on" : ""), onclick: () => {
            it.a = oi; show();
            if (cur < items.length - 1) setTimeout(() => { if (!over && items[cur] === it) { cur++; show(); } }, 260);
          } }, vf ? null : el("span", { class: "k" }, "ABCD"[k] || k + 1), rich(q.options[oi]))))));
        nav.replaceChildren(...items.map((x, k) => el("button", { class: (x.a != null ? "done" : "") + (k === cur ? " cur" : ""), "aria-label": "Domanda " + (k + 1), onclick: () => { cur = k; show(); } }, String(k + 1))));
        prev.disabled = cur === 0; next.disabled = cur === items.length - 1;
        num.textContent = `Domanda ${cur + 1} di ${items.length}`;
      };
      const prev = el("button", { class: "btn", onclick: () => { cur--; show(); } }, "Indietro");
      const next = el("button", { class: "btn", onclick: () => { cur++; show(); } }, "Avanti");
      const num = el("span", { class: "n" });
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
        else if (/^[1-4a-dA-D]$/.test(e.key)) {
          const k = /\d/.test(e.key) ? +e.key - 1 : "abcd".indexOf(e.key.toLowerCase());
          if (k < it.order.length) { it.a = it.order[k]; show(); if (cur < items.length - 1) setTimeout(() => { if (!over && items[cur] === it) { cur++; show(); } }, 260); }
        } else if (it.q.type === "vf" && /^[vVfF]$/.test(e.key)) { it.a = /v/i.test(e.key) ? 0 : 1; show(); }
      };
      document.addEventListener("keydown", keys);
      box.replaceChildren(el("div", { class: "run" },
        el("div", { class: "runtop" }, el("button", { class: "btn", onclick: async () => { if (await ask("Abbandoni il quiz? Le risposte date finora non verranno salvate.")) { over = true; document.removeEventListener("keydown", keys); render(); } } }, "Esci"),
          num, clock),
        el("div", { class: "bar" }, fill), card, nav,
        el("div", { class: "row" }, prev, next, el("span", { style: "flex:1" }), el("button", { class: "btn pri", onclick: () => finish(false) }, "Consegna"))));
      show(); tick(); timer = setInterval(tick, 250);
    }
    function ask(msg) {
      return new Promise(res => {
        const bg = el("div", { style: "position:fixed;inset:0;z-index:9999;background:rgba(10,6,18,.55);display:grid;place-items:center;padding:1rem" });
        const done = v => { bg.remove(); res(v); };
        bg.append(el("div", { class: "mxq", style: "max-width:26rem;padding:0;margin:0" }, el("div", { class: "box" }, el("p", { style: "margin:0 0 1rem;line-height:1.5" }, msg),
          el("div", { class: "row end" }, el("button", { class: "btn", onclick: () => done(false) }, "Annulla"), el("button", { class: "btn pri", onclick: () => done(true) }, "Sì")))));
        bg.addEventListener("click", e => { if (e.target === bg) done(false); });
        document.body.append(bg);
      });
    }

    // ---------------------------------------------------------------- esito e revisione
    function reviewCard(q, a, open) {
      const ok = a === q.answer, blank = a == null;
      const c = el("div", { class: "rv" },
        el("div", { class: "rvh" }, el("span", { class: "dot " + (ok ? "ok" : "ko") }), ok ? "Giusta" : blank ? "Senza risposta" : "Sbagliata", el("span", {}, "·"), rich(title(q.topic)),
          src.removeQuestion ? el("button", { class: "rvx", title: "Togli questa domanda dal Test (per esempio se è ambigua o sbagliata)", onclick: async e => {
            if (!(await ask("Togliere questa domanda dal Test del χ²? Non comparirà più nei quiz."))) return;
            try { await src.removeQuestion(q.id); Q = Q.filter(x => x.id !== q.id); e.target.closest(".rv").remove(); } catch (er) { alert(er.message || "Non riesco a toglierla"); }
          } }, "Togli la domanda") : null),
        rich(q.text, "div", "qtext"),
        el("div", { class: "ans" },
          !ok && !blank ? el("div", {}, el("em", {}, "La tua risposta"), rich(q.options[a], "span", "bad")) : null,
          el("div", {}, el("em", {}, ok ? "Risposta" : "Risposta giusta"), rich(q.options[q.answer], "span", "good"))),
        q.explain && (!ok || open) ? el("div", { class: "why" }, rich(q.explain), q.source ? el("small", {}, "Fonte: " + q.source) : null) : null);
      return c;
    }
    function scoreBox(r) {
      const pct = r.n ? r.correct / r.n : 0, v = vote(r.correct, r.n), C = 2 * Math.PI * 52;
      return el("div", { class: "score" },
        el("div", { class: "ring", html: `<svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="none" stroke="var(--panel2)" stroke-width="9"/><circle cx="60" cy="60" r="52" fill="none" stroke="${v >= 18 ? "var(--accent)" : "var(--ko)"}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C * pct} ${C}"/></svg><div><span><b>${v}</b><small>/30</small></span></div>` }),
        el("div", {},
          el("h3", { style: "font-size:1.25rem;margin-bottom:1rem" }, v >= 28 ? "Ottimo lavoro" : v >= 24 ? "Bene" : v >= 18 ? "Sufficiente" : "Da ripassare"),
          el("div", { class: "facts" },
            el("span", {}, "Giuste"), el("span", {}, "Percentuale"), el("span", {}, "Tempo"),
            el("b", {}, `${r.correct}/${r.n}`), el("b", {}, Math.round(pct * 100) + "%"), el("b", {}, fmtT(r.secs) + (r.timeout ? " (scaduto)" : "")))));
    }
    function chiLine(qs, ok) {
      const c = chi2(qs, ok);
      if (!c) return null;
      const p = c.p < 0.001 ? "p < 0,001" : "p = " + c.p.toFixed(3).replace(".", ",");
      const msg = !c.better ? "Hai fatto meno di quanto ci si aspetterebbe rispondendo a caso: ripassa questi argomenti con calma."
        : c.p < 0.05 ? "Il risultato non si spiega col caso: conosci davvero questi argomenti." : "Non abbastanza da escludere che tu abbia tirato a indovinare: c'è margine per migliorare.";
      return el("div", { class: "chi2" }, el("code", {}, `χ² = ${c.x.toFixed(2).replace(".", ",")}, ${p}`), " — test contro le risposte date a caso. ", msg);
    }
    function outcome(r, items, saved, auto) {
      const wrong = items.filter(x => x.a !== x.q.answer), right = items.filter(x => x.a === x.q.answer);
      box.replaceChildren(
        el("div", { class: "qhead" }, chiBadge(), el("div", {}, el("h2", {}, auto ? "Tempo scaduto" : "Quiz consegnato"), el("small", {}, saved ? "Risultato salvato" : "Risultato non salvato: controlla la connessione"))),
        el("div", { class: "box" }, scoreBox(r), chiLine(items.map(x => x.q), r.correct)),
        wrong.length ? el("div", { class: "grp" }, "Da rivedere", el("i", {}, `${wrong.length} domand${wrong.length === 1 ? "a" : "e"}`)) : null,
        ...wrong.map(x => reviewCard(x.q, x.a)),
        right.length ? el("details", { class: "rv", style: "margin-top:1rem" }, el("summary", {}, el("span", { class: "dot ok" }), `Risposte giuste (${right.length})`),
          ...right.map(x => reviewCard(x.q, x.a, true))) : null,
        el("div", { class: "row end", style: "margin-top:1.25rem" },
          el("button", { class: "btn", onclick: () => { tab = "res"; render(); } }, "Tutti i risultati"),
          wrong.length ? el("button", { class: "btn", onclick: () => start(wrong.map(x => x.q), "errors") }, "Rifai solo le sbagliate") : null,
          el("button", { class: "btn pri", onclick: () => { tab = "new"; render(); } }, "Nuovo quiz")));
      window.scrollTo && window.scrollTo({ top: 0 });
      if (box.parentElement && box.parentElement.scrollTo) box.parentElement.scrollTo({ top: 0 });
    }

    // ---------------------------------------------------------------- risultati precedenti
    function resultsView() {
      if (!R.length) return el("div", { class: "box empty" }, el("h3", {}, "Nessun quiz svolto"), el("p", {}, "Qui troverai il voto e la revisione di ogni quiz, dal computer e dal telefono."));
      const byId = new Map(Q.map(q => [q.id, q]));
      const last = R.slice(-24), mx = 30;
      const chart = el("div", { class: "box" }, el("h3", {}, "Andamento del voto"),
        el("div", { class: "spark" }, ...last.map((r, i) => el("i", { class: i === last.length - 1 ? "last" : null, title: `${vote(r.correct, r.n)}/30 · ${fmtD(r.time)}`, style: `height:${Math.max(4, vote(r.correct, r.n) / mx * 100)}%` }))),
        el("div", { class: "axis" }, el("span", {}, fmtD(last[0].time).split(" · ")[0]), el("span", {}, `ultimi ${last.length} quiz`)));
      const list = R.slice().reverse().map(r => {
        const tps = r.mode === "errors" ? "Ripasso degli errori" : r.topics && r.topics.length ? r.topics.map(t => title(t)).join(", ") : "Tutto il programma";
        const d = el("details", { class: "rv att" },
          el("summary", {}, el("span", { class: "dot " + (vote(r.correct, r.n) >= 18 ? "ok" : "ko") }),
            el("div", {}, el("b", {}, fmtD(r.time)), el("div", { class: "note" }, `${tps} · ${r.correct}/${r.n} giuste · ${fmtT(r.secs)}` + (r.device === "telefono" ? " · telefono" : ""))),
            el("span", { class: "v" }, vote(r.correct, r.n) + "/30")));
        let filled = false;
        d.addEventListener("toggle", () => {
          if (!d.open || filled) return; filled = true;
          const known = (r.answers || []).filter(a => byId.has(a.id));
          d.append(...known.filter(a => !a.ok).map(a => reviewCard(byId.get(a.id), a.a)));
          const good = known.filter(a => a.ok);
          if (good.length) d.append(el("div", { class: "note", style: "margin-top:.6rem" }, `Più ${good.length} rispost${good.length === 1 ? "a giusta" : "e giuste"}.`));
          if (known.length < (r.answers || []).length) d.append(el("div", { class: "note", style: "margin-top:.3rem" }, "Alcune domande di questo quiz sono state tolte dal Test."));
        });
        return d;
      });
      return el("div", {}, chart, el("div", { class: "grp" }, "Tutti i quiz", el("i", {}, String(R.length))), ...list);
    }

    // ---------------------------------------------------------------- errori e lacune
    function errorsView() {
      const hs = history(), T = topics();
      const stat = T.map(t => {
        let ok = 0, ko = 0;
        Q.filter(q => (q.topic || "Altro") === t.name).forEach(q => { const x = hs.get(q.id); if (x) { ok += x.ok; ko += x.ko; } });
        return { ...t, ok, ko, tot: ok + ko, acc: ok + ko ? ok / (ok + ko) : null };
      }).filter(s => s.tot);
      if (!stat.length) return el("div", { class: "box empty" }, el("h3", {}, "Ancora nessun dato"), el("p", {}, "Dopo il primo quiz qui vedrai gli argomenti dove sbagli di più e le domande da ripassare."));
      stat.sort((a, b) => a.acc - b.acc);
      const rev = toReview(), fixed = Q.filter(q => { const x = hs.get(q.id); return x && x.ko && x.last === true; }).length;
      const gaps = el("div", { class: "box" }, el("h3", {}, "Dove sbagli di più"),
        el("div", { class: "note", style: "margin:-.4rem 0 .6rem" }, "Percentuale di risposte giuste per argomento, su tutti i quiz svolti."),
        ...stat.map(s => el("div", { class: "gap" }, el("div", { class: "t" }, rich(title(s.name))),
          el("div", { class: "tr", title: `${s.ok} giuste su ${s.tot}` }, el("i", { class: s.acc < 0.6 ? "weak" : null, style: `width:${Math.round(s.acc * 100)}%` })),
          el("b", {}, Math.round(s.acc * 100) + "%"))));
      const head = el("div", { class: "row", style: "margin:1.4rem 0 .4rem" },
        el("div", { style: "flex:1" }, el("div", { class: "grp", style: "margin:0" }, "Domande da ripassare", el("i", {}, String(rev.length))),
          el("div", { class: "note" }, fixed ? `Hai già recuperato ${fixed} domand${fixed === 1 ? "a sbagliata" : "e sbagliate"} in passato.` : "Le domande che hai sbagliato l'ultima volta che le hai viste.")),
        rev.length ? el("button", { class: "btn pri", onclick: () => start(shuffle(rev).slice(0, 30), "errors") }, "Quiz sugli errori") : null);
      const byT = new Map();
      rev.forEach(q => { const k = q.topic || "Altro"; byT.has(k) || byT.set(k, []); byT.get(k).push(q); });
      const groups = T.filter(t => byT.has(t.name)).flatMap(t => [
        el("div", { class: "grp" }, rich(title(t.name)), el("i", {}, String(byT.get(t.name).length))),
        ...byT.get(t.name).map(q => { const x = hs.get(q.id); const c = reviewCard(q, x.lastA), hd = c.querySelector(".rvh"); hd.insertBefore(el("span", {}, `· sbagliata ${x.ko} ${x.ko === 1 ? "volta" : "volte"}`), hd.querySelector(".rvx")); return c; })]);
      return el("div", {}, gaps, head, ...(rev.length ? groups : [el("div", { class: "box note" }, "Nessuna domanda in sospeso: l'ultima volta le hai fatte tutte giuste.")]));
    }

    box.append(el("div", { class: "note", style: "padding:2rem 0;text-align:center" }, "Carico le domande…"));
    Promise.all([src.load(), loadKatex(src.katex)]).then(([d]) => {
      Q = (d.questions || []).filter(q => q && q.text && Array.isArray(q.options));
      R = (d.results || []).slice().sort((a, b) => a.time - b.time);
      render();
    }).catch(e => box.replaceChildren(el("div", { class: "box empty" }, el("h3", {}, "Non riesco a caricare il Test"), el("p", {}, e.message || String(e)))));
    return { reload: () => src.load().then(d => { Q = d.questions || []; R = d.results || []; render(); }) };
  };
})();
