/* Kabul Eksik Listesi – sayfa mantığı */
{
const C = window.CORE, X = window.EXP;
const KEY = "kabul-eksik-v1", APPV = "20261222c";
const TABS = ["Kabul", "İnşaat", "Mekanik", "Elektrik", "Peyzaj", "Fiyat", "Paylaş & Excel", "Yardım"];
const UNITS = ["Genel", "Adet", "m", "m²", "m³", "Takım", "Blok", "Daire"];
const ROW3 = ["u1", "u2", "u3", "u4", "du", "h1", "h2", "h3", "h4", "h5", "h6", "m1", "m2", "m3", "m4", "m5"];
let LIB = { items: [], notes: {} }, LIBX = {}, TPL = null, DL = null, CODES = {};
let S = null, DON = null;
const SEL = new Map(); // seçilen öneriler: id → öneri
const DSEL = new Set(); // toplu silmek için seçilen maddeler
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const tl = C.tl;

/* ---------- durum ---------- */
function blank() { return { v: 1, cur: null, person: "", kab: {}, my: [], ui: { tab: "Kabul", seg: "liste", secF: "", itz: false, paper: "Otomatik", x3: true } }; }
function newKabul(name) {
  const K = { id: uid("k"), name: name || "Yeni kabul", info: { tur: "GEÇİCİ", daire: 5, sube: 11, tem: 12, mod: "Artış dahil toplam bedel", icm: 3, kis: "YOK" }, tipler: [], items: [], pct: clone(C.DEF_PCT), notes: clone(LIB.notes || {}), yuk: ["Yüklenici Temsilcisi"], seq: 0, ign: [], sahip: true, acik: false, yapilar: [] };
  S.kab[K.id] = K; S.cur = K.id; return K;
}
const K = () => S.kab[S.cur];
let saveT = 0, storeOk = true;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); storeOk = true; } catch (e) { storeOk = false; } }, 250);
}
/* bloklu maddeleri güncel bloklara göre düzelt: "tüm bloklar" seçilenler blok adı/sayısı değişince kendiliğinden uyar,
   artık olmayan blok adları atılır, hiç blok kalmazsa madde tüm bloklara alınır */
function applyAll(k) {
  const B = C.blocksOf(k); if (!B.length) return;
  const by = Object.fromEntries(B.map(x => [x.n, x]));
  for (const I of k.items) {
    const b = C.secDef(I.d, I.s).b; if (b !== "daire" && b !== "blok") continue;
    const unit = x => b === "daire" ? x.daire : 1;
    if (!I.allB) {
      const q = I.q || {}, keys = Object.keys(q).filter(n => +q[n] > 0), ok = keys.filter(n => by[n]);
      if (!keys.length || !ok.length) I.allB = true;
      else if (ok.length !== keys.length) { const q2 = {}; ok.forEach(n => q2[n] = q[n]); I.q = q2; }
    }
    if (I.allB) { I.q = {}; B.forEach(x => I.q[x.n] = unit(x)); }
  }
}

/* ---------- küçük yardımcılar ---------- */
let undoFn = null, toastT = 0;
function toast(msg, undo) {
  $("toastT").textContent = msg; undoFn = undo || null;
  $("toastU").style.display = undo ? "" : "none";
  $("toast").style.display = "flex"; clearTimeout(toastT);
  toastT = setTimeout(() => { $("toast").style.display = "none"; undoFn = null; }, undo ? 6000 : 3000);
}
$("toastU").onclick = () => { if (undoFn) { undoFn(); undoFn = null; save(); render(); } $("toast").style.display = "none"; };
function snapItems() { const k = K(), j = JSON.stringify(k.items); return () => { k.items = JSON.parse(j); }; }
function mark(t, q) {
  let h = esc(t); if (!q) return h;
  for (const w of q.split(/\s+/).filter(x => x.length > 1)) {
    const re = new RegExp("(" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi");
    h = h.replace(re, "<mark>$1</mark>");
  }
  return h;
}
const qmatch = (t, q) => { const T = C.lower(t); return C.lower(q).split(/\s+/).filter(Boolean).every(w => T.includes(w)); };
function sugTags(x) { return (x.mb ? '<span class="tag mb">Matbu</span>' : "") + (x.m ? `<span class="tag">${esc(x.m)}</span>` : "") + (x.mb || x.m ? "" : ""); }
function plusBtn(x) {
  const on = SEL.has(x.id);
  return `<button class="plus alt${on ? " on" : ""}" data-act="sel" data-id="${esc(x.id)}" aria-pressed="${on}" aria-label="${on ? "Seçimi kaldır" : "Seç"}">${on ? "✓" : "+"}</button>`;
}
function fixType(k, x, oldS) { // bölüm tipi değişince miktarı yeni tipe uydur
  const b0 = C.secDef(x.d, oldS).b, b1 = C.secDef(x.d, x.s).b; if (b0 === b1) return;
  const B = C.blocksOf(k);
  if (b1 === "daire" || b1 === "blok") {
    const keys = Object.keys(x.q || {}).filter(n => +x.q[n] > 0);
    if (!keys.length || keys.length === B.length) x.allB = true;
    else { const by = Object.fromEntries(B.map(z => [z.n, z])); x.q = {}; keys.forEach(n => { if (by[n]) x.q[n] = b1 === "daire" ? by[n].daire : 1; }); }
  } else if (b1 === "genel") { x.qty = x.qty || 1; x.u = x.u || "Genel"; }
}
function misplaced(k, d) {
  const secs = C.secsOf(k, d).map(x => x.k);
  return k.items.filter(I => I.d === d && !I.secOk && I.lib && LIBX[I.lib] && LIBX[I.lib].s !== I.s && secs.includes(LIBX[I.lib].s));
}
function unaddBtn(x) { return `<span class="tag" style="padding-top:12px">✓ eklendi</span><button class="min" data-act="unadd" data-id="${esc(x.id)}" aria-label="Listeden çıkar">−</button>`; }
function selBar() {
  const dn = DSEL.size, dm = S && S.ui.delMode && C.DISCS.includes(S.ui.tab) && S.ui.seg === "liste";
  $("delbar").style.display = dm ? "flex" : "none"; $("delN").textContent = dn + " madde seçildi"; $("delGo").disabled = !dn;
  if (dm) { $("selbar").style.display = "none"; document.body.classList.toggle("hassel", true); return; }
  const n = SEL.size, open = $("sheet").style.display === "block";
  $("selbar").style.display = n && !open ? "flex" : "none";
  document.body.classList.toggle("hassel", !!n && !open);
  $("selN").textContent = n + " madde seçildi";
}
function sugs() { return [...LIB.items, ...(S.my || []).map(x => Object.assign({ mine: 1 }, x))]; }
const sameSug = (I, L) => (L.id && I.lib === L.id) || (I.d === L.d && C.norm(I.t) === C.norm(L.t) && (!L.m || (I.mahal || "Genel") === L.m));
function isAdded(k, L) { return k.items.some(I => sameSug(I, L)); }
function summary(I, k) {
  const sd = C.secDef(I.d, I.s), q = C.itemQty(I), parts = [];
  if (sd.b === "genel") parts.push(`<b>${q.toLocaleString("tr-TR")} ${esc(I.u || "Genel")}</b>`);
  else if (sd.b === "mahal") { const n = Object.values(I.dn || {}).filter(Boolean).length; parts.push(`<b>${esc(I.mahal || "Genel")}</b>`, n ? `${n} blokta ${q} daire` : `<span class="warn">daire no yazılmadı – dokunun</span>`); }
  else if (I.allB && !C.blocksOf(k).length) parts.push("<b>Tüm bloklar</b> (bloklar tanımlanınca)");
  else {
    const B = C.blocksOf(k), on = B.filter(b => +(I.q || {})[b.n]);
    if (B.length && on.length === B.length) parts.push(`<b>Tüm bloklar</b> (${B.length})`);
    else {
      const byTip = {}; on.forEach(b => (byTip[b.tip] = byTip[b.tip] || []).push(b.n));
      const s = Object.entries(byTip).map(([t, ns]) => ns.length === B.filter(b => b.tip === t).length ? `${t} tipi tümü` : ns.length > 5 ? ns.slice(0, 5).join(", ") + ` +${ns.length - 5}` : ns.join(", ")).join(" · ");
      parts.push(`<b>${esc(s || "Blok seçilmedi")}</b>`);
    }
    parts.push(`miktar ${q.toLocaleString("tr-TR")}`);
  }
  if (+I.p) parts.push(`${tl(I.p)} → ${tl(q * I.p)}${I.lock ? " (sabit)" : ""}`);
  if (I.by && I.by.length) parts.push(esc(I.by.join(", ")));
  if (I.itiraz) parts.push(`<span class="warn">İtiraz${I.note ? ": " + esc(I.note) : ""}</span>`);
  return parts.map(p => `<span>${p}</span>`).join("");
}

/* ---------- sekmeler ---------- */
function renderTabs() {
  const k = K();
  $("tabs").innerHTML = TABS.map(t => {
    const n = k && C.DISCS.includes(t) ? k.items.filter(I => I.d === t).length : 0;
    const lock = t !== "Kabul" && t !== "Yardım" && !(k && k.acik);
    return `<button role="tab" type="button" data-tab="${esc(t)}" aria-selected="${S.ui.tab === t}"${lock ? ' aria-disabled="true" style="opacity:.45"' : ""}>${esc(t)}${n ? `<span class="n">${n}</span>` : ""}</button>`;
  }).join("");
  $("kname").textContent = k ? k.name + " · " + ((k.info || {}).tur || "") : "İş seçilmedi";
  $("who").textContent = "Giren: " + (S.person || "adınızı yazın");
}
$("tabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (!b) return; if (b.getAttribute("aria-disabled") === "true") return toast(K() ? "Önce Kabul sekmesinde işi oluşturup veri girişine açın" : "Önce bir iş oluşturun ya da gelen kodu yapıştırın"); S.ui.tab = b.dataset.tab; S.ui.delMode = false; DSEL.clear(); $("q").value = ""; save(); render(); window.scrollTo(0, 0); };
$("who").onclick = () => askName();
$("kname").parentElement.style.cursor = "pointer";
$("kname").parentElement.onclick = () => { S.ui.tab = "Kabul"; render(); };

function startCards() {
  return `<div class="card"><h2>Yeni iş oluştur</h2><p>Ofisteki kişi işi oluşturur: olur PDF'i, işin adı, blok tipleri ve blok adları. Sonra “Veri girişine aç” deyip kodu ekibe gönderir.</p><button class="btn pri" data-act="newk">Yeni iş oluştur</button></div>
  <div class="card"><h2>Bir işe katıl</h2><p>Ofisten gelen kodu (EKSIKZ:…) buraya yapıştırın. İş bu telefona gelir; eksikleri o işin bloklarına göre yazarsınız.</p><textarea class="in" id="joinTa" rows="3" style="width:100%" placeholder="EKSIKZ:… kodunu yapıştırın"></textarea><div class="bar" style="margin-top:8px"><button class="btn sea" data-act="join">İşe katıl</button></div>${(S.ui.joinMsg ? `<p class="warn">${esc(S.ui.joinMsg)}</p>` : "")}</div>`;
}
function render() {
  if (!S) return;
  setTimeout(selBar, 0);
  renderTabs();
  const k = K(); if (k) applyAll(k);
  const q = $("q").value.trim(); $("qx").style.display = q ? "block" : "none";
  const m = $("main");
  if (!k) { m.innerHTML = startCards(); return; }
  if (!k.acik && S.ui.tab !== "Kabul" && S.ui.tab !== "Yardım") S.ui.tab = "Kabul";
  if (!k.acik && q.length >= 2) { m.innerHTML = `<p class="hint">Arama, iş veri girişine açıldıktan sonra kullanılır.</p>`; return; }
  if (q.length >= 2) return renderSearch(q);
  const t = S.ui.tab;
  if (C.DISCS.includes(t)) return renderDisc(t);
  if (t === "Kabul") return renderKabul();
  if (t === "Fiyat") return renderFiyat();
  if (t === "Paylaş & Excel") return renderPaylas();
  return renderYardim();
}

/* ---------- iş kolu listesi ---------- */
function renderDisc(d) {
  const k = K(), items = k.items.filter(I => I.d === d);
  const all = sugs().filter(L => L.d === d), left = all.filter(L => !isAdded(k, L));
  const seg = S.ui.seg;
  let h = `<div class="seg"><button data-act="seg" data-v="liste" aria-pressed="${seg === "liste"}">Yazılanlar (${items.length})</button><button data-act="seg" data-v="oneri" aria-pressed="${seg === "oneri"}">Öneriler (${left.length})</button></div>`;
  if (seg === "liste") {
    const tot = items.reduce((a, I) => a + C.itemSum(I), 0), dm = !!S.ui.delMode;
    const mis = misplaced(k, d);
    if (mis.length && !dm) h += `<div class="card" style="border-color:var(--pink)"><p style="margin:0 0 8px">${mis.length} madde önerildiği bölümden farklı bir bölümde (örneğin hepsi Çatı'ya gitmiş olabilir).</p><div class="bar" style="margin:0"><button class="btn pri sm" data-act="fixsec" data-d="${esc(d)}">Önerilen bölümlerine taşı</button><button class="btn sm" data-act="okSec" data-d="${esc(d)}">Böyle kalsın</button></div></div>`;
    h += `<div class="bar" style="margin:0 0 10px">${tot ? `<p class="hint" style="margin:0;flex:1">${d} toplamı <b>${tl(tot)}</b></p>` : `<span style="flex:1"></span>`}${items.length ? `<button class="btn sm${dm ? " pri" : ""}" data-act="delmode">${dm ? "Toplu silmeyi kapat" : "Toplu sil"}</button>` : ""}</div>`;
    for (const sd of C.secsOf(k, d)) {
      const L = items.filter(I => I.s === sd.k), st = L.reduce((a, I) => a + C.itemSum(I), 0);
      const nS = left.filter(x => x.s === sd.k).length;
      const ok = "l|" + d + "|" + sd.k, op = !!(S.ui.open || {})[ok];
      h += `<section class="sec"><div class="sech"><button type="button" class="tg" data-act="tgl" data-k="${esc(ok)}" aria-expanded="${op}" aria-label="${esc(sd.k)} bölümünü ${op ? "kapat" : "aç"}">${op ? "▾" : "▸"}</button><h3 data-act="tgl" data-k="${esc(ok)}" style="cursor:pointer">${esc(sd.k)}<small>${L.length} madde${st ? " · " + tl(st) : ""}${sd.b === "genel" && sd.k === "Altyapı" ? " · elle yazılır" : nS ? " · " + nS + " öneri" : ""}</small></h3>${dm ? (L.length ? `<button class="btn sm" data-act="dsecall" data-d="${esc(d)}" data-s="${esc(sd.k)}">${L.every(I => DSEL.has(I.id)) ? "Seçimi kaldır" : "Bölümü seç"}</button>` : "") : `<button class="plus" data-act="pick" data-d="${esc(d)}" data-s="${esc(sd.k)}" aria-label="${esc(sd.k)} bölümüne madde ekle">+</button>`}</div>`;
      if (!op) { h += `</section>`; continue; }
      if (!L.length) h += `<div class="empty">Henüz madde yok. Eklemek için + düğmesine basın.</div>`;
      L.forEach((I, i) => {
        h += `<div class="it${I.itiraz ? " itz" : ""}"><span class="no">${i + 1}</span><div class="tx" data-act="edit" data-id="${esc(I.id)}"><p>${esc(I.t)}</p><div class="meta">${summary(I, k)}</div></div>${S.ui.itz ? `<button class="flag" data-act="itz" data-id="${esc(I.id)}" aria-pressed="${!!I.itiraz}">İtiraz</button>` : ""}${dm ? `<button class="min${DSEL.has(I.id) ? " on" : ""}" data-act="dsel" data-id="${esc(I.id)}" aria-pressed="${DSEL.has(I.id)}" aria-label="Silmek için seç" style="color:inherit">${DSEL.has(I.id) ? "✓" : ""}</button>` : `<button class="min" data-act="rm" data-id="${esc(I.id)}" aria-label="Maddeyi çıkar">−</button>`}</div>`;
      });
      h += `</section>`;
    }
  } else {
    const secs = C.secsOf(k, d).filter(sd => all.some(L => L.s === sd.k));
    const F = S.ui.secF && secs.some(s => s.k === S.ui.secF) ? S.ui.secF : "";
    h += `<div class="chips" style="margin:0 0 12px"><button data-act="secf" data-v="" aria-pressed="${!F}">Tümü <small>${left.length} öneri kaldı</small></button>${secs.map(sd => { const n = left.filter(x => x.s === sd.k).length, w = k.items.filter(I => I.d === d && I.s === sd.k).length; return `<button data-act="secf" data-v="${esc(sd.k)}" aria-pressed="${F === sd.k}">${esc(sd.k)} <small>${w ? w + " yazıldı · " : ""}${n ? n + " öneri" : "öneri kalmadı"}</small></button>`; }).join("")}</div>`;
    if (!all.length) h += `<p class="hint">Bu iş kolu için henüz öneri yok. Yazdığınız maddeler önerilere eklenir.</p>`;
    for (const sd of secs) {
      if (F && sd.k !== F) continue;
      const L = all.filter(x => x.s === sd.k), l2 = L.filter(x => !isAdded(k, x));
      const ok = "o|" + d + "|" + sd.k, op = F === sd.k || !!(S.ui.open || {})[ok];
      h += `<section class="sec"><div class="sech"><button type="button" class="tg" data-act="tgl" data-k="${esc(ok)}" aria-expanded="${op}" aria-label="${esc(sd.k)} bölümünü ${op ? "kapat" : "aç"}">${op ? "▾" : "▸"}</button><h3 data-act="tgl" data-k="${esc(ok)}" style="cursor:pointer">${esc(sd.k)}<small>${l2.length} öneri · ${L.length - l2.length} eklendi</small></h3>${l2.some(x => x.mb) ? `<button class="btn sm sea" data-act="addmb" data-d="${esc(d)}" data-s="${esc(sd.k)}">Matbuları seç</button>` : ""}${l2.length ? `<button class="btn sm" data-act="addall" data-d="${esc(d)}" data-s="${esc(sd.k)}">Tümünü seç</button>` : ""}</div>`;
      if (!op) { h += `</section>`; continue; }
      L.forEach(x => {
        const done = isAdded(k, x);
        h += `<div class="sg${done ? " done" : ""}"><p>${x.mine ? '<span class="tag">Benim</span>' : ""}${sugTags(x)}${esc(x.t)}</p>${done ? unaddBtn(x) : plusBtn(x)}</div>`;
      });
      h += `</section>`;
    }
  }
  $("main").innerHTML = h;
}

/* ---------- arama ---------- */
function renderSearch(q) {
  const k = K();
  const res = sugs().filter(L => qmatch(L.t, q) && C.secsOf(k, L.d).some(z => z.k === L.s));
  const mine = k.items.filter(I => qmatch(I.t, q));
  let h = `<p class="hint">“${esc(q)}” için ${res.length} öneri, listede ${mine.length} madde</p>`;
  if (mine.length) {
    h += `<section class="sec"><div class="sech"><h3>Listede olanlar</h3></div>`;
    mine.forEach(I => h += `<div class="it"><div class="tx" data-act="edit" data-id="${esc(I.id)}"><p>${mark(I.t, q)}</p><div class="meta"><span class="tag d">${esc(I.d)}</span><span>${esc(I.s)}</span>${summary(I, k)}</div></div><button class="min" data-act="rm" data-id="${esc(I.id)}" aria-label="Maddeyi çıkar">−</button></div>`);
    h += `</section>`;
  }
  h += `<section class="sec"><div class="sech"><h3>Daha önce yazılmış maddeler</h3><button class="btn sm" data-act="custom" data-t="${esc(q)}">Kendim yazayım</button></div>`;
  if (!res.length) h += `<div class="empty">Öneri bulunamadı. Maddeyi kendiniz yazabilirsiniz.</div>`;
  res.slice(0, 120).forEach(L => {
    const done = isAdded(k, L);
    h += `<div class="sg${done ? " done" : ""}"><p><span class="tag d">${esc(L.d)}</span><span class="tag">${esc(L.s)}</span><br>${sugTags(L)}${mark(L.t, q)}</p>${done ? unaddBtn(L) : plusBtn(L)}</div>`;
  });
  $("main").innerHTML = h + `</section>`;
}
let qT = 0;
$("q").addEventListener("input", () => { clearTimeout(qT); qT = setTimeout(render, 160); });
$("qx").onclick = () => { $("q").value = ""; render(); $("q").focus(); };

/* ---------- alt sayfa (ekle / düzenle) ---------- */
let F = null;
function openSheet(title) { $("shT").textContent = title; $("ov").style.display = "block"; $("sheet").style.display = "block"; $("sheet").scrollTop = 0; selBar(); }
function closeSheet() { $("ov").style.display = "none"; $("sheet").style.display = "none"; F = null; BF = null; selBar(); }
$("shX").onclick = closeSheet; $("ov").onclick = closeSheet;
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("sheet").style.display === "block") closeSheet(); });

