// MILKeX: preparazione all'esame. La mappa degli argomenti con tre spunte (Teoria, Esercizi, Rivedi), condivisa con MILKeX Mobile.
//   MX_ESAME(root, { load, save, openSection?, openQuiz?, katex?, toast? })
//   load() → { titoli, stato, risultati }; titoli: da MX_ESAME.titoli(main, read); stato: già unito con MX_ESAME.unisci
//   save(pezzo) salva solo ciò che è cambiato. Chi aggiunge o toglie una spunta è sempre la persona: i risultati del test si leggono e basta
// Stato: { data: { v: "2027-01-21", s }, a: { chiave: { n, c, t, e, r, x, m, d, s } } }; s: quando è cambiato (ms). Ogni dispositivo scrive
// il suo file e per ogni argomento vale la voce più recente, così computer e telefono non si sovrascrivono.
(function () {
  const LIV = { part: 0, chapter: 1, section: 2, subsection: 3 }, TESTA = /^\s*\\(part|chapter|section|subsection)(\*?)\s*(?:\[[^\]]*\])?\{(.*)/;
  const graffa = s => { let n = 1, i = 0; for (; i < s.length && n; i++) { if (s[i] === "\\") i++; else if (s[i] === "{") n++; else if (s[i] === "}") n--; } return n ? s : s.slice(0, i - 1); };
  // titolo LaTeX → testo con al più formule fra $…$
  function titolo(t) {
    for (let i = 0; i < 4; i++) t = t.replace(/\\texorpdfstring\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, "$1");
    return t.split(/(\$[^$]*\$)/).map((p, i) => i % 2 ? p : p.replace(/\\label\{[^}]*\}|\\(?:footnote|index)\{[^}]*\}/g, "").replace(/\\textcolor\{[^}]*\}/g, "").replace(/\\(?:large|small|bfseries|itshape|normalfont|protect|boldmath)\b\s*/g, "")
      .replace(/\\[a-zA-Z]+\*?\s*\{/g, "{").replace(/\\([&%#_$])/g, "$1").replace(/\\[,;! ]|~/g, " ").replace(/[{}]/g, "").replace(/---?/g, "–").replace(/``|''/g, "\"").replace(/`/g, "‘").replace(/'/g, "’")).join("").replace(/\s+/g, " ").trim();
  }
  const norma = s => titolo(String(s || "")).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, " ").trim();
  // tutti i titoli degli appunti, seguendo \input e \include: [{ file, line, liv, st, n }]
  async function titoli(main, read) {
    const out = [], visti = new Set();
    const leggi = async (file, prof) => {
      if (prof > 5 || visti.has(file)) return; visti.add(file);
      const t = await read(file); if (t == null) return prof ? false : undefined;
      if (!prof) out.mac = Object.fromEntries([...t.split("\\begin{document}")[0].matchAll(/^\s*\\(?:re)?newcommand\*?\s*\{?(\\[a-zA-Z]+)\}?(?:\[\d\])?\{(.*)/gm)].map(m => [m[1], graffa(m[2])]).filter(m => m[1].length < 120).slice(0, 200));
      const R = t.split("\n"), doc = R.findIndex(l => /^[^%]*\\begin\{document\}/.test(l)); let muto = false;
      for (let i = doc < 0 ? 0 : doc; i < R.length; i++) {
        const l = R[i]; if (/^\s*%/.test(l)) continue;
        if (/\\begin\{(verbatim|lstlisting|comment)\*?\}/.test(l)) muto = true; if (/\\end\{(verbatim|lstlisting|comment)\*?\}/.test(l)) { muto = false; continue; } if (muto) continue;
        if (/^[^%]*\\end\{document\}/.test(l)) break;
        const m = TESTA.exec(l); if (m) { const n = titolo(graffa(m[3])); if (n) out.push({ file, line: i, liv: LIV[m[1]], st: !!m[2], n }); }
        for (const g of l.replace(/(^|[^\\])%.*/, "$1").matchAll(/\\(?:input|include|subfile)\{([^}]+)\}/g)) { const f = g[1].trim().replace(/^\.\//, ""); if (/\.tex$/i.test(f)) await leggi(f, prof + 1); else await leggi(f + ".tex", prof + 1); }
      }
    };
    await leggi(main, 0); return out;   // out.mac: i comandi del preambolo usati nelle formule dei titoli
  }
  // non sono argomenti da sapere: riepiloghi, formulari, esercizi, prerequisiti…
  const FUORI = /^(riepilog|formulari|prerequisiti|eserciz|problemi svolti|soluzion|errori tipici|libri di testo|testi consigliati|bibliografia|riferimenti bibl|indice|argomenti che affront|argomenti del corso|revision|correzioni|ringraziament|prefazione)/;
  function programma(T) {
    const L = T.filter(x => !x.st), cap = L.some(x => x.liv === 1) ? 1 : L.some(x => x.liv === 2) ? 2 : L.length ? 3 : 2, C = []; let c = null, salta = false;
    for (let i = 0; i < T.length; i++) {
      const x = T[i]; if (x.liv < cap) { c = null; continue; }
      if (x.liv === cap && (!x.st || !L.length)) { salta = false; c = FUORI.test(norma(x.n)) ? null : { ...x, a: [], stella: [] }; if (c) C.push(c); continue; }
      if (!c || x.liv !== cap + 1) continue; const n = norma(x.n);
      if (x.st) { if (!salta && !FUORI.test(n)) c.stella.push(x); continue; }
      if (salta) { if (/^formulari/.test(n)) salta = false; continue; }   // le parti del riepilogo allo stesso livello finiscono con il formulario
      if (/^riepilog/.test(n)) { const y = T[i + 1]; salta = !!y && y.liv === x.liv; continue; }
      if (!FUORI.test(n)) c.a.push(x);
    }
    const usate = new Map(), ch = k => { const n = usate.get(k) || 0; usate.set(k, n + 1); return n ? k + "#" + (n + 1) : k; };
    return C.map(c => { const k = ch(norma(c.n)), a = c.a.length ? c.a : c.stella.length ? c.stella : [{ ...c, a: null, stella: null, intero: true }]; return { n: c.n, k, file: c.file, line: c.line, a: a.map(x => ({ n: x.n, k: ch(k + "|" + norma(x.n)), file: x.file, line: x.line, intero: x.intero })) }; });
  }
  const unisci = (...S) => { const o = { a: {} }; for (const s of S) { if (!s || typeof s !== "object") continue; if (s.data && (s.data.s || 0) >= (o.data?.s || 0)) o.data = s.data; for (const [k, v] of Object.entries(s.a || {})) if (v && (v.s || 0) >= (o.a[k]?.s || 0)) o.a[k] = v; } return o; };
  // un titolo ritoccato negli appunti non deve far perdere le spunte: la voce rimasta sola passa all'argomento più simile
  function abbina(C, st) {
    const A = C.flatMap(c => c.a.map(a => ({ a, c }))), v = {}, usate = new Set(); for (const { a } of A) if (st.a[a.k]) { v[a.k] = st.a[a.k]; usate.add(a.k); }
    const sole = Object.entries(st.a).filter(([k, x]) => !usate.has(k) && !x.m && (x.t || x.e || x.r || x.x)), par = s => new Set(norma(s).split(" ").filter(w => w.length > 2)), P = [];
    for (const { a, c } of A) if (!v[a.k]) for (const [k, x] of sole) { const p = par(a.n), q = par(x.n), n = [...p].filter(w => q.has(w)).length, s = n / Math.max(1, p.size + q.size - n) + (k.split("|")[0] === c.k ? .2 : 0); if (s >= .7) P.push([s, a.k, k]); }
    for (const [, k, da] of P.sort((x, y) => y[0] - x[0])) if (!v[k] && !usate.has(da)) { v[k] = st.a[da]; usate.add(da); } return v;
  }
  // ultimo test fatto su ogni capitolo, con almeno tre domande
  function prove(C, R) {
    const dove = new Map(); C.forEach((c, i) => { c.a.forEach(a => dove.has(norma(a.n)) || dove.set(norma(a.n), i)); }); C.forEach((c, i) => dove.set(norma(c.n), i)); const o = [];
    for (const r of [...R || []].sort((a, b) => (a.time || 0) - (b.time || 0))) { const m = new Map(); for (const a of r.answers || []) { const i = dove.get(norma(a.topic)); if (i == null) continue; const q = m.get(i) || [0, 0]; q[0] += a.ok ? 1 : 0; q[1]++; m.set(i, q); } for (const [i, q] of m) if (q[1] >= 3) o[i] = q; } return o;
  }

  const CSS = `
.mxe{--f1:var(--t-note,calc(12px*var(--ui,1)));--f2:var(--t-body,calc(14px*var(--ui,1)));--f3:var(--t-section,calc(21px*var(--ui,1)));--e1:var(--s-1,4px);--e2:var(--s-2,8px);--e3:var(--s-3,12px);--e4:var(--s-4,16px);--e5:var(--s-5,24px);--e6:var(--s-6,32px);--e7:var(--s-7,48px);
  --mono:var(--font-mono,"Geist Mono",ui-monospace,Consolas,monospace);--serif:var(--font-tex,"Latin Modern",Georgia,serif);--i1:var(--ink,var(--text));--i2:var(--ink-2,var(--text));--i3:var(--ink-3,var(--muted));--l1:var(--line,var(--border));--l2:var(--line-2,var(--border));--sf:var(--bg);
  max-width:calc(1072px*var(--ui,1));margin:0 auto;font-size:var(--f2);line-height:1.5;color:var(--i1);display:grid;grid-template-columns:calc(320px*var(--ui,1)) minmax(0,1fr);gap:var(--e5) var(--e7);align-items:start}
.mxe *{box-sizing:border-box}.mxe :is(button,input){font:inherit;color:inherit;margin:0}.mxe button{cursor:pointer;border:0;background:none;padding:0;text-align:left;-webkit-tap-highlight-color:transparent}.mxe :focus-visible{outline:2px solid var(--purple);outline-offset:2px}
.mxe .lato{position:sticky;top:calc(var(--bar,0px) + var(--e5));max-height:calc(100dvh - var(--bar,0px) - 2*var(--e5));display:flex;flex-direction:column;min-height:0}
.mxe .tempo{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--e4)}.mxe .gg{display:flex;align-items:baseline;gap:var(--e2)}.mxe .gg b{font:400 var(--t-title,36px)/1.1 var(--serif)}
.mxe .data{display:grid;gap:var(--e1);font-size:var(--f1);color:var(--i3)}.mxe .data input{height:36px;padding:0 var(--e2);border:1px solid var(--l2);border-radius:8px;background:var(--panel);color:var(--i1);font:400 var(--f1)/1 var(--mono);color-scheme:light}[data-theme=dark] .mxe .data input{color-scheme:dark}
.mxe .ritmo{margin:var(--e3) 0 var(--e4);color:var(--i2)}.mxe .ritmo b{font-weight:500}
.mxe .mappa{overflow:auto;min-height:120px;border-block:1px solid var(--l1);overscroll-behavior:contain}
.mxe .mr{display:grid;grid-template-columns:calc(24px*var(--ui,1)) minmax(0,1fr) auto;gap:var(--e1) 0;align-items:baseline;width:100%;padding:var(--e2) var(--e2) var(--e2) 0;border-bottom:1px solid var(--l1)}.mxe .mr:last-child{border:0}
.mxe .mr:hover .mn,.mxe .mr[aria-current=true] .mn{color:var(--accent-text,var(--accent))}.mxe .mn{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:var(--e2)}
.mxe .nn{font:400 var(--f1)/1.4 var(--mono);font-style:normal;color:var(--i3);font-variant-numeric:tabular-nums}
.mxe .qq{grid-column:2/-1;display:flex;flex-wrap:wrap;gap:4px}.mxe .q{flex:none;width:12px;height:12px;box-shadow:inset 0 0 0 1px var(--i3)}.mxe .q.m{background:linear-gradient(to top,var(--purple) 50%,transparent 50%);box-shadow:inset 0 0 0 1px var(--purple)}.mxe .q.p{background:var(--purple);box-shadow:none}.mxe .q.r{background:var(--accent);box-shadow:none}
.mxe .leg{display:flex;flex-wrap:wrap;gap:var(--e1) var(--e4);margin:var(--e3) 0 var(--e4);font-size:var(--f1);color:var(--i3)}.mxe .leg span{display:flex;align-items:center;gap:6px}
.mxe .pri{flex:none;width:100%;min-height:44px;padding:6px var(--e4) 9px;border-radius:8px;background:var(--btn);color:var(--btn-t);font-weight:500;text-align:center;box-shadow:inset 0 -3px 0 var(--key)}.mxe .pri:hover{background:var(--btn-h)}.mxe .pri:active{transform:translateY(1px);box-shadow:inset 0 -1px 0 var(--key)}
.mxe .filtri{display:flex;flex-wrap:wrap;gap:0 var(--e5);border-bottom:1px solid var(--l2)}.mxe .filtri button{position:relative;min-height:44px;color:var(--i3);white-space:nowrap}.mxe .filtri .nn{margin-left:4px}.mxe .filtri .mxpg{margin-left:auto;color:var(--purple);opacity:1}
.mxe .filtri [aria-pressed=true]:not(.mxpg){color:var(--i1);font-weight:500}.mxe .filtri [aria-pressed=true]:not(.mxpg)::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;background:var(--purple)}
.mxe .avv{margin:var(--e4) 0 var(--e2);color:var(--i2)}
.mxe .cap{border-bottom:1px solid var(--l1);scroll-margin-top:calc(var(--bar,0px) + var(--e3))}
.mxe .ct{display:grid;grid-template-columns:calc(36px*var(--ui,1)) minmax(0,1fr) auto 16px;gap:0 var(--e2);align-items:center;width:100%;min-height:64px;padding:var(--e2) 0!important}.mxe .ct b{display:block;font:400 var(--f3)/1.25 var(--serif)}.mxe .ct small{display:block;font-size:var(--f1);color:var(--i3)}.mxe .ct small.att{color:var(--accent-text,var(--accent))}
.mxe .ct .qq{display:none;margin-top:var(--e1)}.mxe .fr{width:8px;height:8px;border:solid var(--i3);border-width:0 1.5px 1.5px 0;transform:rotate(45deg) translate(-2px,-2px)}.mxe [aria-expanded=true]>.fr{transform:rotate(-135deg) translate(-2px,-2px)}
.mxe .tab{padding:0 0 var(--e4) calc(36px*var(--ui,1) + var(--e2))}.mxe .rg{display:grid;grid-template-columns:minmax(0,1fr) repeat(3,calc(68px*var(--ui,1)));align-items:center;min-height:44px;border-top:1px solid var(--l1)}.mxe .pr .rg{grid-template-columns:minmax(0,1fr) auto calc(104px*var(--ui,1))}
.mxe .rg.h{min-height:28px;border:0;font:400 var(--f1)/1.2 var(--mono);color:var(--i3)}.mxe .rg.h span:not(:first-child){text-align:center}.mxe .pr .rg.h span:last-child{grid-column:3}
.mxe .nome{justify-self:start;max-width:100%;min-height:44px;padding:var(--e1) var(--e2) var(--e1) 0!important;overflow-wrap:anywhere}.mxe button.nome:hover{text-decoration:underline;text-decoration-color:var(--purple);text-underline-offset:3px}.mxe span.nome{display:block;align-content:center}.mxe :is(.fatto,.via) .nome{color:var(--i3)}.mxe .rg.qui{background:var(--purple-soft);box-shadow:calc(-1*var(--e2)) 0 0 var(--purple-soft)}
.mxe .sp{display:grid;place-items:center;width:100%;height:44px;grid-column:-2}.mxe .rg .sp.t{grid-column:2}.mxe .rg .sp.e{grid-column:3}.mxe .rg .sp.r{grid-column:4}.mxe .sp::before{content:"";width:18px;height:18px;border-radius:3px;box-shadow:inset 0 0 0 1.5px var(--i3)}.mxe .sp:hover::before{box-shadow:inset 0 0 0 1.5px var(--purple)}
.mxe .sp[aria-checked=true]::before{box-shadow:inset 0 0 0 1.5px var(--purple),inset 0 0 0 4px var(--sf),inset 0 0 0 18px var(--purple)}.mxe .sp.r[aria-checked=true]::before{box-shadow:inset 0 0 0 1.5px var(--accent),inset 0 0 0 4px var(--sf),inset 0 0 0 18px var(--accent)}
.mxe .lk{min-height:44px;color:var(--purple)}.mxe .lk.el{padding:0 var(--e3)!important;color:var(--danger-text,#b5302a)}.mxe .nuovo{display:flex;gap:var(--e2);padding-top:var(--e2)}.mxe .nuovo input{flex:1;min-width:0;height:44px;padding:0 var(--e3);border:1px solid var(--l2);border-radius:8px;background:var(--panel);font-size:16px}.mxe .nuovo button{min-height:44px;padding:0 var(--e4);border:1px solid var(--l2);border-radius:8px;background:var(--panel);font-weight:500}
.mxe .vuoto{padding:var(--e7) 0;color:var(--i3)}.mxe.solo{display:block;max-width:calc(560px*var(--ui,1))}.mxe .katex{font-size:1.05em}
@media(max-width:900px){.mxe{grid-template-columns:minmax(0,1fr)}.mxe .lato{position:static;max-height:none}.mxe .mappa{display:none}.mxe .ct .qq{display:flex}.mxe .tab{padding-left:0}.mxe .data input{height:44px;font-size:16px}.mxe .filtri{gap:0 var(--e4)}.mxe .ct{grid-template-columns:calc(24px*var(--ui,1)) minmax(0,1fr) auto 16px}}
@media(max-width:560px){.mxe .rg{grid-template-columns:minmax(0,1fr) repeat(3,62px)}}`;
  const esc = s => String(s).replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";"), nudo = s => s.replace(/\$([^$]*)\$/g, (_, f) => f.replace(/\\[a-zA-Z]+/g, x => x.slice(1)).replace(/[{}]/g, ""));
  const MACRO = { "\\ket": "\\left|#1\\right\\rangle", "\\bra": "\\left\\langle#1\\right|", "\\braket": "\\left\\langle#1\\middle|#2\\right\\rangle", "\\R": "\\mathbb{R}", "\\C": "\\mathbb{C}", "\\abs": "\\left|#1\\right|", "\\vv": "\\vec{#1}" }; let mac = {};
  const ricco = s => s.split(/(\$[^$]+\$)/).map((p, i) => { if (!(i % 2)) return esc(p); try { return katex.renderToString(p.slice(1, -1), { throwOnError: false, errorColor: "currentColor", macros: { ...MACRO, ...mac } }); } catch { return esc(nudo(p)); } }).join("");
  const katexSu = base => window.katex || !base ? Promise.resolve() : new Promise(ok => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + "katex.min.css"; const s = document.createElement("script"); s.src = base + "katex.min.js"; s.onload = s.onerror = ok; document.head.append(l, s); setTimeout(ok, 5000); });

  function MX_ESAME(root, src) {
    if (!document.getElementById("mxe-css")) { const s = document.createElement("style"); s.id = "mxe-css"; s.textContent = CSS; document.head.append(s); }
    const box = document.createElement("div"); box.className = "mxe solo"; box.innerHTML = '<p class="vuoto">Leggo gli argomenti dagli appunti…</p>'; root.replaceChildren(box);
    let C = [], st = { a: {} }, V = {}, T = [], F = "tutti", prog = false, agg = -1, qui = "", torna = "", ap = new Set(); const $ = s => box.querySelector(s), dice = t => src.toast && src.toast(t);
    const voce = a => V[a.k] || {}, sa = a => { const v = voce(a); return !!(v.t && v.e && !v.r); }, cl = a => { const v = voce(a); return v.r ? "r" : sa(a) ? "p" : v.t || v.e ? "m" : ""; }, NOMI = { "": "da studiare", m: "a metà", p: "lo so", r: "da rivedere" }, dentro = c => c.a.filter(a => !voce(a).x);
    let prima = 0; const ora = () => prima = Math.max(Date.now(), prima + 1);
    function monta(D) {
      st = unisci(D.stato); C = programma(D.titoli || []); mac = D.mac || D.titoli?.mac || {}; V = abbina(C, st);
      for (const [k, v] of Object.entries(st.a)) if (v.m && !v.d) { const c = C.find(c => c.k === v.c) || C[C.length - 1]; if (c) { c.a.push({ n: v.n, k, m: true, file: c.file, line: c.line }); V[k] = v; } }
      T = prove(C, D.risultati); if (!ap.size) { const i = C.findIndex(c => dentro(c).some(a => !sa(a))); ap.add(Math.max(0, i)); } disegna();
    }
    const salva = p => { st = unisci(st, p); Promise.resolve(src.save(p)).catch(() => dice("Non riesco a salvare le spunte: riprovo alla prossima")); };
    const cambia = (c, a, dv) => { const v = { ...voce(a), n: a.n, c: c.k, ...dv, s: ora() }; for (const k of ["t", "e", "r", "x"]) if (v[k]) v[k] = 1; else delete v[k]; V[a.k] = v; return [a.k, v]; };
    const quad = c => dentro(c).map(a => `<span class="q ${cl(a)}" title="${esc(nudo(a.n))}: ${NOMI[cl(a)]}"></span>`).join("");
    const nota = (c, i) => { const q = T[i]; if (!q) return ["", ""]; const A = dentro(c), no = q[0] / q[1] < .6 && A.length && A.filter(sa).length >= A.length / 2; return [no ? "att" : "", `Ultimo test: ${q[0]} su ${q[1]}${no ? ". Ricontrolla le spunte" : ""}`]; };
    function ritmo(tot, no, d) {
      if (!tot) return "Non c'è nessun argomento nel programma."; const s = `Ne sai <b>${tot - no} su ${tot}</b>. `;
      if (!no) return s + "Hai chiuso tutto il programma."; if (d == null) return s + "Metti la data dell'esame per sapere quanti farne al giorno."; if (d <= 0) return s + (no === 1 ? "Ne manca uno." : `Ne mancano ${no}.`);
      return s + (no <= d ? no * 2 > d ? "Per finire in tempo ne basta uno al giorno." : `Per finire in tempo ne basta uno ogni ${Math.floor(d / no)} giorni.` : `Per finire in tempo ne servono circa ${Math.ceil(no / d)} al giorno.`);
    }
    function disegna() {
      if (!C.length) { box.className = "mxe solo"; box.innerHTML = '<p class="vuoto">Negli appunti non trovo ancora capitoli o sezioni. Aggiungi un titolo con \\chapter o \\section e gli argomenti compaiono qui.</p>'; return; }
      const att = document.activeElement, tieni = box.contains(att) && att.dataset && att.dataset.f0, scro = $(".mappa")?.scrollTop || 0;
      const A = C.flatMap(dentro), no = A.filter(a => !sa(a)).length, riv = A.filter(a => voce(a).r).length, o = new Date(), dt = st.data?.v || "", d = /^\d{4}-\d\d-\d\d$/.test(dt) ? Math.round((Date.parse(dt) - Date.UTC(o.getFullYear(), o.getMonth(), o.getDate())) / 864e5) : null;
      const vede = a => prog || !voce(a).x && (F === "tutti" || F === "fare" && !sa(a) || F === "riv" && voce(a).r);
      box.className = "mxe"; box.innerHTML = `<section class="lato" aria-label="Mappa dell'esame"><div class="tempo"><div class="gg">${d == null ? "<span>Quando hai l'esame?</span>" : d < 0 ? "<span>L'esame è passato</span>" : d === 0 ? "<b>Oggi</b>" : `<b>${d}</b><span>${d === 1 ? "giorno" : "giorni"}</span>`}</div><label class="data">Data dell'esame<input type="date" value="${esc(dt)}" data-f0="data"></label></div><p class="ritmo">${ritmo(A.length, no, d)}</p>
<div class="mappa">${C.map((c, i) => !prog && !dentro(c).length ? "" : `<button type="button" class="mr" data-v="${i}" data-f0="v${i}" aria-current="${ap.has(i)}"><i class="nn">${i + 1}</i><span class="mn">${ricco(c.n)}</span><em class="nn">${dentro(c).filter(sa).length}/${dentro(c).length}</em><span class="qq" aria-hidden="true">${quad(c)}</span></button>`).join("")}</div>
<div class="leg"><span><i class="q"></i>Da studiare</span><span><i class="q m"></i>A metà</span><span><i class="q p"></i>Lo so</span><span><i class="q r"></i>Da rivedere</span></div>${no ? '<button type="button" class="pri" data-f0="pross">Vai al prossimo argomento</button>' : ""}</section>
<section aria-label="Argomenti" class="${prog ? "pr" : ""}"><div class="filtri">${prog ? "" : [["tutti", "Tutti", A.length], ["fare", "Da completare", no], ["riv", "Da rivedere", riv]].map(([k, n, x]) => `<button type="button" data-f0="f${k}" data-f="${k}" aria-pressed="${F === k}">${n}<span class="nn">${x}</span></button>`).join("")}<button type="button" class="mxpg" data-f0="prog" aria-pressed="${prog}">${prog ? "Fatto" : "Programma"}</button></div>${prog ? '<p class="avv">Togli la spunta a ciò che all\'esame non viene chiesto: sparisce dalla mappa e dai conti, e puoi sempre rimetterlo.</p>' : ""}
${C.map((c, i) => { const R = c.a.map((a, j) => [a, j]).filter(([a]) => vede(a)); if (!R.length && F !== "tutti" || !c.a.length) return ""; const D = dentro(c); if (!D.length && !prog) return ""; const ao = !prog && F === "riv" || ap.has(i), [k, t] = nota(c, i);
        return `<div class="cap" data-cap="${i}"><button type="button" class="ct" data-c="${i}" data-f0="c${i}" aria-expanded="${ao}"><i class="nn">${i + 1}</i><span><b>${ricco(c.n)}</b>${t ? `<small class="${k}">${t}</small>` : ""}<span class="qq" aria-hidden="true">${quad(c)}</span></span><em class="nn">${prog ? D.length + " di " + c.a.length : D.filter(sa).length + "/" + D.length}</em><span class="fr"></span></button>` +
          (ao ? `<div class="tab"><div class="rg h"><span></span>${prog ? "<span>In programma</span>" : "<span>Teoria</span><span>Esercizi</span><span>Rivedi</span>"}</div>` + (prog && c.a.length > 1 ? `<div class="rg"><span class="nome">Tutto il capitolo</span><button type="button" class="sp" role="checkbox" aria-checked="${D.length === c.a.length ? "true" : D.length ? "mixed" : "false"}" aria-label="Tutto il capitolo in programma" data-t="${i}" data-f0="t${i}"></button></div>` : "") +
            R.map(([a, j]) => { const v = voce(a), n = esc(nudo(a.n)), id = i + "_" + j, tx = a.intero ? "Tutto il capitolo" : ricco(a.n); return `<div class="rg ${v.x ? "via" : !prog && sa(a) ? "fatto" : ""} ${qui === a.k ? "qui" : ""}" data-r="${id}">${src.openSection && !prog && !a.m ? `<button type="button" class="nome" data-n="${id}" data-f0="n${id}" title="Apri negli appunti">${tx}</button>` : `<span class="nome">${tx}</span>`}` +
              (prog ? (a.m ? `<button type="button" class="lk el" data-e="${id}">Elimina</button>` : "") + `<button type="button" class="sp" role="checkbox" aria-checked="${!v.x}" aria-label="${n}: in programma" data-s="${id}_x" data-f0="s${id}_x"></button>` : [["t", "teoria"], ["e", "esercizi"], ["r", "da rivedere"]].map(([k, l]) => `<button type="button" class="sp ${k}" role="checkbox" aria-checked="${!!v[k]}" aria-label="${n}: ${l}" data-s="${id}_${k}" data-f0="s${id}_${k}"></button>`).join("")) + "</div>"; }).join("") +
            (prog || F !== "tutti" ? "" : agg === i ? `<form class="nuovo" data-a="${i}"><input aria-label="Nome dell'argomento" placeholder="Nome dell'argomento" maxlength="120" data-f0="nuovo"><button>Aggiungi</button></form>` : `<button type="button" class="lk" data-g="${i}" data-f0="g${i}">Aggiungi un argomento</button>`) + "</div>" : "") + "</div>"; }).join("") || `<p class="vuoto">${F === "riv" ? "Niente da rivedere. Spunta «Rivedi» accanto a un argomento che vuoi riprendere." : "Hai completato tutti gli argomenti."}</p>`}</section>`;
      if ($(".mappa")) $(".mappa").scrollTop = scro; if (tieni) box.querySelector(`[data-f0="${tieni}"]`)?.focus({ preventScroll: true });
    }
    const vai = (i, j) => { F = "tutti"; prog = false; ap = new Set([i]); qui = j == null ? "" : C[i].a[j].k; disegna(); (j == null ? $(`[data-cap="${i}"]`) : $(`[data-r="${i}_${j}"]`))?.scrollIntoView({ block: j == null ? "start" : "center" }); };
    box.addEventListener("click", e => {
      const b = e.target.closest("button"); if (!b) return; const d = b.dataset, due = s => s.split("_").map(Number);
      if (d.s) { const [i, j, k] = d.s.split("_"), c = C[i], a = c.a[j]; salva({ a: Object.fromEntries([cambia(c, a, { [k]: !voce(a)[k] })]) }); disegna(); }
      else if (d.t) { const c = C[d.t], x = dentro(c).length === c.a.length; salva({ a: Object.fromEntries(c.a.map(a => cambia(c, a, { x }))) }); disegna(); }
      else if (d.f) { F = d.f; qui = ""; if (F === "fare") C.forEach((c, i) => dentro(c).some(a => !sa(a)) && ap.add(i)); disegna(); }
      else if (d.c) { const i = +d.c; ap.has(i) ? ap.delete(i) : ap.add(i); disegna(); }
      else if (d.v) { if (!dentro(C[d.v]).length) { prog = true; ap.add(+d.v); disegna(); } else vai(+d.v); }
      else if (d.g) { agg = +d.g; disegna(); $(".nuovo input").focus(); }
      else if (d.e) { const [i, j] = due(d.e), c = C[i], a = c.a[j]; c.a.splice(j, 1); delete V[a.k]; salva({ a: { [a.k]: { m: 1, d: 1, n: a.n, c: c.k, s: ora() } } }); disegna(); }
      else if (d.n) { const [i, j] = due(d.n), a = C[i].a[j]; try { sessionStorage.setItem("mxe.su", JSON.stringify({ p: src.key, ap: [...ap], qui: a.k })); } catch { } src.openSection({ file: a.file, line: a.line, title: nudo(a.n), chapter: nudo(C[i].n), isChapter: !!a.intero }); }
      else if (d.f0 === "prog") { prog = !prog; F = "tutti"; agg = -1; disegna(); }
      else if (d.f0 === "pross") { const i = C.findIndex(c => dentro(c).some(a => !sa(a))); if (i >= 0) vai(i, C[i].a.findIndex(a => !voce(a).x && !sa(a))); }
    });
    box.addEventListener("submit", e => { e.preventDefault(); const i = +e.target.dataset.a, n = e.target.querySelector("input").value.replace(/\s+/g, " ").trim(); agg = -1; if (n) { const c = C[i], a = { n, k: "+" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), m: true, file: c.file, line: c.line }; c.a.push(a); salva({ a: Object.fromEntries([cambia(c, a, { m: 1 })]) }); } disegna(); });
    box.addEventListener("change", e => { if (e.target.type !== "date") return; const v = e.target.value; if (v && !/^20\d\d-/.test(v)) return; salva({ data: { v, s: ora() } }); disegna(); });
    try { const a = JSON.parse(sessionStorage.getItem("mxe.su") || "null"); if (a && a.p === src.key) { ap = new Set(a.ap); qui = torna = a.qui; } sessionStorage.removeItem("mxe.su"); } catch { }
    Promise.all([src.load(monta), katexSu(src.katex)]).then(([D]) => { monta(D); if (torna) { torna = ""; $(".rg.qui")?.scrollIntoView({ block: "center" }); } }).catch(e => { if (C.length) return dice("Senza rete: queste sono le spunte salvate sul dispositivo"); box.className = "mxe solo"; box.innerHTML = `<p class="vuoto">Non riesco a leggere gli appunti: ${esc(e.message || e)}</p>`; });
    return { disegna };
  }
  Object.assign(MX_ESAME, { titoli, unisci, programma, abbina, prove }); window.MX_ESAME = MX_ESAME;
})();
