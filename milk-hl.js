// Evidenziatore degli appunti (MILKeX sul computer e MILKeX Mobile).
// Le evidenziazioni non stanno nel PDF ma sono legate al testo: per ognuna si salvano la frase, qualche
// carattere prima e dopo e il colore. Dopo ogni compilazione si ritrovano nel PDF nuovo, anche se il testo
// si è spostato di pagina. Sono personali e si sincronizzano tra i dispositivi con l'account MILKeX.
// Servono anche a:  - importare le evidenziazioni di un PDF esportato da Appunti+ (o simili);
//                   - scaricare il PDF con le evidenziazioni (annotazioni PDF vere, con pdf-lib).
(function () {
  "use strict";
  const HL_URL = "https://milkex-auth.gabrieletucci05.workers.dev/highlights";
  const COLORS = [["#c8472b", "Rosso"], ["#5c7a3a", "Verde"], ["#c99a4b", "Ocra"], ["#65308a", "Viola"], ["#2456c8", "Blu"]];
  // tavolozza personale: dopo un'importazione prende i colori degli appunti importati
  const COLORS0 = COLORS.map(x => x.slice());
  try { const v = JSON.parse(localStorage.getItem("mx.hl.pal") || "null"); if (Array.isArray(v) && v.length === COLORS.length && v.every(x => /^#[0-9a-f]{6}$/i.test(x[0]))) COLORS.splice(0, COLORS.length, ...v); } catch {}
  function colorName(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < .12) return mx > .8 ? "Bianco" : mx < .25 ? "Nero" : "Grigio";
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
    return h < 15 || h >= 340 ? "Rosso" : h < 40 ? "Arancione" : h < 70 ? (mx < .7 ? "Ocra" : "Giallo") : h < 165 ? "Verde" : h < 200 ? "Azzurro" : h < 255 ? "Blu" : h < 300 ? "Viola" : "Rosa";
  }
  // i colori importati (dal più usato) prendono il posto del colore più simile della tavolozza
  function adoptColors(list) {
    const freq = new Map(), ops = new Map(); for (const x of list) { const k = x.c.toLowerCase(); freq.set(k, (freq.get(k) || 0) + 1); if (x.o > 0 && x.o <= 1) (ops.get(k) || ops.set(k, []).get(k)).push(x.o); }
    const opFor = k => { const v = (ops.get(k) || []).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : null; };   // opacità più tipica di quel colore
    const dist = (a, b) => { const p = hex2rgb(a), q = hex2rgb(b); return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; };
    const used = new Set(), out = COLORS0.map(x => x.slice());
    for (const [c] of [...freq].sort((a, b) => b[1] - a[1])) {
      if (used.size === out.length) break;
      let bi = -1, bd = Infinity; out.forEach((x, i) => { if (!used.has(i) && dist(x[0], c) < bd) { bd = dist(x[0], c); bi = i; } });
      used.add(bi); out[bi] = [c, colorName(c), opFor(c)];
    }
    if (!used.size) return false;
    COLORS.splice(0, COLORS.length, ...out); localStorage.setItem("mx.hl.pal", JSON.stringify(out));
    return true;
  }
  const PEN_COLORS = [["#e8402e", "Rosso"], ["#5fe04a", "Verde"], ["#2a55f5", "Blu"], ["#c22cf0", "Viola"], ["#ffe94a", "Giallo"]];
  const PEN_W = [1, 2.5, 4, 6, 9, 13];
  const OP0 = 0.49;   // opacità predefinita, come Appunti+
  const opOf = hl => hl.o > 0 && hl.o <= 1 ? hl.o : OP0;
  const say = (m, ms) => (typeof toast === "function" ? toast(m, ms) : console.log(m));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const hex2rgb = c => { const n = parseInt(String(c).replace("#", ""), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const rgb2hex = (r, g, b) => "#" + [r, g, b].map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");

  // il contesto non deve tagliare a metà un simbolo: mezzo carattere non si può salvare né sincronizzare
  const whole = q => q.replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g, "");
  // ------------------------------------------------------------------ testo di una pagina
  // Dalla lista di pdf.js si costruisce una stringa con spazi normalizzati e, se serve, il riquadro di ogni carattere
  // (coordinate PDF). Lo stesso procedimento sul PDF vecchio e su quello nuovo dà stringhe confrontabili.
  // larghezza relativa di un carattere in un font serif (come quello degli appunti)
  let _cctx = null; const _cw = new Map();
  function charW(c) {
    if (_cw.has(c)) return _cw.get(c);
    if (!_cctx) { _cctx = document.createElement("canvas").getContext("2d"); _cctx.font = "100px 'Latin Modern', 'CMU Serif', Georgia, serif"; }
    const v = Math.max(15, _cctx.measureText(c).width); _cw.set(c, v); return v;
  }
  // formule: caratteri scritti con i font matematici di LaTeX, oppure simboli matematici
  const MATHF = /math|cmmi|cmsy|cmex|cmbsy|msam|msbm|rsfs|eufm|euler|esint|wasy|stmary|symbol|(px|tx|zx)(mi|sy|ex|bmi|bsy)/i;   // Computer/Latin Modern, newpx/newtx (Pagella, Times)
  const MATHC = /[\u0370-\u03FF\u2190-\u21FF\u2200-\u22FF\u2300-\u23FF\u27C0-\u27EF\u2980-\u2AFF\u{1D400}-\u{1D7FF}]/u;
  function model(items, withBoxes, isMathFont) {
    let s = "", last = null;
    const boxes = withBoxes ? [] : null, mt = withBoxes ? [] : null;
    const space = () => { if (s && s[s.length - 1] !== " ") { s += " "; boxes && boxes.push(null); } };
    for (const it of items) {
      if (!it.str) { if (it.hasEOL) space(); continue; }
      const tr = it.transform, fh = Math.hypot(tr[2], tr[3]) || it.height || 10, x = tr[4], y = tr[5];
      if (last && (Math.abs(y - last.y) > fh * 0.5 || x - last.x1 > fh * 0.15)) space();
      const str = it.str.replace(/\s+/g, " "), w = it.width || 0, mf = !!(boxes && isMathFont && isMathFont(it.fontName));
      let cw = null, tot = 0, acc = 0;
      if (boxes) { cw = []; for (const c of str) { cw.push(charW(c)); if (c.length > 1) cw.push(0); } tot = cw.reduce((a, b) => a + b, 0) || 1; }
      for (let i = 0; i < str.length; i++) {
        const low = i > 0 && /[\uDC00-\uDFFF]/.test(str[i]);   // seconda metà di un simbolo come 𝜓: stesso riquadro della prima
        if (low && boxes) { s += str[i]; const b = boxes[boxes.length - 1]; boxes.push(b && b.slice()); mt[s.length - 1] = mt[s.length - 2]; continue; }
        const x0 = boxes ? x + w * acc / tot : 0; if (boxes) acc += cw[i];
        if (str[i] === " ") { space(); mt && (mt[s.length - 1] = false); continue; }
        s += str[i];
        if (boxes) { boxes.push([x0, y - fh * 0.22, x + w * acc / tot, y + fh * 0.8]); mt[s.length - 1] = mf || MATHC.test(String.fromCodePoint(str.codePointAt(i))); }
      }
      last = { y, x1: x + w };
      if (it.hasEOL) space();
    }
    const m = { s, boxes };
    if (boxes) mathBlocks(m, mt);
    return m;
  }
  // Una formula è fatta di pezzi a quote diverse (frazioni, indici, parentesi grandi): si raggruppano i caratteri
  // matematici vicini in un unico riquadro, e chi evidenzia una parte della formula evidenzia tutto il riquadro.
  function mathBlocks(m, mt) {
    const B = m.boxes, idx = [];
    for (let i = 0; i < B.length; i++) if (B[i] && mt[i]) idx.push(i);
    m.blk = new Int32Array(B.length).fill(-1); m.bb = [];
    if (!idx.length) return;
    // righe con parole normali: una formula nel testo non si attacca alla formula della riga sopra o sotto
    const lines = [];
    for (const w of m.s.matchAll(/[\p{L}]{4,}/gu)) { const i = w.index, b = B[i]; if (b && !mt[i] && !mt[i + 3]) lines.push((b[1] + b[3]) / 2); }
    const prose = idx.map(i => { const b = B[i], c = (b[1] + b[3]) / 2, h = b[3] - b[1]; return lines.some(y => Math.abs(y - c) < h * .45); });
    const par = idx.map((_, k) => k), find = k => { while (par[k] !== k) k = par[k] = par[par[k]]; return k; };
    for (let u = 0; u < idx.length; u++) {
      const a = B[idx[u]], ha = a[3] - a[1];
      for (let v = u + 1; v < idx.length; v++) {
        const b = B[idx[v]], h = Math.max(ha, b[3] - b[1]);
        if ((prose[u] || prose[v]) && Math.abs(a[1] + a[3] - b[1] - b[3]) > h * 1.5) continue;
        const gx = Math.max(0, Math.max(a[0], b[0]) - Math.min(a[2], b[2])), gy = Math.max(0, Math.max(a[1], b[1]) - Math.min(a[3], b[3]));
        // sulla stessa riga e vicini, oppure uno sopra l'altro (numeratore e denominatore)
        if ((gy === 0 && gx < h * 1.5) || (gx === 0 && gy < h * 0.6)) par[find(u)] = find(v);
      }
    }
    const id = new Map();
    idx.forEach((i, k) => {
      const r = find(k), b = B[i];
      if (!id.has(r)) { id.set(r, m.bb.length); m.bb.push(b.slice()); }
      const j = id.get(r), q = m.bb[j];
      q[0] = Math.min(q[0], b[0]); q[1] = Math.min(q[1], b[1]); q[2] = Math.max(q[2], b[2]); q[3] = Math.max(q[3], b[3]);
      m.blk[i] = j;
    });
    // anche cifre, parentesi e segni in tondo che stanno dentro il riquadro di una formula ne fanno parte
    for (let i = 0; i < B.length; i++) {
      const b = B[i]; if (!b || m.blk[i] >= 0) continue;
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      for (let j = 0; j < m.bb.length; j++) { const q = m.bb[j]; if (cx >= q[0] && cx <= q[2] && cy >= q[1] && cy <= q[3]) { m.blk[i] = j; break; } }
    }
    // i pezzi di una stessa formula separati da cifre o segni in tondo (es. "= 2") si uniscono se sono sulla stessa riga
    for (let i = 1; i < B.length; i++) {
      const a = m.blk[i - 1], b = m.blk[i];
      if (a < 0 || b < 0 || a === b) continue;
      const P = m.bb[a], Q = m.bb[b], h = Math.min(P[3] - P[1], Q[3] - Q[1]);
      const gx = Math.max(0, Math.max(P[0], Q[0]) - Math.min(P[2], Q[2])), gy = Math.max(0, Math.max(P[1], Q[1]) - Math.min(P[3], Q[3]));
      if (gy === 0 && gx < h * 1.5) {
        P[0] = Math.min(P[0], Q[0]); P[1] = Math.min(P[1], Q[1]); P[2] = Math.max(P[2], Q[2]); P[3] = Math.max(P[3], Q[3]);
        for (let k = 0; k < B.length; k++) if (m.blk[k] === b) m.blk[k] = a;
      }
    }
  }
  // I riquadri dei caratteri sono stime: integrali, radici, linee di frazione e parentesi grandi escono fuori.
  // Si disegna la pagina una volta fuori schermo e ogni riquadro di formula si allarga finché tocca inchiostro.
  async function inkBlocks(pg, m) {
    if (!m.bb || !m.bb.length) return;
    try {
      const vp = pg.getViewport({ scale: 1.5 }), w = Math.ceil(vp.width), h = Math.ceil(vp.height);
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      const c = cv.getContext("2d", { willReadFrequently: true });
      await pg.render({ canvasContext: c, viewport: vp }).promise;
      const d = c.getImageData(0, 0, w, h).data; cv.width = cv.height = 0;
      const ink = (x, y) => { const i = (y * w + x) * 4; return d[i + 3] > 80 && d[i] + d[i + 1] + d[i + 2] < 560; };
      const row = (y, x0, x1) => { if (y < 0 || y >= h) return false; for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) if (ink(x, y)) return true; return false; };
      const col = (x, y0, y1) => { if (x < 0 || x >= w) return false; for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) if (ink(x, y)) return true; return false; };
      for (const q of m.bb) {
        if (!q) continue;
        const v = vp.convertToViewportRectangle(q);
        let x0 = Math.floor(Math.min(v[0], v[2])), x1 = Math.ceil(Math.max(v[0], v[2])), y0 = Math.floor(Math.min(v[1], v[3])), y1 = Math.ceil(Math.max(v[1], v[3]));
        const hh = y1 - y0, X0 = x0 - hh * .6, X1 = x1 + hh * .6, Y0 = y0 - hh, Y1 = y1 + hh;   // limiti: non si mangiano disegni e righe vicine
        for (let k = 0, grew = true; grew && k < 8; k++) {
          grew = false;
          while (y0 > Y0 && row(y0 - 1, x0, x1)) { y0--; grew = true; }
          while (y1 < Y1 && row(y1 + 1, x0, x1)) { y1++; grew = true; }
          while (x0 > X0 && col(x0 - 1, y0, y1)) { x0--; grew = true; }
          while (x1 < X1 && col(x1 + 1, y0, y1)) { x1++; grew = true; }
        }
        const a = vp.convertToPdfPoint(x0 - 2, y1 + 2), b = vp.convertToPdfPoint(x1 + 2, y0 - 2);
        q[0] = Math.min(a[0], b[0]); q[2] = Math.max(a[0], b[0]); q[1] = Math.min(a[1], b[1]); q[3] = Math.max(a[1], b[1]);
      }
    } catch (e) { console.warn("riquadri delle formule non affinati", e); }
    rowBlocks(m);
  }
  // Pezzi di formula sulla stessa riga (es. "N = ∫…" e "= 2/3 ε") diventano un solo rettangolo,
  // purché fra loro non ci siano parole di testo normale (due formule dentro una frase restano separate).
  function rowBlocks(m) {
    const B = m.boxes, bb = m.bb, s = m.s;
    // centri delle lettere di testo normale (fuori dalle formule), calcolati una volta sola
    const L = [];
    for (let i = 0; i < B.length; i++) { const b = B[i]; if (b && m.blk[i] < 0 && /\p{L}/u.test(s[i])) L.push([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); }
    const word = (P, Q) => {   // almeno due lettere di testo fra i due riquadri: sono due formule dentro una frase
      const x0 = Math.min(P[2], Q[2]), x1 = Math.max(P[0], Q[0]), y0 = Math.max(P[1], Q[1]), y1 = Math.min(P[3], Q[3]);
      let n = 0;
      for (const [cx, cy] of L) if (cx > x0 && cx < x1 && cy > y0 && cy < y1 && ++n >= 2) return true;
      return false;
    };
    for (let k = 0; k < bb.length; k++) if (bb[k] && !bb[k].every(Number.isFinite)) bb[k] = null;
    const into = new Map();
    for (let a = 0; a < bb.length; a++) {
      const P = bb[a]; if (!P) continue;
      for (let b = a + 1; b < bb.length; b++) {
        const Q = bb[b]; if (!Q) continue;
        const h = Math.min(P[3] - P[1], Q[3] - Q[1]), ov = Math.min(P[3], Q[3]) - Math.max(P[1], Q[1]);
        const gx = Math.max(0, Math.max(P[0], Q[0]) - Math.min(P[2], Q[2]));
        if (!(ov >= h * 0.5 && gx <= h * 4) || word(P, Q)) continue;   // scritto così un riquadro con coordinate non valide non si unisce a niente
        P[0] = Math.min(P[0], Q[0]); P[1] = Math.min(P[1], Q[1]); P[2] = Math.max(P[2], Q[2]); P[3] = Math.max(P[3], Q[3]);
        bb[b] = null; into.set(b, a); b = a;   // il riquadro è cresciuto: si ricontrollano gli altri
      }
    }
    const root = k => { while (into.has(k)) k = into.get(k); return k; };
    for (let k = 0; k < B.length; k++) if (m.blk[k] >= 0) m.blk[k] = root(m.blk[k]);
    // tutto quello che sta dentro il rettangolo (cifre, segni, virgole) fa parte della formula
    for (let i = 0; i < B.length; i++) {
      const b = B[i]; if (!b) continue;
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      for (let j = 0; j < bb.length; j++) { const q = bb[j]; if (q && cx >= q[0] && cx <= q[2] && cy >= q[1] && cy <= q[3]) { m.blk[i] = j; break; } }
    }
  }
  // «scheletro» per confrontare testi estratti in modi diversi: solo lettere e cifre, minuscole, senza accenti
  function skel(s) {
    const out = [], map = [];
    for (let i = 0; i < s.length; i++) {
      const c = s[i].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      if (/^[\p{L}\p{N}]$/u.test(c)) { out.push(c); map.push(i); }
    }
    return { k: out.join(""), map };
  }

  // ------------------------------------------------------------------ testo di tutto il documento
  // Le stringhe di tutte le pagine (leggere) restano in memoria; i riquadri dei caratteri solo per poche pagine.
  function docText(doc) {
    if (doc.__mxhl) return doc.__mxhl;
    const T = { pages: [], ready: null, boxes: new Map() };
    T.ready = (async () => {
      for (let i = 1; i <= doc.numPages; i++) {
        const pg = await doc.getPage(i);
        T.pages.push(model((await pg.getTextContent()).items, false).s);
      }
      T.starts = []; let o = 0;
      for (const p of T.pages) { T.starts.push(o); o += p.length + 1; }
      T.all = T.pages.join("\n");
      T.sk = skel(T.all);
      return T;
    })();
    T.pageBoxes = async n => {
      await T.ready;
      if (T.boxes.has(n)) { const b = T.boxes.get(n); T.boxes.delete(n); T.boxes.set(n, b); return b; }
      const pg = await doc.getPage(n), tc = await pg.getTextContent();
      // il nome vero del font (es. LMMathItalic10) dice quali caratteri sono di una formula
      const objs = pg.commonObjs, has = f => { try { return objs.has(f); } catch { return false; } };
      if (tc.items.some(it => it.fontName && !has(it.fontName))) { try { await pg.getOperatorList(); } catch { } }
      const mathFont = f => { try { return !!f && has(f) && MATHF.test(objs.get(f).name || ""); } catch { return false; } };
      const m = model(tc.items, true, mathFont);
      await inkBlocks(pg, m);
      m.vp = pg.getViewport({ scale: 1 });
      T.boxes.set(n, m);
      while (T.boxes.size > 12) T.boxes.delete(T.boxes.keys().next().value);
      return m;
    };
    doc.__mxhl = T;
    return T;
  }
  // posizione globale -> [pagina, indice nella pagina]
  function where(T, g) {
    let lo = 0, hi = T.starts.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (T.starts[m] <= g) lo = m; else hi = m - 1; }
    return [lo + 1, g - T.starts[lo]];
  }
  // dove si trova un'evidenziazione nel documento: { a, b } posizioni globali, oppure null
  function locate(T, hl) {
    const q = hl.q || ""; if (!q.trim()) return null;
    const cands = [];
    const qk = skel(q), qs = qk.k;
    if (qs.length >= 3) {
      // la ricerca guarda solo lettere e cifre normali: le formule in testa e in coda si riprendono dal testo
      const lead = q.slice(0, qk.map[0]), tail = q.slice(qk.map[qs.length - 1] + 1);
      const wide = (a, b) => [lead && T.all.slice(Math.max(0, a - lead.length), a) === lead ? a - lead.length : a, tail && T.all.startsWith(tail, b) ? b + tail.length : b];
      for (let j = T.sk.k.indexOf(qs); j >= 0; j = T.sk.k.indexOf(qs, j + 1)) cands.push(wide(T.sk.map[j], T.sk.map[j + qs.length - 1] + 1));
    }
    if (!cands.length) for (let j = T.all.indexOf(q); j >= 0; j = T.all.indexOf(q, j + 1)) cands.push([j, j + q.length]);
    if (!cands.length) return null;
    if (cands.length === 1) return { a: cands[0][0], b: cands[0][1] };
    // più posizioni possibili: vince quella con il contesto più simile, poi la più vicina alla pagina di prima
    const pre = skel(hl.pre || "").k, suf = skel(hl.suf || "").k;
    let best = null, bs = -1;
    for (const [a, b] of cands) {
      const before = skel(T.all.slice(Math.max(0, a - 80), a)).k, after = skel(T.all.slice(b, b + 80)).k;
      let sc = 0;
      for (let i = 1; i <= Math.min(pre.length, before.length) && pre[pre.length - i] === before[before.length - i]; i++) sc++;
      for (let i = 0; i < Math.min(suf.length, after.length) && suf[i] === after[i]; i++) sc++;
      sc -= Math.abs(where(T, a)[0] - (hl.pg || 1)) * 0.01;
      if (sc > bs) { bs = sc; best = { a, b }; }
    }
    return best;
  }
  // rettangoli (coordinate PDF) dei caratteri [a, b) di una pagina, uniti riga per riga
  function rects(m, a, b) {
    const out = [], seen = new Set();
    for (let i = a; i < b; i++) {
      const r = m.boxes[i]; if (!r) continue;
      // un carattere di una formula: si evidenzia tutto il riquadro della formula
      const k = m.blk ? m.blk[i] : -1;
      if (k >= 0 && m.bb[k]) { if (!seen.has(k)) { seen.add(k); const q = m.bb[k].slice(); q.blk = true; out.push(q); } continue; }
      const L = out[out.length - 1];
      if (L && !L.blk && Math.abs(L[1] - r[1]) < (r[3] - r[1]) * 0.5 && r[0] - L[2] < (r[3] - r[1]) * 1.2) {
        L[2] = Math.max(L[2], r[2]); L[1] = Math.min(L[1], r[1]); L[3] = Math.max(L[3], r[3]);
      } else out.push(r.slice());
    }
    for (const r of out) { const pad = (r[3] - r[1]) * 0.06; r[0] -= pad; r[2] += pad; }
    return out;
  }
  // più evidenziazioni dello stesso colore sulla stessa formula o riga: si colora una volta sola, senza zone più scure
  function once(rs, done, c) {
    const out = [];
    for (const r of rs) {
      const P = done.filter(d => d.c === c && Math.min(d.r[3], r[3]) - Math.max(d.r[1], r[1]) > (r[3] - r[1]) * .6);
      let bits = [r];
      for (const { r: d } of P) bits = bits.flatMap(b => d[2] <= b[0] || d[0] >= b[2] ? [b] : [[b[0], b[1], d[0], b[3]], [d[2], b[1], b[2], b[3]]].filter(x => x[2] - x[0] > .8));
      for (const b of bits) { out.push(b); done.push({ c, r: b }); }
    }
    return out;
  }
  // carattere sotto un punto (coordinate PDF): il più vicino sulla stessa riga
  function charAt(m, x, y) {
    let best = -1, bd = Infinity;
    for (let i = 0; i < m.boxes.length; i++) {
      const r = m.boxes[i]; if (!r) continue;
      const hgt = r[3] - r[1], dy = y < r[1] ? r[1] - y : y > r[3] ? y - r[3] : 0, dx = x < r[0] ? r[0] - x : x > r[2] ? x - r[2] : 0;
      const d = dy * 4 + dx + (dy > hgt ? 1000 : 0);
      if (d < bd) { bd = d; best = i; }
    }
    return bd < 2000 ? best : -1;
  }
  // allarga [a, b) alle parole intere
  function words(s, a, b) {
    while (a > 0 && s[a - 1] !== " ") a--;
    while (b < s.length && s[b] !== " ") b++;
    return [a, b];
  }

  // ------------------------------------------------------------------ salvataggio e sincronizzazione
  const LS = k => "mx.hl:" + k;
  function readLocal(key) { try { return JSON.parse(localStorage.getItem(LS(key))) || { items: [], dirty: false }; } catch { return { items: [], dirty: false }; } }
  // le chiavi che iniziano con "_" sono solo in memoria (per esempio _loc tiene il documento PDF, che non si può salvare)
  const plain = (k, v) => k[0] === "_" ? undefined : v;
  function writeLocal(key, st) { try { localStorage.setItem(LS(key), JSON.stringify(st, plain)); } catch (e) { console.warn("evidenziazioni non salvate", e); } }
  function merge(a, b) {
    const m = new Map();
    for (const it of [...a, ...b]) if (it && it.id && (!m.has(it.id) || (+it.t || 0) >= (+m.get(it.id).t || 0))) m.set(it.id, it);
    return [...m.values()];
  }
  async function remote(key, items) {
    const tok = window.MX_GH_TOKEN && window.MX_GH_TOKEN();
    const post = !!items;
    let url, hd = post ? { "Content-Type": "application/json" } : {};
    if (tok) { url = HL_URL + (post ? "" : "?p=" + encodeURIComponent(key)); hd.Authorization = "Bearer " + tok; }
    else if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) url = "/api/highlights" + (post ? "" : "?p=" + encodeURIComponent(key));
    else throw new Error("nessun account");
    const r = await fetch(url, { method: post ? "POST" : "GET", headers: hd, body: post ? JSON.stringify({ p: key, items }, plain) : undefined, cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "evidenziazioni non raggiungibili");
    return j.items || [];
  }

  // ------------------------------------------------------------------ Appunti+ e simili: evidenziazioni dentro il PDF
  // Le app per iPad «stampano» le evidenziazioni come riquadri pieni semitrasparenti (o in modalità Multiply).
  // Si leggono dalle istruzioni di disegno della pagina e si prende il testo che c'è sotto.
  // indici dei caratteri dentro un riquadro, divisi in tratti: nelle formule l'ordine del testo non è quello sulla pagina
  function under(m, r) {
    // un riquadro alto (attorno a una formula) sfiora anche le righe vicine: conta solo la parte centrale
    const tall = r[3] - r[1] > 22 ? (r[3] - r[1]) * .15 + 2 : 0;
    if (tall) { const q = under1(m, [r[0], r[1] + tall, r[2], r[3] - tall]); if (q.length) return q; }
    return under1(m, r);
  }
  function under1(m, r) {
    const [x0, y0, x1, y1] = r, runs = [];
    m.boxes.forEach((b, i) => {
      if (!b) return;
      const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      if (!(cx >= x0 - 1 && cx <= x1 + 1 && cy >= y0 - 2 && cy <= y1 + 2)) return;
      const L = runs[runs.length - 1];
      if (L && m.s.slice(L[1], i).replace(/\s/g, "").length <= 6) L[1] = i + 1; else runs.push([i, i + 1]);
    });
    const big = runs.filter(([a, b]) => m.s.slice(a, b).replace(/[\s\p{P}]/gu, "").length > 2);
    // ai bordi la parola è intera o non c'è: conta se ne è coperta almeno metà
    const L = /[\p{L}\p{M}]/u, edge = ([a, b]) => {
      let i = a, j = a; while (i > 0 && L.test(m.s[i - 1])) i--; while (j < m.s.length && L.test(m.s[j])) j++;
      if (i < a && j > a) a = (Math.min(j, b) - a) * 2 >= j - i ? i : Math.min(j, b);
      i = b; j = b; while (i > 0 && L.test(m.s[i - 1])) i--; while (j < m.s.length && L.test(m.s[j])) j++;
      if (i < b && j > b) b = (b - Math.max(i, a)) * 2 >= j - i ? j : Math.max(i, a);
      return [a, b];
    };
    return (big.length ? big : runs.slice(0, 1)).map(edge).filter(([a, b]) => b > a);
  }
  // pezzi di riga in lettere normali, con la loro posizione: servono ad allineare due versioni della stessa pagina
  function anchors(m) {
    const out = []; let a = -1;
    const end = b => { if (a >= 0) { const k = skel(m.s.slice(a, b)).k; if (k.length >= 10) out.push({ k, x: m.boxes[a][0], y: m.boxes[a][1] }); } a = -1; };
    let y = 0;
    for (let i = 0; i < m.s.length; i++) {
      const b = m.boxes[i];
      if (!b) continue;
      if (a >= 0 && Math.abs(b[1] - y) > 2) end(i);
      if (!/[A-Za-zÀ-ÿ,.;:'’-]/.test(m.s[i])) { end(i); continue; }
      if (a < 0) { if (!/[A-Za-zÀ-ÿ]/.test(m.s[i])) continue; a = i; y = b[1]; }
    }
    end(m.s.length);
    return out;
  }
  // Un PDF risalvato da iPhone o iPad ha il testo delle formule rovinato (𝜓 diventa 𝑔, «ffi» diventa «!»): cercarlo non basta.
  // Le righe di testo normale vicine dicono di quanto si è spostata la pagina; il riquadro si riporta sul PDF di MILKeX
  // e il testo si legge da lì.
  function aligner(doc, T) {
    const cache = new Map();
    const boxes = n => {
      if (!cache.has(n)) cache.set(n, doc.getPage(n).then(pg => pg.getTextContent()).then(tc => model(tc.items, true)));
      return cache.get(n);
    };
    return async function (m, marks) {
      const votes = [];
      for (const an of anchors(m)) {
        let c = 0;
        for (let j = T.sk.k.indexOf(an.k); j >= 0 && c < 6; j = T.sk.k.indexOf(an.k, j + 1), c++) {
          const [n, i] = where(T, T.sk.map[j]), b = (await boxes(n)).boxes[i];
          if (b && Math.abs(b[0] - an.x) < 3) votes.push({ n, dx: b[0] - an.x, dy: b[1] - an.y, y: an.y });
        }
      }
      for (const mk of marks) {
        const cy = (mk.r[1] + mk.r[3]) / 2;
        let best = null, bs = 0;
        for (const v of votes) {
          const same = votes.filter(u => u.n === v.n && Math.abs(u.dy - v.dy) < 1.5);
          if (same.length < 2 || Math.min(...same.map(u => Math.abs(u.y - cy))) > 160) continue;
          const sc = same.reduce((t, u) => t + 1 / (1 + Math.abs(u.y - cy) / 15), 0);
          if (sc > bs) { bs = sc; best = v; }
        }
        if (!best) continue;
        const M = await boxes(best.n), r = [mk.r[0] + best.dx, mk.r[1] + best.dy, mk.r[2] + best.dx, mk.r[3] + best.dy], runs = under(M, r);
        if (!runs.length) continue;
        // se sotto c'è testo normale deve essere lo stesso: altrimenti lì è cambiato qualcosa e si torna alla ricerca per testo
        const w = (x, q) => q.flatMap(([a, b]) => (x.s.slice(a, b).match(/[A-Za-zÀ-ÿ]{4,}/g) || []));
        const was = w(m, under(m, mk.r)), near = w(M, under(M, [r[0] - 40, r[1] - 14, r[2] + 40, r[3] + 14])).join(" ");
        if (was.length && was.filter(x => near.includes(x)).length < was.length * .5) continue;
        mk.at = { n: best.n, runs, s: M.s };
      }
      while (cache.size > 12) cache.delete(cache.keys().next().value);
    };
  }
  async function readMarked(bytes, target) {
    const align = target ? aligner(target.doc, target.T) : null;
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
    const O = pdfjsLib.OPS, found = [];
    const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
    const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    try {
      for (let n = 1; n <= doc.numPages; n++) {
        const pg = await doc.getPage(n), ol = await pg.getOperatorList();
        let st = { ctm: [1, 0, 0, 1, 0, 0], fill: null, ca: 1, mult: false }, stack = [], path = null;
        const color = a => {
          if (typeof a[0] === "string" && a[0][0] === "#") return a[0];
          if (a.length >= 3) { const k = a[0] > 1 || a[1] > 1 || a[2] > 1 ? 255 : 1; return rgb2hex(a[0] / k, a[1] / k, a[2] / k); }
          return null;
        };
        const marks = [];
        for (let i = 0; i < ol.fnArray.length; i++) {
          const f = ol.fnArray[i], a = ol.argsArray[i];
          if (f === O.save) stack.push({ ...st, ctm: st.ctm.slice() });
          else if (f === O.restore) st = stack.pop() || st;
          else if (f === O.transform) st.ctm = mul(st.ctm, a);
          else if (f === O.paintFormXObjectBegin) { stack.push({ ...st, ctm: st.ctm.slice() }); if (a[0]) st.ctm = mul(st.ctm, a[0]); }
          else if (f === O.paintFormXObjectEnd) st = stack.pop() || st;
          else if (f === O.setFillRGBColor || f === O.setFillColor || f === O.setFillColorN) st.fill = color(a);
          else if (f === O.setGState) for (const [k, v] of a[0] || []) { if (k === "ca") st.ca = v; if (k === "BM") st.mult = /multiply|darken/i.test(String(v && v.name || v)); }
          else if (f === O.constructPath) {
            const mm = a[2];   // [xmin, xmax, ymin, ymax] nello spazio corrente
            if (mm && isFinite(mm[0])) {
              const pts = [ap(st.ctm, mm[0], mm[2]), ap(st.ctm, mm[1], mm[2]), ap(st.ctm, mm[0], mm[3]), ap(st.ctm, mm[1], mm[3])];
              const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
              path = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
            } else path = null;
          } else if ((f === O.fill || f === O.eoFill) && path) {
            const [x0, y0, x1, y1] = path, w = x1 - x0, hgt = y1 - y0, c = st.fill;
            const light = c && hex2rgb(c).reduce((s, v) => s + v, 0) > 1.2, white = c && hex2rgb(c).every(v => v > 0.94);
            if (c && !white && (st.ca < 0.95 || (st.mult && light)) && hgt > 3 && hgt < (st.ca < 0.95 && st.mult ? 400 : 60) && w > 4) marks.push({ r: path, c, o: st.ca < 0.95 ? Math.round(st.ca * 100) / 100 : OP0 });
            path = null;
          } else if (f === O.endPath || f === O.stroke || f === O.closeStroke || f === O.fillStroke) path = null;
        }
        if (!marks.length) { pg.cleanup(); continue; }
        const m = model((await pg.getTextContent()).items, true);
        if (align) await align(m, marks);
        for (const mk of marks) {
          const at = mk.at || { n, runs: under(m, mk.r), s: m.s };
          for (const [a, b] of at.runs) found.push({ pg: at.n, a, b, c: mk.c, o: mk.o, s: at.s });
        }
        pg.cleanup();
      }
    } finally { await doc.destroy(); }
    // una frase su più righe sono più riquadri vicini dello stesso colore: si uniscono
    found.sort((x, y) => x.pg - y.pg || x.a - y.a);
    const out = [];
    for (const f of found) {
      const L = out[out.length - 1];
      if (L && L.pg === f.pg && L.c === f.c && L.s === f.s && f.a <= L.b + 2 && !f.s.slice(L.b, f.a).trim()) L.b = Math.max(L.b, f.b);
      else if (!(L && L.pg === f.pg && L.c === f.c && L.s === f.s && f.a >= L.a && f.b <= L.b)) out.push({ ...f });
    }
    return out.map(f => ({ id: uid(), t: Date.now(), c: f.c, o: f.o, pg: f.pg, q: f.s.slice(f.a, f.b).trim(), pre: whole(f.s.slice(Math.max(0, f.a - 40), f.a)), suf: whole(f.s.slice(f.b, f.b + 40)) }))
      .filter(x => x.q);
  }

  // di quelle lette, solo ciò che non è già evidenziato con lo stesso colore: importando due volte non si raddoppia niente
  function fresh(T, have, got) {
    const old = have.map(x => ({ c: x.c, l: locate(T, x) })).filter(x => x.l), add = [];
    for (const x of got) {
      const l = locate(T, x); if (!l) continue;
      let n = 0, hit = 0;
      const near = old.filter(o => o.c === x.c && o.l.a < l.b && o.l.b > l.a);
      for (let i = l.a; i < l.b; i++) if (T.all[i].trim()) { n++; if (near.some(o => i >= o.l.a && i < o.l.b)) hit++; }
      if (hit < n * .7) { add.push(x); old.push({ c: x.c, l }); }
    }
    return add;
  }

  // ------------------------------------------------------------------ PDF con le evidenziazioni (annotazioni vere)
  async function exportPdf(bytes, doc, list) {
    if (!window.PDFLib) throw new Error("manca la libreria per scrivere il PDF");
    const { PDFDocument, PDFName, PDFArray, PDFString, PDFHexString } = PDFLib;
    const T = await docText(doc).ready, out = await PDFDocument.load(bytes, { updateMetadata: false });
    const pages = out.getPages(), ctx = out.context;
    let n = 0; const done = new Map();
    for (const hl of list) {
      const L = locate(T, hl); if (!L) continue;
      const [p0, a0] = where(T, L.a), [p1, b1] = where(T, L.b - 1);
      for (let p = p0; p <= p1; p++) {
        const m = await T.pageBoxes(p), a = p === p0 ? a0 : 0, b = p === p1 ? b1 + 1 : m.s.length;
        if (!done.has(p)) done.set(p, []);
        const rs = once(rects(m, a, b), done.get(p), hl.c); if (!rs.length || !pages[p - 1]) continue;
        const [r, g, bb] = hex2rgb(hl.c);
        const X0 = Math.min(...rs.map(q => q[0])), Y0 = Math.min(...rs.map(q => q[1])), X1 = Math.max(...rs.map(q => q[2])), Y1 = Math.max(...rs.map(q => q[3]));
        const quads = [];
        rs.forEach(q => quads.push(q[0], q[3], q[2], q[3], q[0], q[1], q[2], q[1]));
        // aspetto disegnato (Multiply), per le app che non disegnano da sole le evidenziazioni
        const op = opOf(hl), gs = ctx.obj({ Type: "ExtGState", BM: "Multiply", ca: op, CA: op });
        const body = "/G gs " + [r, g, bb].map(v => v.toFixed(3)).join(" ") + " rg " + rs.map(q => `${q[0].toFixed(2)} ${q[1].toFixed(2)} ${(q[2] - q[0]).toFixed(2)} ${(q[3] - q[1]).toFixed(2)} re`).join(" ") + " f";
        const ap = ctx.stream(body, { Type: "XObject", Subtype: "Form", BBox: [X0, Y0, X1, Y1], Resources: { ExtGState: { G: gs } } });
        const annot = ctx.obj({
          Type: "Annot", Subtype: "Highlight", Rect: [X0, Y0, X1, Y1], QuadPoints: quads, C: [r, g, bb], CA: op, F: 4,
          T: PDFString.of("MILKeX"), Contents: PDFHexString.fromText(hl.q.slice(0, 300)), NM: PDFString.of("mx-" + hl.id + "-" + p),
          AP: { N: ctx.register(ap) },
        });
        const ref = ctx.register(annot), node = pages[p - 1].node;
        let arr = node.lookup(PDFName.of("Annots"));
        if (!(arr instanceof PDFArray)) { arr = ctx.obj([]); node.set(PDFName.of("Annots"), arr); }
        arr.push(ref); n++;
      }
    }
    return { bytes: await out.save(), count: n };
  }

  // al massimo un aggiornamento per fotogramma, sempre con l'ultima posizione
  function perFrame(fn) {
    let args = null, run = false;
    const tick = async () => { const a = args; args = null; try { await fn(...a); } finally { if (args) requestAnimationFrame(tick); else run = false; } };
    return (...a) => { args = a; if (!run) { run = true; requestAnimationFrame(tick); } };
  }
  // ------------------------------------------------------------------ stile
  const css = `
.mxhl-l{position:absolute;inset:0;pointer-events:none;z-index:3}
.mxhl-l i{position:absolute;mix-blend-mode:multiply;border-radius:2px}
.mxhl-l i.pv{outline:1.5px dashed rgba(0,0,0,.35)}
.mxhl-on .mxhl-pg{cursor:text;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.mxhl-on .mxhl-pg .textLayer,.mxhl-on .mxhl-pg .linkLayer,.mxhl-on .mxhl-pg .lnk,.mxhl-on .mxhl-pg .plink{pointer-events:none!important}
#mxhl-bar{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 92px);z-index:3400;display:flex;align-items:center;gap:6px;
  padding:7px 9px;border-radius:16px;background:var(--mxhl-bg,#1d1726);color:var(--mxhl-fg,#efeaf8);border:1px solid rgba(127,127,127,.28);box-shadow:0 10px 28px -12px rgba(0,0,0,.6);
  font:500 13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;max-width:calc(100vw - 16px);width:max-content;flex-wrap:wrap;justify-content:center}
:root[data-theme="light"] #mxhl-bar{--mxhl-bg:#fffaf2;--mxhl-fg:#2a2233}
#mxhl-bar .dot{width:28px;height:28px;border-radius:50%;border:2px solid transparent;cursor:pointer;padding:0}
#mxhl-bar .dot.on{border-color:currentColor;box-shadow:0 0 0 2px rgba(127,127,127,.25)}
#mxhl-bar .b{background:transparent;border:1px solid rgba(127,127,127,.3);color:inherit;border-radius:10px;padding:6px 10px;cursor:pointer;font:inherit}
#mxhl-bar .b:hover{border-color:currentColor}
#mxhl-bar .st{opacity:.7;font-size:12px;padding:0 4px}
.mxhl-pal{display:flex;flex-direction:column;gap:8px;align-items:stretch;flex:1 1 100%}
.mxhl-dots{display:flex;gap:10px;justify-content:center}
#mxhl-bar .dot,#mxhl-menu .dot{position:relative}
.mxhl-pal .dot.on::after,.mxhl-penp .dot.on::after,#mxhl-menu .dot.on::after{content:"";position:absolute;inset:5px;border-radius:50%;border:3px solid #fff}
.mxhl-pal .dot.on,.mxhl-penp .dot.on{border-color:transparent;box-shadow:none}
.dot.rb{background:conic-gradient(red,#ff0,lime,cyan,blue,#f0f,red);overflow:hidden}
.dot.rb::before{content:"";position:absolute;inset:0;border-radius:50%;background:radial-gradient(#fff 0,rgba(255,255,255,0) 70%)}
.dot.rb input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer;border:0;padding:0}
.mxhl-op{display:flex;flex-direction:column;align-items:center;gap:4px}
.mxhl-op b{font:500 13px/1 ui-monospace,monospace;opacity:.7}
.mxhl-op input{-webkit-appearance:none;appearance:none;width:min(320px,70vw);height:22px;border-radius:11px;margin:0;cursor:pointer;
  background:linear-gradient(90deg,rgba(var(--c),0),rgb(var(--c))),repeating-conic-gradient(#888 0 25%,#ccc 0 50%) 0 0/10px 10px}
.mxhl-op input::-webkit-slider-thumb{-webkit-appearance:none;width:40px;height:26px;border-radius:13px;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.mxhl-op input::-moz-range-thumb{width:40px;height:26px;border-radius:13px;background:#fff;border:0;box-shadow:0 1px 4px rgba(0,0,0,.4)}
.mxhl-op input::-moz-range-track{background:transparent}
.mxhl-tools{display:flex;gap:6px;justify-content:center;flex:1 1 100%}
.mxhl-tools .b.on{background:rgba(127,127,127,.22);border-color:currentColor}
.mxhl-pen{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:6;overflow:visible}
.mxhl-pen path{fill:none;stroke-linecap:round;stroke-linejoin:round;transition:opacity .45s}
.mxhl-pen path.go{opacity:0}
.mxhl-penp{display:flex;flex-direction:column;gap:10px;align-items:center;flex:1 1 100%}
.mxhl-pw{display:flex;gap:8px}
.mxhl-pw button{width:40px;height:40px;border-radius:10px;border:0;background:#000;cursor:pointer;display:grid;place-items:center;padding:0}
.mxhl-pw button i{display:block;background:#fff;height:22px;transform:rotate(25deg);border-radius:1px}
.mxhl-pw button.on{background:#fff}.mxhl-pw button.on i{background:#000}
.mxhl-idle{display:flex;align-items:center;gap:8px;font-size:13px}
.mxhl-idle b{min-width:40px;text-align:center;padding:6px 8px;border-radius:8px;background:rgba(127,127,127,.2);font:500 14px ui-monospace,monospace}
.mxhl-idle .b{min-width:38px;font-size:18px;line-height:1;padding:4px 10px}
.mxhl-pen-on .mxhl-pg{cursor:crosshair}
.mxhl-er-on .mxhl-pg{cursor:cell}
.mxhl-l i.er{background:rgba(127,127,127,.35)!important;opacity:1!important;outline:1.5px dashed rgba(0,0,0,.45)}
.mxhl-erp{display:flex;flex-direction:column;gap:8px;align-items:stretch;flex:1 1 100%;min-width:min(330px,80vw)}
.mxhl-seg{display:flex;background:rgba(127,127,127,.18);border-radius:12px;padding:3px}
.mxhl-seg button{flex:1;border:0;background:transparent;color:inherit;font:600 14px system-ui,sans-serif;padding:7px 10px;border-radius:9px;cursor:pointer}
.mxhl-seg button.on{background:rgba(127,127,127,.45)}
.mxhl-row{display:flex;align-items:center;justify-content:space-between;gap:10px;background:rgba(127,127,127,.12);border-radius:12px;padding:9px 12px;font-size:14px}
.mxhl-sw{position:relative;width:46px;height:28px;flex:none}
.mxhl-sw input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer}
.mxhl-sw i{position:absolute;inset:0;border-radius:14px;background:rgba(127,127,127,.45);transition:background .15s;pointer-events:none}
.mxhl-sw i::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:transform .15s}
.mxhl-sw input:checked+i{background:#5ac85a}.mxhl-sw input:checked+i::after{transform:translateX(18px)}
.mxhl-act{border:0;text-align:left;background:rgba(127,127,127,.12);border-radius:12px;padding:10px 12px;font:500 14px system-ui,sans-serif;cursor:pointer;color:#3d7ae8}
.mxhl-act.red{color:#e0453a}
#mxhl-menu{position:fixed;z-index:3500;display:flex;flex-direction:column;gap:8px;align-items:center;padding:6px 8px;border-radius:12px;background:var(--mxhl-bg,#1d1726);color:var(--mxhl-fg,#efeaf8);border:1px solid rgba(127,127,127,.3);box-shadow:0 8px 22px -10px rgba(0,0,0,.6);font:500 13px system-ui,sans-serif}
:root[data-theme="light"] #mxhl-menu{--mxhl-bg:#fffaf2;--mxhl-fg:#2a2233}
#mxhl-menu .dot{width:24px;height:24px;border-radius:50%;border:0;cursor:pointer}
#mxhl-menu .b{background:transparent;border:1px solid rgba(127,127,127,.3);color:inherit;border-radius:9px;padding:5px 9px;cursor:pointer;font:inherit}
#mxhl-sheet{position:fixed;inset:0;z-index:3600;background:rgba(10,6,18,.55);display:grid;place-items:center;padding:16px}
#mxhl-sheet>div{background:var(--mxhl-bg,#1d1726);color:var(--mxhl-fg,#efeaf8);border-radius:16px;max-width:560px;width:100%;max-height:80vh;overflow:auto;padding:16px 18px;font:14px/1.45 system-ui,sans-serif}
:root[data-theme="light"] #mxhl-sheet>div{--mxhl-bg:#fffaf2;--mxhl-fg:#2a2233}
#mxhl-sheet h3{margin:0 0 8px;font-size:16px;font-weight:600}
#mxhl-sheet .it{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid rgba(127,127,127,.2)}
#mxhl-sheet .sw{width:14px;height:14px;border-radius:4px;flex:none;margin-top:3px}
#mxhl-sheet .q{flex:1}
#mxhl-sheet .b{background:transparent;border:1px solid rgba(127,127,127,.3);color:inherit;border-radius:9px;padding:5px 10px;cursor:pointer;font:inherit}
#mxhl-sheet .row{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}
#mxhl-bar.tb{top:var(--mxhl-top,calc(env(safe-area-inset-top,0px) + 64px));bottom:auto;flex-wrap:wrap;gap:2px;padding:4px 6px;border-radius:14px;justify-content:flex-start}
#mxhl-bar .ti{flex:none;width:36px;height:44px;margin:0;border:0;background:transparent;color:inherit;border-radius:10px;cursor:pointer;display:grid;place-items:end center;padding:0 0 2px;position:relative}
#mxhl-bar .ti.ic{place-items:center;padding:0}
@media (max-width:760px),(pointer:coarse){#mxhl-bar.tb{gap:0}#mxhl-bar .ti{width:44px}}
#mxhl-bar .ti:disabled{opacity:.3;cursor:default}
#mxhl-bar .ti:not(:disabled):hover{background:rgba(127,127,127,.14)}
#mxhl-bar .ti.on{background:rgba(127,127,127,.24)}
#mxhl-bar .ti.on svg.tool{transform:translateY(-4px)}
#mxhl-bar .ti svg{display:block;transition:transform .15s}
#mxhl-bar .sep{flex:none;width:1px;height:26px;background:rgba(127,127,127,.3);margin:0 4px}
#mxhl-bar .tb-st{flex:none;opacity:.6;font-size:12px;padding:0 6px;white-space:nowrap}
#mxhl-pop{position:fixed;z-index:3450;padding:12px;border-radius:16px;background:var(--mxhl-bg,#1d1726);color:var(--mxhl-fg,#efeaf8);border:1px solid rgba(127,127,127,.28);box-shadow:0 14px 34px -12px rgba(0,0,0,.6);
  font:500 13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;flex-direction:column;gap:8px;max-width:calc(100vw - 16px)}
:root[data-theme="light"] #mxhl-pop{--mxhl-bg:#fffaf2;--mxhl-fg:#2a2233}
#mxhl-pop .b{background:transparent;border:1px solid rgba(127,127,127,.3);color:inherit;border-radius:10px;padding:6px 10px;cursor:pointer;font:inherit}
#mxhl-pop .dot{width:28px;height:28px;border-radius:50%;border:2px solid transparent;cursor:pointer;padding:0;position:relative}
#mxhl-pop .dot.on::after{content:"";position:absolute;inset:5px;border-radius:50%;border:3px solid #fff}
#mxhl-pop .mxhl-pal,#mxhl-pop .mxhl-penp,#mxhl-pop .mxhl-erp{flex:none}
#mxhl-pop .mxhl-act.plain{color:inherit}
#mxhl-bar .ti .lb{display:none}
#mxhl-bar.lbl .ti{width:auto;display:flex;align-items:flex-end;gap:6px;padding:0 10px 0 6px}
#mxhl-bar.lbl .ti.ic{align-items:center;padding:0 10px 0 8px}
#mxhl-bar.lbl .ti .lb{display:block;font:500 13px/1 var(--font-ui,"Geist",system-ui,sans-serif);white-space:nowrap;margin-bottom:12px}
#mxhl-bar.lbl .ti.ic .lb{margin:0}
#mxhl-sheet.ask>div{max-width:400px;padding:20px 22px 16px}
#mxhl-sheet.ask h3{font:500 16px/1.35 var(--font-ui,"Geist",system-ui,sans-serif);margin:0 0 6px}
#mxhl-sheet.ask p{margin:0;font-size:13px}
#mxhl-sheet.ask .row{margin-top:18px}
#mxhl-sheet .b.danger{background:#d2452f;border-color:#d2452f;color:#fff}
#mxhl-sheet .b.danger:hover{background:#b93a26;color:#fff}
/* ---- stile MILKeX ---- */
#mxhl-bar,#mxhl-pop,#mxhl-menu,#mxhl-sheet>div{
  --hp:var(--panel,var(--glass,#fffcf6));--hp2:var(--panel2,var(--glass2,#f8f3ea));--hi:var(--text,var(--ink,#1d1726));--hm:var(--ink-2,var(--muted,#4a4357));
  --hl:var(--line-2,var(--line,rgba(29,23,38,.16)));--ha:var(--purple,var(--violet,#7a4fd0));--has:var(--purple-soft,rgba(122,79,208,.12));--hv:var(--ha);
  background:var(--hp);color:var(--hi);border:1px solid var(--hl);box-shadow:var(--sh-2,0 14px 36px rgba(29,23,38,.12));
  font-family:var(--font-ui,"Geist",system-ui,sans-serif)}
#mxhl-bar.tb{border-radius:var(--r-lg,12px);padding:4px 8px;gap:2px;width:max-content;box-sizing:border-box}
#mxhl-bar .ti{border-radius:var(--r-sm,6px);color:var(--hm)}
#mxhl-bar .ti:not(:disabled):hover{background:var(--hp2);color:var(--hi)}
:root[data-theme="dark"] #mxhl-bar .tool path:first-child{fill:#75698f}   /* il corpo della penna si stacca dal fondo scuro */
#mxhl-bar .ti.on{background:var(--has);color:var(--ha);box-shadow:inset 0 -2px 0 var(--ha)}
#mxhl-bar .ti:focus-visible,#mxhl-pop button:focus-visible{outline:2px solid var(--ha);outline-offset:1px}
#mxhl-bar .sep{background:var(--hl)}
#mxhl-bar .tb-st,#mxhl-pop .st{font-family:var(--font-mono,"Geist Mono",monospace);font-size:12px;color:var(--hm);opacity:1;font-variant-numeric:tabular-nums}
#mxhl-bar .b.miss{border:1px solid var(--hv);color:var(--hv);background:transparent;border-radius:var(--r-sm,6px);padding:4px 10px;font:500 12px var(--font-ui,"Geist",system-ui)}
#mxhl-pop{border-radius:var(--r-lg,12px);padding:14px;gap:10px;font-size:13px}
#mxhl-menu{border-radius:var(--r-md,8px)}#mxhl-menu .b{border-color:var(--hl);border-radius:var(--r-sm,6px)}#mxhl-menu .b:hover{border-color:var(--ha)}
#mxhl-pop .dot{width:26px;height:26px;border:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}
#mxhl-pop .dot.on{box-shadow:0 0 0 2px var(--hp),0 0 0 4px var(--ha)}
#mxhl-pop .dot.on::after{display:none}
.mxhl-op b,.mxhl-idle b{font-family:var(--font-mono,"Geist Mono",monospace);color:var(--hm);opacity:1}
.mxhl-op input{border-radius:var(--r-sm,6px)}
.mxhl-op input::-webkit-slider-thumb{width:22px;height:22px;border-radius:3px;box-shadow:0 0 0 2px var(--ha),0 1px 4px rgba(0,0,0,.3)}
.mxhl-op input::-moz-range-thumb{width:22px;height:22px;border-radius:3px;box-shadow:0 0 0 2px var(--ha),0 1px 4px rgba(0,0,0,.3)}
.mxhl-pw{gap:6px}
.mxhl-pw button{width:36px;height:36px;border-radius:var(--r-sm,10px);background:var(--hp2);box-shadow:inset 0 0 0 1px var(--hl)}
.mxhl-pw button i{background:var(--hi)}
.mxhl-pw button.on{background:var(--has);box-shadow:inset 0 0 0 1.5px var(--ha)}
.mxhl-pw button.on i{background:var(--ha)}
.mxhl-idle{color:var(--hm);font-size:12.5px}
.mxhl-idle b{background:var(--hp2);color:var(--hi);border-radius:8px;font-size:13px}
#mxhl-pop .b,#mxhl-sheet .b{border:1px solid var(--hl);background:transparent;color:var(--hi);border-radius:var(--r-sm,10px);font:500 13px var(--font-ui,"Geist",system-ui)}
#mxhl-pop .b:hover,#mxhl-sheet .b:hover{background:var(--hp2)}
#mxhl-pop .b,#mxhl-sheet .b{min-height:36px}#mxhl-sheet .b{padding:6px 14px}
#mxhl-sheet button:focus-visible,#mxhl-menu button:focus-visible{outline:2px solid var(--ha);outline-offset:2px}
.mxhl-idle .b{min-width:32px;padding:3px 8px;font-size:16px}
.mxhl-seg{background:var(--hp2);border-radius:var(--r-sm,10px);padding:3px;box-shadow:inset 0 0 0 1px var(--hl)}
.mxhl-seg button{font:500 13px var(--font-ui,"Geist",system-ui);color:var(--hm);border-radius:8px;padding:6px 10px}
.mxhl-seg button.on{background:var(--hp);color:var(--hi);box-shadow:var(--sh-1,0 1px 3px rgba(0,0,0,.12))}
.mxhl-row{background:transparent;border:1px solid var(--hl);border-radius:var(--r-sm,10px);padding:8px 12px;font-size:13px}
.mxhl-sw{width:40px;height:24px}
.mxhl-sw i{background:var(--hl);border-radius:var(--r-sm,6px)}
.mxhl-sw i::after{width:18px;height:18px;border-radius:3px;box-shadow:0 1px 2px rgba(0,0,0,.25)}
.mxhl-sw input:checked+i{background:var(--ha)}.mxhl-sw input:checked+i::after{transform:translateX(16px)}
.mxhl-act{background:transparent;border:1px solid transparent;border-radius:var(--r-sm,10px);padding:8px 12px;font:500 13px var(--font-ui,"Geist",system-ui);color:var(--hi)}
.mxhl-act:hover{background:var(--hp2);border-color:var(--hl)}
.mxhl-act:not(.plain):not(.red){color:var(--hv)}
.mxhl-act.red{color:var(--danger-text,#b5302a)}
#mxhl-sheet{background:rgba(16,12,27,.45)}
#mxhl-sheet>div{border-radius:var(--r-lg,12px);padding:18px 20px}
#mxhl-sheet .b.danger{background:var(--danger,#c0392b);border-color:transparent;color:#fff}#mxhl-sheet .b.danger:hover{background:var(--danger-h,#a93226)}
#mxhl-sheet h3{font:400 20px var(--font-tex,Georgia,serif)}
#mxhl-sheet p{color:var(--hm)}
#mxhl-sheet .it{border-top:1px solid var(--hl)}
#mxhl-sheet .q{font-family:var(--font-tex,Georgia,serif);font-size:15px}
.mxhl-l i.er{outline-color:var(--purple,#7a4fd0)}
/* col dito: 44px per ciò che si tocca, anche dove il segno resta piccolo */
@media (max-width:760px),(pointer:coarse){
#mxhl-pop .b,#mxhl-sheet .b,#mxhl-menu .b,#mxhl-bar .b.miss,.mxhl-seg button,.mxhl-act,.mxhl-row{min-height:44px}
.mxhl-pw{gap:4px}.mxhl-pw button{width:44px;height:44px}
.mxhl-op input{height:44px;background-clip:content-box;padding:11px 0;box-sizing:border-box}
#mxhl-pop .mxhl-dots{gap:18px}#mxhl-pop .dot::after,#mxhl-pop .dot.on::after{content:"";display:block;position:absolute;inset:-9px;border:0;border-radius:0}
#mxhl-pop .dot.rb{overflow:visible}#mxhl-pop .dot.rb input{inset:-9px;width:44px;height:44px}
.mxhl-idle .b{min-width:44px}}
`;
  function addCss() { if (!document.getElementById("mxhl-css")) { const s = document.createElement("style"); s.id = "mxhl-css"; s.textContent = css; document.head.append(s); } }
  const el = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [n, v] of Object.entries(a)) { if (n.startsWith("on")) e[n] = v; else if (v != null) e.setAttribute(n, v); } e.append(...k.filter(x => x != null)); return e; };

  // tavolozza: 5 colori, colore libero e cursore dell'opacità. onChange(colore, opacità, scelta finita)
  function palette(c0, o0, onChange) {
    let c = c0, o = o0;
    const rgb = x => hex2rgb(x).map(v => Math.round(v * 255)).join(",");
    const box = el("div", { class: "mxhl-pal" });
    const pick = el("input", { type: "color", value: c, "aria-label": "Altro colore" });
    const rb = el("label", { class: "dot rb", title: "Altro colore" }, pick);
    const dots = COLORS.map(([x, n]) => el("button", { class: "dot", title: n, "aria-label": n, style: `background:${x}`, onclick: () => upd(x, true) }));
    const num = el("b", {}, String(Math.round(o * 100)));
    const rng = el("input", { type: "range", min: "5", max: "100", value: String(Math.round(o * 100)), "aria-label": "Opacità" });
    const upd = (x, done) => {
      c = x.toLowerCase();
      const known = COLORS.some(([k]) => k === c);
      dots.forEach((d, i) => d.classList.toggle("on", COLORS[i][0] === c));
      rb.classList.toggle("on", !known);
      rb.style.background = known ? "" : c;
      rng.style.setProperty("--c", rgb(c));
      onChange(c, o, done);
    };
    pick.oninput = () => upd(pick.value, false);
    pick.onchange = () => upd(pick.value, true);
    rng.oninput = () => { o = +rng.value / 100; num.textContent = rng.value; onChange(c, o, false); };
    rng.onchange = () => onChange(c, o, false);
    box.append(el("div", { class: "mxhl-dots" }, ...dots, rb), el("div", { class: "mxhl-op" }, num, rng));
    c = String(c).toLowerCase();
    dots.forEach((d, i) => d.classList.toggle("on", COLORS[i][0] === c));
    if (!COLORS.some(([k]) => k === c)) { rb.classList.add("on"); rb.style.background = c; }
    rng.style.setProperty("--c", rgb(c));
    return box;
  }

  // ------------------------------------------------------------------ il controllo collegato a un visualizzatore
  // opts: { key, getDoc(), pageDiv(n), pageNum(div), getBytes(), fileName, barBottom? }
  function attach(opts) {
    addCss();
    let st = readLocal(opts.key), color = /^#[0-9a-f]{6}$/i.test(localStorage.getItem("mx.hl.color") || "") ? localStorage.getItem("mx.hl.color") : COLORS[1][0],
      op = Math.min(1, Math.max(0.05, +localStorage.getItem("mx.hl.op") || OP0)), on = false,
      tool = ["pen", "er"].includes(localStorage.getItem("mx.hl.tool")) ? localStorage.getItem("mx.hl.tool") : "hl",
      erMode = localStorage.getItem("mx.er.mode") === "obj" ? "obj" : "px", erBack = localStorage.getItem("mx.er.back") !== "0",
      prevTool = localStorage.getItem("mx.hl.prev") === "pen" ? "pen" : "hl",
      penC = /^#[0-9a-f]{6}$/i.test(localStorage.getItem("mx.pen.color") || "") ? localStorage.getItem("mx.pen.color") : PEN_COLORS[0][0],
      penW = Math.min(5, Math.max(0, +(localStorage.getItem("mx.pen.w") ?? 1) | 0)),
      idle = Math.min(10, Math.max(0.5, +localStorage.getItem("mx.pen.idle") || 1)), fadeT = null, sawPencil = false, switching = false, bar = null, missing = [];
    const live = () => st.items.filter(x => !x.del);
    // annulla/ripeti: istantanee dell'elenco; il ripristino segna come nuove (t = adesso) le voci cambiate, così vince anche nella sincronizzazione
    const snap = () => JSON.stringify(st.items, (k, v) => k[0] === "_" ? undefined : v);
    let undoS = [], redoS = [], last = snap();
    const save = pre => { const now = snap(), base = pre ?? last; if (now !== base) { undoS.push(base); if (undoS.length > 100) undoS.shift(); redoS = []; } last = now; st.dirty = true; writeLocal(opts.key, st); sync(); updUndo(); };
    let busy = 0;   // azione in corso (gomma): la sincronizzazione non sposta la base dell'annulla
    function restore(from, to) {
      if (!from.length) return;
      const target = JSON.parse(from.pop()), cur = snap(); to.push(cur);
      const tm = new Map(target.map(x => [x.id, x])), now = Date.now();
      for (const x of st.items) {
        const y = tm.get(x.id);
        if (!y) { if (!x.del) Object.assign(x, { del: 1, t: now }); }
        else { const a = { ...y }; delete a.t; const b = { ...x }; delete b.t; for (const k in b) if (k[0] === "_") delete b[k];
          if (JSON.stringify(a) !== JSON.stringify(b)) { for (const k of Object.keys(x)) if (k[0] !== "_") delete x[k]; Object.assign(x, y, { t: now }); delete x._loc; } tm.delete(x.id); }
      }
      for (const y of tm.values()) st.items.push({ ...y, t: now });
      last = snap(); st.dirty = true; writeLocal(opts.key, st); sync(); repaint(); updUndo(); updBar();
    }
    const undo = () => restore(undoS, redoS), redo = () => restore(redoS, undoS);
    function updUndo() { if (!bar) return; const u = bar.querySelector(".u"), r = bar.querySelector(".r"); if (u) u.disabled = !undoS.length; if (r) r.disabled = !redoS.length; }
    let syncing = null, again = false, syncErr = "";
    async function sync() {
      if (syncing) { again = true; return syncing; }
      syncing = (async () => {
        try {
          const rem = st.dirty ? await remote(opts.key, st.items) : await remote(opts.key);
          st.items = merge(st.items, rem); st.dirty = false; syncErr = ""; if (!busy) last = snap();
          writeLocal(opts.key, st); repaint();
        } catch (e) { syncErr = e.message; }
        finally { syncing = null; updBar(); if (again) { again = false; sync(); } }
      })();
      return syncing;
    }
    // ---- disegno
    async function paint(div, n) {
      const doc = opts.getDoc(); if (!doc || !div) return;
      div.classList.add("mxhl-pg"); bind(div); penBind(div);
      if (!live().length) { div.querySelector(":scope>.mxhl-l")?.replaceChildren(); return; }   // niente evidenziazioni: non serve leggere il testo
      const T = docText(doc); await T.ready;
      if (opts.getDoc() !== doc) return;
      // i riquadri delle lettere costano un disegno intero della pagina: solo dove c'è un'evidenziazione
      const qui = live().some(hl => { const L = (hl._loc && hl._loc.doc === doc ? hl._loc : hl._loc = { doc, r: locate(T, hl) }).r; return L && n >= where(T, L.a)[0] && n <= where(T, L.b - 1)[0]; });
      if (!qui) { div.querySelector(":scope>.mxhl-l")?.replaceChildren(); return; }
      const m = await T.pageBoxes(n), W = m.vp.width, H = m.vp.height;
      let layer = div.querySelector(":scope>.mxhl-l");
      if (!layer) { layer = el("div", { class: "mxhl-l" }); div.append(layer); }
      layer.replaceChildren();
      const done = [];
      for (const hl of live()) {
        const L = hl._loc && hl._loc.doc === doc ? hl._loc.r : (hl._loc = { doc, r: locate(T, hl) }).r;
        if (!L) continue;
        const [p0, a0] = where(T, L.a), [p1, b1] = where(T, L.b - 1);
        if (n < p0 || n > p1) continue;
        for (const r of once(rects(m, n === p0 ? a0 : 0, n === p1 ? b1 + 1 : m.s.length), done, hl.c)) {
          const v = m.vp.convertToViewportRectangle(r);
          layer.append(el("i", { "data-id": hl.id, style: `background:${hl.c};opacity:${opOf(hl)};left:${Math.min(v[0], v[2]) / W * 100}%;top:${Math.min(v[1], v[3]) / H * 100}%;width:${Math.abs(v[2] - v[0]) / W * 100}%;height:${Math.abs(v[3] - v[1]) / H * 100}%` }));
        }
      }
    }
    function repaint() {
      const doc = opts.getDoc(); if (!doc) return;
      for (const hl of st.items) if (hl._loc && hl._loc.doc === doc) delete hl._loc;
      for (let n = 1; n <= doc.numPages; n++) { const d = opts.pageDiv(n); if (d && d.querySelector("canvas")) paint(d, n); }
      checkMissing();
    }
    async function checkMissing() {
      const doc = opts.getDoc(); if (!doc) return;
      const T = docText(doc); await T.ready;
      missing = live().filter(hl => !locate(T, hl)); updBar();
    }
    // ---- trascinare per evidenziare
    function bind(div) {
      if (div.__mxhl) return; div.__mxhl = true;
      let drag = null;
      const toPdf = async (cx, cy) => {
        const n = opts.pageNum(div), T = docText(opts.getDoc()), m = await T.pageBoxes(n), r = div.getBoundingClientRect();
        const [x, y] = m.vp.convertToPdfPoint((cx - r.left) / r.width * m.vp.width, (cy - r.top) / r.height * m.vp.height);
        return { n, m, i: charAt(m, x, y) };
      };
      const preview = (m, n, a, b) => {
        let layer = div.querySelector(":scope>.mxhl-l"); if (!layer) { layer = el("div", { class: "mxhl-l" }); div.append(layer); }
        layer.querySelectorAll(".pv").forEach(x => x.remove());
        const [wa, wb] = words(m.s, a, b);
        for (const r of rects(m, wa, wb)) {
          const v = m.vp.convertToViewportRectangle(r), W = m.vp.width, H = m.vp.height;
          layer.append(el("i", { class: "pv", style: `background:${color};opacity:${op};left:${Math.min(v[0], v[2]) / W * 100}%;top:${Math.min(v[1], v[3]) / H * 100}%;width:${Math.abs(v[2] - v[0]) / W * 100}%;height:${Math.abs(v[3] - v[1]) / H * 100}%` }));
        }
      };
      const start = async (cx, cy) => { const p = await toPdf(cx, cy); if (p.i < 0) return null; return { ...p, a: p.i, b: p.i, cx, cy }; };
      const moveNow = async (d, cx, cy) => { const p = await toPdf(cx, cy); if (p.i >= 0 && p.n === d.n) { d.b = p.i; preview(d.m, d.n, Math.min(d.a, d.b), Math.max(d.a, d.b) + 1); } };
      const move = perFrame(moveNow);
      const end = async (d, cx, cy) => {
        await moveNow(d, cx, cy);
        div.querySelectorAll(".mxhl-l .pv").forEach(x => x.remove());
        if (Math.hypot(cx - d.cx, cy - d.cy) < 6) return editAt(div, cx, cy);   // un tocco su un'evidenziazione: cambia colore e opacità
        const [a, b] = words(d.m.s, Math.min(d.a, d.b), Math.max(d.a, d.b) + 1);
        const q = d.m.s.slice(a, b).trim(); if (!q) return;
        const T = docText(opts.getDoc()), g = T.starts[d.n - 1];
        st.items.push({ id: uid(), t: Date.now(), c: color, o: op, pg: d.n, q, pre: whole(T.all.slice(Math.max(0, g + a - 40), g + a)), suf: whole(T.all.slice(g + b, g + b + 40)) });
        save(); paint(div, d.n); checkMissing();
      };
      // mouse e penna sul computer
      div.addEventListener("pointerdown", async e => {
        if (!on || tool !== "hl" || e.pointerType === "touch" || e.button !== 0) return;
        e.preventDefault(); div.setPointerCapture?.(e.pointerId);
        drag = start(e.clientX, e.clientY);
      });
      div.addEventListener("pointermove", async e => { if (!on || !drag || e.pointerType === "touch") return; const d = await drag; if (d) move(d, e.clientX, e.clientY); });
      div.addEventListener("pointerup", async e => { if (!on || !drag || e.pointerType === "touch") return; const d = await drag; drag = null; if (d) end(d, e.clientX, e.clientY); });
      // ---- gomma: "px" toglie solo le parole su cui si passa, "obj" toglie l'evidenziazione intera; cancella anche i tratti della penna
      let er = null;
      const erObj = (cx, cy) => {
        for (const x of div.querySelectorAll(".mxhl-l i[data-id]")) {
          const r = x.getBoundingClientRect();
          if (cx >= r.left - 3 && cx <= r.right + 3 && cy >= r.top - 3 && cy <= r.bottom + 3) {
            const hl = st.items.find(h => h.id === x.dataset.id);
            if (hl && !hl.del) { Object.assign(hl, { del: 1, t: Date.now() }); er.changed = true; }
            div.querySelectorAll(`.mxhl-l i[data-id="${x.dataset.id}"]`).forEach(y => y.remove());
          }
        }
      };
      const erShow = (m, a, b) => {
        div.querySelectorAll(".mxhl-l i.er").forEach(x => x.classList.remove("er"));
        const [wa, wb] = words(m.s, a, b), g = docText(opts.getDoc()).starts[er.n - 1];
        er.ga = g + wa; er.gb = g + wb;
        for (const x of div.querySelectorAll(".mxhl-l i[data-id]")) {
          const hl = st.items.find(h => h.id === x.dataset.id), L = hl && hl._loc && hl._loc.r;
          if (L && L.a < er.gb && L.b > er.ga) x.classList.add("er");
        }
      };
      const erStart = async (cx, cy) => {
        clearTimeout(fadeT); penErase(cx, cy);
        er = { changed: false, cx, cy, pre: snap() }; busy++;
        if (erMode === "obj") { erObj(cx, cy); return; }
        const p = await toPdf(cx, cy); if (!er) return;
        Object.assign(er, { n: p.n, m: p.m, a: p.i, b: p.i });
        if (p.i >= 0) erShow(p.m, p.i, p.i + 1);
      };
      const erMove = perFrame(async (cx, cy) => {
        if (!er) return; penErase(cx, cy);
        if (erMode === "obj") { erObj(cx, cy); return; }
        const p = await toPdf(cx, cy);
        if (!er || p.i < 0 || p.n !== er.n) return;
        if (er.a < 0) er.a = p.i;
        er.b = p.i; erShow(er.m, Math.min(er.a, er.b), Math.max(er.a, er.b) + 1);
      });
      const erEnd = () => {
        const e = er; er = null; if (!e) return; busy = Math.max(0, busy - 1);
        div.querySelectorAll(".mxhl-l i.er").forEach(x => x.classList.remove("er"));
        if (erMode === "px" && e.ga != null && e.gb > e.ga) {
          const T = docText(opts.getDoc());
          for (const hl of live()) {
            const L = hl._loc && hl._loc.r; if (!L || L.a >= e.gb || L.b <= e.ga) continue;
            Object.assign(hl, { del: 1, t: Date.now() }); e.changed = true;
            for (const [a, b] of [[L.a, Math.min(L.b, e.ga)], [Math.max(L.a, e.gb), L.b]]) {
              if (b <= a) continue;
              const raw = T.all.slice(a, b), q = raw.trim(); if (!q) continue;
              const a2 = a + raw.indexOf(q), b2 = a2 + q.length;
              st.items.push({ id: uid(), t: Date.now(), c: hl.c, o: hl.o, pg: where(T, a2)[0], q, pre: whole(T.all.slice(Math.max(0, a2 - 40), a2)), suf: whole(T.all.slice(b2, b2 + 40)) });
            }
          }
        }
        if (e.changed) { save(e.pre); repaint(); }
        if (erBack) switchTool(prevTool);
      };
      div.addEventListener("pointerdown", e => {
        if (!on || tool !== "er" || e.pointerType === "touch" || e.button !== 0) return;
        e.preventDefault(); div.setPointerCapture?.(e.pointerId); erStart(e.clientX, e.clientY);
      });
      div.addEventListener("pointermove", e => { if (on && tool === "er" && er && e.pointerType !== "touch") erMove(e.clientX, e.clientY); });
      div.addEventListener("pointerup", e => { if (tool === "er" && e.pointerType !== "touch") erEnd(); });
      div.addEventListener("touchstart", e => {
        if (!on || tool !== "er" || e.touches.length !== 1) return;
        const t = e.touches[0], pen = t.touchType === "stylus"; if (pen) sawPencil = true;
        if (pen) erStart(t.clientX, t.clientY);
      }, { passive: true });
      div.addEventListener("touchmove", e => {
        if (!er || tool !== "er" || e.touches.length !== 1) return;
        if (e.cancelable) e.preventDefault(); erMove(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: false });
      div.addEventListener("touchend", () => { if (tool === "er") erEnd(); });
      // Apple Pencil: evidenzia; dito: scorre la pagina, e un tocco su un'evidenziazione apre il menu
      let t0 = null, mode = "";
      div.addEventListener("touchstart", e => {
        if (!on || tool !== "hl" || e.touches.length !== 1) { t0 = null; return; }
        const t = e.touches[0]; t0 = { x: t.clientX, y: t.clientY }; mode = t.touchType === "stylus" ? "hl" : "";
        drag = start(t.clientX, t.clientY);
      }, { passive: true });
      div.addEventListener("touchmove", async e => {
        if (!on || !t0) return;
        const t = e.touches[0], dx = t.clientX - t0.x, dy = t.clientY - t0.y;
        if (!mode && Math.hypot(dx, dy) > 8) mode = "scroll";   // il dito scorre sempre: si evidenzia solo con penna o mouse
        if (mode === "hl") { if (e.cancelable) e.preventDefault(); const d = await drag; if (d) move(d, t.clientX, t.clientY); }
      }, { passive: false });
      div.addEventListener("touchend", async e => {
        if (!on || !t0) return;
        const t = e.changedTouches[0], m0 = mode; t0 = null; mode = "";
        const d = await drag; drag = null;
        if (!d) return;
        if (m0 === "hl") end(d, t.clientX, t.clientY);
        else div.querySelectorAll(".mxhl-l .pv").forEach(x => x.remove());
      });
    }
    // ---- penna a scomparsa: tratti sopra la pagina che svaniscono dopo il tempo di inattività
    function penLayer(div) {
      let svg = div.querySelector(":scope>.mxhl-pen");
      if (!svg) { svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.setAttribute("class", "mxhl-pen"); svg.setAttribute("viewBox", "0 0 1000 1000"); svg.setAttribute("preserveAspectRatio", "none"); div.append(svg); }
      return svg;
    }
    // effetto neon con un filtro SVG (funziona anche su Safari/iPad): alone sfocato del colore + anima bianca
    function neon(svg, c) {
      const id = "mxneon" + c.replace(/[^0-9a-z]/gi, "");
      if (!svg.querySelector("#" + id)) {
        let defs = svg.querySelector("defs"); if (!defs) { defs = document.createElementNS("http://www.w3.org/2000/svg", "defs"); svg.prepend(defs); }
        const f = document.createElementNS("http://www.w3.org/2000/svg", "filter");
        f.id = id; f.setAttribute("filterUnits", "userSpaceOnUse"); f.setAttribute("x", "-50"); f.setAttribute("y", "-50"); f.setAttribute("width", "1100"); f.setAttribute("height", "1100");
        f.innerHTML = `<feGaussianBlur in="SourceGraphic" stdDeviation="3.5" result="b"/><feMorphology in="SourceAlpha" operator="erode" radius="0.7" result="e"/><feFlood flood-color="#fff" result="w0"/><feComposite in="w0" in2="e" operator="in" result="w"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/><feMergeNode in="w"/></feMerge>`;
        defs.append(f);
      }
      return id;
    }
    function penBind(div) {
      if (div.__mxpen) return; div.__mxpen = true;
      let cur = null, pts = "";
      const pt = (cx, cy) => { const r = div.getBoundingClientRect(); return ((cx - r.left) / r.width * 1000).toFixed(1) + " " + ((cy - r.top) / r.height * 1000).toFixed(1); };
      const begin = (cx, cy) => {
        clearTimeout(fadeT); fadeT = null;
        document.querySelectorAll(".mxhl-pen path.go").forEach(x => x.remove());
        cur = document.createElementNS("http://www.w3.org/2000/svg", "path");
        cur.setAttribute("stroke", penC); cur.setAttribute("filter", `url(#${neon(penLayer(div), penC)})`); cur.setAttribute("stroke-width", PEN_W[penW]); cur.setAttribute("vector-effect", "non-scaling-stroke");
        pts = "M" + pt(cx, cy) + " L" + pt(cx + 0.01, cy + 0.01); cur.setAttribute("d", pts); cur._pts = [[cx, cy]]; cur._div = div; cur._r0 = div.getBoundingClientRect(); penLayer(div).append(cur);
      };
      const go = (cx, cy) => { if (!cur) return; pts += " L" + pt(cx, cy); cur.setAttribute("d", pts); cur._pts.push([cx, cy]); };
      const stop = () => { if (!cur) return; cur = null; clearTimeout(fadeT); fadeT = setTimeout(penFade, idle * 1000); };
      div.addEventListener("pointerdown", e => {
        if (!on || tool !== "pen" || e.pointerType === "touch" || e.button !== 0) return;
        e.preventDefault(); div.setPointerCapture?.(e.pointerId); begin(e.clientX, e.clientY);
      });
      div.addEventListener("pointermove", e => { if (on && tool === "pen" && e.pointerType !== "touch" && cur) { const cs = e.getCoalescedEvents?.(); (cs && cs.length ? cs : [e]).forEach(q => go(q.clientX, q.clientY)); } });
      div.addEventListener("pointerup", e => { if (e.pointerType !== "touch") stop(); });
      div.addEventListener("pointercancel", e => { if (e.pointerType !== "touch") stop(); });
      // sul touch disegna solo la penna (Apple Pencil); il dito scorre
      div.addEventListener("touchstart", e => {
        if (!on || tool !== "pen" || e.touches.length !== 1) { stop(); return; }
        const t = e.touches[0], pen = t.touchType === "stylus";
        if (pen) sawPencil = true;
        if (pen) begin(t.clientX, t.clientY);
      }, { passive: true });
      div.addEventListener("touchmove", e => {
        if (!cur || e.touches.length !== 1) return;
        if (e.cancelable) e.preventDefault();
        go(e.touches[0].clientX, e.touches[0].clientY);
      }, { passive: false });
      div.addEventListener("touchend", stop);
      div.addEventListener("touchcancel", stop);
    }
    // i punti sono in coordinate dello schermo al momento del tratto: li riporto alla posizione attuale della pagina
    function penErase(cx, cy) {
      document.querySelectorAll(".mxhl-pen path:not(.go)").forEach(x => {
        if (!x._pts) return;
        const r0 = x._r0 || (x._r0 = x._div.getBoundingClientRect()), r = x._div.getBoundingClientRect(), k = r.width / r0.width;
        const tol = 10 + (+x.getAttribute("stroke-width") || 0) / 2;
        if (x._pts.some(([px, py]) => Math.hypot(r.left + (px - r0.left) * k - cx, r.top + (py - r0.top) * k - cy) < tol)) x.remove();
      });
    }
    function penFade() {
      fadeT = null;
      document.querySelectorAll(".mxhl-pen path:not(.go)").forEach(x => { x.classList.add("go"); setTimeout(() => x.remove(), 500); });
    }
    // ---- barra degli strumenti
    function updBar() {
      if (!bar) return;
      const mb = bar.querySelector(".miss"); if (!mb) return;
      mb.hidden = !missing.length; mb.textContent = missing.length === 1 ? "1 da ricontrollare" : missing.length + " da ricontrollare";
    }
    function setMode(v) {
      on = v; document.documentElement.classList.toggle("mxhl-on", on);
      opts.onMode && opts.onMode(on);
      // strumenti aperti: si preparano le pagine sullo schermo, così il primo tratto risponde subito
      const dd = on && opts.getDoc(); if (dd) for (let n = 1; n <= dd.numPages; n++) if (opts.pageDiv(n)?.querySelector("canvas")) docText(dd).pageBoxes(n).catch(() => { });
      document.getElementById("mxhl-menu")?.remove();
      if (!on) { closePop(); bar?.remove(); bar = null; document.documentElement.classList.remove("mxhl-pen-on", "mxhl-er-on"); if (!switching) { clearTimeout(fadeT); penFade(); } return; }
      const isPen = tool === "pen", isEr = tool === "er";
      document.documentElement.classList.toggle("mxhl-pen-on", isPen);
      document.documentElement.classList.toggle("mxhl-er-on", isEr);
      bar = buildBar();
      if (opts.barHost) { const r = opts.barHost().getBoundingClientRect(); bar.style.left = (r.left + r.width / 2) + "px"; bar.style.maxWidth = Math.max(280, r.width - 16) + "px"; bar.style.setProperty("--mxhl-top", (r.top + 8) + "px"); }
      else if (opts.barTop) bar.style.setProperty("--mxhl-top", opts.barTop());
      document.body.append(bar); fitBar(); updUndo(); bar.querySelector(".ti.on")?.scrollIntoView({ inline: "nearest", block: "nearest" }); updBar();
      checkMissing();
    }
    // ---- barra orizzontale: annulla/ripeti, un evidenziatore per colore, penna a scomparsa, gomma, altro
    const NS = "http://www.w3.org/2000/svg";
    const svg = (w, h, inner, cls) => { const e = document.createElementNS(NS, "svg"); e.setAttribute("viewBox", `0 0 ${w} ${h}`); e.setAttribute("width", w); e.setAttribute("height", h); if (cls) e.setAttribute("class", cls); e.innerHTML = inner; return e; };
    const line = d => svg(24, 24, `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`);
    const marker = c => svg(22, 40, `<path d="M6 40V20l2-4h6l2 4v20z" fill="#3a3640"/><path d="M8 16l1.5-9h3l1.5 9z" fill="${c}"/><rect x="6" y="34" width="10" height="3" fill="${c}"/><text x="11" y="31" font-size="5" text-anchor="middle" fill="#bbb" font-family="system-ui,sans-serif">PDF</text>`, "tool");
    const fineliner = c => svg(22, 40, `<path d="M7 40V17l2.5-4h3L15 17v23z" fill="#2c2a30"/><path d="M10 13l1-7 1 7z" fill="${c}"/><rect x="7" y="22" width="8" height="2.5" fill="${c}"/>`, "tool");
    const eraserIc = () => svg(30, 30, `<path d="M11 25l-6-6L18 6l7 7-11 12zM9 15l7 7M11 25h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`);
    let pop = null;
    function closePop() { pop?.remove(); pop = null; document.removeEventListener("pointerdown", popOut, true); }
    function popOut(e) { if (pop && !pop.contains(e.target) && !e.target.closest?.("#mxhl-bar")) closePop(); }
    // tocco su un'evidenziazione: finestrella con colore e opacità
    function editAt(div, cx, cy) {
      for (const x of div.querySelectorAll(".mxhl-l i[data-id]")) {
        const r = x.getBoundingClientRect();
        if (cx < r.left - 2 || cx > r.right + 2 || cy < r.top - 2 || cy > r.bottom + 2) continue;
        const hl = st.items.find(h => h.id === x.dataset.id); if (!hl || hl.del) continue;
        const n = opts.pageNum(div);
        openPop(x, palette(hl.c, opOf(hl), (c, o) => { Object.assign(hl, { c, o, t: Date.now() }); save(); paint(div, n); }));
        return;
      }
    }
    function openPop(btn, content) {
      const same = pop && pop._btn === btn; closePop(); if (same) return;
      pop = el("div", { id: "mxhl-pop" }, content); pop._btn = btn; document.body.append(pop);
      const r = btn.getBoundingClientRect(), w = pop.offsetWidth;
      let top = (bar && bar.contains(btn) ? bar.getBoundingClientRect().bottom : r.bottom) + 8;
      if (top + pop.offsetHeight > innerHeight - 8) top = Math.max(8, r.top - pop.offsetHeight - 8);   // non c'è posto sotto: sopra
      pop.style.top = top + "px";
      pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
      setTimeout(() => document.addEventListener("pointerdown", popOut, true));
    }
    function buildBar() {
      const t = (cls, label, kid, onclick, short) => el("button", { class: "ti " + cls, title: label, "aria-label": label, onclick }, kid, el("span", { class: "lb" }, short || label));
      const known = COLORS.some(([k]) => k === color);
      const hls = COLORS.map(([c, n, o]) => t(tool === "hl" && color === c ? "on" : "", "Evidenziatore " + n.toLowerCase(), marker(c), e => {
        if (tool === "hl" && color === c) return openPop(e.currentTarget, hlPop());
        color = c; localStorage.setItem("mx.hl.color", c); if (o > 0 && o <= 1) { op = o; localStorage.setItem("mx.hl.op", String(o)); } closePop(); if (tool !== "hl") switchTool("hl"); else refreshBar();
      }, n));
      const free = t(tool === "hl" && !known ? "on" : "", "Evidenziatore con un altro colore", marker(known ? "conic" : color), e => {
        if (tool === "hl" && !known) return openPop(e.currentTarget, hlPop());
        if (tool !== "hl") switchTool("hl");
        openPop(bar.querySelector(".ti.free") || e.currentTarget, hlPop());
      }, "Colore");
      free.classList.add("free");
      if (known) free.querySelector("svg").innerHTML = free.querySelector("svg").innerHTML.replace(/fill="conic"/g, 'fill="url(#mxhl-rb)"') + '<defs><linearGradient id="mxhl-rb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f33"/><stop offset=".35" stop-color="#fd3"/><stop offset=".65" stop-color="#3c6"/><stop offset="1" stop-color="#36f"/></linearGradient></defs>';
      const pen = t(tool === "pen" ? "on" : "", "Penna a scomparsa", fineliner(penC), e => { if (tool === "pen") return openPop(e.currentTarget, penPanel()); closePop(); switchTool("pen"); }, "Penna");
      const er = t("ic" + (tool === "er" ? " on" : ""), "Gomma", eraserIc(), e => { if (tool === "er") return openPop(e.currentTarget, erPanel()); closePop(); switchTool("er"); });
      const more = t("ic", "Altro", line("M5 12h.01M12 12h.01M19 12h.01"), e => openPop(e.currentTarget, el("div", { class: "mxhl-erp" },
        el("button", { class: "mxhl-act plain", onclick: () => { closePop(); importFile(); } }, "Importa le evidenziazioni da Appunti+"),
        el("button", { class: "mxhl-act plain", onclick: () => { closePop(); download(); } }, "Scarica il PDF evidenziato"),
        COLORS.some((x, i) => x[0] !== COLORS0[i][0]) ? el("button", { class: "mxhl-act plain", onclick: () => { closePop(); COLORS.splice(0, COLORS.length, ...COLORS0.map(x => x.slice())); localStorage.removeItem("mx.hl.pal"); refreshBar(); } }, "Ripristina i colori di MILKeX") : null,
        missing.length ? el("button", { class: "mxhl-act", onclick: () => { closePop(); showMissing(); } }, missing.length === 1 ? "1 evidenziazione da ricontrollare" : missing.length + " evidenziazioni da ricontrollare") : null,
        null)), "Altro");
      return el("div", { id: "mxhl-bar", class: "tb" },
        t("ic u", "Annulla", line("M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"), undo),
        t("ic r", "Ripeti", line("M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"), redo),
        el("span", { class: "sep" }), ...hls, free, pen, er, el("span", { class: "sep" }), more,
        el("button", { class: "b miss", hidden: "", onclick: showMissing }, ""),
        t("ic", "Chiudi", line("M6 6l12 12M18 6 6 18"), () => setMode(false)));
    }
    function refreshBar() { if (!on || !bar) return; const nb = buildBar(); nb.style.cssText = bar.style.cssText; bar.replaceWith(nb); bar = nb; fitBar(); updUndo(); updBar(); }
    // con spazio a sufficienza mostra i nomi degli strumenti, altrimenti solo le icone
    function fitBar() {
      if (!bar) return;
      bar.classList.remove("lbl");   // nella barra degli evidenziatori solo icone
      document.documentElement.style.setProperty("--mxhl-h", bar.offsetHeight + "px");   // su due righe se il pannello è stretto: la ricerca nel PDF si mette sotto
    }
    addEventListener("resize", () => { if (!bar) return; if (opts.barHost) { const r = opts.barHost().getBoundingClientRect(); bar.style.left = (r.left + r.width / 2) + "px"; bar.style.maxWidth = Math.max(280, r.width - 16) + "px"; } fitBar(); });
    if (window.ResizeObserver && opts.barHost) setTimeout(() => { const h = opts.barHost(); if (h) new ResizeObserver(() => dispatchEvent(new Event("resize"))).observe(h); }, 0);
    function hlPop() {
      return palette(color, op, (c, o) => { color = c; op = o; localStorage.setItem("mx.hl.color", c); localStorage.setItem("mx.hl.op", String(o)); const keep = pop; pop = null; refreshBar(); pop = keep; });
    }
    function switchTool(t) {
      if (tool === t) return;
      if (t === "er" && tool !== "er") { prevTool = tool; localStorage.setItem("mx.hl.prev", tool); }
      tool = t; localStorage.setItem("mx.hl.tool", t);
      if (on) { switching = true; setMode(false); switching = false; setMode(true); }
    }
    function visiblePage() {
      const doc = opts.getDoc(); if (!doc) return 0;
      let best = 0, bv = 0;
      for (let n = 1; n <= doc.numPages; n++) {
        const d = opts.pageDiv(n); if (!d) continue;
        const r = d.getBoundingClientRect(), v = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
        if (v > bv) { bv = v; best = n; }
      }
      return best;
    }
    async function clearPage() {
      const doc = opts.getDoc(), n = visiblePage(); if (!doc || !n) return;
      const T = docText(doc); await T.ready;
      const list = live().filter(hl => { const L = locate(T, hl); if (!L) return false; const p0 = where(T, L.a)[0], p1 = where(T, L.b - 1)[0]; return n >= p0 && n <= p1; });
      if (!list.length) return;
      closePop();
      if (!await ask(`Cancellare ${list.length === 1 ? "l'evidenziazione" : "le " + list.length + " evidenziazioni"} di pagina ${n}?`, "Cancella")) return;
      for (const hl of list) Object.assign(hl, { del: 1, t: Date.now() });
      opts.pageDiv(n)?.querySelectorAll(".mxhl-pen path").forEach(x => x.remove());
      save(); repaint(); updBar();
    }
    // finestra di conferma con lo stile di MILKeX
    function ask(text, okLabel) {
      return new Promise(res => {
        const sh = el("div", { id: "mxhl-sheet", class: "ask" });
        const done = v => { sh.remove(); removeEventListener("keydown", key, true); res(v); };
        const key = e => { if (e.key === "Escape") { e.preventDefault(); done(false); } };
        sh.onclick = e => { if (e.target === sh) done(false); };
        sh.append(el("div", {}, el("h3", {}, text), el("p", {}, "Puoi sempre tornare indietro con Annulla nella barra."),
          el("div", { class: "row" }, el("button", { class: "b", onclick: () => done(false) }, "Annulla"), el("button", { class: "b danger", onclick: () => done(true) }, okLabel))));
        document.body.append(sh); addEventListener("keydown", key, true);
        sh.querySelector(".b").focus();   // come nelle altre conferme si parte da Annulla
      });
    }
    async function clearAll() {
      const list = live(); if (!list.length) return;
      closePop();
      if (!await ask(`Eliminare ${list.length === 1 ? "l'evidenziazione" : "tutte le " + list.length + " evidenziazioni"} di questo documento?`, "Elimina")) return;
      for (const hl of list) Object.assign(hl, { del: 1, t: Date.now() });
      document.querySelectorAll(".mxhl-pen path").forEach(x => x.remove());
      save(); repaint(); updBar();
    }
    function erPanel() {
      const seg = el("div", { class: "mxhl-seg" },
        ...[["px", "Gomma Pixel"], ["obj", "Gomma"]].map(([m, n]) => el("button", { class: erMode === m ? "on" : "", onclick: e => {
          erMode = m; localStorage.setItem("mx.er.mode", m); seg.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === e.currentTarget)); } }, n)));
      const cb = el("input", { type: "checkbox", "aria-label": "Torna allo strumento precedente dopo l'uso" });
      cb.checked = erBack; cb.onchange = () => { erBack = cb.checked; localStorage.setItem("mx.er.back", erBack ? "1" : "0"); };
      return el("div", { class: "mxhl-erp" }, seg,
        el("label", { class: "mxhl-row" }, el("span", {}, prevTool === "pen" ? "Torna alla penna dopo l'uso" : "Torna all'evidenziatore dopo l'uso"), el("span", { class: "mxhl-sw" }, cb, el("i"))),
        el("button", { class: "mxhl-act", onclick: clearPage }, "Cancella tutte le evidenziazioni solo in questa pagina"),
        el("button", { class: "mxhl-act red", onclick: clearAll }, "Elimina tutte le evidenziazioni in questo documento"));
    }
    function penPanel() {
      const ws = PEN_W.map((w, i) => el("button", { class: i === penW ? "on" : "", "aria-label": "Spessore " + (i + 1), onclick: () => {
        penW = i; localStorage.setItem("mx.pen.w", String(i)); ws.forEach((b, k) => b.classList.toggle("on", k === i)); } }, el("i", { style: `width:${Math.max(1.5, w)}px` })));
      const pick = el("input", { type: "color", value: penC, "aria-label": "Altro colore" });
      const rb = el("label", { class: "dot rb", title: "Altro colore" }, pick);
      const dots = PEN_COLORS.map(([c, n]) => el("button", { class: "dot", title: n, "aria-label": n, style: `background:${c}`, onclick: () => setC(c) }));
      const setC = c => {
        penC = c.toLowerCase(); localStorage.setItem("mx.pen.color", penC);
        const known = PEN_COLORS.some(([k]) => k === penC);
        dots.forEach((d, i) => d.classList.toggle("on", PEN_COLORS[i][0] === penC));
        rb.classList.toggle("on", !known); rb.style.background = known ? "" : penC;
        if (bar) { const s2 = bar.querySelector('[aria-label="Penna a scomparsa"] svg'); if (s2) s2.replaceWith(fineliner(penC)); }
      };
      pick.oninput = () => setC(pick.value);
      const num = el("b", {}, idle.toFixed(1));
      const step = d => { idle = Math.round(Math.min(10, Math.max(0.5, idle + d)) * 10) / 10; localStorage.setItem("mx.pen.idle", String(idle)); num.textContent = idle.toFixed(1); };
      const box = el("div", { class: "mxhl-penp" },
        el("div", { class: "mxhl-pw" }, ...ws),
        el("div", { class: "mxhl-dots" }, ...dots, rb),
        el("div", { class: "mxhl-idle" }, el("span", {}, "Tempo di inattività (s)"), num,
          el("button", { class: "b", "aria-label": "Meno", onclick: () => step(-0.5) }, "−"),
          el("button", { class: "b", "aria-label": "Più", onclick: () => step(0.5) }, "+")));
      setC(penC);
      return box;
    }
    function showMissing() {
      const sh = el("div", { id: "mxhl-sheet" });
      const close = () => sh.remove();
      sh.onclick = e => { if (e.target === sh) close(); };
      sh.append(el("div", {}, el("h3", {}, "Evidenziazioni da ricontrollare"),
        el("p", {}, "Queste frasi non ci sono più nel PDF, probabilmente perché il testo è stato modificato. Puoi toglierle o lasciarle: se il testo torna, ricompaiono."),
        ...missing.map(hl => el("div", { class: "it" }, el("span", { class: "sw", style: `background:${hl.c}` }), el("span", { class: "q" }, "«" + hl.q.slice(0, 220) + (hl.q.length > 220 ? "…" : "") + "»"),
          el("button", { class: "b", onclick: e => { Object.assign(hl, { del: 1, t: Date.now() }); save(); e.currentTarget.parentNode.remove(); checkMissing(); } }, "Togli"))),
        el("div", { class: "row" }, el("button", { class: "b", onclick: close }, "Chiudi"))));
      document.body.append(sh);
    }
    function importFile() {
      const inp = el("input", { type: "file", accept: "application/pdf,.pdf" });
      inp.onchange = async () => {
        const f = inp.files[0]; if (!f) return;
        say("Leggo le evidenziazioni di " + f.name + "…", 3000);
        try {
          const doc = opts.getDoc(), T = docText(doc); await T.ready;
          const got = await readMarked(await f.arrayBuffer(), { doc, T });
          if (!got.length) return say("In questo PDF non ho trovato evidenziazioni sul testo. Se l'app le esporta come immagine non si possono leggere.", 5200);
          // solo le evidenziazioni che si ritrovano nel PDF di MILKeX: il PDF del progetto è quello giusto
          const fit = got.filter(x => locate(T, x));
          if (!fit.length) return say("Nessuna evidenziazione corrisponde a questo documento: forse è il PDF di un altro progetto. Non ho importato niente.", 5600);
          const add = fresh(T, live(), fit);
          st.items.push(...add); save(); repaint();
          if (adoptColors(fit)) { const cur = COLORS.find(([k]) => k === color) || COLORS[0]; color = cur[0]; localStorage.setItem("mx.hl.color", color); if (cur[2] > 0) { op = cur[2]; localStorage.setItem("mx.hl.op", String(op)); } refreshBar(); }
          const lost = got.length - fit.length, dup = fit.length - add.length;
          say(`Importate ${add.length} evidenziazioni` + (dup ? ` (${dup} c'erano già)` : "") + (lost ? `; ${lost} non corrispondono al PDF e le ho lasciate fuori` : ""), 5600);
        } catch (e) { say("Non riesco a leggere il PDF: " + e.message, 4200); }
      };
      inp.click();
    }
    async function download() {
      const list = live(); if (!list.length) return say("Non hai ancora evidenziato niente in questo PDF");
      say("Preparo il PDF con le evidenziazioni…", 2500);
      try {
        const bytes = await opts.getBytes();
        const { bytes: outb, count } = await exportPdf(bytes, opts.getDoc(), list);
        const name = (opts.fileName || "appunti").replace(/\.pdf$/i, "") + ".pdf";
        const blob = new Blob([outb], { type: "application/pdf" }), file = new File([blob], name, { type: "application/pdf" });
        if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia("(pointer: coarse)").matches) {
          try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
        }
        if (opts.save) return opts.save(blob, name, count);
        const a = el("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        say(`PDF scaricato con ${count} evidenziazioni`);
      } catch (e) { say("Non riesco a preparare il PDF: " + e.message, 4200); }
    }
    addEventListener("keydown", e => {
      if (!on || !(e.ctrlKey || e.metaKey) || e.target.closest?.("input,textarea,.CodeMirror,[contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
    }, true);
    sync();
    return {
      paint, repaint, sync, download, get count() { return live().length; },
      toggle: () => setMode(!on), get on() { return on; },
      off: () => setMode(false),
      docChanged: () => { missing = []; repaint(); },
    };
  }

  window.MX_HL = { attach, readMarked, fresh, _rects: rects, _once: once, exportPdf, locate, docText, COLORS, _model: model, _skel: skel };
})();