function askName(after) {
  openSheet("Adınız");
  $("shB").innerHTML = `<p class="hint">Girdiğiniz maddelerin yanında görünür; ofiste birleştirirken kimin yazdığı belli olur.</p><label class="f">Ad soyad<input id="nm" value="${esc(S.person)}" autocomplete="name"></label>`;
  $("shF").innerHTML = `<button class="btn pri" id="nmOk">Kaydet</button>`;
  $("nmOk").onclick = () => { S.person = $("nm").value.trim(); save(); closeSheet(); render(); if (after && S.person) after(); };
  setTimeout(() => $("nm").focus(), 50);
}

function openPick(d, s) {
  const k = K();
  openSheet(s + " – madde ekle");
  const draw = () => {
    const q = ($("pq") || {}).value || "";
    const secs = C.secsOf(k, d).map(z => z.k);
    const L = sugs().filter(x => x.d === d && secs.includes(x.s) && !isAdded(k, x) && (!q || qmatch(x.t, q)));
    const here = L.filter(x => x.s === s), other = q ? L.filter(x => x.s !== s) : [];
    const row = x => `<div class="sg"><p>${x.s !== s ? `<span class="tag">${esc(x.s)}</span><br>` : ""}${sugTags(x)}${mark(x.t, q)}</p>${plusBtn(x)}</div>`;
    $("shF").innerHTML = SEL.size ? `<button class="btn" data-act="pkclr">Seçimi temizle</button><button class="btn pri" data-act="pkgo">Seçilenleri ekle (${SEL.size})</button>` : `<p class="hint" style="margin:0;flex:1">+ ile maddeleri seçin, bitince hepsini birlikte eklersiniz.</p>`;
    $("pl").innerHTML = (here.length ? here.map(row).join("") : `<div class="empty">Bu bölüm için öneri kalmadı.</div>`) + (other.length ? `<h4 style="padding:0 14px">Diğer bölümlerde “${esc(q)}” geçenler</h4>` + other.slice(0, 60).map(row).join("") : (q ? "" : `<p class="hint" style="padding:8px 14px 0">Başka bölümlerdeki maddeler için yukarıdaki kutuya yazın.</p>`));
  };
  $("shB").innerHTML = `<button class="btn pri" style="width:100%;margin-bottom:10px" data-act="pkc">Kendi maddemi yazayım</button><button class="btn sea" style="width:100%;margin-bottom:10px" data-act="pkmb">Bu bölümün matbu maddelerini seç</button><input class="in" id="pq" type="search" placeholder="Önerilerde ara" style="width:100%" aria-label="Önerilerde ara"><div id="pl" class="sec" style="margin-top:10px"></div>`;
  draw();
  $("pq").oninput = draw;
  const click = e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    if (b.dataset.act === "pkc") openForm({ d, s, t: $("pq").value.trim() && !sugs().some(x => qmatch(x.t, $("pq").value)) ? $("pq").value.trim() : "" });
    if (b.dataset.act === "sel") { toggleSel(b.dataset.id); draw(); }
    if (b.dataset.act === "pkclr") { SEL.clear(); draw(); }
    if (b.dataset.act === "pkmb") { const L = sugs().filter(x => x.mb && x.d === d && x.s === s && !isAdded(k, x)); L.forEach(x => SEL.set(x.id, x)); draw(); toast(L.length ? L.length + " matbu madde seçildi" : "Bu bölümde eklenmemiş matbu madde yok"); }
    if (b.dataset.act === "pkgo") openBatch(s);
  };
  $("shB").onclick = click; $("shF").onclick = click;
}

function toggleSel(id) { if (SEL.has(id)) SEL.delete(id); else { const L = sugs().find(x => x.id === id); if (L) SEL.set(id, L); } }

