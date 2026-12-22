/* Kabul Eksik Listesi – ortak hesap fonksiyonları (sayfa ve Excel çıktısı birlikte kullanır) */
(function (g) {
  const DISCS = ["İnşaat", "Mekanik", "Elektrik", "Peyzaj"];
  const ABBR = { "İnşaat": "İnş", "Mekanik": "Mek", "Elektrik": "Elk", "Peyzaj": "Pey" };
  // b: daire = blok başına konut sayısı, blok = blok başına 1, mahal = daire no listesi, genel = elle miktar
  const SECS = {
    "İnşaat": [
      { k: "Daire İçi Genel", g: "Ortak", b: "daire" },
      { k: "Dış Cephe", g: "Ortak", b: "blok" },
      { k: "Bina Girişi, Merdiven ve Sahanlıklar", g: "Ortak", b: "blok" },
      { k: "Bodrum, Depolar ve Sığınak", g: "Ortak", b: "blok" },
      { k: "Çatı", g: "Ortak", b: "blok" },
      { k: "Daire İçi (Mahal)", g: "Daire İçi", b: "mahal" },
      { k: "Ticaret Merkezi", g: "Diğer Yapılar", b: "genel" },
      { k: "Cami", g: "Diğer Yapılar", b: "genel" },
      { k: "Su Deposu", g: "Diğer Yapılar", b: "genel" },
      { k: "Diğer Yapılar", g: "Diğer Yapılar", b: "genel" },
      { k: "Altyapı", g: "Altyapı", b: "genel" }
    ],
    "Mekanik": [
      { k: "Bloklar Ortak", g: "Ortak", b: "blok" },
      { k: "Saha", g: "Ortak", b: "genel" },
      { k: "Ticaret Merkezi", g: "Diğer Yapılar", b: "genel" },
      { k: "Cami", g: "Diğer Yapılar", b: "genel" },
      { k: "Su Deposu", g: "Diğer Yapılar", b: "genel" },
      { k: "Diğer Yapılar", g: "Diğer Yapılar", b: "genel" },
      { k: "Altyapı", g: "Altyapı", b: "genel" }
    ],
    "Elektrik": [
      { k: "Ortak Mahal", g: "Ortak", b: "blok" },
      { k: "Zayıf Akım", g: "Ortak", b: "blok" },
      { k: "Daire İçi Genel", g: "Ortak", b: "blok" },
      { k: "Asansör", g: "Ortak", b: "blok" },
      { k: "Ticaret Merkezi", g: "Diğer Yapılar", b: "genel" },
      { k: "Cami", g: "Diğer Yapılar", b: "genel" },
      { k: "Su Deposu", g: "Diğer Yapılar", b: "genel" },
      { k: "Diğer Yapılar", g: "Diğer Yapılar", b: "genel" },
      { k: "Altyapı", g: "Altyapı", b: "genel" }
    ],
    "Peyzaj": [{ k: "Peyzaj Genel", g: "Peyzaj", b: "genel" }]
  };
  const GROUPS = {};
  for (const d of DISCS) GROUPS[d] = [...new Set(SECS[d].map(s => s.g))];
  const MAHALLER = ["Antre-Koridor", "WC", "Banyo", "Mutfak", "Mutfak Balkonu", "İşlik", "Salon", "Salon Yanı Oda", "Ön Cephe Tarafı Oda", "Banyo Karşı Oda", "Çocuk Odası", "Yatak Odası", "Mutfak Yanı Oda", "Orta Oda", "Banyo Yanı Oda", "Balkon", "Genel"];
  const DEF_PCT = {
    genel: 0,
    disc: { "İnşaat": 45, "Mekanik": 27, "Elektrik": 12, "Peyzaj": 16 },
    grp: {
      "İnşaat": { "Ortak": 50, "Daire İçi": 9, "Diğer Yapılar": 5, "Altyapı": 36 },
      "Mekanik": { "Ortak": 90, "Diğer Yapılar": 10, "Altyapı": 0 },
      "Elektrik": { "Ortak": 67, "Diğer Yapılar": 7, "Altyapı": 26 },
      "Peyzaj": { "Peyzaj": 100 }
    }
  };

  const secDef = (d, s) => (SECS[d] || []).find(x => x.k === s) || { k: s, g: d === "Peyzaj" ? "Peyzaj" : "Diğer Yapılar", b: "genel", custom: true };
  /* işe göre bölümler: ticaret merkezi, cami, su deposu ve eklenen yapılar yalnızca işte varsa açılır */
  const YAPI_STD = ["Ticaret Merkezi", "Cami", "Su Deposu"], YAPI_ALL = new Set([...YAPI_STD, "Diğer Yapılar"]);
  function secsOf(K, d) {
    const Y = K && Array.isArray(K.yapilar) ? K.yapilar : null;
    const used = new Set(((K && K.items) || []).filter(I => I.d === d).map(I => I.s));
    // daire içi (mahal) sayfasını müşavir hazırlıyor: bölüm yalnızca eski maddeler varsa görünür
    const base = (SECS[d] || []).filter(x => (x.b !== "mahal" || used.has(x.k)) && (!YAPI_ALL.has(x.k) || (Y ? Y.includes(x.k) : x.k !== "Diğer Yapılar") || used.has(x.k)));
    if (d === "Peyzaj") return base;
    const names = [...(Y || []), ...used].filter((n, i, a) => a.indexOf(n) === i && !(SECS[d] || []).some(x => x.k === n));
    const custom = names.map(n => ({ k: n, g: "Diğer Yapılar", b: "genel", custom: true }));
    const ai = base.findIndex(x => x.k === "Altyapı");
    return ai < 0 ? [...base, ...custom] : [...base.slice(0, ai), ...custom, ...base.slice(ai)];
  }
  function yapiTahmin(t) {
    const l = String(t || "").toLocaleLowerCase("tr"), y = [];
    if (/ticaret\s+merkez/.test(l)) y.push("Ticaret Merkezi");
    if (/\bcami/.test(l) || /\scami/.test(l)) y.push("Cami");
    if (/su\s+depo/.test(l)) y.push("Su Deposu");
    return y;
  }
  const lower = s => String(s || "").toLocaleLowerCase("tr");
  const norm = s => lower(s).replace(/[^0-9a-zçğıöşü]+/g, " ").trim();
  function bigrams(s) { const w = norm(s).split(" ").filter(Boolean); const out = new Set(); for (let i = 0; i < w.length; i++) out.add(w[i] + (w[i + 1] ? " " + w[i + 1] : "")); return out; }
  function sim(a, b) {
    const A = bigrams(a), B = bigrams(b); if (!A.size || !B.size) return 0;
    let n = 0; for (const x of A) if (B.has(x)) n++;
    return 2 * n / (A.size + B.size);
  }

  /* "E-01..E-24" , "E-01, E-02", "E1-E24" → isimler */
  function expandNames(spec) {
    const out = [];
    for (let part of String(spec || "").split(/[,;\n]+/)) {
      part = part.trim(); if (!part) continue;
      const m = part.match(/^(.*?)(\d+)\s*(?:\.\.|–|—|-|ile)\s*(?:\1)?(\d+)$/);
      if (m && m[1] !== undefined && +m[3] > +m[2] && (+m[3] - +m[2]) < 300) {
        const pre = m[1], w = m[2].length;
        for (let i = +m[2]; i <= +m[3]; i++) out.push(pre + String(i).padStart(w, "0"));
      } else out.push(part);
    }
    return out;
  }
  /* blok adı E-01 biçimine: "5" → tip-05, "E5"/"E-5" → E-05 */
  function blokAdi(x, tip) {
    x = String(x || "").trim();
    let m = x.match(/^(\d+)$/);
    if (m && tip) return String(tip).trim().toLocaleUpperCase("tr") + "-" + m[1].padStart(2, "0");
    m = x.match(/^([A-Za-zÇĞİÖŞÜçğıöşü]+[0-9]*?)\s*-?\s*(\d+)$/);
    if (m && /[A-Za-zÇĞİÖŞÜçğıöşü]$/.test(m[1])) return m[1].toLocaleUpperCase("tr") + "-" + m[2].padStart(2, "0");
    return x;
  }
  /* blok tipi tanımından blok listesi: {tip, adlar, daire, istisna:"E-05:19+1, E-08:19+1"} */
  function blocksOf(K) {
    const out = [];
    for (const t0 of (K.tipler || [])) {
      // "E-01..E-10, E-09:18" → E-09 yalnızca 18 konut (blok adları kutusunda da yazılabilir)
      const parts = String(t0.adlar || "").split(/[,;\n]+/), plain = [], inl = [];
      parts.forEach(p => (/:\s*\d/.test(p) ? inl : plain).push(p));
      const names = expandNames(plain.join(","));
      inl.forEach(p => { const n = p.split(":")[0].trim(); if (n && !names.includes(n)) names.push(n); });
      // tip yazılmamışsa blok adından al (E-09 → E); aynı tipteki satırlar tek tip sayılır
      let tip = String(t0.tip || "").trim().toLocaleUpperCase("tr").replace(/\s*(TİPİ?|BLOKLAR|BLOK)\s*$/u, "").trim();
      if (!tip) { const m = String(names[0] || "").match(/^([A-Za-zÇĞİÖŞÜçğıöşü]+)/); tip = m ? m[1].toLocaleUpperCase("tr") : "Blok"; }
      const t = Object.assign({}, t0, { tip });
      const exc = {};
      [...inl, ...String(t.istisna || "").split(/[,;\n]+/)].forEach(p => {
        const m = p.trim().match(/^(.+?)\s*[:=]\s*(\d+)\s*(?:\+\s*(\d+)\s*(?:kd|KD|K\.D\.?)?)?$/);
        if (m) exc[m[1].trim()] = { daire: +m[2], kd: +(m[3] || 0) };
      });
      const nm = x => blokAdi(x, t.tip);
      const ex2 = {}; for (const [k, v] of Object.entries(exc)) ex2[nm(k)] = v;
      for (const n0 of names) {
        const n = nm(n0), e = ex2[n] || { daire: +t.daire || 0, kd: 0 };
        out.push({ n, tip: t.tip, daire: e.daire, kd: e.kd });
      }
    }
    return out;
  }
  const tipsOf = K => [...new Set(blocksOf(K).map(b => b.tip))];
  const blockLabel = b => b.n + "\n(" + b.daire + (b.kd ? "+" + b.kd + "KD" : "") + ")";

  /* "3,8,11" "1-4,7" → adet */
  function countDN(s) {
    let n = 0;
    for (const p of String(s || "").split(/[,;\s]+/)) {
      if (!p) continue;
      const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) n += Math.max(0, +m[2] - +m[1] + 1); else if (/\d/.test(p)) n++;
    }
    return n;
  }
  function itemQty(I) {
    const b = secDef(I.d, I.s).b;
    if (b === "genel") return +I.qty || 0;
    if (b === "mahal") return Object.values(I.dn || {}).reduce((a, v) => a + countDN(v), 0);
    return Object.values(I.q || {}).reduce((a, v) => a + (+v || 0), 0);
  }
  const itemSum = I => itemQty(I) * (+I.p || 0);

  /* yuvarlak birim fiyat: 750, 1.000 gibi */
  function step(x) { return x < 200 ? 10 : x < 1000 ? 50 : x < 5000 ? 250 : x < 20000 ? 500 : x < 100000 ? 2500 : x < 500000 ? 5000 : 25000; }
  function nice(x) { if (!(x > 0)) return 0; const s = step(x); return Math.max(s, Math.round(x / s) * s); }

  function refPrice(I, LIBX) {
    if (I.ref > 0) return I.ref;
    const L = I.lib && LIBX[I.lib];
    if (L && L.p) return L.p;
    const b = secDef(I.d, I.s).b;
    return b === "genel" ? 10000 : b === "mahal" ? 400 : b === "daire" ? 400 : 1500;
  }

  /* Bedelin %'si → iş payı → kalem payı; birim fiyatları yuvarlak dağıt */
  function distribute(K, LIBX) {
    const P = K.pct || DEF_PCT;
    const base = kesif(K);
    const T = base * (+P.genel || 0) / 100;
    const rep = [];
    for (const d of DISCS) {
      for (const gName of GROUPS[d]) {
        const items = K.items.filter(I => I.d === d && secDef(d, I.s).g === gName && itemQty(I) > 0);
        const tg = T * ((P.disc || {})[d] || 0) / 100 * (((P.grp || {})[d] || {})[gName] || 0) / 100;
        const r = { d, g: gName, hedef: tg, n: items.length, sonuc: 0 };
        rep.push(r);
        if (!items.length) continue;
        const locked = items.filter(I => I.lock), free = items.filter(I => !I.lock);
        const L = locked.reduce((a, I) => a + itemSum(I), 0);
        if (!(tg > 0)) { free.forEach(I => { I.p = nice(refPrice(I, LIBX)); }); r.sonuc = items.reduce((a, I) => a + itemSum(I), 0); continue; }
        const W = free.reduce((a, I) => a + refPrice(I, LIBX) * itemQty(I), 0);
        const k = W > 0 ? Math.max(0, tg - L) / W : 0;
        free.forEach(I => { I.p = nice(refPrice(I, LIBX) * k); });
        let diff = tg - L - free.reduce((a, I) => a + itemSum(I), 0);
        for (let pass = 0; pass < 400 && free.length; pass++) {
          let best = null, bestGain = 0;
          for (const I of free) {
            const q = itemQty(I), st = step(I.p || 1);
            const dir = diff > 0 ? 1 : -1;
            if (dir < 0 && I.p - st < st) continue;
            const nd = Math.abs(diff - dir * st * q), gain = Math.abs(diff) - nd;
            if (gain > bestGain) { bestGain = gain; best = [I, dir * st]; }
          }
          if (!best) break;
          best[0].p += best[1]; diff -= best[1] * itemQty(best[0]);
        }
        r.sonuc = items.reduce((a, I) => a + itemSum(I), 0);
      }
    }
    return { T, rep };
  }
  function kesif(K) {
    const i = K.info || {};
    const k = [i.k1, i.k2, i.k3].map(Number).filter(x => x > 0);
    if (!k.length) return +i.bedel || 0;
    return i.mod === "Yalnızca artış tutarı" ? (+i.bedel || 0) + k.reduce((a, b) => a + b, 0) : k[k.length - 1];
  }

  /* gelen maddeleri birleştir, mükerrerleri tek yaz */
  function findDup(K, x) {
    let best = null, bs = 0;
    for (const I of K.items) {
      if (I.d !== x.d || I.s !== x.s) continue;
      if (secDef(x.d, x.s).b === "mahal" && (I.mahal || "Genel") !== (x.mahal || "Genel")) continue;
      if (x.lib && I.lib === x.lib) return I;
      const sc = norm(I.t) === norm(x.t) ? 1 : sim(I.t, x.t);
      if (sc > bs) { bs = sc; best = I; }
    }
    return bs >= 0.88 ? best : null;
  }
  function unionDN(a, b) {
    const set = new Set();
    for (const s of [a, b]) for (const p of String(s || "").split(/[,;\s]+/)) {
      const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) for (let i = +m[1]; i <= +m[2]; i++) set.add(i); else if (/^\d+$/.test(p)) set.add(+p);
    }
    return [...set].sort((x, y) => x - y).join(",");
  }
  function mergeInto(I, x) {
    for (const [k, v] of Object.entries(x.q || {})) I.q[k] = Math.max(+I.q[k] || 0, +v || 0);
    for (const [k, v] of Object.entries(x.dn || {})) { I.dn = I.dn || {}; I.dn[k] = unionDN(I.dn[k], v); }
    if (secDef(I.d, I.s).b === "genel") I.qty = Math.max(+I.qty || 0, +x.qty || 0);
    I.by = [...new Set([...(I.by || []), ...(x.by || [])])];
    if (!I.mahal && x.mahal) I.mahal = x.mahal;
    if (x.allB) I.allB = true;
  }
  function mergeItems(K, list) {
    let yeni = 0, birlesen = 0;
    for (const x0 of list) {
      const x = JSON.parse(JSON.stringify(x0));
      x.q = x.q || {};
      const dup = findDup(K, x);
      if (dup) { mergeInto(dup, x); birlesen++; }
      else { x.id = "m" + (K.seq = (K.seq || 0) + 1) + Math.random().toString(36).slice(2, 6); K.items.push(x); yeni++; }
    }
    return { yeni, birlesen };
  }
  /* aynı iş kolunda birbirine çok benzeyen maddeler (farklı bölümlerde de olabilir) */
  function similarPairs(K, d) {
    const L = K.items.filter(I => I.d === d), out = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const sc = sim(L[i].t, L[j].t);
      if (sc >= 0.72) out.push([L[i], L[j], sc]);
    }
    return out.sort((a, b) => b[2] - a[2]);
  }
  const tl = n => (Math.round(+n || 0)).toLocaleString("tr-TR") + " TL";


  /* Kabul heyeti olur yazısı (PDF metni) → işler ve heyet */
  const MESLEK = [[/inşaat\s+mühendis/i, "İnş. Müh."], [/makin[ae]\s+mühendis/i, "Mak. Müh."], [/elektrik\s*[-ve]*\s*elektronik\s+mühendis/i, "Elk. Elkt. Müh."], [/elektrik\s+mühendis/i, "Elk. Müh."], [/harita\s+mühendis/i, "Har. Müh."], [/peyzaj\s+mimar/i, "Peyzaj Mim."], [/jeoloji\s+mühendis/i, "Jeo. Müh."], [/çevre\s+mühendis/i, "Çevre Müh."], [/inşaat\s+teknikeri/i, "İnş. Tekn."], [/^\s*mimar\s*$/i, "Mimar"]];
  const meslekKisa = m => { const l = String(m).toLocaleLowerCase("tr"); for (const [re, v] of MESLEK) if (re.test(l)) return v; return m.replace(/Mühendisi/g, "Müh.").trim(); };
  function parseOlur(raw) {
    let t = String(raw || "").replace(/[\u201C\u201D\u201E\u00AB\u00BB\u2033]/g, '"').replace(/[\u2018\u2019]/g, "'").replace(/\u00A0/g, " ");
    t = t.replace(/Bu belge, güvenli elektronik imza[\s\S]*?(?:Uzman|Mühendis|Şefi|Müdürü)\s*\d+\s*\/\s*\d+/g, " ");
    t = t.replace(/\s+/g, " ");
    const out = { works: [], heyet: [] };
    const sm = t.match(/Sayı\s*:\s*(E-[0-9.\-]+(?:\[[^\]]*\])?-?[0-9]*)/);
    if (sm) out.sayi = sm[1].replace(/\s+/g, "");
    const dm = t.slice(sm ? sm.index : 0).match(/(\d{2})[.\/](\d{2})[.\/](\d{4})(?!\s*tarihli)/);
    if (dm) out.tarih = `${dm[3]}-${dm[2]}-${dm[1]}`;
    const re = /"([^"]{10,400}?)"\s*ile\s+ilgili\s+olarak\s+yüklenici\s+firma\s*"([^"]{2,300}?)"\s*(?:,\s*)?işin\s+(Kısmi\s+)?(Geçici|Kesin)\s+Kabul[a-zçğıöşü]*\s+hazır[\s\S]{0,260}?müşavir\s+firma\s*"([^"]{2,300}?)"/gi;
    let m;
    while ((m = re.exec(t))) {
      const tur = (m[3] ? "KISMİ " : "") + (/^ge/i.test(m[4]) ? "GEÇİCİ" : "KESİN");
      out.works.push({ is: m[1].trim(), firma: m[2].trim(), tur, mus: m[5].trim() });
    }
    const hs = t.search(/Kabul\s+Komisyonu/i);
    const ht = hs >= 0 ? t.slice(hs) : t;
    const hr = /(?:\d+\)\s*)?((?:[A-ZÇĞİÖŞÜ][a-zçğıöşü]+\s+){1,3}[A-ZÇĞİÖŞÜ]{2,}(?:\s+[A-ZÇĞİÖŞÜ]{2,})?)\s*\(\s*([^()]+?)\s+(Başkan|Üye|Gözlemci|Raportör|Yedek\s+Üye)\s*\)/g;
    while ((m = hr.exec(ht))) out.heyet.push({ ad: m[1].trim(), meslek: meslekKisa(m[2]), gorev: m[3].replace(/\s+/g, " ") });
    return out;
  }
  const kisaAd = s => String(s || "").replace(/^.*?\sİli\s+/, "").replace(/\s+(İlçesi|Mahallesi)(?=\s)/g, "").replace(/\s+Adet\s+/g, " ").replace(/\s+(Ve\s+\d+\s+Dükkanlı|İnşaat|İle\s+Altyapı)[\s\S]*$/i, "").trim();

  /* İş listesi (Excel) → işler; sütunlar başlık adına göre bulunur */
  const ISL_COL = { kod: /^İHALE KODU/, ad: /^İHALE ADI/, firma: /^YÜKLENİCİ/, bedel: /^İHALE BEDELİ \(KDV HARİÇ\)/, kesif: /^SON KEŞİF/, ihale: /^İHALE TARİHİ/, soz: /^SÖZLEŞME TARİHİ/, yer: /^YER TESLİM/, bit: /^İŞ BİTİM/, uz: /^SÜRE UZATIM/, itibar: /^GEÇİCİ KABUL İTİBAR/, ruh: /^YAPI RUHSATI/, isk: /^YAPI KULLANMA/, mus: /^MÜŞAVİR/, durum: /^İŞ DURUMU/, sube: /^ŞUBE NO/ };
  function isoOf(v) {
    if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10);
    const m = String(v ?? "").match(/^\s*(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})\s*$/);
    return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
  }
  function parseIsListesi(matrix) {
    const hi = matrix.findIndex(r => r && r.some(c => /^İHALE ADI/.test(String(c ?? "").trim())));
    if (hi < 0) throw new Error("“İHALE ADI” sütunu bulunamadı");
    const H = matrix[hi].map(c => String(c ?? "").trim()), ix = {};
    for (const [k, re] of Object.entries(ISL_COL)) ix[k] = H.findIndex(h => re.test(h));
    const out = [];
    for (const r of matrix.slice(hi + 1)) {
      if (!r) continue; const g = k => ix[k] >= 0 ? r[ix[k]] : null;
      const ad = String(g("ad") ?? "").trim(); if (!ad) continue;
      const num = v => typeof v === "number" ? v : +String(v ?? "").replace(/\./g, "").replace(",", ".") || 0;
      out.push({ kod: String(g("kod") ?? ""), ad, firma: String(g("firma") ?? "").trim(), bedel: num(g("bedel")), kesif: num(g("kesif")),
        ihale: isoOf(g("ihale")), soz: isoOf(g("soz")), yer: isoOf(g("yer")), bit: isoOf(g("bit")),
        uz: (String(g("uz") ?? "").match(/\d{1,2}[.\/]\d{1,2}[.\/]\d{4}/g) || []).map(isoOf),
        itibar: isoOf(g("itibar")), ruh: String(g("ruh") ?? "").trim(), isk: String(g("isk") ?? "").trim(), mus: String(g("mus") ?? "").trim(), durum: String(g("durum") ?? "").trim() });
    }
    return out;
  }
  function isScore(a, b) {
    const T = s => new Set(norm(s).split(" ").filter(w => w.length > 1 && !["ili", "ilçesi", "mahallesi", "adet", "ve", "ile", "işi", "inşaatı", "inşaatları", "altyapı", "çevre", "düzenlemesi"].includes(w)));
    const A = T(a), B = T(b); if (!A.size || !B.size) return 0;
    let n = 0; for (const x of A) if (B.has(x)) n++;
    let sc = 2 * n / (A.size + B.size);
    const N = s => (norm(s).match(/\d+/g) || []).join(" ");
    if (N(a) && N(a) === N(b)) sc += 0.15;
    return sc;
  }
  const isMatches = (ad, rows) => rows.map((r, i) => ({ i, sc: isScore(ad, r.ad) })).sort((x, y) => y.sc - x.sc);
  g.CORE = { DISCS, ABBR, SECS, GROUPS, MAHALLER, DEF_PCT, secDef, norm, lower, sim, expandNames, blocksOf, tipsOf, blockLabel, countDN, itemQty, itemSum, step, nice, distribute, kesif, findDup, mergeInto, mergeItems, unionDN, similarPairs, tl, refPrice, parseOlur, kisaAd, parseIsListesi, isMatches, secsOf, yapiTahmin, YAPI_STD, blokAdi };
})(typeof window !== "undefined" ? window : globalThis);
