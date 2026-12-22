/* Kabul Eksik Listesi – Excel çıktısı.
   Biçim, Altınova 1. etap (Erkut) kabul eksik listelerinden (donors.json) birebir alınır:
   yazı tipi, punto, dolgu, çift çizgi kenarlık, sütun yapısı, logolar, İMZA/PARAF sütunu.
   Her iş kolu ayrı dosya; sayfa altında paraf için boş yer kalacak şekilde sayfa sonları elle. */
(function (g) {
  const C = g.CORE;
  const PAPER = { A4: { w: 842, h: 595, code: 9 }, A3: { w: 1191, h: 842, code: 8 } };
  const MARG = { left: 0.2, right: 0.2, top: 0.39, bottom: 0.39, header: 0.12, footer: 0.12 };
  const colPx = w => Math.trunc(((w * 7 + 5) / 7) * 256) / 256 * 7;
  const colPt = w => colPx(w) * 0.75;
  const L = n => { let s = ""; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }; // 1 tabanlı
  const up = s => String(s || "").toLocaleUpperCase("tr");
  let D = null;
  const SC = {};
  const sty = i => SC[i] || (SC[i] = JSON.parse(JSON.stringify(D.styles[i])));

  function lines(text, wUnits, pt) {
    const px = Math.max(10, colPx(wUnits) - 5), cw = pt * 4 / 3 * 0.47;
    const cpl = Math.max(3, Math.floor(px / cw));
    return String(text ?? "").split("\n").reduce((a, s) => a + Math.max(1, Math.ceil(s.length * 1.04 / cpl)), 0);
  }
  const hFor = (text, wUnits, pt) => lines(text, wUnits, pt) * pt * 1.22 + 6;
  const fmtNotes = n => n.length === 1 ? n[0] : n.map((x, i) => (i + 1) + "-) " + x).join("\n");
  const isNot = v => typeof v === "string" && /^\s*not\s*:?\s*$/i.test(v);

  class DSheet {
    constructor(ctx, key, name, blocks, o) {
      const dn = D.d[key], cf = dn.cfg;
      Object.assign(this, { ctx, key, dn, cf, o: o || {}, blocks: blocks || [] });
      this.b1 = cf.blk ? cf.blk[0] : 0; this.nb = cf.blk ? cf.blk[1] - cf.blk[0] + 1 : 0;
      this.N = this.nb ? Math.max(1, this.blocks.length) : 0;
      this.maxc = cf.maxc - this.nb + this.N;
      const bwl = this.nb ? dn.cols.slice(this.b1 - 1, this.b1 - 1 + this.nb) : [];
      const cnt = {}; bwl.forEach(w => cnt[w] = (cnt[w] || 0) + 1);
      const bw = bwl.length ? +Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0] : 0;
      this.widths = [];
      for (let oc = 1; oc <= this.maxc; oc++) this.widths.push(this.isBlk(oc) ? bw : dn.cols[this.dcol(oc) - 1]);
      this.R = {}; for (const [k, dc] of Object.entries(cf.R)) this.R[k] = this.ocol(dc);
      this.ws = this.o.ws || ctx.wb.addWorksheet(name);
      this.widths.forEach((w, i) => { this.ws.getColumn(i + 1).width = w; });
      this.r = 0; this.pages = 0; this.used = 0; this.first = 0; this.last = 0; this.total = 0;
      // kağıt ve ölçek
      const land = cf.orient !== "portrait", tw = this.widths.reduce((a, w) => a + colPt(w), 0);
      const pw = p => (land ? PAPER[p].w : PAPER[p].h) - (MARG.left + MARG.right) * 72;
      const ph = p => (land ? PAPER[p].h : PAPER[p].w) - (MARG.top + MARG.bottom) * 72;
      const fit = p => Math.min(100, Math.floor(100 * pw(p) / (tw * 1.07)));
      const tf = this.textFont();
      let paper = ctx.opts.paper === "A3" ? "A3" : "A4";
      if (ctx.opts.paper === "Otomatik" && fit("A4") * tf.size / 100 < 4) paper = "A3";
      this.paper = paper; this.land = land; this.ph = ph(paper); this.tf = tf;
      this.ws.pageSetup = { paperSize: PAPER[paper].code, orientation: land ? "landscape" : "portrait", fitToPage: false, horizontalCentered: true, margins: MARG };
      this.parafH = 0;
      let sc = Math.max(10, fit(paper)); this.setScale(sc);
      if (this.o.fitH) while (sc > 40 && this.o.fitH + this.parafH > this.cap) this.setScale(sc -= 3);
    }
    setScale(sc) {
      this.scale = sc; this.ws.pageSetup.scale = sc;
      this.cap = this.ph * 100 / sc * 0.97;
      this.parafH = 56 * 100 / sc; // sayfa altında paraf için boş yer (çizgi/kutu yok)
    }
    textFont() { const c = this.dn.rows[this.cf.item].c[this.cf.R.text]; return sty(c[1]).font; }
    isBlk(oc) { return this.nb && oc >= this.b1 && oc < this.b1 + this.N; }
    dcol(oc) { if (!this.nb || oc < this.b1) return oc; if (oc < this.b1 + this.N) return this.b1 + ((oc - this.b1) % this.nb); return oc - this.N + this.nb; }
    ocol(dc) { if (!this.nb || dc < this.b1) return dc; if (dc >= this.b1 + this.nb) return dc - this.nb + this.N; return this.b1 + Math.min(dc - this.b1, this.N - 1); }
    mapSpan(c1, c2) {
      const b1 = this.b1, b2 = this.b1 + this.nb - 1;
      if (!this.nb || c2 < b1 || c1 > b2) return [[this.ocol(c1), this.ocol(c2)]];
      if (c1 === c2) return c1 === b1 ? Array.from({ length: this.N }, (_, i) => [b1 + i, b1 + i]) : [];
      const s = c1 < b1 ? c1 : b1 + Math.min(c1 - b1, this.N - 1);
      const e = c2 > b2 ? c2 - this.nb + this.N : c2 === b2 ? b1 + this.N - 1 : b1 + Math.min(c2 - b1, this.N - 1);
      return e >= s ? [[s, e]] : [];
    }
    spanW(oc1, oc2) { let w = 0; for (let c = oc1; c <= oc2; c++) w += this.widths[c - 1]; return w; }
    merge(r1, c1, r2, c2) { if (r2 > r1 || c2 > c1) try { this.ws.mergeCells(r1, c1, r2, c2); } catch (e) { } }
    rowMerges(dr) { // tek satırlık donör birleştirmeleri → çıktı sütun aralıkları
      const out = [];
      for (const [r1, c1, r2, c2] of this.dn.merges) if (r1 === dr && r2 === dr) for (const s of this.mapSpan(c1, c2)) if (s[1] > s[0]) out.push(s);
      return out;
    }
    textW(dr, oc) { const m = this.rowMerges(dr).find(([a, b]) => a === oc); return m ? this.spanW(m[0], m[1]) : this.widths[oc - 1]; }
    style(cell, si) {
      if (si == null) return; const s = sty(si);
      cell.font = s.font; if (s.fill) cell.fill = s.fill; if (s.border) cell.border = s.border;
      if (s.alignment) cell.alignment = s.alignment; if (s.numFmt) cell.numFmt = s.numFmt;
    }
    /* donör satırı dr'nin biçimiyle yeni satır; vals: çıktı sütunu → değer */
    put(dr, vals, h) {
      this.r++; const row = this.ws.getRow(this.r); row.height = Math.min(409, h); this.used += Math.min(409, h);
      const drow = this.dn.rows[dr].c;
      for (let oc = 1; oc <= this.maxc; oc++) {
        const x = drow[this.dcol(oc)]; const cell = row.getCell(oc);
        if (x) this.style(cell, x[1]);
        const v = vals[oc]; if (v !== undefined && v !== null && v !== "") cell.value = v;
      }
      for (const [a, b] of this.rowMerges(dr)) this.merge(this.r, a, this.r, b);
      return row;
    }
    hdrVal(dr, dc, v) {
      const ov = this.o.hdr || {}, k = dr + "," + dc;
      if (k in ov) return ov[k];
      if (this.cf.isc && dr === this.cf.isc[0] && dc === this.cf.isc[1]) return up(this.ctx.info.is) || "";
      if (typeof v !== "string") return v;
      const ctx = this.ctx;
      if (/^\s*KAHRAMANMARAŞ İLİ AFŞİN/.test(v)) return up(ctx.info.is) || "";
      return v.replace(/GEÇİCİ/g, ctx.tur).replace(/Geçici/g, ctx.turT);
    }
    header() {
      const cf = this.cf, [h0, h1] = cf.hdr, off = h0 - 1;
      for (let dr = h0; dr <= h1; dr++) {
        const D0 = this.dn.rows[dr]; this.r++; const row = this.ws.getRow(this.r);
        let h = D0.h;
        for (let oc = 1; oc <= this.maxc; oc++) {
          const dc = this.dcol(oc), x = D0.c[dc], cell = row.getCell(oc);
          if (x) this.style(cell, x[1]);
          let v = x ? x[0] : null;
          if (this.isBlk(oc)) {
            const i = oc - this.b1;
            v = (dr === cf.lab && v !== null && v !== "") || (dr === cf.lab && oc === this.b1) ? this.label(i) : (i < this.nb ? v : null);
            if (this.blocks.length && dr !== cf.lab && typeof v === "string" && /^[A-ZÇĞİÖŞÜ]+-\d/.test(v)) v = this.label(i);
          } else v = this.hdrVal(dr, dc, v);
          if (cf.first && dr === cf.first[0] && dc === cf.first[1]) v = this.o.first ?? v;
          if (v !== null && v !== undefined && v !== "") cell.value = v;
          if (x && typeof v === "string" && v !== x[0]) {
            const m = this.dn.merges.find(([r1, c1, r2, c2]) => r1 === dr && r2 === dr && c1 === dc);
            const w = m ? this.mapSpan(m[1], m[3]).reduce((a, [p, q]) => Math.max(a, this.spanW(p, q)), 0) : this.widths[oc - 1];
            const sp = this.dn.merges.find(([r1, c1, r2, c2]) => r1 === dr && c1 === dc && r2 > r1);
            if (!sp) h = Math.max(h, hFor(v, w, sty(x[1]).font.size));
          }
        }
        row.height = Math.min(409, h); this.used += row.height;
      }
      for (const [r1, c1, r2, c2] of this.dn.merges) {
        if (r1 < h0 || r2 > h1) continue;
        for (const [a, b] of this.mapSpan(c1, c2)) this.merge(r1 - off, a, r2 - off, b);
      }
      this.images(off);
      if (cf.pt) { this.ws.pageSetup.printTitlesRow = (cf.pt[0] - off) + ":" + (cf.pt[1] - off); this.ptH = 0; for (let r = cf.pt[0] - off; r <= cf.pt[1] - off; r++) this.ptH += this.ws.getRow(r).height || 15; }
      else this.ptH = 0;
      this.pages = 1;
    }
    images(off) {
      const ctx = this.ctx, b1 = this.b1, b2 = this.b1 + this.nb - 1;
      const mc = dc => {
        if (!this.nb || dc < b1) return dc; if (dc > b2) return dc - this.nb + this.N;
        return dc - b1 < this.nb / 2 ? b1 + Math.min(dc - b1, this.N - 1) : b1 + this.N - 1 - Math.min(b2 - dc, this.N - 1);
      };
      for (const im of this.dn.imgs) {
        if (!ctx.imgId[im.i]) ctx.imgId[im.i] = ctx.wb.addImage({ base64: D.imgs[im.i], extension: im.ext });
        const anc = ([c, co, r, ro]) => {
          const oc = mc(c + 1), orow = r + 1 - off;
          const cw = colPx(this.widths[oc - 1] || 8.43) * 9525, rh = (this.ws.getRow(orow).height || 15) * 12700;
          return { nativeCol: oc - 1, nativeColOff: Math.min(co, Math.floor(cw)), nativeRow: orow - 1, nativeRowOff: Math.min(ro, Math.floor(rh)) };
        };
        if (im.sz) this.ws.addImage(ctx.imgId[im.i], { tl: anc(im.tl), ext: { width: im.sz[0], height: im.sz[1] }, editAs: "oneCell" });
        else this.ws.addImage(ctx.imgId[im.i], { tl: anc(im.tl), br: anc(im.br), editAs: "oneCell" });
      }
    }
    label(i) {
      const b = this.blocks[i]; if (!b) return null; if (this.o.shortLab) return b.n;
      const k = b.daire + (b.kd ? "+" + (b.kd > 1 ? b.kd : "") + "KD" : "");
      if (this.cf.labFmt === "nl") return b.n + "\n" + k;
      if (this.cf.labFmt === "sl") return b.n + "/" + k;
      return C.blockLabel(b);
    }
    ensure(h) { if (this.used + h + this.parafH > this.cap) { this.footer(); this.pages++; this.used = this.ptH; } }
    footer() { this.ws.getRow(this.r).addPageBreak(); }
    /* madde satırı yüksekliği */
    itemH(dr, I, mahal) {
      const tf = sty(this.dn.rows[dr].c[this.cf.R.text][1]).font.size;
      let h = hFor(I.t, this.textW(dr, this.R.text), tf);
      if (mahal) this.blocks.forEach((b, i) => { const s = (I.dn || {})[b.n]; if (s) h = Math.max(h, hFor(s, this.widths[this.b1 + i - 1], tf)); });
      return Math.max(h, tf * 1.6);
    }
    item(dr, no, I, extra) {
      const R = this.R, v = {}, rn = this.r + 1, x3 = this.ctx.opts.x3;
      v[R.no] = no; v[R.text] = I.t;
      let q = 0;
      if (extra.kind === "mahal") {
        this.blocks.forEach((b, i) => { const s = (I.dn || {})[b.n] || ""; q += C.countDN(s); if (s) v[this.b1 + i] = s; });
        v[R.qty] = q;
      } else if (extra.kind === "blok") {
        this.blocks.forEach((b, i) => { const n = +(I.q || {})[b.n] || 0; q += n; if (n) v[this.b1 + i] = n; });
        v[R.qty] = { formula: `SUM(${L(this.b1)}${rn}:${L(this.b1 + this.N - 1)}${rn})`, result: q };
        if (R.unit) v[R.unit] = extra.unit || this.o.unit || "Genel";
      } else if (extra.kind === "gblok") { // mekanik: diğer yapı satırı, miktar birleşik blok hücresinde
        q = +I.qty || 0; v[this.b1] = q; v[R.unit] = extra.unit;
        v[R.qty] = { formula: `SUM(${L(this.b1)}${rn}:${L(this.b1 + this.N - 1)}${rn})`, result: q };
      } else { q = +I.qty || 0; v[R.qty] = q; if (R.unit) v[R.unit] = I.u || "Genel"; }
      const p = +I.p || 0, t = q * p; this.total += t;
      v[R.price] = p;
      v[R.tot] = { formula: `${L(R.qty)}${rn}*${L(R.price)}${rn}`, result: t };
      if (R.x3 && x3) v[R.x3] = { formula: `${L(R.tot)}${rn}*3`, result: t * 3 };
      this.put(dr, v, extra.h);
      if (!this.first) this.first = rn; this.last = rn;
    }
    /* bölüm / mahal başlık satırı (donör satırındaki yazılar ve blok adları korunur) */
    secRow(dr, title, nextH, plain) {
      const v = {}, D0 = this.dn.rows[dr].c, tc = this.cf.R.text, tcol = this.ocol(dr === this.cf.mahal ? tc : tc);
      for (let oc = 1; oc <= this.maxc; oc++) {
        const dc = this.dcol(oc), x = D0[dc]; if (!x) continue;
        if (plain) continue;
        if (this.isBlk(oc)) { if (this.cf.secLab ? this.blocks[oc - this.b1] : (x[0] !== null && x[0] !== "")) v[oc] = this.label(oc - this.b1); }
        else if (typeof x[0] === "string" && dc !== tc) v[oc] = this.hdrVal(dr, dc, x[0]);
      }
      v[tcol] = title;
      let h = this.dn.rows[dr].h * 0.6;
      for (const [oc, val] of Object.entries(v)) {
        const x = D0[this.dcol(+oc)]; if (!x || typeof val !== "string") continue;
        h = Math.max(h, hFor(val, this.textW(dr, +oc), sty(x[1]).font.size));
      }
      this.ensure(h + (nextH || 0)); this.put(dr, v, h);
    }
    noteCells(dr) {
      const D0 = this.dn.rows[dr].c; let lab = null, txt = null, pre = "";
      for (const [c, x] of Object.entries(D0)) {
        const v = x[0]; if (typeof v !== "string") continue;
        if (isNot(v) && lab === null) lab = +c;
        else if (txt === null && (v.length > 25 || /^\s*not\s*:/i.test(v)) && !/TOPLAM/i.test(v)) { txt = +c; const m = v.match(/^\s*(not\s*:)\s*/i); if (m) pre = m[1] + " "; }
      }
      return { lab, txt, pre };
    }
    totRow(notes) {
      const dr = this.cf.tot, D0 = this.dn.rows[dr].c, v = {}, R = this.R, x3 = this.ctx.opts.x3;
      const nc = this.noteCells(dr);
      for (let oc = 1; oc <= this.maxc; oc++) {
        if (this.isBlk(oc)) continue;
        const dc = this.dcol(oc), x = D0[dc];
        if (x && typeof x[0] === "string" && dc !== nc.lab && dc !== nc.txt) v[oc] = this.hdrVal(dr, dc, x[0]);
      }
      const f = this.first || this.r, l = this.last || this.r;
      v[R.tot] = { formula: `SUM(${L(R.tot)}${f}:${L(R.tot)}${l})`, result: this.total };
      if (R.x3 && x3) v[R.x3] = { formula: `SUM(${L(R.x3)}${f}:${L(R.x3)}${l})`, result: this.total * 3 };
      let h = this.dn.rows[dr].h, used = false;
      if (nc.txt && notes && notes.length) {
        const t = nc.pre + fmtNotes(notes), oc = this.ocol(nc.txt);
        v[oc] = t; if (nc.lab) v[this.ocol(nc.lab)] = D0[nc.lab][0];
        h = Math.max(this.dn.rows[dr].h * 0.5, hFor(t, this.textW(dr, oc), sty(D0[nc.txt][1]).font.size));
        used = true;
      } else h = Math.min(h, Math.max(...Object.values(D0).map(x => sty(x[1]).font.size)) * 2.2);
      this.ensure(h); const row = this.put(dr, v, h);
      if (used) this.wrapCell(row.getCell(this.ocol(nc.txt)));
      this.totRef = `'${this.ws.name}'!$${L(R.tot)}$${this.r}`;
      this.totRef3 = R.x3 ? `'${this.ws.name}'!$${L(R.x3)}$${this.r}` : null;
      if (notes && notes.length && !used) this.noteRow(notes);
    }
    noteRow(notes) {
      const dr = this.cf.note || this.cf.item, D0 = this.dn.rows[dr].c, v = {};
      const nc = this.cf.note ? this.noteCells(dr) : { lab: this.cf.R.no, txt: this.cf.R.text, pre: "" };
      const t = nc.pre + fmtNotes(notes), oc = this.ocol(nc.txt || this.cf.R.text);
      v[oc] = t; if (nc.lab) v[this.ocol(nc.lab)] = this.cf.note ? D0[nc.lab][0] : "NOT:";
      const h = Math.max(20, hFor(t, this.textW(dr, oc), sty(D0[nc.txt || this.cf.R.text][1]).font.size));
      this.ensure(h); const row = this.put(dr, v, h); this.wrapCell(row.getCell(oc));
    }
    wrapCell(c) { c.alignment = Object.assign({}, c.alignment || {}, { wrapText: true, vertical: "middle" }); }
    finish() { this.ws.pageSetup.printArea = "A1:" + L(this.maxc) + this.r; return this; }
  }

  function uniq(ctx, n) {
    n = String(n).replace(/[\\\/\?\*\[\]:]/g, "").slice(0, 31).trim(); let m = n, i = 2;
    while (ctx.names.has(m.toLocaleLowerCase("tr"))) m = n.slice(0, 28) + " " + i++;
    ctx.names.add(m.toLocaleLowerCase("tr")); return m;
  }

  /* bloklu sayfa: groups = [{title, items, kind, unit}] */
  function blokSheet(ctx, key, name, blocks, groups, o) {
    groups = groups.filter(gr => gr.items.length); if (!groups.length) return null;
    o = Object.assign({}, o);
    const cf = D.d[key].cfg;
    if (cf.first) o.first = groups[0].title;
    const S = new DSheet(ctx, key, uniq(ctx, name), blocks, o);
    S.header();
    const secDr = cf.mahal || cf.sec; let no = 0;
    groups.forEach((gr, gi) => {
      const kind = gr.kind || (cf.kind === "mahal" ? "mahal" : "blok");
      const dr = kind === "gblok" ? cf.gitem : cf.item;
      const hs = gr.items.map(I => S.itemH(dr, I, kind === "mahal"));
      if (secDr && (gi > 0 || !cf.first)) S.secRow(secDr, gr.title, hs[0], gr.kind === "liste");
      if (secDr) no = 0;
      gr.items.forEach((I, j) => { S.ensure(hs[j]); S.item(dr, ++no, I, { kind, h: hs[j], unit: gr.unit }); });
    });
    S.totRow(o.notes); S.finish();
    return S;
  }
  /* liste sayfası (birim / miktar) */
  function listeSheet(ctx, key, name, groups, o) {
    groups = groups.filter(gr => gr.items.length); if (!groups.length) return null;
    const cf = D.d[key].cfg;
    const S = new DSheet(ctx, key, uniq(ctx, name), [], o); S.header();
    let no = 0;
    groups.forEach(gr => {
      const hs = gr.items.map(I => S.itemH(cf.item, I));
      if (cf.sec && gr.title) S.secRow(cf.sec, gr.title, hs[0]);
      gr.items.forEach((I, j) => { S.ensure(hs[j]); S.item(cf.item, ++no, I, { kind: "liste", h: hs[j] }); });
    });
    S.totRow(o && o.notes); S.finish();
    return S;
  }
  /* icmal: rows = [{label, ref?, total}] */
  function icmalSheet(ctx, key, name, rows, o) {
    const cf = D.d[key].cfg, x3 = ctx.opts.x3;
    const dn = D.d[key]; let est = (dn.rows[cf.tot] || {}).h || 30;
    for (let r = cf.hdr[0]; r <= cf.hdr[1]; r++) est += (dn.rows[r] || {}).h || 15;
    est += rows.length * dn.rows[cf.item].h * 1.15;
    o = Object.assign({ fitH: est }, o);
    const S = new DSheet(ctx, key, o.ws ? o.ws.name : uniq(ctx, name), [], o); S.header();
    const fs = sty(S.dn.rows[cf.item].c[cf.R.text][1]).font.size;
    rows.forEach((r, i) => {
      const rn = S.r + 1, h = Math.max(S.dn.rows[cf.item].h * 0.8, hFor(r.label, S.textW(cf.item, S.R.text), fs));
      const v = { [S.R.no]: i + 1, [S.R.text]: r.label };
      v[S.R.tot] = r.ref ? { formula: r.ref, result: r.total } : r.total;
      if (S.R.x3 && x3) v[S.R.x3] = r.ref3 ? { formula: r.ref3, result: r.total * 3 } : { formula: `${L(S.R.tot)}${rn}*3`, result: r.total * 3 };
      S.total += r.total; S.ensure(h); S.put(cf.item, v, h);
      if (!S.first) S.first = rn; S.last = rn;
    });
    S.totRow(o && o.notes); S.finish();
    return S;
  }

  const SEC_T = {
    "İnşaat": { "Daire İçi Genel": "DAİRE İÇİ GENEL EKSİKLER", "Dış Cephe": "DIŞ CEPHE EKSİKLER", "Bina Girişi, Merdiven ve Sahanlıklar": "BİNA GİRİŞİ, MARKİZ, MERDİVENLER VE SAHANLIKLAR", "Bodrum, Depolar ve Sığınak": "BODRUM, DEPOLAR VE SIĞINAK", "Çatı": "ÇATI KATI" },
    "Elektrik": { "Ortak Mahal": "ORTAK MAHAL ELEKTRİK EKSİKLERİ", "Zayıf Akım": "ZAYIF AKIM", "Daire İçi Genel": "DAİRE İÇİ", "Asansör": "ASANSÖR" }
  };
  const YAPI = { "Ticaret Merkezi": "TİCARET MERKEZİ", "Cami": "CAMİ", "Su Deposu": "SU DEPOSU", "Diğer Yapılar": "DİĞER YAPILAR", "Altyapı": "ALTYAPI", "Saha": "SAHA" };
  const FILE_T = { "İnşaat": "İNŞAAT EKSİKLERİ", "Mekanik": "MEKANİK EKSİKLERİ", "Elektrik": "ELEKTRİK EKSİKLERİ", "Peyzaj": "PEYZAJ EKSİKLERİ" };
  const GENEL_T = { "İnşaat": "İNŞAAT VE ALTYAPI İŞLERİ TESPİT EDİLEN EKSİK VE KUSURLAR TOPLAMI", "Mekanik": "MEKANİK TESİSAT İŞLERİ TESPİT EDİLEN EKSİK VE KUSURLAR TOPLAMI", "Elektrik": "ELEKTRİK TESİSATI İŞLERİ TESPİT EDİLEN EKSİK VE KUSURLAR TOPLAMI", "Peyzaj": "PEYZAJ İŞLERİ TESPİT EDİLEN EKSİK VE KUSURLAR TOPLAMI" };

  function chunks(arr, n) { const o = []; for (let i = 0; i < arr.length; i += n) o.push(arr.slice(i, i + n)); return o; }
  const has = (I, bl, mahal) => bl.some(b => mahal ? C.countDN((I.dn || {})[b.n]) : +(I.q || {})[b.n]);

  function newCtx(base, d) {
    const ExcelJS = base.ExcelJS, wb = new ExcelJS.Workbook();
    wb.creator = "Kabul Eksik Listesi"; wb.calcProperties.fullCalcOnLoad = true;
    return Object.assign({}, base, { wb, d, names: new Set(), imgId: {} });
  }
  const blokCount = (bl, tips) => tips.map(t => bl.filter(b => b.tip === t).length + " BLOK " + t).join(", ");

  function buildIns(ctx, totals) {
    const K = ctx.K, out = [], d = "İnşaat";
    const its = K.items.filter(I => I.d === d && C.itemQty(I) > 0);
    const gName = uniq(ctx, "GENEL İCMAL"), iName = its.length ? uniq(ctx, "İCMAL İNŞAAT") : null;
    const ph = ctx.wb.addWorksheet(gName), ph2 = iName ? ctx.wb.addWorksheet(iName) : null;
    let notesUsed = false;
    const notes = () => { if (notesUsed) return null; notesUsed = true; return (K.notes || {})[d] || []; };
    // diğer yapılar (ticaret, cami, su deposu, eklenenler): örneklerdeki gibi son ortak sayfada ayrı bölüm başlığıyla
    const gsecs = C.secsOf(K, d).filter(x => x.b === "genel" && x.k !== "Altyapı");
    const extra = gsecs.map(s => ({ title: up(s.k) + " GENEL EKSİKLER", items: its.filter(I => I.s === s.k), kind: "liste", name: s.k })).filter(g => g.items.length);
    const secs = C.SECS[d].filter(s => s.b === "daire" || s.b === "blok");
    const CH = [];
    // tüm blok tipleri aynı sayfada yan yana (A, B, E…); çok blok varsa sayfa 1, 2… diye bölünür
    for (const bl of chunks(ctx.blocks, 50)) CH.push({ t: [...new Set(bl.map(b => b.tip))].join(", "), bl, groups: secs.map(s => ({ title: SEC_T[d][s.k] || up(s.k), items: its.filter(I => I.s === s.k && has(I, bl)) })) });
    let last = -1; CH.forEach((c, i) => { if (c.groups.some(g => g.items.length)) last = i; });
    if (last < 0 && extra.length && CH.length) last = CH.length - 1;
    CH.forEach((c, i) => {
      const { t, bl } = c, ex = i === last ? extra : [];
      const groups = [...c.groups, ...ex];
      if (groups.some(x => x.items.length)) {
        const S = blokSheet(ctx, "ins_ortak", "ORTAK İNŞAAT GENEL" + (CH.length > 1 ? " " + (i + 1) : ""), bl, groups, { notes: notes(), hdr: { "4,2": t + " TİPİ BLOKLAR", "4,57": blokCount(bl, [...new Set(bl.map(b => b.tip))]) } });
        out.push({ S, label: t + " TİPİ BLOKLAR ORTAK MAHAL VE DAİRE İÇİ GENEL" + (ex.length ? " İLE " + ex.map(g => up(g.name)).join(", ") : "") + " TESPİT EDİLEN EKSİK VE KUSURLU İŞLER TOPLAM TUTARI" });
      }
      const mi = []; // daire içi sayfası müşavir tarafından hazırlanıp eklenir
      if (mi.length) {
        const byM = C.MAHALLER.map(m => ({ title: up(m === "Genel" ? "GENEL" : m), items: mi.filter(I => (I.mahal || "Genel") === m) }));
        const S = blokSheet(ctx, "ins_daire", t + " TİPİ BLOK", bl, byM, { hdr: { "6,3": t + " TİPİ", "6,4": t + " TİPİ BLOKLAR " + ctx.tur + " KABUL İNŞAAT EKSİK VE KUSURLU İŞLER", "6,18": bl.map(b => b.n).join(", ") } });
        out.push({ S, label: t + " TİPİ BLOKLAR DAİRE İÇİ TESPİT EDİLEN EKSİK VE KUSURLU İŞLER TOPLAM TUTARI" });
      }
    });
    const L1 = (s, key, name, o) => { const I = its.filter(x => x.s === s); if (!I.length) return; const S = listeSheet(ctx, key, name, [{ items: I }], Object.assign({ notes: out.length ? null : notes() }, o)); if (S) out.push({ S, label: (YAPI[s] || up(s)) + " TESPİT EDİLEN EKSİK VE KUSURLU İŞLER TOPLAM TUTARI" }); };
    if (last < 0) for (const s of gsecs) // blok yoksa ayrı sayfalar (altyapı sayfası düzeninde)
      L1(s.k, "ins_alt", YAPI[s.k] || up(s.k), { hdr: { "3,2": ctx.tur + " KABUL " + (YAPI[s.k] || up(s.k)) + " EKSİK VE KUSURLARI LİSTESİ" } });
    L1("Altyapı", "ins_alt", "ALTYAPI");
    const tips = ctx.tips.join(","), bc = blokCount(ctx.blocks, ctx.tips), dc = ctx.daireTxt;
    let ic = null;
    if (out.length) ic = icmalSheet(ctx, "ins_icmal", "İCMAL İNŞAAT", out.map(x => ({ label: x.label, ref: x.S.totRef, ref3: x.S.totRef3, total: x.S.total })), { ws: ph2, hdr: { "7,2": tips, "7,4": bc, "7,7": dc } });
    const gi = icmalSheet(ctx, "ins_genel", "GENEL İCMAL", C.DISCS.map(dd => dd === d && ic ? { label: GENEL_T[dd], ref: ic.totRef, total: ic.total } : { label: GENEL_T[dd], total: totals[dd] || 0 }), { ws: ph, hdr: { "7,2": tips, "7,4": bc, "7,6": dc } });
    return { sheets: [...(ic ? [ic] : []), ...out.map(x => x.S)], genel: gi };
  }
  function buildMek(ctx) {
    const K = ctx.K, d = "Mekanik", its = K.items.filter(I => I.d === d && C.itemQty(I) > 0);
    if (!its.length) return null;
    const icWs = ctx.wb.addWorksheet(uniq(ctx, "İCMAL"));
    const rows = its.map(I => Object.assign({}, I, { qty: C.itemQty(I), u: I.u || "Genel" }));
    const S = listeSheet(ctx, "mek", "GENEL", [{ items: rows }], { notes: (K.notes || {})[d] || [], hdr: { "6,2": ctx.tips.join(", ") + " TİPİ BLOKLAR", "6,6": ctx.blocks.length + " ADET" } });
    const lab = ctx.tips.join(", ") + " TİPİ BLOKLAR MEKANİK TESİSAT GENEL EKSİK VE KUSURLARI TUTARI";
    const ic = icmalSheet(ctx, "mek_icmal", "İCMAL", [{ label: lab, ref: S.totRef, total: S.total }], { ws: icWs, hdr: { "6,2": "MEKANİK İŞLERİ TESPİT EDİLEN " + ctx.tur + " KABUL EKSİK VE KUSURLARA AİT İCMAL SAYFASI", "7,3": "AÇIKLAMA" } });
    return { sheets: [ic, S] };
  }
  function buildElk(ctx) {
    const K = ctx.K, d = "Elektrik", its = K.items.filter(I => I.d === d && C.itemQty(I) > 0), out = [];
    if (!its.length) return null;
    const icWs = ctx.wb.addWorksheet(uniq(ctx, "İCMAL"));
    const gsecs = C.secsOf(K, d).filter(x => x.b === "genel" && x.k !== "Altyapı");
    const extra = gsecs.map(s => ({ title: up(s.k) + " ELEKTRİK EKSİKLERİ", items: its.filter(I => I.s === s.k), kind: "liste", name: s.k })).filter(g => g.items.length);
    const CH = [];
    for (const bl of chunks(ctx.blocks, 50)) CH.push({ t: [...new Set(bl.map(b => b.tip))].join(", "), bl, groups: C.secsOf(K, d).filter(s => s.b !== "genel").map(s => ({ title: (SEC_T[d][s.k] || up(s.k)).replace("#", ctx.tur), items: its.filter(I => I.s === s.k && has(I, bl)) })) });
    let last = -1; CH.forEach((c, i) => { if (c.groups.some(g => g.items.length)) last = i; });
    if (last < 0 && extra.length && CH.length) last = CH.length - 1;
    CH.forEach((c, i) => {
      const ex = i === last ? extra : [];
      const S = blokSheet(ctx, "elk_ortak", "ORTAK-D.İÇİ-Z.AKIM-ASANSÖR" + (CH.length > 1 ? " " + (i + 1) : ""), c.bl, [...c.groups, ...ex], { unit: "Gnl" });
      if (S) out.push({ S, label: c.t + " TİP BLOKLAR ORTAK MAHAL-ZAYIF AKIM-DAİRE İÇİ-ASANSÖR" + (ex.length ? " İLE " + ex.map(g => up(g.name)).join(", ") : "") + " ELEKTRİK EKSİK VE KUSURLU İŞLERİ TOPLAMI" });
    });
    const alt = its.filter(I => I.s === "Altyapı"), N = (K.notes || {})[d] || [];
    const L1 = (s, key, name, secT) => {
      const I = its.filter(x => x.s === s); if (!I.length) return;
      const S = listeSheet(ctx, key, name, [{ title: secT, items: I }], { hdr: { "6,1": (YAPI[s] || up(s)) + " ELEKTRİK " + ctx.tur + " KABUL EKSİK VE KUSURLU İŞLER LİSTESİ" }, notes: s === "Altyapı" ? N : null });
      if (S) out.push({ S, label: (YAPI[s] || up(s)) + " ELEKTRİK EKSİK VE KUSURLU İŞLERİ TOPLAMI" });
    };
    if (last < 0) for (const s of gsecs) {
      L1(s.k, "elk_alt", YAPI[s.k] || up(s.k));
    }
    L1("Altyapı", "elk_alt", "ALTYAPI");
    const ic = icmalSheet(ctx, "elk_icmal", "İCMAL", out.map(x => ({ label: x.label, ref: x.S.totRef, ref3: x.S.totRef3, total: x.S.total })), { ws: icWs, notes: alt.length ? null : N });
    return { sheets: [ic, ...out.map(x => x.S)] };
  }
  function buildPey(ctx) {
    const K = ctx.K, its = K.items.filter(I => I.d === "Peyzaj" && C.itemQty(I) > 0);
    if (!its.length) return null;
    return { sheets: [listeSheet(ctx, "pey", "Peyzaj", [{ items: its }], { notes: (K.notes || {}).Peyzaj || [] })] };
  }

  /* ana fonksiyon: her iş kolu için ayrı çalışma kitabı */
  function build(ExcelJS, K, opts, donors) {
    D = donors || D; if (!D) throw new Error("Şablon yüklenmedi");
    const info = K.info || {};
    const tur = up(info.tur || "GEÇİCİ");
    const turT = tur.split(" ").map(w => w.charAt(0) + w.slice(1).toLocaleLowerCase("tr")).join(" ");
    const blocks = C.blocksOf(K), tips = [...new Set(blocks.map(b => b.tip))];
    const konut = blocks.reduce((a, b) => a + b.daire, 0), kd = blocks.reduce((a, b) => a + (b.kd || 0), 0);
    const base = { ExcelJS, K, info, tur, turT, blocks, tips, daireTxt: konut + (kd ? "+" + kd + "KD" : ""), paraf: (K.paraf || []).filter(p => p && p.ad).slice(0, 14), opts: Object.assign({ paper: "Otomatik", x3: true }, opts || {}) };
    const totals = {}; C.DISCS.forEach(d => totals[d] = K.items.filter(I => I.d === d).reduce((a, I) => a + C.itemSum(I), 0));
    const stats = { pages: {}, total: 0, disc: {}, sheets: [] }, files = [];
    const fn = { "İnşaat": buildIns, "Mekanik": buildMek, "Elektrik": buildElk, "Peyzaj": buildPey };
    const any = K.items.some(I => C.itemQty(I) > 0);
    for (const d of C.DISCS) {
      const ctx = newCtx(base, d);
      const r = (d === "İnşaat" && any) || K.items.some(I => I.d === d && C.itemQty(I) > 0) ? fn[d](ctx, totals) : null;
      stats.pages[d] = 0; stats.disc[d] = totals[d];
      if (!r) continue;
      r.sheets.forEach(S => { stats.pages[d] += S.pages; stats.sheets.push({ d, name: S.ws.name, pages: S.pages, paper: S.paper, scale: S.scale }); });
      if (r.genel) { stats.pages.icmal = r.genel.pages; stats.sheets.unshift({ d, name: r.genel.ws.name, pages: r.genel.pages, paper: r.genel.paper, scale: r.genel.scale }); }
      files.push({ d, title: FILE_T[d], wb: ctx.wb });
    }
    stats.pages.icmal = stats.pages.icmal || 0;
    stats.total = C.DISCS.reduce((a, d) => a + totals[d], 0);
    return { files, stats };
  }

  /* kapak: şablonun VERİ GİRİŞİ sayfasına değer yaz */
  async function kapak(JSZip, tpl, values) {
    const bin = Uint8Array.from(atob(tpl.b64), c => c.charCodeAt(0));
    const z = await JSZip.loadAsync(bin);
    const p = "xl/worksheets/sheet1.xml";
    let xml = await z.file(p).async("string");
    const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    for (const [ref, v] of Object.entries(values)) {
      if (v === null || v === undefined || v === "") continue;
      const re = new RegExp('<c r="' + ref + '"([^>]*?)(/>|>[\\s\\S]*?</c>)');
      const m = xml.match(re); if (!m) continue;
      const attrs = m[1].replace(/\s+t="[^"]*"/, "");
      const node = typeof v === "number" ? `<c r="${ref}"${attrs}><v>${v}</v></c>` : `<c r="${ref}"${attrs} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
      xml = xml.replace(re, node);
    }
    z.file(p, xml);
    return z.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  }
  const serial = iso => { if (!iso) return null; const [y, m, d] = iso.split("-").map(Number); return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000); };

  g.EXP = { build, kapak, serial };
})(typeof window !== "undefined" ? window : globalThis);