/* ---------- toplu ekleme: seçilen maddeler tek seferde ---------- */
let BF = null;
function openBatch(ctxSec) {
  const k = K(), B = C.blocksOf(k), L = [...SEL.values()];
  if (!L.length) return;
  const ds = [...new Set(L.map(x => x.d))];
  BF = { ctxSec: ctxSec || "", one: ds.length === 1 ? ds[0] : null, on: new Set(B.map(b => b.n)), expand: false, mahal: "Genel",
    items: L.map(x => ({ sid: x.id, d: x.d, s: x.s, rec: x.s, t: x.t, lib: x.mine ? null : x.id, u: x.u || "Genel", qty: 1, mahal: x.m || "" })) };
  // her madde kendi (önerilen) bölümüne gider; istenirse toplu ekleme penceresinde değiştirilir
  openSheet(L.length + " madde ekle");
  drawBatch();
}
function drawBatch() {
  const k = K(), B = C.blocksOf(k), its = BF.items;
  const bs = I => C.secDef(I.d, I.s).b;
  let h = "";
  if (BF.one) {
    const allRec = its.every(I => I.s === I.rec), same = its.every(I => I.s === its[0].s) ? its[0].s : null;
    h += `<h4>Hepsi nereye eklensin?</h4><div class="chips"><button data-act="bsall" data-v="" aria-pressed="${allRec}">Önerilen bölümler</button>${C.secsOf(K(), BF.one).map(x => `<button data-act="bsall" data-v="${esc(x.k)}" aria-pressed="${!allRec && same === x.k}">${esc(x.k)}</button>`).join("")}</div>`;
  }
  if (its.some(I => bs(I) === "daire" || bs(I) === "blok")) {
    h += `<h4>Hangi bloklar? (bloklu maddelerin hepsi için)</h4>`;
    if (!B.length) h += `<p class="hint">Kabul sekmesinde blok tanımlanmamış. Maddeler tüm bloklara eklenir; bloklar tanımlanınca dağıtılır.</p>`;
    else {
      const tips = [...new Set(B.map(b => b.tip))], on = b => BF.on.has(b.n);
      h += `<div class="chips"><button data-act="bball" aria-pressed="${B.every(on)}">Tümü (${B.length})</button>${tips.map(t => { const tb = B.filter(b => b.tip === t); return `<button data-act="bbtip" data-v="${esc(t)}" aria-pressed="${tb.every(on)}">${esc(t)} tipi (${tb.filter(on).length}/${tb.length})</button>`; }).join("")}<button data-act="bbexp" aria-pressed="${BF.expand}">Tek tek</button></div>`;
      if (BF.expand) h += `<div class="bl">${B.map(b => `<label class="${on(b) ? "on" : ""}" style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" data-bb="${esc(b.n)}" ${on(b) ? "checked" : ""} style="width:20px;height:20px">${esc(b.n)}</label>`).join("")}</div>`;
    }
  }
  if (its.some(I => bs(I) === "mahal")) {
    h += `<h4>Mahal (daire içi maddeler için)</h4><p class="hint" style="margin:0 0 6px">Her madde önerildiği mahale eklenir; birine basarsanız hepsi o mahale alınır. Daire numaralarını eklendikten sonra maddeye dokunarak yazın.</p><div class="chips">${C.MAHALLER.map(m => `<button data-act="bm" data-v="${esc(m)}" aria-pressed="${its.filter(I => bs(I) === "mahal").every(I => (I.mahal || "Genel") === m)}">${esc(m)}</button>`).join("")}</div>`;
  }
  h += `<h4>Maddeler</h4>`;
  its.forEach((I, i) => {
    h += `<div class="card" style="padding:10px;margin:0 0 8px"><textarea class="in" data-bt="${i}" rows="3" style="width:100%" aria-label="${i + 1}. madde metni">${esc(I.t)}</textarea>
    <div class="grid" style="margin-top:6px"><label class="f">Bölüm<select data-bs="${i}">${C.secsOf(K(), I.d).map(x => `<option ${x.k === I.s ? "selected" : ""} value="${esc(x.k)}">${esc(x.k)}${x.k === I.rec ? " (önerilen)" : ""}</option>`).join("")}</select></label>
    ${bs(I) === "mahal" ? `<label class="f">Mahal<select data-bmh="${i}">${C.MAHALLER.map(m => `<option ${m === (I.mahal || "Genel") ? "selected" : ""}>${esc(m)}</option>`).join("")}</select></label>` : ""}${bs(I) === "genel" ? `<label class="f">Birim<select data-bu="${i}">${UNITS.map(u => `<option ${u === I.u ? "selected" : ""}>${u}</option>`).join("")}</select></label><label class="f">Miktar<input data-bq2="${i}" type="number" inputmode="decimal" min="0" step="any" value="${esc(I.qty)}"></label>` : ""}</div>
    <div class="bar" style="margin:6px 0 0"><span class="hint" style="margin:0;flex:1">${esc(I.d)}</span><button class="btn sm" data-act="bdel" data-i="${i}">Listeden çıkar</button></div></div>`;
  });
  $("shB").innerHTML = h;
  $("shT").textContent = its.length + " madde ekle";
  $("shF").innerHTML = `<button class="btn" data-act="bx">Vazgeç</button><button class="btn pri" data-act="bok">${its.length} maddeyi ekle</button>`;
  $("shB").onclick = batchClick; $("shF").onclick = batchClick;
  $("shB").oninput = e => {
    const t = e.target;
    if (t.dataset.bt !== undefined) BF.items[+t.dataset.bt].t = t.value;
    if (t.dataset.bq2 !== undefined) BF.items[+t.dataset.bq2].qty = t.value;
    if (t.dataset.bu !== undefined) BF.items[+t.dataset.bu].u = t.value;
    if (t.dataset.bmh !== undefined) BF.items[+t.dataset.bmh].mahal = t.value;
  };
  $("shB").onchange = e => {
    const t = e.target;
    if (t.dataset.bs !== undefined) { BF.items[+t.dataset.bs].s = t.value; drawBatch(); }
    else if (t.dataset.bb !== undefined) { if (t.checked) BF.on.add(t.dataset.bb); else BF.on.delete(t.dataset.bb); t.parentElement.className = t.checked ? "on" : ""; }
    else $("shB").oninput(e);
  };
}
function batchClick(e) {
  const b = e.target.closest("[data-act]"); if (!b || !BF) return;
  const a = b.dataset.act, B = C.blocksOf(K());
  if (a === "bsall") BF.items.forEach(I => I.s = b.dataset.v || I.rec);
  else if (a === "bball") { const all = B.every(x => BF.on.has(x.n)); B.forEach(x => all ? BF.on.delete(x.n) : BF.on.add(x.n)); }
  else if (a === "bbtip") { const tb = B.filter(x => x.tip === b.dataset.v), all = tb.every(x => BF.on.has(x.n)); tb.forEach(x => all ? BF.on.delete(x.n) : BF.on.add(x.n)); }
  else if (a === "bbexp") BF.expand = !BF.expand;
  else if (a === "bm") { BF.mahal = b.dataset.v; BF.items.forEach(I => { if (C.secDef(I.d, I.s).b === "mahal") I.mahal = b.dataset.v; }); }
  else if (a === "bdel") { const I = BF.items.splice(+b.dataset.i, 1)[0]; SEL.delete(I.sid); if (!BF.items.length) { closeSheet(); return render(); } }
  else if (a === "bx") return closeSheet();
  else if (a === "bok") return submitBatch();
  else return;
  drawBatch();
}
function submitBatch() {
  const k = K(), B = C.blocksOf(k), und = snapItems();
  const blk = B.filter(x => BF.on.has(x.n));
  if (B.length && !blk.length && BF.items.some(I => ["daire", "blok"].includes(C.secDef(I.d, I.s).b))) return toast("En az bir blok seçin");
  let yeni = 0, bir = 0;
  for (const I of BF.items) {
    const t = String(I.t || "").trim().replace(/\s+/g, " "); if (!t) continue;
    const b = C.secDef(I.d, I.s).b;
    const x = { d: I.d, s: I.s, t, lib: I.lib, u: I.u, by: S.person ? [S.person] : [], q: {}, secOk: I.s !== I.rec };
    if (b === "genel") x.qty = +String(I.qty).replace(",", ".") || 0;
    else if (b === "mahal") { x.dn = {}; x.mahal = I.mahal || BF.mahal || "Genel"; }
    else if (!B.length) x.allB = true;
    else { blk.forEach(z => x.q[z.n] = b === "daire" ? z.daire : 1); x.allB = blk.length === B.length; }
    const dup = C.findDup(k, x);
    if (dup) { C.mergeInto(dup, x); bir++; continue; }
    x.id = uid("i"); x.ts = Date.now(); k.items.push(x); yeni++;
    (S.ui.open = S.ui.open || {})["l|" + x.d + "|" + x.s] = true;
  }
  SEL.clear(); save(); closeSheet(); render();
  toast(yeni + " madde eklendi" + (bir ? ", " + bir + " zaten vardı (birleştirildi)" : ""), und);
}

function defaultQ(sec) {
  const k = K(), B = C.blocksOf(k), b = C.secDef(sec.d, sec.s).b, q = {};
  if (b === "daire") B.forEach(x => q[x.n] = x.daire); else if (b === "blok") B.forEach(x => q[x.n] = 1);
  return q;
}
function openForm(o, I) {
  const k = K();
  F = I ? Object.assign(clone(I), { mode: "edit" }) : Object.assign({ mode: "add", q: null, dn: {}, qty: 1, u: o.u || "Genel", mahal: "", custom: !o.lib, keep: true, rec: o.rec || o.s }, o);
  if (F.mode === "add" && !F.q) F.q = defaultQ(F);
  F.expand = false;
  openSheet(F.mode === "add" ? "Madde ekle" : "Maddeyi düzenle");
  drawForm();
}
function drawForm() {
  const k = K(), B = C.blocksOf(k), sd = C.secDef(F.d, F.s);
  let h = "";
  if (F.mode === "add" && F.custom) h += `<h4>İş kolu</h4><div class="chips">${C.DISCS.map(d => `<button data-act="fd" data-v="${esc(d)}" aria-pressed="${F.d === d}">${esc(d)}</button>`).join("")}</div>`;
  h += `<h4>Madde metni</h4><textarea class="in" id="ft" rows="4" style="width:100%" aria-label="Madde metni">${esc(F.t)}</textarea>`;
  h += `<h4>Nereye eklensin?</h4><div class="chips">${C.secsOf(K(), F.d).map(x => `<button data-act="fs" data-v="${esc(x.k)}" aria-pressed="${F.s === x.k}">${esc(x.k)}${x.k === F.rec ? '<span class="rec">Önerilen</span>' : ""}</button>`).join("")}</div>`;
  if (sd.b === "daire" || sd.b === "blok") {
    h += `<h4>${sd.b === "daire" ? "Hangi bloklar? (miktar = konut sayısı)" : "Hangi bloklar? (blok başına 1)"}</h4>`;
    if (!B.length) h += `<p class="hint">Kabul sekmesinde blok tanımlanmamış. Madde tüm bloklara eklenir; bloklar tanımlanınca dağıtılır.</p>`;
    else {
      const tips = [...new Set(B.map(b => b.tip))], on = b => +(F.q || {})[b.n] > 0;
      h += `<div class="chips"><button data-act="ball" aria-pressed="${B.every(on)}">Tümü (${B.length})</button>${tips.map(t => { const tb = B.filter(b => b.tip === t); return `<button data-act="btip" data-v="${esc(t)}" aria-pressed="${tb.every(on)}">${esc(t)} tipi (${tb.filter(on).length}/${tb.length})</button>`; }).join("")}<button data-act="bexp" aria-pressed="${F.expand}">Tek tek</button></div>`;
      if (F.expand) h += `<div class="bl">${B.map(b => `<label class="${on(b) ? "on" : ""}">${esc(b.n)}<input type="number" inputmode="numeric" min="0" data-bq="${esc(b.n)}" value="${(F.q || {})[b.n] || ""}" placeholder="0"></label>`).join("")}</div>`;
    }
  } else if (sd.b === "mahal") {
    h += `<h4>Mahal</h4><div class="chips">${C.MAHALLER.map(m => `<button data-act="fm" data-v="${esc(m)}" aria-pressed="${(F.mahal || "Genel") === m}">${esc(m)}</button>`).join("")}</div>`;
    h += `<h4>Daire numaraları (blok başına, örn. 3,8,11 veya 1-4)</h4>`;
    if (!B.length) h += `<p class="warn">Önce Kabul sekmesinde blokları tanımlayın.</p>`;
    else h += `<div class="bl">${B.map(b => `<label class="${(F.dn || {})[b.n] ? "on" : ""}">${esc(b.n)}<input inputmode="text" data-bdn="${esc(b.n)}" value="${esc((F.dn || {})[b.n] || "")}"></label>`).join("")}</div>`;
  } else {
    h += `<div class="grid" style="margin-top:10px"><label class="f">Birim<select id="fu">${UNITS.map(u => `<option ${u === F.u ? "selected" : ""}>${u}</option>`).join("")}</select></label><label class="f">Miktar<input id="fq" type="number" inputmode="decimal" min="0" step="any" value="${esc(F.qty)}"></label></div>`;
  }
  if (F.mode === "edit") {
    h += `<h4>Fiyat</h4><div class="grid"><label class="f">Birim fiyat (TL)<input id="fp" type="number" inputmode="decimal" min="0" value="${esc(F.p || "")}"></label><label class="f" style="flex-direction:row;align-items:center;gap:8px;padding-top:18px"><input id="fl" type="checkbox" ${F.lock ? "checked" : ""} style="width:22px;height:22px"> Fiyatı sabitle (dağıtımda değişmez)</label></div>`;
    h += `<h4>Müteahhit itirazı</h4><label class="f" style="flex-direction:row;align-items:center;gap:8px"><input id="fi" type="checkbox" ${F.itiraz ? "checked" : ""} style="width:22px;height:22px"> İtiraz edildi</label><label class="f" style="margin-top:6px">İtiraz notu<input id="fn" value="${esc(F.note || "")}"></label>`;
    if (F.by && F.by.length) h += `<p class="hint" style="margin-top:10px">Yazan: ${esc(F.by.join(", "))}</p>`;
  } else if (F.custom) h += `<label class="f" style="flex-direction:row;align-items:center;gap:8px;margin-top:12px"><input id="fk" type="checkbox" ${F.keep ? "checked" : ""} style="width:22px;height:22px"> Bu maddeyi önerilerime kaydet</label>`;
  $("shB").innerHTML = h;
  $("shF").innerHTML = F.mode === "add" ? `<button class="btn" data-act="fx">Vazgeç</button><button class="btn pri" data-act="fok">Ekle</button>` : `<button class="btn" data-act="fdel" style="color:var(--warn)">Sil</button><button class="btn pri" data-act="fok">Kaydet</button>`;
  $("shB").onclick = formClick; $("shF").onclick = formClick;
  $("shB").oninput = e => {
    const t = e.target;
    if (t.id === "ft") F.t = t.value;
    if (t.dataset.bq) { F.q[t.dataset.bq] = +t.value || 0; t.parentElement.className = +t.value ? "on" : ""; }
    if (t.dataset.bdn !== undefined) { F.dn[t.dataset.bdn] = t.value; t.parentElement.className = t.value ? "on" : ""; }
    if (t.id === "fq") F.qty = t.value; if (t.id === "fu") F.u = t.value;
    if (t.id === "fp") F.p = +t.value || 0; if (t.id === "fl") F.lock = t.checked;
    if (t.id === "fi") F.itiraz = t.checked; if (t.id === "fn") F.note = t.value; if (t.id === "fk") F.keep = t.checked;
  };
  $("shB").onchange = $("shB").oninput;
}
function formClick(e) {
  const b = e.target.closest("[data-act]"); if (!b || !F) return;
  const a = b.dataset.act, B = C.blocksOf(K()), sd = C.secDef(F.d, F.s);
  const unit = x => sd.b === "daire" ? x.daire : 1;
  if (a === "fd") { F.d = b.dataset.v; F.s = C.secsOf(K(), F.d)[0].k; F.rec = F.s; F.q = defaultQ(F); }
  else if (a === "fs") { const was = sd.b; F.s = b.dataset.v; const nb = C.secDef(F.d, F.s).b; if (nb !== was) F.q = defaultQ(F); }
  else if (a === "ball") { const all = B.every(x => +F.q[x.n] > 0); B.forEach(x => F.q[x.n] = all ? 0 : unit(x)); }
  else if (a === "btip") { const tb = B.filter(x => x.tip === b.dataset.v), all = tb.every(x => +F.q[x.n] > 0); tb.forEach(x => F.q[x.n] = all ? 0 : unit(x)); }
  else if (a === "bexp") F.expand = !F.expand;
  else if (a === "fm") F.mahal = b.dataset.v;
  else if (a === "fx") return closeSheet();
  else if (a === "fdel") { const und = snapItems(); K().items = K().items.filter(I => I.id !== F.id); save(); closeSheet(); render(); return toast("Madde çıkarıldı", und); }
  else if (a === "fok") return submitForm();
  else return;
  drawForm();
}
function submitForm() {
  const k = K(); F.t = ($("ft").value || "").trim().replace(/\s+/g, " ");
  if (!F.t) { $("ft").focus(); return toast("Madde metni boş olamaz"); }
  const sd = C.secDef(F.d, F.s), B = C.blocksOf(k);
  const x = { d: F.d, s: F.s, t: F.t, lib: F.lib || null, u: F.u, by: F.by || (S.person ? [S.person] : []) };
  if (sd.b === "genel") { x.qty = +String(F.qty).replace(",", ".") || 0; x.q = {}; }
  else if (sd.b === "mahal") { x.dn = Object.fromEntries(Object.entries(F.dn || {}).filter(([, v]) => String(v).trim())); x.mahal = F.mahal || "Genel"; x.q = {}; if (!Object.keys(x.dn).length) return toast("En az bir bloğa daire numarası yazın"); }
  else { x.q = Object.fromEntries(Object.entries(F.q || {}).filter(([, v]) => +v > 0)); x.allB = !B.length || B.every(z => +x.q[z.n] === (sd.b === "daire" ? z.daire : 1)); if (B.length && !Object.keys(x.q).length) return toast("En az bir blok seçin"); }
  const und = snapItems();
  if (F.mode === "edit") {
    const I = k.items.find(i => i.id === F.id); if (!I) return closeSheet();
    Object.assign(I, x, { p: F.p || I.p || 0, lock: !!F.lock, itiraz: !!F.itiraz, note: F.note || "", secOk: true });
    if (sd.b !== "mahal") delete I.dn; if (sd.b === "genel") delete I.allB;
    save(); closeSheet(); render(); return toast("Kaydedildi", und);
  }
  const dup = C.findDup(k, x);
  if (dup) { C.mergeInto(dup, x); save(); closeSheet(); render(); return toast("Bu madde zaten vardı; bloklar birleştirildi", und); }
  x.id = uid("i"); x.ts = Date.now(); k.items.push(x);
  (S.ui.open = S.ui.open || {})["l|" + x.d + "|" + x.s] = true;
  if (F.custom && F.keep && !(S.my || []).some(m => m.d === x.d && C.norm(m.t) === C.norm(x.t))) { S.my = S.my || []; S.my.push({ id: uid("u"), d: x.d, s: x.s, t: x.t, u: x.u, p: 0 }); }
  save(); closeSheet(); render();
  toast(x.s + " bölümüne eklendi", und);
}

/* ---------- kabul bilgileri ---------- */
const FLD = (k, lab, type, opt) => ({ k, lab, type: type || "text", opt });
const INFO = [
  ["İş ve kabul", [FLD("tur", "Kabul tipi", "sel", ["GEÇİCİ", "KESİN", "KISMİ GEÇİCİ", "KISMİ KESİN"]), FLD("kapsam", "Kısmi kabulün kapsamı"), FLD("is", "İşin adı", "area"), FLD("firma", "Yüklenici firma"), FLD("mus", "Müşavir firma"), FLD("daire", "Uygulama Dairesi no", "num"), FLD("sube", "Uygulama Şube Müdürlüğü no", "num")]],
  ["Olur ve kabul gezisi", [FLD("otar", "Kabul heyeti olur tarihi", "date"), FLD("osay", "Olur sayısı"), FLD("gez1", "Gezi başlangıç", "date"), FLD("gez2", "Gezi bitiş", "date")]],
  ["Bedel", [FLD("bedel", "Sözleşme bedeli (KDV hariç)", "num"), FLD("mod", "Keşif artırımı rakamı", "sel", ["Artış dahil toplam bedel", "Yalnızca artış tutarı"]), FLD("k1", "1. keşif artırımı", "num"), FLD("k2", "2. keşif artırımı", "num"), FLD("k3", "3. keşif artırımı", "num")]],
  ["Tarihler", [FLD("ihale", "İhale tarihi", "date"), FLD("soz", "Sözleşme tarihi", "date"), FLD("yer", "Yer teslim tarihi", "date"), FLD("sure", "İşin süresi (gün)", "num"), FLD("bitti", "İşin bitirildiği tarih", "date"), FLD("itibar", "Geçici kabul itibar tarihi", "date"), FLD("tem", "Teminat süresi (ay)", "num")]],
  ["Eksik giderme süresi", [FLD("gbas", "Eksik giderme başlangıcı", "date"), FLD("gun", "Verilen gün (çalışılmayan dönem hariç)", "num"), FLD("kis", "Çalışılmayan dönem", "sel", ["YOK", "VAR"]), FLD("k_b", "Dönem başlangıcı", "date"), FLD("k_s", "Dönem bitişi", "date"), FLD("nef", "Nefaset farkı sayfa sayısı", "num"), FLD("fark", "Farklı/noksan işler sayfa sayısı", "num"), FLD("icm", "Kabul tutanağı ve icmal sayfa sayısı", "num")]],
  ["Kabul raporu", [FLD("ruh", "Yapı ruhsatı / iskân"), FLD("alt", "Altyapı bağlantıları"), FLD("ona", "Onaysız projeler"), FLD("p1", "İmalat kalitesi puanı", "sel", ["", "50", "45", "40", "35", "30"]), FLD("p2", "Evrak hazırlığı puanı", "sel", ["", "10", "9", "6", "4", "2"]), FLD("p3", "Eksik oranı puanı", "sel", ["", "40", "35", "30", "25", "20"])]]
];
function fieldHTML(f, v) {
  const id = `data-k="${f.k}"`;
  if (f.type === "sel") return `<label class="f">${esc(f.lab)}<select ${id}>${f.opt.map(o => `<option ${String(v ?? "") === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
  if (f.type === "area") return `<label class="f w2">${esc(f.lab)}<textarea ${id} rows="3">${esc(v)}</textarea></label>`;
  const t = f.type === "num" ? `type="number" inputmode="decimal" step="any"` : f.type === "date" ? `type="date"` : `type="text"`;
  return `<label class="f">${esc(f.lab)}<input ${t} ${id} value="${esc(v)}"></label>`;
}
function renderKabul() {
  const k = K(), i = k.info, B = C.blocksOf(k);
  const konut = B.reduce((a, b) => a + b.daire, 0), kd = B.reduce((a, b) => a + b.kd, 0);
  if (!k.sahip) return renderKatilan(k, B, konut, kd);
  let h = excelCard(k) + jobsCard(k);
  h += `<div class="card"><h2>${esc(k.name)}</h2><p>${k.acik ? '<b class="ok">Veri girişi açık.</b> Ekibe gönderilecek kod en altta.' : '<b class="warn">Taslak.</b> Bilgileri girip en alttaki “Veri girişine aç”a basın; eksik girişi o zaman açılır.'}</p>
  <div class="grid"><label class="f">İşin kısa adı (listede görünür)<input id="kn" value="${esc(k.name)}"></label></div>
  <div class="bar" style="margin-top:10px"><button class="btn" data-act="delk" style="color:var(--warn)">${S.ui.delAsk ? "Silmek için tekrar basın" : "Bu işi sil"}</button></div></div>`;
  const O = S.ui.olur;
  h += `<div class="card"><h2>Olur PDF'inden doldur</h2><p>Kabul heyeti olurunu (PDF) seçin. İşin adı, yüklenici, müşavir, kabul tipi, olur tarihi ve sayısı ile heyet yazılır; kalanını iş listesinden elle doldurun.</p>
  <div class="bar" style="margin:0"><label class="btn sea" style="display:inline-flex;align-items:center">Olur PDF'i seç<input id="olurIn" type="file" accept="application/pdf,.pdf" style="display:none"></label>${O ? `<button class="btn sm" data-act="olurx">Listeyi kapat</button>` : ""}</div>
  ${O && O.err ? `<p class="warn" style="margin-top:8px">${esc(O.err)}</p>` : ""}
  ${O && O.works ? `<p class="hint" style="margin:10px 0 6px">${esc(O.file || "")} · olur ${O.tarih ? O.tarih.split("-").reverse().join(".") : "tarihi bulunamadı"} · ${O.works.length} iş · heyet ${O.heyet.length} kişi</p>` + O.works.map((w, j) => `<div style="border-top:1px solid var(--line);padding:10px 0"><p style="margin:0 0 2px"><b>${esc(C.kisaAd(w.is))}</b> · ${esc(w.tur)}${(k.info.is || "") === w.is ? ' <span class="ok">✓ bu kabulde</span>' : ""}</p><p class="hint" style="margin:0 0 8px">${esc(w.firma)}</p><div class="bar" style="margin:0"><button class="btn sm sea" data-act="olurfill" data-i="${j}">Bu kabule yaz</button><button class="btn sm" data-act="olurnew" data-i="${j}">Yeni kabul olarak aç</button></div></div>`).join("") : ""}</div>`;
  h += islCard(k);
  h += `<div class="card"><h2>Bloklar</h2><p>Blok adlarını aralıkla yazabilirsiniz: <b>E-01..E-24</b> ya da sadece <b>1-24</b> (E tipi için E-01, E-02… olarak yazılır). Konut sayısı farklı olan bloğu yanına yazın: <b>E-01..E-10, E-09:18</b> → hepsi 20, yalnızca E-09 18 konut. Konut sayısı farklı olanları “E-05:19+1” gibi yazın (19 konut + 1 kapıcı dairesi).</p>`;
  (k.tipler || []).forEach((t, ix) => {
    h += `<div class="grid" style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px"><label class="f">Blok tipi (boşsa adından alınır)<input data-tip="${ix}" data-f="tip" value="${esc(t.tip)}" placeholder="E"></label><label class="f">Blok adları<input data-tip="${ix}" data-f="adlar" value="${esc(t.adlar)}" placeholder="E-01..E-24"></label><label class="f">Blok başına konut<input type="number" inputmode="numeric" data-tip="${ix}" data-f="daire" value="${esc(t.daire)}"></label><label class="f">Daire sayısı farklı olanlar<input data-tip="${ix}" data-f="istisna" value="${esc(t.istisna || "")}" placeholder="E-09:18, E-05:19+1"></label></div><div class="bar" style="margin:6px 0 0"><span class="hint" style="margin:0;flex:1">${C.expandNames(t.adlar).length} blok</span><button class="btn sm" data-act="deltip" data-i="${ix}">Tipi kaldır</button></div>`;
  });
  h += `<div class="bar" style="margin-top:12px"><button class="btn sea" data-act="addtip">Blok tipi ekle</button><span class="hint" style="margin:0" id="bsum">${B.length} blok · ${konut} konut${kd ? " + " + kd + " KD" : ""}</span></div></div>`;
  h += yapiCard(k);
  const kismi = /KISMİ/.test(i.tur || "");
  for (const [title, fl] of INFO) h += `<div class="card"><h2>${esc(title)}</h2><div class="grid">${fl.filter(f => f.k !== "kapsam" || kismi).map(f => fieldHTML(f, i[f.k])).join("")}</div></div>`;
  const r3 = (key, lab, cols, types) => { const v = i[key] || []; return `<div class="row3"><span class="lab">${esc(lab)}</span>${cols.map((c, j) => `<input class="in" ${types[j] === "date" ? 'type="date"' : ""} data-r="${key}" data-j="${j}" value="${esc(v[j] || "")}" placeholder="${esc(c)}" aria-label="${esc(lab + " " + c)}">`).join("")}</div>`; };
  h += `<div class="card"><h2>Süre uzatımları</h2><p>Yeni bitiş tarihi · olur tarihi · olur sayısı. Olmayanları boş bırakın.</p>${["u1", "u2", "u3", "u4"].map((u, j) => r3(u, (j + 1) + ". süre uzatımı", ["Yeni bitiş", "Olur tarihi", "Olur sayısı"], ["date", "date", "text"])).join("")}${r3("du", "1. süre düşümü", ["Yeni bitiş", "Olur tarihi", "Olur sayısı"], ["date", "date", "text"])}</div>`;
  h += `<div class="card"><h2>Kabul heyeti (TOKİ)</h2><p>Kapağa yazılır.</p>${[1, 2, 3, 4, 5, 6].map(j => r3("h" + j, j + ". kişi", ["Ad Soyad", "Mesleği", "Başkan / Üye / Gözlemci"], [])).join("")}</div>`;
  h += `<div class="card"><h2>Kontrol teşkilatı (müşavir)</h2>${[1, 2, 3, 4, 5].map(j => r3("m" + j, j + ". kişi", ["Ad Soyad", "Mesleği", "Kontrol Şefi / Müh."], [])).join("")}</div>`;
  h += acCard(k, B);
  h += `<div class="card"><h2>Notlar</h2><p>Şablondaki NOT yerine yazılır. Her satır bir not.</p><div class="grid">${C.DISCS.map(d => `<label class="f w2">${esc(d)}<textarea data-note="${esc(d)}" rows="3">${esc(((k.notes || {})[d] || []).join("\n"))}</textarea></label>`).join("")}</div></div>`;
  $("main").innerHTML = h;
  if (k.acik) prepCodes();
}
async function pdfText(file) {
  if (!window.pdfjsLib) {
    await loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }
  const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const out = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent(), rows = [];
    for (const it of tc.items) {
      if (!it.str) continue;
      const y = it.transform[5], x = it.transform[4];
      let r = rows.find(r => Math.abs(r.y - y) < 3); if (!r) { r = { y, it: [] }; rows.push(r); }
      r.it.push({ x, w: it.width || 0, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y);
    for (const r of rows) {
      r.it.sort((a, b) => a.x - b.x); let line = "", end = null;
      for (const i of r.it) { if (end !== null && i.x - end > 1.2 && !/\s$/.test(line) && !/^\s/.test(i.s)) line += " "; line += i.s; end = i.x + i.w; }
      out.push(line);
    }
  }
  return out.join("\n");
}
async function readOlur(file) {
  S.ui.olur = { file: file.name, err: "Okunuyor…" }; renderKabul();
  try {
    const r = C.parseOlur(await pdfText(file));
    if (!r.works.length) S.ui.olur = { file: file.name, err: "Bu PDF'te iş bulunamadı. Taranmış (resim) bir PDF ise metin okunamaz; bilgileri elle girin." };
    else S.ui.olur = Object.assign({ file: file.name }, r);
  } catch (e) { S.ui.olur = { file: file.name, err: "PDF okunamadı: " + e.message }; }
  save(); renderKabul();
}
function olurFill(k, w, O) {
  const i = k.info;
  if (Array.isArray(k.yapilar) && !k.yapilar.length) k.yapilar = C.yapiTahmin(w.is);
  Object.assign(i, { is: w.is, firma: w.firma, mus: w.mus, tur: w.tur });
  if (O.tarih) i.otar = O.tarih; if (O.sayi) i.osay = O.sayi;
  if (O.heyet.length) for (let j = 1; j <= 6; j++) { const p = O.heyet[j - 1]; i["h" + j] = p ? [p.ad, p.meslek, p.gorev] : ["", "", ""]; }
  if (/^(Kabul \d+|İlk kabul|Yeni kabul)$/.test(k.name || "")) k.name = C.kisaAd(w.is) + " – " + w.tur.toLocaleLowerCase("tr").replace(/(^|\s)\S/g, c => c.toLocaleUpperCase("tr"));
}
function yapiCard(k) {
  const Y = Array.isArray(k.yapilar) ? k.yapilar : C.YAPI_STD.slice();
  const custom = Y.filter(n => !C.YAPI_STD.includes(n));
  return `<div class="card"><h2>Diğer yapılar</h2><p>Bu işte bloklar dışında hangi yapılar var? Seçtikleriniz iş kollarında ayrı bölüm, Excel'de ayrı sayfa olur. Olmayanlar için bölüm açılmaz.</p>
  <div class="chips">${C.YAPI_STD.map(n => `<button data-act="yap" data-v="${esc(n)}" aria-pressed="${Y.includes(n)}">${esc(n)}</button>`).join("")}${custom.map(n => `<button data-act="yapdel" data-v="${esc(n)}" aria-pressed="true" aria-label="${esc(n)} yapısını kaldır">${esc(n)} ×</button>`).join("")}</div>
  <div class="bar" style="margin:10px 0 0"><input class="in" id="yapIn" placeholder="Başka yapı: Kreş, Spor salonu, Okul…" style="flex:1;min-width:180px" aria-label="Eklenecek yapının adı"><button class="btn sea" data-act="yapadd">Ekle</button></div></div>`;
}
function jobsCard(k) {
  const L = Object.values(S.kab);
  let h = `<div class="card"><h2>İşlerim</h2><p>Bu telefondaki işler (${L.length}). Birine dokunarak geçin; yeni iş açınca öncekiler burada kalır.</p><div class="jobs">`;
  for (const x of L) {
    const st = !x.sahip ? "Katıldığım iş" : x.acik ? "Veri girişi açık" : "Taslak";
    h += `<button type="button" class="job${x.id === k.id ? " cur" : ""}" data-act="ksw" data-id="${esc(x.id)}" aria-current="${x.id === k.id}"><b>${esc(x.name)}</b><small>${esc(st)} · ${esc((x.info || {}).tur || "")} · ${x.items.length} madde</small></button>`;
  }
  h += `</div><div class="bar" style="margin:10px 0 0"><button class="btn sea" data-act="newk">Yeni iş oluştur</button><button class="btn" data-act="joinopen">Gelen kodla işe katıl</button></div></div>`;
  if (S.ui.joinOpen) h += `<div class="card"><h2>Bir işe katıl` + startCards().split('<div class="card"><h2>Bir işe katıl')[1];
  return h;
}
function islCard(k) {
  const L = S.isl, i = k.info;
  let h = `<div class="card"><h2>İş listesinden doldur</h2><p>Şube iş listesi Excel'inden ihale bedeli, son keşif bedeli, ihale / sözleşme / yer teslim tarihleri, işin süresi, süre uzatımları, geçici kabul itibar tarihi ve ruhsat / iskân bilgisi yazılır.</p>`;
  if (!L) return h + `<label class="btn sea" style="display:inline-flex;align-items:center">İş listesi Excel'ini seç<input id="islIn" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none"></label>${S.ui.islErr ? `<p class="warn" style="margin-top:8px">${esc(S.ui.islErr)}</p>` : ""}</div>`;
  const M = C.isMatches(i.is || k.name || "", L.rows), best = M[0] && M[0].sc >= 0.7 ? M[0].i : -1;
  const sel = S.ui.islSel && S.ui.islSel.kid === k.id ? S.ui.islSel.i : best;
  const top = M.slice(0, 12).map(m => m.i), rest = L.rows.map((r, j) => j).filter(j => !top.includes(j)).sort((a, b) => L.rows[a].ad.localeCompare(L.rows[b].ad, "tr"));
  const opt = j => `<option value="${j}" ${j === sel ? "selected" : ""}>${esc(L.rows[j].ad.replace(/^.*?\sİli,?\s+/, ""))}</option>`;
  h += `<p class="hint" style="margin:0 0 8px">Yüklü liste: <b>${esc(L.file)}</b> · ${L.rows.length} iş · ${esc(L.at)}</p>
  <label class="f">İş<select id="islSel"><option value="-1">— iş seçin —</option><optgroup label="En benzer">${top.map(opt).join("")}</optgroup><optgroup label="Diğerleri">${rest.map(opt).join("")}</optgroup></select></label>`;
  if (sel >= 0) { const r = L.rows[sel]; h += `<p class="hint" style="margin:8px 0">${esc(r.firma)} · ihale bedeli ${tl(r.bedel)}${r.kesif ? " · son keşif " + tl(r.kesif) : ""} · ihale ${esc(r.ihale.split("-").reverse().join("."))}${r.uz.length ? " · " + r.uz.length + " süre uzatımı" : ""}</p>`; }
  h += `<div class="bar" style="margin:8px 0 0"><button class="btn pri" data-act="islfill" ${sel >= 0 ? "" : "disabled"}>Bilgileri yaz</button><label class="btn" style="display:inline-flex;align-items:center">Listeyi güncelle<input id="islIn" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none"></label></div>${S.ui.islErr ? `<p class="warn" style="margin-top:8px">${esc(S.ui.islErr)}</p>` : ""}</div>`;
  return h;
}
async function readIsl(file) {
  S.ui.islErr = "Okunuyor…"; renderKabul();
  try {
    if (/\.xls$/i.test(file.name)) throw new Error("Eski .xls biçimi okunamıyor; Excel'de “Farklı kaydet → .xlsx” yapıp seçin");
    await libs();
    const wb = new window.ExcelJS.Workbook(); await wb.xlsx.load(await file.arrayBuffer());
    let rows = null, err = null;
    for (const ws of wb.worksheets) {
      const M = [];
      ws.eachRow({ includeEmpty: true }, (row, n) => { M[n - 1] = row.values.slice(1).map(v => v && typeof v === "object" && !(v instanceof Date) ? (v.result ?? (v.richText ? v.richText.map(t => t.text).join("") : v.text ?? null)) : v); });
      try { rows = C.parseIsListesi(M); if (rows.length) break; } catch (e) { err = e; }
    }
    if (!rows || !rows.length) throw err || new Error("Listede iş bulunamadı");
    S.isl = { file: file.name, at: new Date().toLocaleDateString("tr-TR"), rows }; S.ui.islErr = ""; S.ui.islSel = null;
    toast(rows.length + " iş okundu");
  } catch (e) { S.ui.islErr = "İş listesi okunamadı: " + e.message; }
  save(); renderKabul();
}
function islFill(k, r) {
  const i = k.info;
  if (Array.isArray(k.yapilar) && !k.yapilar.length) k.yapilar = C.yapiTahmin(i.is || r.ad);
  if (!i.is) i.is = r.ad; if (!i.firma) i.firma = r.firma; if (!i.mus) i.mus = r.mus;
  if (r.bedel) i.bedel = r.bedel;
  if (r.kesif && r.kesif !== r.bedel) { i.mod = "Artış dahil toplam bedel"; i.k1 = r.kesif; }
  for (const f of ["ihale", "soz", "yer", "itibar"]) if (r[f]) i[f] = r[f];
  if (r.itibar) i.bitti = r.itibar;
  if (r.yer && r.bit) i.sure = Math.round((Date.parse(r.bit) - Date.parse(r.yer)) / 86400000) + 1;
  r.uz.slice(0, 4).forEach((d, j) => { const a = i["u" + (j + 1)] = (i["u" + (j + 1)] || ["", "", ""]).slice(); a[0] = d; });
  if (r.ruh || r.isk) i.ruh = `Ruhsat ${r.ruh || "?"} / İskan ${r.isk || "?"}`;
}
function acCard(k, B) {
  const i = k.info, ok1 = !!String(i.is || "").trim(), ok2 = B.length > 0;
  if (!k.acik) return `<div class="card" style="border-color:var(--pink)"><h2>Veri girişine aç</h2><p>İş oluşturulunca eksik girişi açılır ve ekibe gönderilecek kod hazırlanır.</p>
    <p class="${ok1 ? "ok" : "warn"}" style="margin:2px 0">${ok1 ? "✓" : "✗"} İşin adı</p><p class="${ok2 ? "ok" : "warn"}" style="margin:2px 0 10px">${ok2 ? "✓ " + B.length + " blok" : "✗ En az bir blok tipi ve blok adları"}</p>
    <button class="btn pri" data-act="acik" ${ok1 && ok2 ? "" : "disabled"}>İşi oluştur ve veri girişine aç</button></div>`;
  return `<div class="card" style="border-color:var(--ok)"><h2>Veri girişi açık</h2><p>Bu kodu WhatsApp ile ekibe gönderin. Telefonda bu sayfayı açıp “Gelen kodla işe katıl”a yapıştıran herkes bu işin bloklarına göre eksik yazar. Bilgileri sonradan değiştirirseniz kodu yeniden gönderin.</p>
  <textarea class="in" id="code_kabul" readonly rows="3" style="width:100%;font-size:12px" aria-label="İş kodu">${esc(CODES.kabul || "Hazırlanıyor…")}</textarea>
  <div class="bar" style="margin-top:8px"><button class="btn pri" data-act="share" data-v="kabul">WhatsApp ile gönder</button><button class="btn sea" data-act="copy" data-v="kabul">Kodu kopyala</button>${DL ? `<button class="btn" data-act="dlj" data-v="kabul">Dosya olarak gönder</button>` : ""}<button class="btn" data-act="tab" data-v="İnşaat">Eksik girmeye başla</button></div></div>`;
}
function renderKatilan(k, B, konut, kd) {
  const i = k.info, row = (a, b) => b ? `<div class="kv"><span>${esc(a)}</span><b style="text-align:right">${esc(b)}</b></div>` : "";
  const tips = [...new Set(B.map(b => b.tip))];
  let h = jobsCard(k);
  h += `<div class="card"><h2>${esc(k.name)}</h2><p>Bu iş ofiste oluşturuldu; bilgiler buradan değiştirilemez. Değişiklik olursa ofisten gelen yeni kodu yapıştırın.</p>
  ${row("İşin adı", i.is)}${row("Kabul tipi", i.tur)}${row("Yüklenici", i.firma)}${row("Müşavir", i.mus)}${row("Bloklar", B.length + " blok · " + konut + " konut" + (kd ? " + " + kd + " KD" : ""))}
  ${tips.map(t => row(t + " tipi", B.filter(b => b.tip === t).map(b => b.n).join(", "))).join("")}${row("Diğer yapılar", (k.yapilar || []).join(", "))}
  <div class="bar" style="margin-top:12px"><button class="btn pri" data-act="tab" data-v="İnşaat">Eksik girmeye başla</button><button class="btn" data-act="tab" data-v="Paylaş & Excel">Girdiklerimi gönder</button><button class="btn" data-act="delk" style="color:var(--warn)">${S.ui.delAsk ? "Silmek için tekrar basın" : "Bu işi telefondan sil"}</button></div></div>`;
  $("main").innerHTML = h;
}
function parafList(k) {
  const i = k.info || {}, out = [];
  for (let j = 1; j <= 6; j++) { const r = i["h" + j] || []; if (r[0]) out.push({ ad: r[0], gorev: [r[2] || "Heyet", r[1]].filter(Boolean).join(" – ") }); }
  for (let j = 1; j <= 5; j++) { const r = i["m" + j] || []; if (r[0]) out.push({ ad: r[0], gorev: r[2] || r[1] || "Kontrol" }); }
  (k.yuk || []).filter(Boolean).forEach(n => out.push({ ad: n, gorev: "Yüklenici" }));
  return out;
}
$("main").addEventListener("input", e => {
  const t = e.target, k = K(); if (!k) return;
  if (t.dataset.k) { k.info[t.dataset.k] = t.type === "number" ? (t.value === "" ? "" : +t.value) : t.value; save(); if (t.dataset.k === "tur") { renderTabs(); renderKabul(); } }
  else if (t.dataset.r) { const a = k.info[t.dataset.r] = k.info[t.dataset.r] || ["", "", ""]; a[+t.dataset.j] = t.value; save(); }
  else if (t.dataset.tip) { const tp = k.tipler[+t.dataset.tip]; tp[t.dataset.f] = t.dataset.f === "daire" ? +t.value || 0 : t.value; save(); const B = C.blocksOf(k); const bs = $("bsum"); if (bs) bs.textContent = `${B.length} blok · ${B.reduce((a, b) => a + b.daire, 0)} konut`; }
  else if (t.dataset.yuk) { k.yuk = t.value.split("\n").map(s => s.trim()); save(); }
  else if (t.dataset.note) { k.notes = k.notes || {}; k.notes[t.dataset.note] = t.value.split("\n").map(s => s.trim()).filter(Boolean); save(); }
  else if (t.id === "kn") { k.name = t.value; save(); renderTabs(); }
  else if (t.dataset.pd !== undefined || t.dataset.pg !== undefined || t.id === "pgen") pctInput(t);
});
$("main").addEventListener("change", e => {
  const t = e.target;
  if (t.id === "ksel") { S.cur = t.value; S.ui.delAsk = false; save(); render(); }
  if (t.dataset.tip) applyAll(K());
  if (t.id === "fileIn") importFiles(t.files);
  if (t.id === "olurIn" && t.files[0]) readOlur(t.files[0]);
  if (t.id === "islIn" && t.files[0]) readIsl(t.files[0]);
  if (t.id === "islSel") { S.ui.islSel = { kid: K().id, i: +t.value }; renderKabul(); }
  if (t.id === "x3") { S.ui.x3 = t.checked; save(); }
});

/* ---------- fiyat ---------- */
function renderFiyat() {
  const k = K(), P = k.pct = k.pct || clone(C.DEF_PCT), base = C.kesif(k), T = base * (+P.genel || 0) / 100;
  const cur = d => k.items.filter(I => I.d === d).reduce((a, I) => a + C.itemSum(I), 0);
  const sumD = C.DISCS.reduce((a, d) => a + (+P.disc[d] || 0), 0);
  let h = `<div class="card"><h2>Eksik yüzdesi</h2><p>Hedef tutar toplam keşif bedelinin yüzdesidir (keşif artışı yoksa ihale bedeli). Sonra iş kollarına ve kalemlere paylaştırılır; birim fiyatlar yuvarlak tutarlarla (750, 1.000 gibi) dağıtılır.</p>
  <div class="grid"><div><div class="hint" style="margin:0">Toplam keşif bedeli</div><div class="big">${base ? tl(base) : "—"}</div>${base ? "" : `<p class="warn">Kabul sekmesinde sözleşme bedelini girin.</p>`}</div>
  <label class="f">Genel eksik yüzdesi (%)<input id="pgen" type="number" inputmode="decimal" step="0.01" min="0" value="${esc(P.genel || "")}"></label>
  <div><div class="hint" style="margin:0">Hedef eksik tutarı</div><div class="big" id="ptot">${tl(T)}</div></div></div></div>`;
  if (Math.abs(sumD - 100) > 0.01) h += `<p class="warn">İş kolu paylarının toplamı %${sumD}; 100 olmalı.</p>`;
  for (const d of C.DISCS) {
    const Td = T * (+P.disc[d] || 0) / 100, G = (P.grp[d] = P.grp[d] || {}), sumG = C.GROUPS[d].reduce((a, g) => a + (+G[g] || 0), 0);
    h += `<div class="card"><div class="bar" style="margin:0 0 8px"><h2 style="flex:1;margin:0">${esc(d)}</h2><label class="f" style="width:120px">Pay (%)<input type="number" inputmode="decimal" step="0.1" data-pd="${esc(d)}" value="${esc(P.disc[d] ?? "")}"></label></div>
    <div class="scroll"><table class="t"><thead><tr><th>Kalem</th><th class="n">Pay %</th><th class="n">Hedef</th><th class="n">Şu an</th><th class="n">Madde</th></tr></thead><tbody>`;
    for (const g of C.GROUPS[d]) {
      const its = k.items.filter(I => I.d === d && C.secDef(d, I.s).g === g);
      h += `<tr><td>${esc(g)}</td><td class="n"><input type="number" inputmode="decimal" step="1" data-pg="${esc(d)}|${esc(g)}" value="${esc(G[g] ?? "")}" aria-label="${esc(d + " " + g)} payı"></td><td class="n">${tl(Td * (+G[g] || 0) / 100)}</td><td class="n">${tl(its.reduce((a, I) => a + C.itemSum(I), 0))}</td><td class="n">${its.length}</td></tr>`;
    }
    h += `</tbody></table></div><p class="hint" style="margin:8px 0 0">Hedef ${tl(Td)} · şu an ${tl(cur(d))}${Math.abs(sumG - 100) > 0.01 ? ` · <span class="warn">kalem payları toplamı %${sumG}</span>` : ""}</p></div>`;
  }
  const locked = k.items.filter(I => I.lock).length;
  h += `<div class="bar"><button class="btn pri" data-act="dist">Birim fiyatları dağıt</button><span class="hint" style="margin:0">${locked ? locked + " maddenin fiyatı sabit, korunur. " : ""}Tek tek fiyatı maddeye dokunarak değiştirebilirsiniz.</span></div>`;
  const tot = k.items.reduce((a, I) => a + C.itemSum(I), 0);
  if (tot) h += `<div class="card"><h2>Şu anki toplam</h2><div class="big">${tl(tot)}</div>${base ? `<p class="hint">Bedele oranı %${(tot / base * 100).toFixed(2).replace(".", ",")}</p>` : ""}</div>`;
  $("main").innerHTML = h;
}
function pctInput(t) {
  const P = K().pct;
  if (t.id === "pgen") { P.genel = +t.value || 0; const p = $("ptot"); if (p) p.textContent = tl(C.kesif(K()) * P.genel / 100); }
  else if (t.dataset.pd !== undefined) P.disc[t.dataset.pd] = +t.value || 0;
  else { const [d, g] = t.dataset.pg.split("|"); P.grp[d][g] = +t.value || 0; }
  save();
}
$("main").addEventListener("focusout", e => { if (e.target.dataset && (e.target.dataset.pd !== undefined || e.target.dataset.pg !== undefined) && S.ui.tab === "Fiyat") setTimeout(() => { if (!document.activeElement || !document.activeElement.dataset || (document.activeElement.dataset.pg === undefined && document.activeElement.dataset.pd === undefined)) renderFiyat(); }, 0); });

/* ---------- paylaşım / birleştirme / Excel ---------- */
const b64e = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function pack(obj) {
  const s = JSON.stringify(obj);
  try { if (window.CompressionStream) { const buf = await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer(); return "EKSIKZ:" + b64e(new Uint8Array(buf)); } } catch (e) { }
  return "EKSIK1:" + b64e(new TextEncoder().encode(s));
}
/* yapıştırılan metinden kodları ayıkla: büyük/küçük harf, boşluk, satır sonu ve görünmez karakterlere dayanıklı */
function findCodes(txt) {
  txt = String(txt || "").replace(/[\u200B-\u200F\u2060\uFEFF\u00AD]/g, "");
  return txt.split(/(?=EKSIK[Z1]\s*:)/i).map(p => p.match(/^EKSIK([Z1])\s*:\s*([A-Za-z0-9+/=]+)/i)).filter(Boolean).map(m => ({ z: m[1].toUpperCase() === "Z", b: m[2] }));
}
async function unpack(txt) {
  const c = typeof txt === "object" ? txt : findCodes(txt)[0];
  if (!c) { try { return JSON.parse(String(txt || "").trim()); } catch (e) { throw new Error("Kod bulunamadı (EKSIKZ: ile başlamalı)"); } }
  if (c.b.length > 8 && !/[A-Z]/.test(c.b)) throw new Error("Kodun harfleri küçük harfe çevrilmiş, bu yüzden bozulmuş. Gönderen “Kodu kopyala” ile yeniden kopyalayıp mesaja hiç dokunmadan göndersin ya da “Dosya olarak gönder”i kullansın");
  try {
    const bin = b64d(c.b.replace(/=+$/, "") + "===".slice((c.b.replace(/=+$/, "").length + 3) % 4));
    if (c.z) { const buf = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(); return JSON.parse(new TextDecoder().decode(buf)); }
    return JSON.parse(new TextDecoder().decode(bin));
  } catch (e) { throw new Error("Kod eksik ya da bozuk kopyalanmış. Gönderen “Kodu kopyala” ile yeniden göndersin; kodun tamamı tek mesajda olmalı"); }
}
const kabulPayload = k => ({ t: "kabul", v: 1, k: clone(k), my: S.my || [] });
const sendPayload = k => ({ t: "gonder", v: 1, kid: k.id, kname: k.name, person: S.person, items: clone(k.items), my: S.my || [] });
async function prepCodes() {
  const k = K(); CODES = { kabul: await pack(kabulPayload(k)), gonder: await pack(sendPayload(k)) };
  for (const [n, v] of Object.entries(CODES)) { const ta = $("code_" + n); if (ta) ta.value = v; }
}
function importPayload(p) {
  if (!p || !p.t) throw new Error("Tanınmayan içerik");
  const myAdd = (p.my || []).filter(m => !(S.my || []).some(x => x.d === m.d && C.norm(x.t) === C.norm(m.t))); S.my = [...(S.my || []), ...myAdd];
  if (p.t === "yedek") { const cur = S.cur; Object.assign(S.kab, p.S.kab); S.my = p.S.my || S.my; S.cur = cur || p.S.cur; return "Yedek geri yüklendi (" + Object.keys(p.S.kab).length + " kabul)"; }
  if (p.t === "kabul") {
    const inc = p.k, ex = S.kab[inc.id];
    if (!ex) { inc.sahip = false; inc.acik = true; S.kab[inc.id] = inc; S.cur = inc.id; return `“${inc.name}” işi alındı (${inc.items.length} madde)`; }
    Object.assign(ex, { name: inc.name, info: inc.info, tipler: inc.tipler, pct: inc.pct, notes: inc.notes, yuk: inc.yuk, acik: true });
    applyAll(ex); const r = C.mergeItems(ex, inc.items); S.cur = ex.id;
    return `Kabul güncellendi: ${r.yeni} yeni madde, ${r.birlesen} mükerrer birleştirildi`;
  }
  if (p.t === "gonder") {
    let k = S.kab[p.kid]; let note = "";
    if (!k) { k = K(); note = ` (“${p.kname}” bu cihazda yoktu, açık kabule eklendi)`; }
    applyAll(k); p.items.forEach(I => { if (!I.by || !I.by.length) I.by = p.person ? [p.person] : []; });
    const r = C.mergeItems(k, p.items); applyAll(k);
    return `${p.person || "Gelen liste"}: ${r.yeni} yeni madde, ${r.birlesen} mükerrer birleştirildi${note}`;
  }
  throw new Error("Tanınmayan içerik");
}
async function importFiles(files) {
  const out = [];
  for (const f of files) { try { out.push(importPayload(await unpack(await f.text()))); } catch (e) { out.push(f.name + ": okunamadı"); } }
  save(); S.ui.imp = out; render();
}
async function save2(filename, data) {
  if (!DL) { toast("Bu görünümde dosya indirilemiyor; kodu kopyalayın"); return false; }
  try { await DL.save({ filename, data }); return true; }
  catch (e) { const c = e && e.code; toast(c === "declined" ? "İndirme iptal edildi" : c === "host_unavailable" ? "Bu uygulama dosya kaydedemiyor; tarayıcıdan açın" : "Dosya kaydedilemedi (" + (c || "hata") + ")"); return false; }
}
const fname = s => String(s || "kabul").replace(/[^\p{L}\p{N} ._-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 80);
function excelCard(k) {
  const st = S.ui.stats && S.ui.stats.kid === k.id ? S.ui.stats : null;
  let h = "";
  h += `<div class="card" id="cikti"><h2>Çıktı al</h2><p>İnşaat, mekanik, elektrik ve peyzaj ayrı dosya olarak, gönderdiğiniz şablonların biçimiyle iner. Genel icmal inşaat dosyasındadır. Sayfa sonları, her sayfanın altında paraf için boş yer kalacak şekilde konur. Çok bloklu tablolar okunmayacak kadar küçülürse “Otomatik” A3 seçer.</p>
  <div class="chips" style="margin-bottom:10px">${["Otomatik", "A4", "A3"].map(p => `<button data-act="paper" data-v="${p}" aria-pressed="${S.ui.paper === p}">${p}</button>`).join("")}</div>
  <label class="f" style="flex-direction:row;align-items:center;gap:8px;margin-bottom:10px"><input id="x3" type="checkbox" ${S.ui.x3 ? "checked" : ""} style="width:22px;height:22px"> “3 katlı tutar” sütunu olsun</label>
  <div class="bar"><button class="btn pri" data-act="xls">Eksik listelerini hazırla</button><button class="btn sea" data-act="kapak">Kapağı indir (.xlsx)</button></div>
  ${XF && XF.sig === sig(k) ? XF.files.map((f, i) => `<div style="border-top:1px solid var(--line);padding:10px 0;display:flex;gap:10px;align-items:center"><div style="flex:1"><b>${esc(f.title)}</b><p class="hint" style="margin:2px 0 0">${f.sheets.length} sekme: ${esc(f.sheets.join(", "))}</p></div><button class="btn ${XF.done[i] ? "" : "pri"} sm" data-act="xdl" data-i="${i}">${XF.done[i] ? "✓ Tekrar indir" : "İndir"}</button></div>`).join("") : XF && XF.files && XF.files.length ? `<p class="hint">Listede değişiklik oldu; dosyaları yeniden hazırlayın.</p>` : ""}
  ${DL ? "" : `<p class="warn">Bu görünümde dosya indirilemiyor. Sayfayı kendi hesabınızdan açın.</p>`}
  ${st ? `<div class="kv"><span>Toplam eksik tutarı</span><b>${tl(st.total)}</b></div>${C.DISCS.map(d => `<div class="kv"><span>${d}</span><b>${st.pages[d]} sayfa · ${tl(st.disc[d])}</b></div>`).join("")}<div class="kv"><span>Genel icmal (inşaat dosyasında)</span><b>${st.pages.icmal} sayfa</b></div><p class="hint" style="margin-top:8px">${st.sheets.map(s => `${esc(s.name)}: ${s.pages} sf, ${s.paper} %${s.scale}`).join(" · ")}</p>` : ""}</div>`;
  return h;
}
function renderPaylas() {
  const k = K(), pairs = C.DISCS.flatMap(d => C.similarPairs(k, d)).filter(([a, b]) => !(k.ign || []).includes(a.id + "|" + b.id));
  let h = !k.sahip ? "" : `<div class="card"><h2>1 · Kabulü ekibe dağıt</h2><p>Ofisteki kişi blokları ve kabul bilgilerini girdikten sonra bu kodu WhatsApp ile ekibe gönderir. Telefonda kodu yapıştırıp “İçe aktar”a basan herkes aynı bloklarla çalışır.</p>
  <textarea class="in" id="code_kabul" readonly rows="3" style="width:100%;font-size:12px" aria-label="Kabul kodu">${esc(CODES.kabul || "Hazırlanıyor…")}</textarea>
  <div class="bar" style="margin-top:8px"><button class="btn pri" data-act="share" data-v="kabul">WhatsApp ile gönder</button><button class="btn sea" data-act="copy" data-v="kabul">Kodu kopyala</button>${DL ? `<button class="btn" data-act="dlj" data-v="kabul">Dosya olarak gönder</button>` : ""}</div></div>`;
  h += `<div class="card"><h2>2 · Sahada girdiklerimi gönder</h2><p>Eksikleri girdikten sonra kodu kopyalayıp ofisteki kişiye gönderin. Giren: <b>${esc(S.person || "adınızı yazın")}</b> · ${k.items.length} madde.</p>
  <textarea class="in" id="code_gonder" readonly rows="3" style="width:100%;font-size:12px" aria-label="Gönderme kodu">${esc(CODES.gonder || "Hazırlanıyor…")}</textarea>
  <div class="bar" style="margin-top:8px"><button class="btn pri" data-act="share" data-v="gonder">WhatsApp ile gönder</button><button class="btn sea" data-act="copy" data-v="gonder">Kodu kopyala</button>${DL ? `<button class="btn" data-act="dlj" data-v="gonder">Dosya olarak gönder</button>` : ""}</div></div>`;
  h += `<div class="card"><h2>3 · İçe aktar ve birleştir</h2><p>Gelen kodları alt alta yapıştırın ya da dosyaları seçin. Aynı maddeler tek yazılır, bloklar birleşir.</p>
  <textarea class="in" id="paste" rows="4" style="width:100%" placeholder="EKSIKZ:… kodlarını buraya yapıştırın"></textarea>
  <div class="bar" style="margin-top:8px"><button class="btn pri" data-act="imp">İçe aktar</button><label class="btn" style="display:inline-flex;align-items:center">Dosya seç<input id="fileIn" type="file" accept=".json,.txt,application/json,text/plain" multiple style="display:none"></label></div>
  ${(S.ui.imp || []).map(x => `<p class="ok" style="margin:4px 0">${esc(x)}</p>`).join("")}</div>`;
  h += `<div class="card"><h2>Mükerrer olabilecekler</h2><p>Farklı kişilerin farklı kelimelerle yazdığı benzer maddeler. Birleştirince ikincisi silinir, blokları birincisine eklenir.</p>`;
  if (!pairs.length) h += `<p class="ok">Benzer madde yok.</p>`;
  pairs.slice(0, 30).forEach(([a, b, sc]) => { h += `<div style="border-top:1px solid var(--line);padding:10px 0"><p class="hint" style="margin:0 0 4px">${esc(a.d)} · %${Math.round(sc * 100)} benzer</p><p style="margin:0 0 4px">1) ${esc(a.t)} <span class="hint">(${esc(a.s)})</span></p><p style="margin:0 0 8px">2) ${esc(b.t)} <span class="hint">(${esc(b.s)})</span></p><div class="bar" style="margin:0"><button class="btn sm sea" data-act="mrg" data-a="${esc(a.id)}" data-b="${esc(b.id)}">Birleştir</button><button class="btn sm" data-act="ign" data-a="${esc(a.id)}" data-b="${esc(b.id)}">Ayrı kalsın</button></div></div>`; });
  h += `</div>`;
  const itz = k.items.filter(I => I.itiraz);
  h += `<div class="card"><h2>Müteahhit itirazı</h2><p>Excel'i müteahhide okuttuktan sonra itiraz ettiği maddeleri işaretleyin. İtiraz modunda her maddenin yanında “İtiraz” düğmesi çıkar; kaldırılacak maddeyi – ile çıkarın, sonra Excel'i yeniden alın.</p>
  <div class="bar"><button class="btn ${S.ui.itz ? "pri" : "sea"}" data-act="itzmode">${S.ui.itz ? "İtiraz modu açık – kapat" : "İtiraz modunu aç"}</button><span class="hint" style="margin:0">${itz.length} madde işaretli</span></div>
  ${itz.map(I => `<div class="it itz" style="border-radius:10px"><div class="tx" data-act="edit" data-id="${esc(I.id)}"><p>${esc(I.t)}</p><div class="meta"><span class="tag d">${esc(I.d)}</span><span>${esc(I.s)}</span>${summary(I, k)}</div></div><button class="min" data-act="rm" data-id="${esc(I.id)}" aria-label="Maddeyi çıkar">−</button></div>`).join("")}</div>`;
  h += excelCard(k);
  h += `<div class="card"><h2>Yedek</h2><p>Bu cihazdaki tüm kabuller ve önerilerinize eklediğiniz maddeler. Telefon değiştirirken ya da tarayıcı verisi silinmeden önce alın.${storeOk ? "" : " <b class='warn'>Tarayıcı kaydı çalışmıyor; yedek almadan sayfayı kapatmayın.</b>"}</p><div class="bar"><button class="btn" data-act="bak">Yedeği ${DL ? "indir" : "kopyala"}</button></div></div>`;
  $("main").innerHTML = h;
  prepCodes();
}
async function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Kütüphane yüklenemedi")); document.head.appendChild(s); }); }
async function libs() {
  if (!window.ExcelJS) await loadScript("https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js");
  if (!window.JSZip) await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js");
}
async function buildBook() {
  if (!DON) DON = await (await fetch("donors.json?v=" + APPV)).json();
  const k = K(); applyAll(k);
  const kk = Object.assign(clone(k), { paraf: parafList(k) });
  const r = X.build(window.ExcelJS, kk, { paper: S.ui.paper, x3: S.ui.x3 }, DON);
  S.ui.stats = Object.assign({ kid: k.id }, r.stats); save();
  return r;
}
let XF = null; // hazırlanmış Excel dosyaları
const sig = k => { const t = JSON.stringify([k, S.ui.paper, S.ui.x3]); let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) | 0; return k.id + ":" + h; };
async function doXls(btn) {
  btn.disabled = true; const old = btn.textContent; btn.textContent = "Hazırlanıyor…";
  try {
    await libs(); const k = K();
    if (!k.items.length) { toast("Listede madde yok"); return; }
    const { files } = await buildBook();
    const out = [];
    for (const f of files) out.push({ title: f.title, d: f.d, sheets: f.wb.worksheets.map(w => w.name), blob: new Blob([await f.wb.xlsx.writeBuffer()]) });
    XF = { sig: sig(k), files: out, done: {} };
    render(); toast(out.length + " dosya hazır; her birini ayrı indirin");
  } catch (e) { toast("Excel oluşturulamadı: " + e.message); }
  finally { btn.disabled = false; btn.textContent = old; }
}
async function dlOne(i) {
  const k = K(), f = XF && XF.files[i]; if (!f) return;
  if (await save2(fname(k.name) + " - " + f.title + ".xlsx", f.blob)) { XF.done[i] = true; render(); }
}
async function doKapak(btn) {
  btn.disabled = true; const old = btn.textContent; btn.textContent = "Hazırlanıyor…";
  try {
    await libs(); const k = K();
    if (!TPL) TPL = await (await fetch("kapak.json?v=" + APPV)).json();
    const st = k.items.length ? (await buildBook()).stats : { pages: { "İnşaat": 0, "Mekanik": 0, "Elektrik": 0, "Peyzaj": 0 }, total: 0 };
    const info = k.info || {}, vals = {};
    const disc = { e1: "İnşaat", e2: "Mekanik", e3: "Elektrik", e4: "Peyzaj" };
    for (const f of TPL.fields) {
      f.c.forEach((col, j) => {
        let v = ROW3.includes(f.k) ? (info[f.k] || [])[j] : info[f.k];
        if (disc[f.k]) v = st.pages[disc[f.k]] || "";
        if (f.k === "etut") v = Math.round(st.total) || "";
        if (v === undefined || v === null || v === "") return;
        const fmt = f.f[j];
        if (fmt === "dd.mm.yyyy") v = X.serial(String(v));
        else if (fmt === "0" || fmt.includes("#,##0")) v = +v;
        else v = String(v);
        if (v === null || Number.isNaN(v)) return;
        vals[col + f.r] = v;
      });
    }
    const out = await X.kapak(window.JSZip, TPL, vals);
    await save2(fname(k.name) + " - Kapak.xlsx", new Blob([out]));
    render();
  } catch (e) { toast("Kapak oluşturulamadı: " + e.message); }
  finally { btn.disabled = false; btn.textContent = old; }
}

/* ---------- yardım ---------- */
function renderYardim() {
  $("main").innerHTML = `<div class="card help"><h2>Nasıl kullanılır</h2>
  <ol><li><b>Ofiste:</b> Kabul sekmesinde “Olur PDF'i seç” ile heyet olurunu seçin; işi seçip “Bu kabule yaz” deyin. İşin adı, yüklenici, müşavir, kabul tipi, olur tarihi/sayısı ve heyet yazılır. Blok tiplerini (E-01..E-24 gibi) ve kalan bilgileri iş listesinden elle girin.</li>
  <li><b>Veri girişine açın:</b> Kabul sekmesinin en altındaki “İşi oluştur ve veri girişine aç”a basın; o zamana kadar eksik sekmeleri kapalıdır. Çıkan kodu kopyalayıp WhatsApp'tan ekibe gönderin. Ekip telefonda bu sayfayı açıp “Bir işe katıl” kutusuna kodu yapıştırır; iş bilgileri onlarda yalnızca okunur, eksikleri o işin bloklarına göre yazarlar.</li>
  <li><b>Sahada:</b> İş kolu sekmesinde bölümün yanındaki <b>+</b>'ya basın; daha önce yazılmış maddeler gelir. Eklemek istediklerinizin <b>+</b>'sına basıp seçin (✓ olur), soru sorulmaz. Bitince “Seçilenleri ekle”ye basın: bütün maddeler bir listede gelir, metinleri düzeltebilir, nereye ve hangi bloklara ekleneceğini bir kez seçersiniz. Bulamazsanız “Kendi maddemi yazayım”. Çıkarmak için <b>−</b>.</li>
  <li><b>Arama:</b> Üstteki kutuya “vana” yazınca daha önce vanayla ilgili yazılmış bütün maddeler gelir; oradan da + ile eklersiniz.</li>
  <li><b>Diğer yapılar:</b> Kabul sekmesinde işte olan ticaret merkezi, cami, su deposu ya da eklediğiniz yapıları (kreş, spor salonu…) seçin. Yalnızca seçilenler için bölüm açılır.</li>
  <li><b>Daire içi</b> eksikler İnşaat → Daire İçi (Mahal) bölümüne mahal ve daire numarasıyla, <b>altyapı</b> eksikleri Altyapı bölümüne elle yazılır.</li>
  <li><b>Gönderin:</b> Paylaş & Excel → 2 · kodu kopyalayıp ofisteki kişiye atın. Ofiste kodlar 3 · İçe aktar'a yapıştırılır; aynı maddeler tek yazılır. “Mükerrer olabilecekler” listesinden farklı yazılmış benzerleri birleştirin.</li>
  <li><b>Fiyat:</b> Fiyat sekmesinde genel eksik yüzdesini ve iş kolu / kalem paylarını girip “Birim fiyatları dağıt”a basın.</li>
  <li><b>Excel:</b> “Eksik listelerini hazırla”ya basın; çıkan her dosyayı kendi “İndir” düğmesiyle indirin. İnşaat (genel icmal dahil), mekanik, elektrik ve peyzaj ayrı dosyalar olarak, gönderdiğiniz şablonların biçimiyle iner. Kapağı da indirin. Müteahhide okutun; itiraz edilenleri İtiraz modunda işaretleyin, gerekenleri çıkarın ve Excel'i yeniden alın.</li></ol>
  <p class="hint">Veriler bu cihazın tarayıcısında saklanır. Telefon değiştirmeden önce Paylaş & Excel → Yedek alın.</p></div>
  <div class="card"><h2>Öneri kütüphanesi</h2><p>${LIB.items.length} madde (${LIB.items.filter(x => x.mb).length} matbu) · kaynak: ${esc((LIB.kaynaklar || []).join(", "))}. “Matbu” etiketli maddeler Altınova kabullerinin çoğunda yazılmış standart maddelerdir; bölüm başındaki “Matbuları seç” ile topluca seçilir. Sizin eklediğiniz ${(S.my || []).length} madde de önerilerde “Benim” etiketiyle çıkar.</p></div>`;
}

/* ---------- tıklamalar ---------- */
$("main").addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, k = K();
  const needName = fn => { if (!S.person) return askName(fn); fn(); };
  if (a === "seg") { S.ui.seg = b.dataset.v; save(); render(); }
  else if (a === "secf") { S.ui.secF = b.dataset.v; save(); render(); }
  else if (a === "pick") needName(() => openPick(b.dataset.d, b.dataset.s));
  else if (a === "sel") { toggleSel(b.dataset.id); const on = SEL.has(b.dataset.id); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.textContent = on ? "✓" : "+"; selBar(); }
  else if (a === "custom") needName(() => openForm({ d: C.DISCS.includes(S.ui.tab) ? S.ui.tab : "İnşaat", s: C.secsOf(K(), C.DISCS.includes(S.ui.tab) ? S.ui.tab : "İnşaat")[0].k, t: b.dataset.t }));
  else if (a === "tgl") { S.ui.open = S.ui.open || {}; S.ui.open[b.dataset.k] = !S.ui.open[b.dataset.k]; save(); render(); }
  else if (a === "addmb") { sugs().filter(x => x.mb && x.d === b.dataset.d && x.s === b.dataset.s && !isAdded(k, x)).forEach(x => SEL.set(x.id, x)); render(); }
  else if (a === "addall") { sugs().filter(x => x.d === b.dataset.d && x.s === b.dataset.s && !isAdded(k, x)).forEach(x => SEL.set(x.id, x)); render(); }
  else if (a === "edit") { const I = k.items.find(x => x.id === b.dataset.id); if (I) openForm({}, I); }
  else if (a === "fixsec") {
    const und = snapItems(), L = misplaced(k, b.dataset.d); let n = 0, m = 0;
    for (const I of L) {
      const x = Object.assign({}, I, { s: LIBX[I.lib].s }), dup = k.items.find(J => J !== I && J.d === x.d && J.s === x.s && C.norm(J.t) === C.norm(x.t));
      fixType(k, x, I.s);
      if (dup) { C.mergeInto(dup, x); k.items = k.items.filter(J => J !== I); m++; } else { Object.assign(I, x); n++; }
    }
    applyAll(k); save(); render(); toast(n + " madde taşındı" + (m ? ", " + m + " madde zaten vardı (birleştirildi)" : ""), und);
  }
  else if (a === "okSec") { misplaced(k, b.dataset.d).forEach(I => I.secOk = true); save(); render(); }
  else if (a === "delmode") { S.ui.delMode = !S.ui.delMode; DSEL.clear(); render(); }
  else if (a === "dsel") { const id = b.dataset.id; DSEL.has(id) ? DSEL.delete(id) : DSEL.add(id); const on = DSEL.has(id); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.textContent = on ? "✓" : ""; selBar(); }
  else if (a === "dsecall") { const L = k.items.filter(I => I.d === b.dataset.d && I.s === b.dataset.s), all = L.every(I => DSEL.has(I.id)); L.forEach(I => all ? DSEL.delete(I.id) : DSEL.add(I.id)); render(); }
  else if (a === "unadd") {
    const L = sugs().find(x => x.id === b.dataset.id); if (!L) return;
    const und = snapItems(), n0 = k.items.length;
    k.items = k.items.filter(I => !sameSug(I, L));
    save(); render(); toast((n0 - k.items.length) + " madde çıkarıldı", und);
  }
  else if (a === "rm") { const und = snapItems(); k.items = k.items.filter(x => x.id !== b.dataset.id); save(); render(); toast("Madde çıkarıldı", und); }
  else if (a === "itz") { const I = k.items.find(x => x.id === b.dataset.id); I.itiraz = !I.itiraz; save(); render(); }
  else if (a === "olurfill" || a === "olurnew") {
    const O = S.ui.olur, w = O && O.works && O.works[+b.dataset.i]; if (!w) return;
    const kk = a === "olurnew" ? newKabul("Yeni kabul") : k;
    olurFill(kk, w, O);
    const m = S.isl ? C.isMatches(w.is, S.isl.rows)[0] : null;
    if (m && m.sc >= 0.9) { islFill(kk, S.isl.rows[m.i]); S.ui.islSel = { kid: kk.id, i: m.i }; }
    save(); render(); toast(m && m.sc >= 0.9 ? "Olur ve iş listesindeki bilgiler yazıldı; kalanını kontrol edin" : "İş bilgileri ve heyet yazıldı; kalanını elle doldurun");
  }
  else if (a === "acik") {
    if (!String(k.info.is || "").trim() || !C.blocksOf(k).length) return toast("İşin adını ve blokları girin");
    k.acik = true; applyAll(k); save(); render(); prepCodes(); toast("Veri girişi açıldı; kodu ekibe gönderin");
  }
  else if (a === "yap" || a === "yapdel" || a === "yapadd") {
    if (!Array.isArray(k.yapilar)) k.yapilar = C.YAPI_STD.slice();
    let n = b.dataset.v;
    if (a === "yapadd") { n = ($("yapIn").value || "").trim().replace(/\s+/g, " "); if (!n) return toast("Yapının adını yazın"); n = n.charAt(0).toLocaleUpperCase("tr") + n.slice(1); if (k.yapilar.some(x => C.lower(x) === C.lower(n)) || ["altyapı", "saha", "peyzaj genel"].includes(C.lower(n))) return toast("Bu yapı zaten var"); k.yapilar.push(n); }
    else if (k.yapilar.includes(n)) { k.yapilar = k.yapilar.filter(x => x !== n); const c = k.items.filter(I => I.s === n).length; if (c) toast(`“${n}” bölümünde ${c} madde var; maddeler silinene kadar bölüm görünür`); }
    else k.yapilar.push(n);
    save(); render();
  }
  else if (a === "ksw") { S.cur = b.dataset.id; S.ui.delAsk = false; save(); render(); window.scrollTo(0, 0); }
  else if (a === "islfill") {
    const sel = S.ui.islSel && S.ui.islSel.kid === k.id ? S.ui.islSel.i : (C.isMatches(k.info.is || k.name, S.isl.rows)[0] || {}).i;
    const r = S.isl && S.isl.rows[sel]; if (!r) return;
    islFill(k, r);
    if (/^(Kabul \d+|İlk kabul|Yeni kabul)$/.test(k.name || "")) k.name = C.kisaAd(k.info.is || r.ad) + " – " + String(k.info.tur || "GEÇİCİ").toLocaleLowerCase("tr").replace(/(^|\s)\S/g, c => c.toLocaleUpperCase("tr"));
    save(); render(); toast("İş listesindeki bilgiler yazıldı");
  }
  else if (a === "tab") { S.ui.tab = b.dataset.v; save(); render(); window.scrollTo(0, 0); }
  else if (a === "joinopen") { S.ui.joinOpen = !S.ui.joinOpen; render(); }
  else if (a === "join") {
    const txt = ($("joinTa") || {}).value || "", m = findCodes(txt);
    try {
      if (!m.length) throw new Error("Kod bulunamadı (EKSIKZ: ile başlamalı)");
      const p = await unpack(m[0]); if (p.t !== "kabul") throw new Error("Bu bir iş kodu değil (ofisten gelen iş kodunu yapıştırın)");
      const msg = importPayload(p); S.ui.joinMsg = ""; S.ui.joinOpen = false; S.ui.tab = "Kabul"; save(); render(); toast(msg);
      if (!S.person) askName();
    } catch (er) { S.ui.joinMsg = "Kod okunamadı: " + er.message; render(); }
  }
  else if (a === "olurx") { S.ui.olur = null; save(); render(); }
  else if (a === "newk") { const had = Object.keys(S.kab).length; newKabul("Kabul " + (had + 1)); S.ui.tab = "Kabul"; S.ui.delAsk = false; save(); render(); window.scrollTo(0, 0); if (had) toast("Yeni iş açıldı; önceki işler “İşlerim” listesinde"); }
  else if (a === "delk") { if (!S.ui.delAsk) { S.ui.delAsk = true; render(); return; } delete S.kab[k.id]; S.cur = Object.keys(S.kab)[0] || null; S.ui.delAsk = false; save(); render(); }
  else if (a === "addtip") { k.tipler.push({ tip: "", adlar: "", daire: 20, istisna: "" }); save(); render(); }
  else if (a === "deltip") { k.tipler.splice(+b.dataset.i, 1); save(); render(); }
  else if (a === "dist") { const r = C.distribute(k, LIBX); save(); renderFiyat(); toast(r.T ? "Fiyatlar dağıtıldı · hedef " + tl(r.T) : "Yüzde girilmediği için önceki kabullerin fiyatları yazıldı"); }
  else if (a === "share") {
    const v = CODES[b.dataset.v]; if (!v) return toast("Kod hazırlanıyor, tekrar deneyin");
    const msg = (b.dataset.v === "kabul" ? "Kabul eksik listesi – iş kodu (sayfada “Bir işe katıl”a yapıştırın):\n" : "Eksik listesi – " + (S.person || "") + " girişleri (“İçe aktar”a yapıştırın):\n") + v;
    if (navigator.share) { try { await navigator.share({ text: msg }); return; } catch (er) { if (er && er.name === "AbortError") return; } }
    window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank");
  }
  else if (a === "copy") {
    const v = CODES[b.dataset.v]; if (!v) return toast("Kod hazırlanıyor, tekrar deneyin");
    try { await navigator.clipboard.writeText(v); toast("Kopyalandı; WhatsApp'a yapıştırın"); } catch (er) { const ta = $("code_" + b.dataset.v); ta.focus(); ta.select(); toast("Kod seçildi; Kopyala deyin"); }
  }
  else if (a === "dlj") { const v = CODES[b.dataset.v]; if (v) save2(fname(k.name) + (b.dataset.v === "kabul" ? " - kabul" : " - " + (S.person || "giris")) + ".json", v); }
  else if (a === "imp") {
    const txt = $("paste").value; const parts = findCodes(txt).length ? findCodes(txt) : (txt.trim() ? [txt] : []);
    const out = []; for (const p of parts) { try { out.push(importPayload(await unpack(p))); } catch (er) { out.push("Bir kod okunamadı: " + er.message); } }
    S.ui.imp = out.length ? out : ["Yapıştırılmış kod yok"]; save(); render();
  }
  else if (a === "mrg") { const A = k.items.find(x => x.id === b.dataset.a), B = k.items.find(x => x.id === b.dataset.b); if (A && B) { const und = snapItems(); const B2 = Object.assign({}, B, { s: A.s }); C.mergeInto(A, B2); k.items = k.items.filter(x => x.id !== B.id); save(); render(); toast("Birleştirildi", und); } }
  else if (a === "ign") { k.ign = k.ign || []; k.ign.push(b.dataset.a + "|" + b.dataset.b); save(); render(); }
  else if (a === "itzmode") { S.ui.itz = !S.ui.itz; save(); render(); }
  else if (a === "paper") { S.ui.paper = b.dataset.v; save(); render(); }
  else if (a === "xls") doXls(b);
  else if (a === "xdl") dlOne(+b.dataset.i);
  else if (a === "kapak") doKapak(b);
  else if (a === "bak") { const v = await pack({ t: "yedek", v: 1, S: { kab: S.kab, my: S.my, cur: S.cur } }); if (DL) save2("Eksik listesi yedek " + new Date().toLocaleDateString("tr-TR").replace(/\./g, "-") + ".json", v); else { try { await navigator.clipboard.writeText(v); toast("Yedek kodu kopyalandı"); } catch (er) { toast("Kopyalanamadı"); } } }
});

$("selClr").onclick = () => { SEL.clear(); render(); };
$("delClr").onclick = () => { S.ui.delMode = false; DSEL.clear(); render(); };
$("delGo").onclick = () => { const k = K(); if (!k || !DSEL.size) return; const und = snapItems(), n = DSEL.size; k.items = k.items.filter(I => !DSEL.has(I.id)); DSEL.clear(); S.ui.delMode = false; save(); render(); toast(n + " madde silindi", und); };
$("selGo").onclick = () => { const go = () => openBatch(""); if (!S.person) askName(go); else go(); };

/* ---------- başlat ---------- */
async function start(data) {
  try { const r = await fetch("library.json?v=" + APPV); LIB = await r.json(); } catch (e) { LIB = { items: [], notes: {} }; }
  const so = x => C.SECS[x.d] ? C.SECS[x.d].findIndex(z => z.k === x.s) : 99, mo = x => x.m ? C.MAHALLER.indexOf(x.m) : -1;
  LIB.items.sort((a, b) => C.DISCS.indexOf(a.d) - C.DISCS.indexOf(b.d) || so(a) - so(b) || mo(a) - mo(b) || (b.mb ? 1 : 0) - (a.mb ? 1 : 0) || (b.n || 0) - (a.n || 0));
  LIBX = Object.fromEntries(LIB.items.map(x => [x.id, x]));
  S = data && data.S ? data.S : null;
  if (!S) { try { S = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { S = null; storeOk = false; } }
  if (!S) S = blank();
  S.ui = Object.assign(blank().ui, S.ui || {});
  if (!S.cur || !S.kab[S.cur]) S.cur = Object.keys(S.kab)[0] || null;
  for (const x of Object.values(S.kab)) { if (x.acik === undefined) x.acik = true; if (x.sahip === undefined) x.sahip = true; }
  if (!S.cur) S.ui.tab = "Kabul";
  render();
  window.claude?.hot?.snapshot?.(() => ({ S }));
  try { DL = window.claude?.use ? await window.claude.use("downloads") : null; } catch (e) { DL = null; }
  if (!DL && !window.claude) DL = { save: async ({ filename, data }) => { // Claude dışında (GitHub Pages): normal tarayıcı indirmesi
    const blob = data instanceof Blob ? data : new Blob([data], { type: "application/json" });
    const a = document.createElement("a"), u = URL.createObjectURL(blob);
    a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000); return { status: "saved" };
  } };
  if (S.ui.tab === "Paylaş & Excel") render();
}
addEventListener("claude:export", e => {
  const k = S && K(); if (!k) return;
  e.detail.setRows("#main", k.items.map(I => ({ "İş kolu": I.d, "Bölüm": I.s, "Madde": I.t, "Miktar": C.itemQty(I), "Birim fiyat": I.p || "", "Yazan": (I.by || []).join(", ") })));
});
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
