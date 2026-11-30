/* Read.ly v1.0 — reading app UI */
'use strict';
const VERSION = '1.2';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const isAndroid = typeof window.Android !== 'undefined';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const native = (fn, ...a) => { try { if (isAndroid && window.Android[fn]) return window.Android[fn](...a); } catch (e) { } return null; };

/* ---------- icons ---------- */
const IC = {
  check: '<svg class="i" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  book: '<svg class="i" viewBox="0 0 24 24"><path d="M12 6.5C10 5 7.2 4.4 4 4.6v13.6c3.2-.2 6 .4 8 1.9 2-1.5 4.8-2.1 8-1.9V4.6c-3.2-.2-6 .4-8 1.9zM12 6.5v13.6"/></svg>',
  grid: '<svg class="i" viewBox="0 0 24 24"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>',
  list: '<svg class="i" viewBox="0 0 24 24"><rect x="4" y="4.5" width="4" height="6" rx="1"/><rect x="4" y="13.5" width="4" height="6" rx="1"/><path d="M11 6.5h9M11 9h6M11 15.5h9M11 18h6"/></svg>',
  sort: '<svg class="i" viewBox="0 0 24 24"><path d="M7 4v16M3.5 16.5L7 20l3.5-3.5M17 20V4M13.5 7.5L17 4l3.5 3.5"/></svg>',
  manual: '<svg class="i" viewBox="0 0 24 24"><path d="M12 6.5C10 5 7.2 4.4 4 4.6v13.6c3.2-.2 6 .4 8 1.9 2-1.5 4.8-2.1 8-1.9V4.6c-3.2-.2-6 .4-8 1.9zM12 6.5v13.6"/></svg>',
  rsvp: '<svg class="i" viewBox="0 0 24 24"><path d="M12 3.5v6M12 14.5v6M4 12h16"/></svg>',
  hl: '<svg class="i" viewBox="0 0 24 24"><path d="M4 6h16M4 10h16M4 14h16M4 18h10"/></svg>',
  dot: '<svg class="i" viewBox="0 0 24 24"><path d="M4 6h16M4 10h5M15 10h5M4 14h16M4 18h12"/><circle cx="12" cy="10" r="1.8" fill="#72D48C" stroke="none"/></svg>',
  auto: '<svg class="i" viewBox="0 0 24 24"><path d="M4 6h16M4 10h16M4 14h16"/><path d="M4 18h11" stroke-width="2.6"/></svg>',
  flame: '<svg class="i" viewBox="0 0 24 24"><path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.2 2.2-5.4 3.6-7.4.4 1.8 1.3 2.9 2.4 3.4.2-2.9 1.4-5.6 3.6-7.8.4 3.3 4.4 6.3 4.4 11.6 0 3.7-3.1 6.4-7.5 6.4z"/></svg>',
  trash: '<svg class="i" viewBox="0 0 24 24"><path d="M5 7h14M10 11v6M14 11v6M6.5 7l1 13h9l1-13M9.5 7V4.5h5V7"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  mark: '<svg class="i" viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
  markOn: '<svg class="i" viewBox="0 0 24 24" style="fill:var(--ac);stroke:var(--ac)"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
};

/* ---------- storage ---------- */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('readly', 2);
      r.onupgradeneeded = () => { const d = r.result; ['books', 'content', 'covers', 'files', 'ocr'].forEach(n => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n); }); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  req(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode); const q = fn(t.objectStore(store));
      t.oncomplete = () => res(q ? q.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  },
  get(s, k) { return this.req(s, 'readonly', o => o.get(k)); },
  put(s, k, v) { return this.req(s, 'readwrite', o => o.put(v, k)); },
  del(s, k) { return this.req(s, 'readwrite', o => o.delete(k)); },
  all(s) { return this.req(s, 'readonly', o => o.getAll()); },
};

const DEF = { theme: 'dark', font: 'serif', size: 19, spacing: 1.6, margin: 'm', justify: true, anim: true, orient: 'auto', keepOn: true, goal: 10, view: 'grid', sort: 'recent', filter: 'all', mode: 'manual', wpm: 230, hlStyle: 'blocks', hlLines: 3, dotLines: 5, adaptive: true, layout: 'text' };
const S = Object.assign({}, DEF, JSON.parse(localStorage.getItem('readly.settings') || '{}'));
const saveS = () => localStorage.setItem('readly.settings', JSON.stringify(S));
const ST = Object.assign({ days: {}, sessions: [] }, JSON.parse(localStorage.getItem('readly.stats') || '{}'));
const saveST = () => localStorage.setItem('readly.stats', JSON.stringify(ST));
const dayRec = d => (ST.days[d] = ST.days[d] || { sec: 0, words: 0 });

let books = [];
const covers = {};
const jobs = {};

/* ---------- ui helpers ---------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
let sheetClose = null;
function openSheet(html, mount, onClose) {
  const sh = $('#sheet'); sh.innerHTML = '<div class="grab"></div>' + html; sh.scrollTop = 0;
  $('#scrim').classList.add('on'); requestAnimationFrame(() => sh.classList.add('on'));
  sheetClose = onClose || null; if (mount) mount(sh);
}
function closeSheet() {
  const sh = $('#sheet'); if (!sh.classList.contains('on')) return false;
  sh.classList.remove('on'); $('#scrim').classList.remove('on');
  const f = sheetClose; sheetClose = null; if (f) f(); return true;
}
$('#scrim').onclick = closeSheet;
function setRange(el) { const p = (el.value - el.min) / (el.max - el.min) * 100; el.style.setProperty('--p', p + '%'); }
function hue(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function coverHTML(b) {
  const done = b.completed ? `<div class="done">${IC.check}</div>` : '';
  if (covers[b.id]) return `<div class="cv"><img src="${covers[b.id]}" alt="">${done}</div>`;
  const h = hue(b.title) % 360;
  return `<div class="cv" style="background:hsl(${h} 28% 26%)"><div class="spine"></div><div class="gen"><b>${esc(b.title)}</b><span>${esc(b.author || '')}</span></div>${done}</div>`;
}
const pct = b => Math.round((b.progress || 0) * 100);

/* ---------- navigation ---------- */
let tab = 'library';
function showTab(t) {
  tab = t;
  $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  $$('.screen').forEach(s => s.classList.toggle('hidden', s.id !== 'sc-' + t));
  $('#fab').classList.toggle('hidden', t !== 'library');
  if (t === 'library') renderLibrary(); else if (t === 'progress') renderProgress(); else renderSettings();
}
$$('#nav button').forEach(b => b.onclick = () => showTab(b.dataset.tab));

window.__back = () => {
  if (closeSheet()) return true;
  if (R.open) { closeReader(); return true; }
  if (tab !== 'library') { showTab('library'); return true; }
  return false;
};
window.__flush = () => { if (R.open) savePos(true); saveST(); };
window.__resume = () => { lastAct = Date.now(); };

/* ---------- library ---------- */
function sorted() {
  let l = books.slice();
  if (S.filter === 'reading') l = l.filter(b => !b.completed && b.opened);
  if (S.filter === 'completed') l = l.filter(b => b.completed);
  if (S.sort === 'title') l.sort((a, b) => a.title.localeCompare(b.title));
  else if (S.sort === 'progress') l.sort((a, b) => (b.progress || 0) - (a.progress || 0));
  else l.sort((a, b) => (b.opened || b.added) - (a.opened || a.added));
  return l;
}
function renderLibrary() {
  const el = $('#sc-library');
  const n = { all: books.length, reading: books.filter(b => !b.completed && b.opened).length, completed: books.filter(b => b.completed).length };
  const cur = books.filter(b => b.opened && !b.completed).sort((a, b) => b.opened - a.opened)[0];
  let h = `<div class="hdr"><h1>Library</h1>
    <button class="ib" id="lSort" aria-label="Sort">${IC.sort}</button>
    <button class="ib" id="lView" aria-label="Change view">${S.view === 'grid' ? IC.list : IC.grid}</button></div>`;
  for (const id in jobs) {
    const j = jobs[id];
    h += `<div class="imp"><div class="spin"></div><div class="meta"><b>${esc(j.name)}</b><div class="bar"><i style="width:${Math.round(j.p * 100)}%"></i></div></div></div>`;
  }
  if (!books.length && !Object.keys(jobs).length) {
    h += `<div class="empty"><div class="art">${IC.book}</div><h2>Start your shelf</h2><p>Import EPUB or PDF books from your phone.<br>Ten minutes a day is all it takes.</p><button class="pill-btn" id="lImport" style="height:48px;padding:0 26px;font-size:15px">Import a book</button></div>`;
    el.innerHTML = h; $('#lImport').onclick = importStart; bindLibHdr(); return;
  }
  if (cur) {
    h += `<div class="cont" data-id="${cur.id}">${coverHTML(cur)}<div class="meta"><div class="eyebrow">Continue reading</div><h3>${esc(cur.title)}</h3><div class="au">${esc(cur.author || '')}</div>
      <div class="row"><div class="bar"><i style="width:${pct(cur)}%"></i></div><span style="font-size:12.5px;color:var(--t2)">${pct(cur)}%</span></div></div></div>`;
  }
  h += `<div class="chips">${['all', 'reading', 'completed'].map(f => `<button class="chip ${S.filter === f ? 'on' : ''}" data-f="${f}">${f[0].toUpperCase() + f.slice(1)}<small>${n[f]}</small></button>`).join('')}</div>`;
  const l = sorted();
  if (!l.length) h += `<p class="note" style="text-align:center;padding-top:30px">${S.filter === 'completed' ? 'Books you finish will show up here.' : 'Books you start will show up here.'}</p>`;
  h += `<div class="${S.view === 'grid' ? 'grid' : 'list'}">` + l.map(b => `<div class="card" data-id="${b.id}">${coverHTML(b)}<div class="meta"><h4>${esc(b.title)}</h4><div class="au">${esc(b.author || 'Unknown author')}</div>
    <div class="pg">${ocrActive(b) ? `<span style="color:var(--ac)">Preparing text ${ocrPct(b)}%</span>` : b.completed ? '<span style="color:var(--green)">Finished</span>' : (b.opened ? IC.book + pct(b) + '%' : '<span style="color:var(--ac)">New</span>')}<span style="margin-left:auto;text-transform:uppercase;font-size:10.5px;letter-spacing:.6px">${b.ext}</span></div></div></div>`).join('') + '</div>';
  el.innerHTML = h;
  bindLibHdr();
  $$('.chip', el).forEach(c => c.onclick = () => { S.filter = c.dataset.f; saveS(); renderLibrary(); });
  $$('.card, .cont', el).forEach(c => bindPress(c, () => openBook(c.dataset.id), () => bookSheet(c.dataset.id)));
}
function bindLibHdr() {
  const v = $('#lView'); if (v) v.onclick = () => { S.view = S.view === 'grid' ? 'list' : 'grid'; saveS(); renderLibrary(); };
  const s = $('#lSort'); if (s) s.onclick = () => {
    const opts = [['recent', 'Recently read'], ['title', 'Title'], ['progress', 'Progress']];
    openSheet(`<div class="sh-t"><h2>Sort by</h2></div><div class="list-sh">${opts.map(o => `<button class="it ${S.sort === o[0] ? 'on' : ''}" data-s="${o[0]}"><span class="n">${o[1]}</span>${S.sort === o[0] ? IC.check : ''}</button>`).join('')}</div>`,
      sh => $$('[data-s]', sh).forEach(b => b.onclick = () => { S.sort = b.dataset.s; saveS(); closeSheet(); renderLibrary(); }));
  };
}
function bindPress(el, tap, long) {
  let t, moved = false, fired = false, sx = 0, sy = 0;
  el.addEventListener('touchstart', e => { moved = false; fired = false; sx = e.touches[0].clientX; sy = e.touches[0].clientY; t = setTimeout(() => { fired = true; navigator.vibrate && navigator.vibrate(12); long(); }, 480); }, { passive: true });
  el.addEventListener('touchmove', e => { if (Math.abs(e.touches[0].clientX - sx) > 8 || Math.abs(e.touches[0].clientY - sy) > 8) { moved = true; clearTimeout(t); } }, { passive: true });
  el.addEventListener('touchend', () => clearTimeout(t));
  el.addEventListener('click', e => { if (fired || moved) { fired = false; return; } tap(); });
  el.addEventListener('contextmenu', e => { e.preventDefault(); if (!fired) long(); });
}
function bookSheet(id) {
  const b = books.find(x => x.id === id); if (!b) return;
  const mins = Math.round((b.words || 0) * (1 - (b.progress || 0)) / (S.wpm || 230));
  openSheet(`<div class="bk-h">${coverHTML(b)}<div><h2>${esc(b.title)}</h2><p>${esc(b.author || 'Unknown author')}</p></div></div>
    <div class="kv"><div><span>Progress</span><b>${pct(b)}%</b></div><div><span>Format</span><b>${b.ext.toUpperCase()}</b></div><div><span>${b.completed ? 'Words' : 'Time left'}</span><b>${b.completed ? Math.round((b.words || 0) / 1000) + 'k' : fmtMin(mins)}</b></div></div>
    <button class="primary" id="bOpen">${b.progress ? 'Continue reading' : 'Start reading'}</button>
    <button class="secondary" id="bDone">${b.completed ? 'Mark as unread' : 'Mark as finished'}</button>
    <button class="secondary danger" id="bDel">Remove from library</button>`, sh => {
    $('#bOpen', sh).onclick = () => { closeSheet(); openBook(id); };
    $('#bDone', sh).onclick = async () => { b.completed = !b.completed; if (!b.completed) { b.progress = 0; b.pos = { ch: 0, w: 0 }; } else b.progress = 1; await saveBook(b); closeSheet(); renderLibrary(); };
    $('#bDel', sh).onclick = () => {
      const x = $('#bDel', sh); if (x.dataset.c) { removeBook(b); closeSheet(); } else { x.dataset.c = 1; x.textContent = 'Tap again to remove'; }
    };
  });
}
function fmtMin(m) { if (m < 60) return Math.max(1, m) + ' min'; const h = Math.floor(m / 60); return h + 'h ' + (m % 60) + 'm'; }
async function removeBook(b) {
  books = books.filter(x => x.id !== b.id);
  await DB.del('books', b.id); await DB.del('content', b.id); await DB.del('covers', b.id); await DB.del('files', b.id).catch(() => { });
  delete covers[b.id];
  if (OCRN[b.id]) { native('ocrCancel'); const j = OCRN[b.id]; delete OCRN[b.id]; j.resolve('cancelled'); }
  for (let p = 0; p < (b.pages || 0); p++) DB.del('ocr', `${b.id}:${p}`).catch(() => { });
  if (b.file) native('deleteBook', b.file);
  renderLibrary(); toast('Removed from library');
}
async function saveBook(b) { await DB.put('books', b.id, b); }

/* ---------- import ---------- */
function importStart() { if (isAndroid) native('pickBook'); else $('#fileIn').click(); }
$('#fab').onclick = importStart;
$('#fileIn').onchange = async e => {
  for (const f of Array.from(e.target.files)) {
    const n = f.name.toLowerCase(); const ext = n.endsWith('.epub') ? 'epub' : n.endsWith('.pdf') ? 'pdf' : null;
    if (!ext) { toast('Only EPUB and PDF files are supported'); continue; }
    const id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    await DB.put('files', id, await f.arrayBuffer());
    ingest({ id, file: null, ext, name: f.name, size: f.size });
  }
  e.target.value = '';
};
window.__imported = json => { const o = typeof json === 'string' ? JSON.parse(json) : json; if (!o.ok) { toast(o.error || 'Import failed'); return; } ingest(o); };
window.__importCancel = () => { };
async function getData(b) {
  if (b.file && isAndroid) { const r = await fetch('/books/' + b.file); if (!r.ok) throw new Error('Book file missing'); return await r.arrayBuffer(); }
  const d = await DB.get('files', b.id); if (!d) throw new Error('Book file missing'); return d;
}
async function ingest(o) {
  jobs[o.id] = { name: o.name.replace(/\.(epub|pdf)$/i, ''), p: 0.02 };
  if (tab === 'library') renderLibrary();
  let last = 0;
  const prog = p => { jobs[o.id].p = p; if (Date.now() - last > 300 && tab === 'library' && !R.open) { last = Date.now(); renderLibrary(); } };
  try {
    const meta = { id: o.id, file: o.file, ext: o.ext, size: o.size, added: Date.now(), opened: 0, progress: 0, pos: { ch: 0, w: 0 }, completed: false, bookmarks: [] };
    const buf = await getData(meta);
    const res = o.ext === 'epub' ? await parseEpub(buf, prog) : await parsePdf(buf, prog);
    meta.title = (res.title || '').trim() || jobs[o.id].name;
    meta.author = (res.author || '').trim();
    meta.chWords = res.chapters.map(c => c.words);
    meta.words = meta.chWords.reduce((a, b) => a + b, 0);
    meta.pages = res.pdfPages || 0;
    meta.scanned = !!res.scanned;
    if (res.needsOcr) meta.ocr = { state: 'pending', done: 0, lang: res.ocrLang || null };
    meta.ocrChecked = true;
    if (!res.chapters.length) throw new Error('No readable text found in this book');
    await DB.put('content', o.id, { chapters: res.chapters, toc: res.toc, pageMap: res.pageMap || null });
    if (res.cover) { covers[o.id] = res.cover; await DB.put('covers', o.id, res.cover); }
    await saveBook(meta); books.push(meta);
    toast(meta.ocr ? `Added. Preparing clean text for "${meta.title}" in the background.` : `Added "${meta.title}"`);
    if (meta.ocr) setTimeout(ocrPump, 500);
  } catch (err) {
    console.error(err);
    toast('Couldn\'t import: ' + (err && err.message ? err.message : 'unknown error'));
    if (o.file) native('deleteBook', o.file); else DB.del('files', o.id).catch(() => { });
  }
  delete jobs[o.id];
  if (tab === 'library' && !R.open) renderLibrary();
}

/* ---------- EPUB ---------- */
const xmlDoc = s => new DOMParser().parseFromString(s, 'application/xml');
function resolvePath(base, rel) {
  if (!rel) return '';
  rel = rel.split('#')[0];
  try { return decodeURIComponent(new URL(rel, 'http://x/' + base).pathname.slice(1)); } catch (e) { return rel; }
}
const KEEP = { P: 'p', H1: 'h1', H2: 'h2', H3: 'h3', H4: 'h4', H5: 'h5', H6: 'h6', EM: 'em', I: 'em', STRONG: 'strong', B: 'strong', U: 'u', BR: 'br', BLOCKQUOTE: 'blockquote', UL: 'ul', OL: 'ol', LI: 'li', SUP: 'sup', SUB: 'sub', HR: 'hr', PRE: 'pre', CODE: 'code', TABLE: 'table', THEAD: 'thead', TBODY: 'tbody', TR: 'tr', TD: 'td', TH: 'th', FIGURE: 'div', FIGCAPTION: 'p', SECTION: 'div', ARTICLE: 'div', DIV: 'div', CENTER: 'div', SMALL: 'small', DL: 'div', DT: 'p', DD: 'p', ASIDE: 'div', HEADER: 'div', FOOTER: 'div', MAIN: 'div', SPAN: null, A: null, FONT: null, CITE: 'em', Q: null, ABBR: null, BIG: null, S: 's', DEL: 's' };
const DROP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'HEAD', 'TITLE', 'BUTTON', 'INPUT', 'FORM', 'VIDEO', 'AUDIO', 'MATH', 'NAV', 'SELECT', 'TEXTAREA', 'CANVAS']);
function cleanInto(src, out, imgs, chapPath) {
  for (const n of Array.from(src.childNodes)) {
    if (n.nodeType === 3) { out.appendChild(document.createTextNode(n.data)); continue; }
    if (n.nodeType !== 1) continue;
    const tag = (n.localName || n.nodeName).toUpperCase();
    if (DROP.has(tag)) continue;
    if (tag === 'IMG' || tag === 'IMAGE') {
      const src0 = n.getAttribute('src') || n.getAttribute('href') || n.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      const u = imgs[resolvePath(chapPath, src0)];
      if (u) { const i = document.createElement('img'); i.src = u; i.alt = ''; out.appendChild(i); }
      continue;
    }
    if (tag === 'SVG') { for (const im of Array.from(n.getElementsByTagNameNS('*', 'image'))) cleanInto({ childNodes: [im] }, out, imgs, chapPath); continue; }
    const m = KEEP[tag];
    if (m) { const e = document.createElement(m); cleanInto(n, e, imgs, chapPath); out.appendChild(e); }
    else cleanInto(n, out, imgs, chapPath);
  }
}
const countWords = s => { const m = s.match(/\S+/g); return m ? m.length : 0; };
function ab2b64(u8) { let s = ''; const C = 0x8000; for (let i = 0; i < u8.length; i += C) s += String.fromCharCode.apply(null, u8.subarray(i, i + C)); return btoa(s); }
async function shrinkImage(dataUrl, maxW) {
  return new Promise(res => {
    const im = new Image(); im.onload = () => {
      const sc = Math.min(1, maxW / im.naturalWidth); if (sc >= 1 && dataUrl.length < 400000) return res(dataUrl);
      const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.82));
    }; im.onerror = () => res(null); im.src = dataUrl;
  });
}
async function parseEpub(buf, prog) {
  const zip = await JSZip.loadAsync(buf);
  const fileOf = p => zip.file(p) || zip.file(decodeURIComponent(p)) || zip.file(Object.keys(zip.files).find(k => k.toLowerCase() === p.toLowerCase()) || '\0');
  const readS = async p => { const f = fileOf(p); return f ? await f.async('string') : null; };
  const cont = await readS('META-INF/container.xml'); if (!cont) throw new Error('Not a valid EPUB');
  const opfPath = xmlDoc(cont).getElementsByTagNameNS('*', 'rootfile')[0].getAttribute('full-path');
  const opf = xmlDoc(await readS(opfPath));
  const first = (tag) => { const e = opf.getElementsByTagNameNS('*', tag)[0]; return e ? e.textContent : ''; };
  const title = first('title'), author = first('creator');
  const manifest = {};
  for (const it of Array.from(opf.getElementsByTagNameNS('*', 'item'))) manifest[it.getAttribute('id')] = { href: resolvePath(opfPath, it.getAttribute('href')), type: it.getAttribute('media-type') || '', props: it.getAttribute('properties') || '' };
  const spine = Array.from(opf.getElementsByTagNameNS('*', 'itemref')).map(r => manifest[r.getAttribute('idref')]).filter(Boolean);
  // cover
  let coverItem = null;
  const cm = Array.from(opf.getElementsByTagNameNS('*', 'meta')).find(m => m.getAttribute('name') === 'cover');
  if (cm && manifest[cm.getAttribute('content')]) coverItem = manifest[cm.getAttribute('content')];
  if (!coverItem) coverItem = Object.values(manifest).find(m => m.props.includes('cover-image'));
  if (!coverItem) coverItem = Object.values(manifest).find(m => m.type.startsWith('image/') && /cover/i.test(m.href));
  let cover = null;
  if (coverItem && coverItem.type.startsWith('image/') && fileOf(coverItem.href)) {
    const u8 = await fileOf(coverItem.href).async('uint8array');
    cover = await shrinkImage(`data:${coverItem.type};base64,${ab2b64(u8)}`, 360);
  }
  // toc
  const tocMap = {}; const tocList = [];
  const navItem = Object.values(manifest).find(m => m.props.split(/\s+/).includes('nav'));
  if (navItem) {
    const s = await readS(navItem.href);
    if (s) {
      const d = new DOMParser().parseFromString(s, 'text/html');
      const nav = Array.from(d.querySelectorAll('nav')).find(n => (n.getAttribute('epub:type') || '').includes('toc')) || d.querySelector('nav');
      if (nav) for (const a of Array.from(nav.querySelectorAll('a'))) {
        const p = resolvePath(navItem.href, a.getAttribute('href')); const t = a.textContent.replace(/\s+/g, ' ').trim();
        if (t) { tocList.push({ p, t, lvl: (a.closest('ol') ? $$('ol', nav).filter(o => o.contains(a)).length : 1) }); if (!tocMap[p]) tocMap[p] = t; }
      }
    }
  }
  if (!tocList.length) {
    const ncxId = (opf.getElementsByTagNameNS('*', 'spine')[0] || { getAttribute: () => null }).getAttribute('toc');
    const ncx = manifest[ncxId] || Object.values(manifest).find(m => m.type === 'application/x-dtbncx+xml');
    if (ncx) {
      const s = await readS(ncx.href);
      if (s) for (const np of Array.from(xmlDoc(s).getElementsByTagNameNS('*', 'navPoint'))) {
        const lab = np.getElementsByTagNameNS('*', 'text')[0], c = np.getElementsByTagNameNS('*', 'content')[0];
        if (!lab || !c) continue;
        let lvl = 0, x = np; while (x && x.localName === 'navPoint') { lvl++; x = x.parentNode; }
        const p = resolvePath(ncx.href, c.getAttribute('src')); const t = lab.textContent.replace(/\s+/g, ' ').trim();
        tocList.push({ p, t, lvl }); if (!tocMap[p]) tocMap[p] = t;
      }
    }
  }
  // chapters
  const chapters = []; const hrefToCh = {};
  for (let i = 0; i < spine.length; i++) {
    prog(0.05 + 0.9 * i / spine.length);
    const it = spine[i];
    if (!/html|xml/.test(it.type)) continue;
    const s = await readS(it.href); if (!s) continue;
    let d = new DOMParser().parseFromString(s, 'application/xhtml+xml');
    if (d.getElementsByTagName('parsererror').length) d = new DOMParser().parseFromString(s, 'text/html');
    const body = d.getElementsByTagNameNS('*', 'body')[0] || d.body; if (!body) continue;
    const imgs = {};
    for (const im of [...Array.from(body.getElementsByTagNameNS('*', 'img')), ...Array.from(body.getElementsByTagNameNS('*', 'image'))]) {
      const src0 = im.getAttribute('src') || im.getAttribute('href') || im.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
      const p = resolvePath(it.href, src0); if (imgs[p] !== undefined) continue;
      const f = fileOf(p); const m = manifest && Object.values(manifest).find(x => x.href === p);
      if (!f) { imgs[p] = null; continue; }
      const u8 = await f.async('uint8array');
      if (u8.length > 3e6) { imgs[p] = null; continue; }
      const type = (m && m.type) || (/\.png$/i.test(p) ? 'image/png' : /\.gif$/i.test(p) ? 'image/gif' : /\.svg$/i.test(p) ? 'image/svg+xml' : 'image/jpeg');
      imgs[p] = type === 'image/svg+xml' ? `data:${type};base64,${ab2b64(u8)}` : await shrinkImage(`data:${type};base64,${ab2b64(u8)}`, 900);
    }
    const out = document.createElement('div');
    cleanInto(body, out, imgs, it.href);
    const text = out.textContent.replace(/\s+/g, ' ').trim();
    const words = countWords(text);
    const hasImg = !!out.querySelector('img');
    if (!words && !hasImg) continue;
    if (!words && hasImg && coverItem && chapters.length === 0 && out.querySelectorAll('img').length === 1 && cover) continue; // skip cover-only page
    const h = out.querySelector('h1,h2,h3');
    const t = tocMap[it.href] || (h && h.textContent.replace(/\s+/g, ' ').trim().slice(0, 80)) || `Section ${chapters.length + 1}`;
    hrefToCh[it.href] = chapters.length;
    chapters.push({ title: t, html: out.innerHTML.replace(/\s{2,}/g, ' '), words });
  }
  const toc = [];
  for (const e of tocList) { const ch = hrefToCh[e.p]; if (ch !== undefined && !toc.some(x => x.ch === ch && x.t === e.t)) toc.push({ t: e.t, ch, lvl: Math.min(3, e.lvl || 1) }); }
  if (!toc.length) chapters.forEach((c, i) => toc.push({ t: c.title, ch: i, lvl: 1 }));
  prog(1);
  return { title, author, cover, chapters, toc };
}

/* ---------- PDF ---------- */
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';
function pageToParas(items) {
  const lines = []; let cur = null;
  for (const it of items) {
    if (!it.str && !it.hasEOL) continue;
    const x = it.transform[4], y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10;
    if (!cur || Math.abs(y - cur.y) > h * 0.55) { cur = { y, h, x, x2: x + it.width, t: '' }; lines.push(cur); }
    else if (it.str && x - cur.x2 > h * 0.15 && !/\s$/.test(cur.t) && !/^\s/.test(it.str)) cur.t += ' ';
    cur.t += it.str; cur.x2 = Math.max(cur.x2, x + (it.width || 0)); cur.h = Math.max(cur.h, h);
  }
  const L = lines.map(l => ({ ...l, t: l.t.replace(/\s+/g, ' ').trim() })).filter(l => l.t && !/^(\d{1,4}|page \d+( of \d+)?)$/i.test(l.t));
  if (!L.length) return [];
  const hs = L.map(l => l.h).sort((a, b) => a - b), medH = hs[Math.floor(hs.length / 2)];
  const gaps = []; for (let i = 1; i < L.length; i++) { const g = L[i - 1].y - L[i].y; if (g > 0) gaps.push(g); }
  gaps.sort((a, b) => a - b); const medG = gaps.length ? gaps[Math.floor(gaps.length / 2)] : medH * 1.4;
  const minX = Math.min(...L.map(l => l.x)); const maxW = Math.max(...L.map(l => l.x2 - l.x));
  const paras = []; let p = null;
  for (let i = 0; i < L.length; i++) {
    const l = L[i], prev = L[i - 1];
    const head = l.h > medH * 1.28 && l.t.length < 120;
    let brk = !p || head || (p && p.head);
    if (!brk && prev) {
      const g = prev.y - l.y;
      if (g > medG * 1.45 || g < 0) brk = true;
      else if (l.x > minX + medH * 0.9 && (prev.x2 - prev.x) > maxW * 0.6) brk = true;
      else if ((prev.x2 - prev.x) < maxW * 0.72 && /[.!?:"”’)]$/.test(prev.t)) brk = true;
    }
    if (brk) { p = { t: l.t, head }; paras.push(p); }
    else if (/[a-z]-$/.test(p.t) && /^[a-z]/.test(l.t)) p.t = p.t.slice(0, -1) + l.t;
    else p.t += ' ' + l.t;
  }
  return paras;
}
async function parsePdf(buf, prog) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf.slice(0)), isEvalSupported: false }).promise;
  const n = pdf.numPages;
  let title = '', author = '';
  try { const m = await pdf.getMetadata(); title = (m.info && m.info.Title) || ''; author = (m.info && m.info.Author) || ''; } catch (e) { }
  if (/^(untitled|microsoft word|document)/i.test(title) || /\.(docx?|pdf|html?|txt|rtf)$/i.test(title)) title = '';
  let cover = null;
  try {
    const pg = await pdf.getPage(1); const v0 = pg.getViewport({ scale: 1 }); const v = pg.getViewport({ scale: 360 / v0.width });
    const c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: ctx, viewport: v }).promise; cover = c.toDataURL('image/jpeg', 0.8);
  } catch (e) { }
  const pages = [];
  let totalWords = 0;
  for (let i = 1; i <= n; i++) {
    const pg = await pdf.getPage(i);
    const tc = await pg.getTextContent();
    const paras = pageToParas(tc.items);
    pages.push(paras); totalWords += paras.reduce((a, p) => a + countWords(p.t), 0);
    pg.cleanup();
    if (i % 3 === 0) { prog(0.05 + 0.85 * i / n); await sleep(0); }
  }
  const scanned = totalWords < Math.max(30, n * 8);
  // chapter starts
  let starts = [];
  try {
    const ol = await pdf.getOutline();
    if (ol && ol.length) for (const it of ol) {
      try { const dest = typeof it.dest === 'string' ? await pdf.getDestination(it.dest) : it.dest; if (!dest) continue; const pi = await pdf.getPageIndex(dest[0]); starts.push({ p: pi, t: it.title.trim() }); } catch (e) { }
    }
  } catch (e) { }
  starts = starts.filter((s, i, a) => s.p >= 0 && s.p < n && a.findIndex(x => x.p === s.p) === i).sort((a, b) => a.p - b.p);
  if (starts.length < 2) { starts = []; for (let p = 0; p < n; p += 10) starts.push({ p, t: `Pages ${p + 1}–${Math.min(n, p + 10)}` }); }
  else if (starts[0].p > 0) starts.unshift({ p: 0, t: 'Opening pages' });
  const ranges = [];
  const allText = pages.map(ps => ps.map(x => x.t).join(' ')).join(' ');
  const broken = brokenIndic(allText);
  starts.forEach((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].p : n;
    for (let a = s.p, k = 0; a < end; a += 20, k++) ranges.push({ a, b: Math.min(end, a + 20), t: k ? `${s.t} (${k + 1})` : s.t });
  });
  const built = buildPdfChapters(ranges, pages);
  prog(1);
  await pdf.destroy();
  const deva = (allText.match(/[\u0900-\u097F]/g) || []).length;
  return { title, author, cover, ...built, pdfPages: n, scanned, needsOcr: scanned || broken, ocrLang: deva > 50 ? 'mar' : null };
}
function buildPdfChapters(ranges, pages) {
  const chapters = [], toc = [], pageMap = new Array(pages.length);
  const EMPTY = 'No text on these pages. Switch to Original pages in Aa to see them.';
  for (const r of ranges) {
    let html = '', words = 0;
    for (let p = r.a; p < r.b; p++) {
      pageMap[p] = { ch: chapters.length, w: words };
      for (const para of (pages[p] || [])) {
        const e = esc(para.t);
        html += para.head ? `<h3 data-p="${p}">${e}</h3>` : `<p data-p="${p}">${e}</p>`;
        words += countWords(para.t);
      }
    }
    if (!words) { html = `<p class="ni" data-p="${r.a}" style="color:var(--rt2)">${EMPTY}</p>`; words = countWords(EMPTY); }
    toc.push({ t: r.t, ch: chapters.length, lvl: 1 });
    chapters.push({ title: r.t, html, words });
  }
  return { chapters, toc, pageMap };
}
function brokenIndic(t) {
  const deva = (t.match(/[\u0900-\u097F]/g) || []).length; if (deva < 300) return false;
  const virama = (t.match(/\u094D/g) || []).length;
  const leadI = (t.match(/(^|[\s“"‘'(])\u093F/g) || []).length;
  return virama / deva < 0.012 || leadI / deva > 0.002;
}

/* ---------- reader ---------- */
const R = { open: false, book: null, content: null, ch: 0, page: 0, pages: 1, spans: [], step: 0, colW: 0, G: 0, W: 0, H: 0, cols: 1, chrome: false, wpp: 250, pdf: null, origPage: 0 };
const flow = $('#flow'), pageBox = $('#pageBox'), reader = $('#reader');

async function openBook(id) {
  const b = books.find(x => x.id === id); if (!b) return;
  const content = await DB.get('content', id); if (!content) { toast('This book needs to be imported again'); return; }
  Object.assign(R, { open: true, book: b, content, chrome: false });
  b.opened = Date.now(); saveBook(b);
  reader.classList.remove('hidden');
  native('setImmersive', true); if (S.keepOn) native('keepScreenOn', true);
  applyReaderStyle();
  setChrome(true);
  lastAct = Date.now();
  const pos = b.pos || { ch: 0, w: 0 };
  if (b.ext === 'pdf' && (S.layout === 'original' || !textReady(b))) { await renderChapter(pos.ch, pos.w); await showOriginal(true); }
  else { $('#orig').classList.add('hidden'); await renderChapter(clamp(pos.ch, 0, content.chapters.length - 1), pos.w); }
}
function closeReader() {
  stopRun(true);
  savePos(true);
  R.open = false; reader.classList.add('hidden'); $('#orig').classList.add('hidden'); $('#orig').innerHTML = '';
  if (R.pdf) { R.pdf.destroy(); R.pdf = null; }
  flow.innerHTML = ''; R.spans = [];
  native('setImmersive', false); native('keepScreenOn', false); native('setBarColor', '#0E0E10');
  showTab(tab);
}
const THEMES = { dark: '#121214', black: '#000000', sepia: '#F2E8D6', light: '#FAF9F6' };
function applyReaderStyle() {
  reader.className = 'th-' + S.theme;
  native('setBarColor', THEMES[S.theme]);
  flow.classList.toggle('sans', S.font === 'sans');
  flow.classList.toggle('just', !!S.justify);
  flow.style.fontSize = S.size + 'px';
  flow.style.lineHeight = S.spacing;
}
function geometry() {
  const vw = innerWidth, vh = innerHeight;
  const land = vw > vh && vw >= 560;
  const mx = { s: 16, m: 26, l: 40 }[S.margin] + (land ? 18 : 0);
  const top = 60, bot = 46;
  pageBox.style.cssText = `left:${mx}px;right:${mx}px;top:${top}px;bottom:${bot}px`;
  R.W = vw - mx * 2; R.H = vh - top - bot; R.cols = land ? 2 : 1; R.G = land ? Math.max(48, mx * 2) : mx * 2;
  R.colW = (R.W - (R.cols - 1) * R.G) / R.cols; R.step = R.W + R.G;
  flow.style.width = R.W + 'px'; flow.style.height = R.H + 'px';
  flow.style.columnWidth = R.colW + 'px'; flow.style.columnGap = R.G + 'px'; flow.style.columnFill = 'auto';
  $$('img', flow).forEach(i => i.style.maxHeight = (R.H * 0.92) + 'px');
}
function measure() {
  const sw = flow.scrollWidth;
  const ncol = Math.max(1, Math.round((sw + R.G) / (R.colW + R.G)));
  R.pages = Math.max(1, Math.ceil(ncol / R.cols));
  const cw = R.book.chWords[R.ch] || 1;
  R.wpp = Math.max(30, cw / R.pages);
}
async function renderChapter(ch, w = 0, toEnd = false) {
  R.ch = ch;
  const c = R.content.chapters[ch];
  flow.classList.remove('anim', 'dim');
  flow.style.transform = 'translateX(0)';
  const lead = /^\s*(<div>\s*)*<h[1-3]/.test(c.html);
  flow.innerHTML = (lead ? '' : `<p class="ch-title ni">${esc(c.title)}</p>`) + c.html;
  wrapWords(flow);
  geometry();
  if (document.fonts && document.fonts.status !== 'loaded') { try { await document.fonts.ready; } catch (e) { } }
  measure();
  const p = toEnd ? R.pages - 1 : (w > 0 ? pageOfWord(Math.min(w, R.spans.length - 1)) : 0);
  goPage(p, false);
}
function wrapWords(root) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = []; let n; while ((n = tw.nextNode())) if (/\S/.test(n.data) && !n.parentNode.closest('.ch-title')) nodes.push(n);
  for (const t of nodes) {
    const parts = t.data.split(/(\s+)/); const f = document.createDocumentFragment();
    for (const p of parts) { if (!p) continue; if (/^\s+$/.test(p)) f.appendChild(document.createTextNode(p)); else { const e = document.createElement('w'); e.textContent = p; f.appendChild(e); } }
    t.parentNode.replaceChild(f, t);
  }
  R.spans = Array.from(root.getElementsByTagName('w'));
}
function pageOfEl(el) { const r = el.getBoundingClientRect(), f = flow.getBoundingClientRect(); return Math.max(0, Math.floor((r.left - f.left + 2) / R.step)); }
function pageOfWord(i) { if (!R.spans.length) return 0; return clamp(pageOfEl(R.spans[clamp(i, 0, R.spans.length - 1)]), 0, R.pages - 1); }
function firstWordOf(page) {
  const s = R.spans; if (!s.length) return 0;
  let lo = 0, hi = s.length - 1, ans = s.length;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (pageOfEl(s[m]) >= page) { ans = m; hi = m - 1; } else lo = m + 1; }
  return ans;
}
function goPage(p, anim = true) {
  R.page = clamp(p, 0, R.pages - 1);
  flow.classList.toggle('anim', anim && S.anim);
  flow.style.transform = `translateX(${-R.page * R.step}px)`;
  updateFoot(); savePos();
}
async function nextPage() {
  lastAct = Date.now();
  if (R.page < R.pages - 1) { goPage(R.page + 1); return true; }
  if (R.ch < R.content.chapters.length - 1) { await renderChapter(R.ch + 1, 0); return true; }
  finishBook(); return false;
}
async function prevPage() {
  lastAct = Date.now();
  if (R.page > 0) { goPage(R.page - 1); return; }
  if (R.ch > 0) await renderChapter(R.ch - 1, 0, true);
}
function wordsBefore(ch) { let s = 0; for (let i = 0; i < ch; i++) s += R.book.chWords[i] || 0; return s; }
function curWord() { return firstWordOf(R.page); }
function bookPos() {
  const w = wordsBefore(R.ch) + Math.min(curWord(), R.book.chWords[R.ch] || 0);
  const total = R.book.words || 1;
  const totalPages = Math.max(1, Math.round(total / R.wpp));
  const page = clamp(Math.floor(w / R.wpp) + 1, 1, totalPages);
  return { w, total, frac: clamp(w / total, 0, 1), page, totalPages };
}
function updateFoot() {
  if (!R.book) return;
  const bp = bookPos();
  if (R.ch === R.content.chapters.length - 1 && R.page === R.pages - 1) { bp.page = bp.totalPages; bp.frac = 1; }
  $('#pillT').textContent = `p. ${bp.page} of ${bp.totalPages}`;
  $('#footC').textContent = `${bp.page} / ${bp.totalPages}`;
  const left = Math.max(0, (R.book.chWords[R.ch] || 0) - curWord());
  $('#footL').textContent = left > 0 ? `${fmtMin(Math.round(left / (S.wpm || 230)))} left in chapter` : '';
  $('#footR').textContent = Math.round(bp.frac * 100) + '%';
  $('#footBar').style.width = (bp.frac * 100) + '%';
  const marked = (R.book.bookmarks || []).some(m => m.ch === R.ch && pageOfWord(m.w) === R.page);
  $('#rMark').innerHTML = marked ? IC.markOn : IC.mark;
}
let saveT;
function savePos(now) {
  if (!R.book) return;
  const doIt = () => {
    if (!R.open && !now) return;
    const bp = bookPos();
    R.book.pos = { ch: R.ch, w: curWord() };
    if (!R.book.completed) R.book.progress = bp.frac;
    saveBook(R.book);
  };
  clearTimeout(saveT); if (now) doIt(); else saveT = setTimeout(doIt, 600);
}
async function finishBook() {
  if (!R.book.completed) { R.book.completed = true; R.book.progress = 1; await saveBook(R.book); toast('Finished. Nicely done.'); }
}

/* chrome & gestures */
function setChrome(on) {
  R.chrome = on;
  $('#rTop').classList.toggle('off', !on);
  $('#rBottom').classList.toggle('off', !(on && !Run.on));
  $('#modeChipT').textContent = S.mode === 'manual' ? 'Manual • Choose a speed mode' : modeSummary();
  $('#startBtn').classList.toggle('hidden', S.mode === 'manual');
}
let tx = 0, ty = 0, tt = 0, swiped = false;
reader.addEventListener('touchstart', e => { if (e.target.closest('.rbar,#orig')) return; tx = e.touches[0].clientX; ty = e.touches[0].clientY; tt = Date.now(); swiped = false; }, { passive: true });
reader.addEventListener('touchend', e => {
  if (e.target.closest('.rbar,#orig') || Run.on || !$('#orig').classList.contains('hidden')) return;
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { swiped = true; if (dx < 0) nextPage(); else prevPage(); }
}, { passive: true });
reader.addEventListener('click', e => {
  lastAct = Date.now();
  if (e.target.closest('.rbar') || e.target.closest('#orig')) return;
  if (swiped) { swiped = false; return; }
  if (Run.on) { stopRun(); return; }
  const x = e.clientX / innerWidth;
  if (R.chrome) { setChrome(false); return; }
  if (x < 0.28) prevPage(); else if (x > 0.72) nextPage(); else setChrome(true);
});
$('#rBack').onclick = closeReader;
$('#rAa').onclick = aaSheet;
$('#rToc').onclick = tocSheet;
$('#pill').onclick = gotoSheet;
$('#modeChip').onclick = () => { if (S.mode === 'manual') modeSheet(); else speedSheet(); };
$('#startBtn').onclick = () => startRun();
$('#rMark').onclick = () => {
  const b = R.book; b.bookmarks = b.bookmarks || [];
  const i = b.bookmarks.findIndex(m => m.ch === R.ch && pageOfWord(m.w) === R.page);
  if (i >= 0) { b.bookmarks.splice(i, 1); toast('Bookmark removed'); }
  else {
    const w = curWord(); const snip = R.spans.slice(w, w + 12).map(s => s.textContent).join(' ');
    b.bookmarks.push({ ch: R.ch, w, snip, at: Date.now() }); toast('Bookmarked');
  }
  saveBook(b); updateFoot();
};
let rzT;
addEventListener('resize', () => {
  clearTimeout(rzT);
  rzT = setTimeout(() => {
    if (!R.open || !$('#orig').classList.contains('hidden')) { if (R.open) layoutOriginal(); return; }
    const w = R.book.pos ? R.book.pos.w : curWord(); const wasRun = Run.on; if (wasRun) stopRun(true);
    geometry(); measure(); goPage(pageOfWord(w), false);
  }, 160);
});

/* ---------- sheets in reader ---------- */
function aaSheet() {
  const isPdf = R.book.ext === 'pdf';
  const thLbl = { dark: ['Dark', '#121214', '#E4E0D8'], black: ['Black', '#000', '#C9C5BD'], sepia: ['Sepia', '#F2E8D6', '#3D2F20'], light: ['Light', '#FAF9F6', '#1D1D1F'] };
  openSheet(`<div class="sh-t"><h2>Text</h2></div>
    ${isPdf && !textReady(R.book) ? `<p class="note" style="background:var(--s2);padding:12px 14px;border-radius:12px">${ocrMsg(R.book)}</p>` : ''}
    ${isPdf ? `<div class="sec-t">Layout</div><div class="seg" style="margin-bottom:22px"><button data-lay="text" class="${S.layout !== 'original' ? 'on' : ''}">Reflow text</button><button data-lay="original" class="${S.layout === 'original' ? 'on' : ''}">Original pages</button></div>` : ''}
    <div class="sec-t">Theme</div>
    <div class="swatches" style="margin-bottom:22px">${Object.keys(thLbl).map(k => `<button class="sw ${S.theme === k ? 'on' : ''}" data-th="${k}" style="background:${thLbl[k][1]};color:${thLbl[k][2]}"><div>Aa<small>${thLbl[k][0]}</small></div></button>`).join('')}</div>
    <div class="sec-t">Size</div>
    <div class="box" style="padding:10px 14px"><div class="sl"><button class="ib" id="aMinus" style="font-size:15px">A</button><input type="range" id="aSize" min="14" max="30" step="1" value="${S.size}"><button class="ib" id="aPlus" style="font-size:23px">A</button></div></div>
    <div class="sec-t">Font</div>
    <div class="seg" style="margin-bottom:22px"><button data-f="serif" class="${S.font === 'serif' ? 'on' : ''}" style="font-family:var(--serif)">Literata</button><button data-f="sans" class="${S.font === 'sans' ? 'on' : ''}">Sans</button></div>
    <div class="sec-t">Line spacing</div>
    <div class="seg" style="margin-bottom:22px">${[[1.4, 'Compact'], [1.6, 'Normal'], [1.85, 'Relaxed']].map(o => `<button data-sp="${o[0]}" class="${S.spacing == o[0] ? 'on' : ''}">${o[1]}</button>`).join('')}</div>
    <div class="sec-t">Margins</div>
    <div class="seg" style="margin-bottom:22px">${[['s', 'Narrow'], ['m', 'Normal'], ['l', 'Wide']].map(o => `<button data-mg="${o[0]}" class="${S.margin === o[0] ? 'on' : ''}">${o[1]}</button>`).join('')}</div>
    <div class="sec-t">Rotation</div>
    <div class="seg" style="margin-bottom:22px">${[['auto', 'Auto'], ['portrait', 'Portrait'], ['landscape', 'Landscape']].map(o => `<button data-or="${o[0]}" class="${S.orient === o[0] ? 'on' : ''}">${o[1]}</button>`).join('')}</div>
    <div class="group" style="margin-bottom:6px"><div class="srow"><div class="lb">Justify text</div><button class="tg ${S.justify ? 'on' : ''}" id="aJust"></button></div><div class="srow"><div class="lb">Page turn animation</div><button class="tg ${S.anim ? 'on' : ''}" id="aAnim"></button></div></div>`, sh => {
    const relayout = () => { const w = curWord(); applyReaderStyle(); geometry(); measure(); goPage(pageOfWord(w), false); saveS(); };
    const rg = $('#aSize', sh); setRange(rg);
    rg.oninput = () => { setRange(rg); S.size = +rg.value; relayout(); };
    $('#aMinus', sh).onclick = () => { rg.value = S.size = clamp(S.size - 1, 14, 30); setRange(rg); relayout(); };
    $('#aPlus', sh).onclick = () => { rg.value = S.size = clamp(S.size + 1, 14, 30); setRange(rg); relayout(); };
    const segs = (attr, key, cast) => $$(`[data-${attr}]`, sh).forEach(b => b.onclick = () => { S[key] = cast ? cast(b.dataset[attr]) : b.dataset[attr]; $$(`[data-${attr}]`, sh).forEach(x => x.classList.toggle('on', x === b)); relayout(); });
    segs('f', 'font'); segs('sp', 'spacing', Number); segs('mg', 'margin');
    $$('[data-th]', sh).forEach(b => b.onclick = () => { S.theme = b.dataset.th; $$('[data-th]', sh).forEach(x => x.classList.toggle('on', x === b)); applyReaderStyle(); saveS(); });
    $$('[data-or]', sh).forEach(b => b.onclick = () => { S.orient = b.dataset.or; $$('[data-or]', sh).forEach(x => x.classList.toggle('on', x === b)); native('setOrientation', S.orient); saveS(); if (!isAndroid) toast('Rotation applies in the Android app'); });
    $$('[data-lay]', sh).forEach(b => b.onclick = async () => { if (b.dataset.lay === 'text' && !textReady(R.book)) { toast(ocrMsg(R.book)); return; } S.layout = b.dataset.lay; saveS(); closeSheet(); if (S.layout === 'original') await showOriginal(); else await showText(); });
    $('#aJust', sh).onclick = e => { S.justify = !S.justify; e.target.classList.toggle('on', S.justify); relayout(); };
    $('#aAnim', sh).onclick = e => { S.anim = !S.anim; e.target.classList.toggle('on', S.anim); saveS(); };
  });
}
function tocSheet() {
  const b = R.book; let which = 'toc';
  const draw = sh => {
    const marks = (b.bookmarks || []).slice().sort((x, y) => x.ch - y.ch || x.w - y.w);
    $('#tocBody', sh).innerHTML = which === 'toc'
      ? R.content.toc.map(e => `<button class="it ${e.ch === R.ch ? 'on' : ''}" data-ch="${e.ch}" style="padding-left:${4 + (e.lvl - 1) * 16}px"><span class="n">${esc(e.t)}</span></button>`).join('')
      : (marks.length ? marks.map((m, i) => `<button class="it" data-bm="${i}"><span class="n">${esc(m.snip || 'Bookmark')}…<small>${esc(R.content.chapters[m.ch] ? R.content.chapters[m.ch].title : '')}</small></span></button>`).join('') : '<p class="note" style="padding:20px 4px">Tap the bookmark icon on any page to save it here.</p>');
    $$('[data-ch]', sh).forEach(x => x.onclick = async () => { closeSheet(); await showText(true); await renderChapter(+x.dataset.ch, 0); });
    $$('[data-bm]', sh).forEach(x => x.onclick = async () => { const m = marks[+x.dataset.bm]; closeSheet(); await showText(true); await renderChapter(m.ch, m.w); });
  };
  openSheet(`<div class="sh-t"><h2>${esc(b.title)}</h2></div><div class="seg" style="margin-bottom:10px"><button data-w="toc" class="on">Contents</button><button data-w="bm">Bookmarks</button></div><div class="list-sh" id="tocBody"></div>`, sh => {
    $$('[data-w]', sh).forEach(x => x.onclick = () => { which = x.dataset.w; $$('[data-w]', sh).forEach(y => y.classList.toggle('on', y === x)); draw(sh); });
    draw(sh);
    const on = $('.it.on', sh); if (on) on.scrollIntoView({ block: 'center' });
  });
}
function gotoSheet() {
  if (!$('#orig').classList.contains('hidden')) {
    const n = R.book.pages;
    openSheet(`<div class="sh-t"><h2>Go to page</h2></div><div class="lbl"><span>Page</span><span class="sp"></span><b id="gP">${R.origPage + 1}</b><span>of ${n}</span></div><div class="box"><input type="range" id="gR" min="1" max="${n}" step="1" value="${R.origPage + 1}"></div><button class="primary" id="gGo">Go</button>`, sh => {
      const r = $('#gR', sh); setRange(r); r.oninput = () => { setRange(r); $('#gP', sh).textContent = r.value; };
      $('#gGo', sh).onclick = () => { closeSheet(); scrollToOrig(+r.value - 1); };
    }); return;
  }
  const bp = bookPos();
  openSheet(`<div class="sh-t"><h2>Go to page</h2></div><div class="lbl"><span>Page</span><span class="sp"></span><b id="gP">${bp.page}</b><span>of ${bp.totalPages}</span></div>
    <div class="box"><input type="range" id="gR" min="1" max="${bp.totalPages}" step="1" value="${bp.page}"><p class="note" id="gC" style="margin:8px 2px 0"></p></div><button class="primary" id="gGo">Go</button>`, sh => {
    const r = $('#gR', sh); setRange(r);
    const target = () => { const w = (+r.value - 1) * R.wpp; let acc = 0; for (let i = 0; i < R.book.chWords.length; i++) { if (acc + R.book.chWords[i] > w || i === R.book.chWords.length - 1) return { ch: i, w: Math.max(0, Math.round(w - acc)) }; acc += R.book.chWords[i]; } return { ch: 0, w: 0 }; };
    const upd = () => { setRange(r); $('#gP', sh).textContent = r.value; $('#gC', sh).textContent = R.content.chapters[target().ch].title; };
    r.oninput = upd; upd();
    $('#gGo', sh).onclick = async () => { const t = target(); closeSheet(); await renderChapter(t.ch, t.w); };
  });
}

/* ---------- original PDF pages ---------- */
let origObs = null;
async function showOriginal(initial) {
  if (!R.book || R.book.ext !== 'pdf') return;
  stopRun(true);
  const o = $('#orig');
  if (!R.pdf) {
    toast('Opening pages…');
    try { R.pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await getData(R.book)), isEvalSupported: false }).promise; }
    catch (e) { toast('Couldn\'t open the original pages'); return; }
  }
  o.classList.remove('hidden'); $('#rFoot').classList.add('hidden');
  const n = R.pdf.numPages;
  o.innerHTML = Array.from({ length: n }, (_, i) => `<div class="pp" data-i="${i}"><span class="pn">${i + 1}</span></div>`).join('');
  await layoutOriginal();
  if (origObs) origObs.disconnect();
  origObs = new IntersectionObserver(ents => ents.forEach(en => { if (en.isIntersecting) renderOrig(+en.target.dataset.i); }), { root: o, rootMargin: '600px 0px' });
  $$('.pp', o).forEach(p => origObs.observe(p));
  let target = 0;
  const pm = R.content.pageMap;
  if (pm) { const w = curWord(); for (let i = 0; i < pm.length; i++) if (pm[i] && (pm[i].ch < R.ch || (pm[i].ch === R.ch && pm[i].w <= w))) target = i; }
  scrollToOrig(target);
  o.onscroll = () => {
    const top = o.scrollTop + o.clientHeight * 0.35; let i = 0;
    for (const p of $$('.pp', o)) { if (p.offsetTop <= top) i = +p.dataset.i; else break; }
    if (i !== R.origPage) { R.origPage = i; $('#pillT').textContent = `p. ${i + 1} of ${n}`; savePosOrig(); }
    lastAct = Date.now();
  };
  o.onclick = () => setChrome(!R.chrome);
  $('#pillT').textContent = `p. ${target + 1} of ${n}`;
  setChrome(true);
}
async function layoutOriginal() {
  const o = $('#orig'); if (!R.pdf) return;
  const pg = await R.pdf.getPage(1); const v = pg.getViewport({ scale: 1 });
  const W = Math.min(innerWidth - 16, 900); const H = W * v.height / v.width;
  $$('.pp', o).forEach(p => { p.style.width = W + 'px'; p.style.height = H + 'px'; p.dataset.r = ''; const c = p.querySelector('canvas'); if (c) c.remove(); });
  $$('.pp', o).forEach(p => { const r = p.getBoundingClientRect(); if (r.bottom > -600 && r.top < innerHeight + 600) renderOrig(+p.dataset.i); });
}
async function renderOrig(i) {
  const p = $(`#orig .pp[data-i="${i}"]`); if (!p || p.dataset.r === '1' || !R.pdf) return; p.dataset.r = '1';
  try {
    const pg = await R.pdf.getPage(i + 1); const v0 = pg.getViewport({ scale: 1 });
    const sc = (p.clientWidth * Math.min(2, devicePixelRatio || 1)) / v0.width; const v = pg.getViewport({ scale: sc });
    const c = document.createElement('canvas'); c.width = v.width; c.height = v.height;
    await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
    p.insertBefore(c, p.firstChild);
  } catch (e) { p.dataset.r = ''; }
}
function scrollToOrig(i) { const p = $(`#orig .pp[data-i="${i}"]`); if (p) $('#orig').scrollTop = p.offsetTop - 70; R.origPage = i; }
function savePosOrig() {
  const pm = R.content.pageMap; const m = pm && pm[R.origPage];
  if (m) { R.book.pos = { ch: m.ch, w: m.w }; if (!R.book.completed) R.book.progress = (wordsBefore(m.ch) + m.w) / (R.book.words || 1); }
  if (!textReady(R.book) && !R.book.completed) R.book.progress = (R.origPage + 1) / R.book.pages;
  clearTimeout(saveT); saveT = setTimeout(() => saveBook(R.book), 600);
}
async function showText(silent) {
  if ($('#orig').classList.contains('hidden')) return;
  if (!textReady(R.book)) { if (!silent) toast(ocrMsg(R.book)); return; }
  $('#orig').classList.add('hidden'); $('#rFoot').classList.remove('hidden');
  const pm = R.content.pageMap; const m = pm && pm[R.origPage];
  if (!silent && m) await renderChapter(m.ch, m.w);
  setChrome(false);
}

/* ---------- speed modes ---------- */
const MODES = {
  manual: { n: 'Manual page turning', d: 'Classic reading at your own pace, with manual page turning.', ic: IC.manual },
  rsvp: { n: 'RSVP', b: ['Max. speed', 'b-coral'], d: 'Words change in a fixed spot, stopping subvocalization.', ic: IC.rsvp },
  hl: { n: 'Highlighting', b: ['No regressions', 'b-ac'], d: 'Guides your eyes forward to keep you from rereading lines.', ic: IC.hl },
  dot: { n: 'Green dot', b: ['Wide focus', 'b-green'], d: 'Keeps your gaze at the center of the line to take in text with peripheral vision.', ic: IC.dot },
  auto: { n: 'Auto page-turn', b: ['Steady pace', 'b-amber'], d: 'Pages turn automatically based on your WPM.', ic: IC.auto },
};
function modeSummary() {
  const m = S.mode; if (m === 'manual') return 'Manual';
  if (m === 'hl') return `${S.hlStyle === 'blocks' ? 'Line highlighting • Lines: ' + S.hlLines : 'Word highlighting'} • ${S.wpm} wpm`;
  if (m === 'dot') return `Green dot • Lines: ${S.dotLines} • ${S.wpm} wpm`;
  return `${MODES[m].n} • ${S.wpm} wpm`;
}
function zone(w) { return w < 260 ? ['Comfortable', 'b-green'] : w < 400 ? ['Fast', 'b-amber'] : w < 600 ? ['Very fast', 'b-coral'] : ['Skimming', 'b-coral']; }
function modeSheet(after) {
  let pick = S.mode;
  openSheet(`<div class="sh-t"><h2>Reading mode</h2></div><div class="modes">${Object.keys(MODES).map(k => { const m = MODES[k]; return `<button class="mode ${k === pick ? 'on' : ''}" data-m="${k}"><div class="mi">${m.ic}</div><div class="mt"><b>${m.n}${m.b ? `<span class="badge ${m.b[1]}">${m.b[0]}</span>` : ''}</b><span>${m.d}</span></div>${k === pick ? `<div class="ck">${IC.check}</div>` : ''}</button>`; }).join('')}</div><button class="primary" id="mGo">Choose mode</button>`, sh => {
    $$('[data-m]', sh).forEach(b => b.onclick = () => { pick = b.dataset.m; $$('[data-m]', sh).forEach(x => { x.classList.toggle('on', x === b); const ck = $('.ck', x); if (ck) ck.remove(); }); b.insertAdjacentHTML('beforeend', `<div class="ck">${IC.check}</div>`); });
    $('#mGo', sh).onclick = () => {
      S.mode = pick; saveS(); closeSheet();
      if (pick !== 'manual' && !$('#orig').classList.contains('hidden') && textReady(R.book)) { S.layout = 'text'; saveS(); showText(); }
      setChrome(true);
      if (pick !== 'manual') setTimeout(speedSheet, 280);
      if (after) after();
    };
  });
}
function speedSheet() {
  if (S.mode === 'manual') { modeSheet(); return; }
  const m = S.mode; let wpm = S.wpm, hlStyle = S.hlStyle, hlLines = S.hlLines, dotLines = S.dotLines, adaptive = S.adaptive;
  openSheet(`<div class="sh-t"><h2><span class="dot" style="${m === 'dot' ? 'background:var(--green)' : ''}"></span>${MODES[m].n}</h2><button class="link" id="sChg">Change mode</button></div>
    ${m === 'hl' ? `<div class="seg" style="margin-bottom:24px;height:54px;border-radius:27px;padding:5px"><button data-hs="classic" style="border-radius:22px;font-size:16px">Classic</button><button data-hs="blocks" style="border-radius:22px;font-size:16px">Blocks</button></div>` : ''}
    <div class="lbl"><span>Speed</span><span class="sp"></span><span class="badge" id="sZone"></span><b id="sVal"></b></div>
    <div class="box"><div class="sl"><button class="ib" id="sMinus"><svg class="i" viewBox="0 0 24 24" style="stroke-width:2.6"><path d="M6 12h12"/></svg></button><input type="range" id="sR" min="100" max="900" step="10"><button class="ib" id="sPlus"><svg class="i" viewBox="0 0 24 24" style="stroke-width:2.6"><path d="M12 6v12M6 12h12"/></svg></button></div>
      <div class="presets">${[200, 240, 300, 400].map(v => `<button data-pv="${v}">${v}</button>`).join('')}</div></div>
    <div id="sExtra"></div>
    <button class="primary" id="sApply">Apply</button>`, sh => {
    const r = $('#sR', sh);
    const upd = () => {
      r.value = wpm; setRange(r); $('#sVal', sh).textContent = wpm + ' wpm';
      const z = zone(wpm); const zb = $('#sZone', sh); zb.textContent = z[0]; zb.className = 'badge ' + z[1];
      $$('[data-pv]', sh).forEach(b => b.classList.toggle('on', +b.dataset.pv === wpm));
      $$('[data-hs]', sh).forEach(b => b.classList.toggle('on', b.dataset.hs === hlStyle));
      let ex = '';
      if (m === 'hl' && hlStyle === 'blocks') ex = `<div class="sec-t" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--t2)">Lines per phrase</div><div class="seg" style="margin-bottom:24px;height:54px;border-radius:27px;padding:5px">${[1, 3, 5].map(v => `<button data-hl="${v}" class="${hlLines === v ? 'on' : ''}" style="border-radius:22px;font-size:16px">${v}</button>`).join('')}</div>`;
      if (m === 'dot') ex = `<div class="sec-t" style="text-transform:none;letter-spacing:0;font-size:15px;color:var(--t2)">Lines per fixation</div><div class="seg" style="margin-bottom:24px;height:54px;border-radius:27px;padding:5px">${[3, 5, 7, 9].map(v => `<button data-dl="${v}" class="${dotLines === v ? 'on' : ''}" style="border-radius:22px;font-size:16px">${v}</button>`).join('')}</div>`;
      if (m === 'rsvp' || (m === 'hl' && hlStyle === 'classic')) ex = `<div class="group"><div class="srow"><div class="lb">Adaptive pacing<small>Pauses a little longer on long words, numbers and sentence ends</small></div><button class="tg ${adaptive ? 'on' : ''}" id="sAd"></button></div></div>`;
      $('#sExtra', sh).innerHTML = ex;
      $$('[data-hl]', sh).forEach(b => b.onclick = () => { hlLines = +b.dataset.hl; upd(); });
      $$('[data-dl]', sh).forEach(b => b.onclick = () => { dotLines = +b.dataset.dl; upd(); });
      const ad = $('#sAd', sh); if (ad) ad.onclick = () => { adaptive = !adaptive; upd(); };
    };
    r.oninput = () => { wpm = +r.value; upd(); };
    $('#sMinus', sh).onclick = () => { wpm = clamp(wpm - 10, 100, 900); upd(); };
    $('#sPlus', sh).onclick = () => { wpm = clamp(wpm + 10, 100, 900); upd(); };
    $$('[data-pv]', sh).forEach(b => b.onclick = () => { wpm = +b.dataset.pv; upd(); });
    $$('[data-hs]', sh).forEach(b => b.onclick = () => { hlStyle = b.dataset.hs; upd(); });
    $('#sChg', sh).onclick = () => { closeSheet(); setTimeout(() => modeSheet(), 260); };
    $('#sApply', sh).onclick = () => { Object.assign(S, { wpm, hlStyle, hlLines, dotLines, adaptive }); saveS(); closeSheet(); setChrome(R.chrome); };
    upd();
  });
}

const Run = { on: false, t: null, i: 0, words: 0, start: 0, block: 0, lines: [] };
function baseDelay() { return 60000 / S.wpm; }
function wordDelay(w) {
  const b = baseDelay(); if (!S.adaptive) return b;
  let f = 1; const c = w.replace(/[^\p{L}\p{N}]/gu, '');
  if (c.length > 8) f += 0.3; if (c.length > 12) f += 0.2;
  if (/\d/.test(w)) f += 0.4;
  if (/[.!?;:]["”’)]?$/.test(w)) f += 0.9; else if (/[,—–]["”’)]?$/.test(w)) f += 0.4;
  return b * f;
}
async function startRun() {
  if (S.mode === 'manual') return;
  if (!textReady(R.book)) { toast(ocrMsg(R.book)); return; }
  if (!$('#orig').classList.contains('hidden')) { S.layout = 'text'; saveS(); await showText(); }
  Run.on = true; Run.words = 0; Run.start = Date.now(); native('ocrPause', true);
  Run.i = curWord(); Run.block = -1;
  setChrome(false); $('#rBottom').classList.add('off');
  native('keepScreenOn', true);
  if (S.mode === 'rsvp') { $('#rsvp').classList.remove('hidden'); rsvpStep(); }
  else if (S.mode === 'hl' && S.hlStyle === 'classic') hlWordStep();
  else if (S.mode === 'hl' || S.mode === 'dot') { Run.lines = linesOf(R.page); Run.block = 0; blockStep(); }
  else if (S.mode === 'auto') autoStep();
}
function stopRun(silent) {
  if (!Run.on) return;
  Run.on = false; clearTimeout(Run.t); native('ocrPause', false);
  const ab = $('#autoBar'); ab.style.transition = 'none'; ab.style.width = '0';
  $('#dot').classList.add('hidden'); flow.classList.remove('dim');
  $$('w.cur, w.lit', flow).forEach(w => w.classList.remove('cur', 'lit'));
  if (S.mode === 'rsvp') { $('#rsvp').classList.add('hidden'); const p = pageOfWord(Run.i); if (p !== R.page) goPage(p, false); }
  if (!S.keepOn) native('keepScreenOn', false);
  const mins = (Date.now() - Run.start) / 60000;
  dayRec(today()).words += Run.words; saveST();
  setChrome(true);
  if (!silent && Run.words >= 200 && mins > 0.4) coach(Math.round(Run.words / mins));
}
async function advanceChapter() {
  if (R.ch >= R.content.chapters.length - 1) { stopRun(); finishBook(); return false; }
  await renderChapter(R.ch + 1, 0); Run.i = 0; return true;
}
function rsvpStep() {
  if (!Run.on) return;
  if (Run.i >= R.spans.length) { advanceChapter().then(ok => { if (ok && Run.on) rsvpStep(); }); return; }
  const w = R.spans[Run.i].textContent;
  const cl = clusters(w);
  const letters = cl.filter(x => /[\p{L}\p{N}]/u.test(x)).length;
  const o = letters <= 1 ? 0 : letters <= 5 ? 1 : letters <= 9 ? 2 : letters <= 13 ? 3 : 4;
  let k = 0, seen = -1; for (; k < cl.length; k++) { if (/[\p{L}\p{N}]/u.test(cl[k])) seen++; if (seen === o) break; } if (k >= cl.length) k = 0;
  const wd = $('#rsvp .word'); wd.children[0].textContent = cl.slice(0, k).join(''); wd.children[1].textContent = cl[k] || ''; wd.children[2].textContent = cl.slice(k + 1).join('');
  Run.words++; const d = wordDelay(w); Run.i++;
  if (Run.i % 25 === 0) { R.book.pos = { ch: R.ch, w: Run.i }; savePosQuiet(); }
  Run.t = setTimeout(rsvpStep, d);
}
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
function clusters(w) {
  const raw = SEG ? Array.from(SEG.segment(w), x => x.segment) : Array.from(w);
  const out = [];
  for (const c of raw) {
    const prev = out[out.length - 1];
    if (prev && (/[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0BCD\u0C4D\u0CCD\u0D4D\u200D]$/.test(prev) || /^[\p{M}\u200C\u200D]/u.test(c))) out[out.length - 1] = prev + c;
    else out.push(c);
  }
  return out;
}
function savePosQuiet() { if (!R.book.completed) R.book.progress = (wordsBefore(R.ch) + Run.i) / (R.book.words || 1); clearTimeout(saveT); saveT = setTimeout(() => saveBook(R.book), 800); updateFootFromRun(); }
function updateFootFromRun() { const w = wordsBefore(R.ch) + Run.i; $('#footR').textContent = Math.round(w / (R.book.words || 1) * 100) + '%'; }
function hlWordStep() {
  if (!Run.on) return;
  if (Run.i >= R.spans.length) { advanceChapter().then(ok => { if (ok && Run.on) hlWordStep(); }); return; }
  const prev = R.spans[Run.i - 1]; if (prev) prev.classList.remove('cur');
  const el = R.spans[Run.i]; el.classList.add('cur');
  const p = pageOfEl(el); if (p !== R.page) goPage(p);
  Run.words++; Run.i++;
  Run.t = setTimeout(hlWordStep, wordDelay(el.textContent));
}
function linesOf(page) {
  const a = firstWordOf(page), b = firstWordOf(page + 1);
  const f = flow.getBoundingClientRect(); const lines = []; let cur = null;
  for (let i = a; i < b && i < R.spans.length; i++) {
    const r = R.spans[i].getBoundingClientRect();
    const col = Math.floor((r.left - f.left - page * R.step) / (R.colW + R.G) + 0.001);
    if (!cur || cur.col !== col || Math.abs(r.top - cur.top) > r.height * 0.5) { cur = { col, top: r.top, bot: r.bottom, a: i, b: i + 1 }; lines.push(cur); }
    else { cur.b = i + 1; cur.bot = Math.max(cur.bot, r.bottom); }
  }
  return lines;
}
function blockStep() {
  if (!Run.on) return;
  const N = S.mode === 'dot' ? S.dotLines : S.hlLines;
  const L = Run.lines; const k = Run.block * N;
  if (k >= L.length) {
    nextPage().then(ok => { if (!ok || !Run.on) { if (Run.on) stopRun(); return; } Run.lines = linesOf(R.page); Run.block = 0; if (!Run.lines.length) { stopRun(); return; } blockStep(); });
    return;
  }
  const blk = L.slice(k, k + N); const a = blk[0].a, b = blk[blk.length - 1].b;
  $$('w.lit', flow).forEach(w => w.classList.remove('lit'));
  if (S.mode === 'hl') { flow.classList.add('dim'); for (let i = a; i < b; i++) R.spans[i].classList.add('lit'); }
  else {
    const pb = pageBox.getBoundingClientRect(); const d = $('#dot'); d.classList.remove('hidden');
    const colX = pb.left + blk[0].col * (R.colW + R.G) + R.colW / 2;
    const mid = blk[Math.floor((blk.length - 1) / 2)], nx = blk[Math.floor((blk.length - 1) / 2) + 1];
    const midY = blk.length === 1 ? mid.bot + 3 : (mid.bot + nx.top) / 2 + 2;
    d.style.left = colX + 'px'; d.style.top = midY + 'px';
  }
  let ms = 0; for (let i = a; i < b; i++) ms += S.adaptive ? wordDelay(R.spans[i].textContent) * 0.85 : baseDelay();
  Run.words += b - a; Run.i = b; Run.block++;
  Run.t = setTimeout(blockStep, ms);
}
function autoStep() {
  if (!Run.on) return;
  const a = firstWordOf(R.page), b = firstWordOf(R.page + 1); const n = Math.max(1, b - a);
  const ms = n * baseDelay();
  const ab = $('#autoBar'); ab.style.transition = 'none'; ab.style.width = '0'; void ab.offsetWidth;
  ab.style.transition = `width ${ms}ms linear`; ab.style.width = '100%';
  Run.t = setTimeout(async () => { Run.words += n; const ok = await nextPage(); if (ok && Run.on) autoStep(); else if (Run.on) stopRun(); }, ms);
}
function coach(actual) {
  let pick = null;
  openSheet(`<div class="sh-t"><h2>Session check</h2></div>
    <div class="kv"><div><span>Words</span><b>${Run.words}</b></div><div><span>Speed</span><b>${actual} wpm</b></div><div><span>Setting</span><b>${S.wpm}</b></div></div>
    <p class="note" style="margin-bottom:8px">How much of that did you take in?</p>
    <div class="ask"><button data-c="1">Most of it</button><button data-c="0.6">Some of it</button><button data-c="0.3">Very little</button></div>
    <div id="cOut"></div>`, sh => {
    $$('[data-c]', sh).forEach(b => b.onclick = () => {
      pick = +b.dataset.c; $$('[data-c]', sh).forEach(x => x.classList.toggle('on', x === b));
      const next = pick === 1 ? Math.round(S.wpm * 1.08 / 10) * 10 : pick === 0.6 ? S.wpm : Math.max(100, Math.round(S.wpm * 0.85 / 10) * 10);
      ST.sessions.push({ d: today(), wpm: actual, comp: pick, mode: S.mode }); ST.sessions = ST.sessions.slice(-200); saveST();
      const msg = pick === 1 ? `Good. Try ${next} wpm next time to stretch a little.` : pick === 0.6 ? `Stay at ${S.wpm} wpm until it feels easy.` : `Ease off to ${next} wpm. Understanding comes first.`;
      $('#cOut', sh).innerHTML = `<p class="note">${msg}</p>` + (next !== S.wpm ? `<button class="primary" id="cSet">Set speed to ${next} wpm</button><button class="secondary" id="cKeep">Keep ${S.wpm} wpm</button>` : `<button class="primary" id="cKeep">Done</button>`);
      const s = $('#cSet', sh); if (s) s.onclick = () => { S.wpm = next; saveS(); closeSheet(); setChrome(R.chrome); toast(`Speed set to ${next} wpm`); };
      $('#cKeep', sh).onclick = closeSheet;
    });
  });
}

/* ---------- time tracking ---------- */
let lastAct = Date.now();
['touchstart', 'keydown', 'wheel'].forEach(ev => addEventListener(ev, () => lastAct = Date.now(), { passive: true }));
setInterval(() => {
  if (!R.open || document.hidden) return;
  if (Run.on || Date.now() - lastAct < 120000) { dayRec(today()).sec += 5; if (Math.random() < 0.25) saveST(); }
}, 5000);

/* ---------- progress ---------- */
function streak() {
  const goal = S.goal * 60; let n = 0; const d = new Date();
  if ((ST.days[today(d)] || {}).sec >= goal) n++;
  for (;;) { d.setDate(d.getDate() - 1); if ((ST.days[today(d)] || {}).sec >= goal) n++; else break; }
  return n;
}
function renderProgress() {
  const goal = S.goal * 60, t = dayRec(today()).sec, f = clamp(t / goal, 0, 1);
  const st = streak(); const C = 2 * Math.PI * 42;
  const days = []; const d = new Date(); d.setDate(d.getDate() - 6);
  for (let i = 0; i < 7; i++) { days.push({ k: today(d), l: 'SMTWTFS'[d.getDay()], s: (ST.days[today(d)] || {}).sec || 0 }); d.setDate(d.getDate() + 1); }
  const mx = Math.max(goal, ...days.map(x => x.s));
  const totSec = Object.values(ST.days).reduce((a, x) => a + (x.sec || 0), 0);
  const words = Object.values(ST.days).reduce((a, x) => a + (x.words || 0), 0);
  const ss = ST.sessions.slice(-10); const eff = ss.length ? Math.round(ss.reduce((a, s) => a + s.wpm * s.comp, 0) / ss.length) : null;
  const done = books.filter(b => b.completed).length;
  const left = Math.max(0, Math.ceil((goal - t) / 60));
  $('#sc-progress').innerHTML = `<div class="hdr"><h1>Progress</h1></div>
    <div class="stat-hero"><div class="ring"><svg viewBox="0 0 96 96"><circle cx="48" cy="48" r="42" stroke="var(--s3)" stroke-width="8" fill="none"/><circle cx="48" cy="48" r="42" stroke="var(--ac)" stroke-width="8" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - f)}" opacity="${f > 0.01 ? 1 : 0}"/></svg><div class="c"><div><b>${Math.floor(t / 60)}</b><span>of ${S.goal} min</span></div></div></div>
      <div><h3>${f >= 1 ? 'Goal done for today' : t > 0 ? `${left} min to go` : 'Today\'s reading'}</h3><p>${f >= 1 ? 'Your streak is safe. Anything more is a bonus.' : 'A few pages now keeps the habit going.'}</p></div></div>
    <div class="tiles"><div class="tile"><span>Streak</span><b>${st}<small>${st === 1 ? 'day' : 'days'}</small></b></div><div class="tile"><span>Effective speed</span><b>${eff ? eff + '<small>wpm</small>' : '–'}</b></div>
      <div class="tile"><span>Time read</span><b>${totSec >= 3600 ? (totSec / 3600).toFixed(1) + '<small>h</small>' : Math.round(totSec / 60) + '<small>min</small>'}</b></div><div class="tile"><span>Books finished</span><b>${done}</b></div></div>
    <div class="week"><h4>Last 7 days</h4><div class="bars">${days.map((x, i) => `<div class="${i === 6 ? 'today' : ''}"><i class="${x.s >= goal ? 'met' : ''}" style="height:${Math.max(4, x.s / mx * 100)}%"></i><span>${x.l}</span></div>`).join('')}</div></div>
    ${words ? `<p class="note" style="text-align:center">${words.toLocaleString()} words read in speed modes</p>` : `<p class="note" style="text-align:center">Effective speed = your speed × how much you took in.<br>It shows up after your first speed-mode session.</p>`}`;
}

/* ---------- settings ---------- */
function renderSettings() {
  const el = $('#sc-settings');
  el.innerHTML = `<div class="hdr"><h1>Settings</h1></div>
    <div class="sec-t">Habit</div>
    <div class="group"><div class="srow" style="flex-wrap:wrap"><div class="lb">Daily goal<small>Counts toward your streak</small></div><div class="seg" style="width:100%">${[5, 10, 15, 20, 30].map(v => `<button data-g="${v}" class="${S.goal === v ? 'on' : ''}">${v} min</button>`).join('')}</div></div></div>
    <div class="sec-t">Reading</div>
    <div class="group">
      <div class="srow" style="flex-wrap:wrap"><div class="lb">Screen rotation</div><div class="seg" style="width:100%">${[['auto', 'Auto'], ['portrait', 'Portrait'], ['landscape', 'Landscape']].map(o => `<button data-or="${o[0]}" class="${S.orient === o[0] ? 'on' : ''}">${o[1]}</button>`).join('')}</div></div>
      <div class="srow"><div class="lb">Keep screen on while reading</div><button class="tg ${S.keepOn ? 'on' : ''}" id="tKeep"></button></div>
      <div class="srow"><div class="lb">Reading mode<small>${MODES[S.mode].n}${S.mode !== 'manual' ? ' • ' + S.wpm + ' wpm' : ''}</small></div><span style="color:var(--t3);font-size:13px">Change it from the reader</span></div>
    </div>
    <div class="sec-t">Data</div>
    <div class="group"><div class="srow"><div class="lb">Reset progress stats<small>Books and bookmarks stay</small></div><button class="link danger" id="tReset">Reset</button></div></div>
    <p class="note" style="text-align:center;color:var(--t3)">Read.ly v${VERSION}</p>`;
  $$('[data-g]', el).forEach(b => b.onclick = () => { S.goal = +b.dataset.g; saveS(); renderSettings(); });
  $$('[data-or]', el).forEach(b => b.onclick = () => { S.orient = b.dataset.or; saveS(); native('setOrientation', S.orient); renderSettings(); });
  $('#tKeep', el).onclick = () => { S.keepOn = !S.keepOn; saveS(); renderSettings(); };
  $('#tReset', el).onclick = e => { if (!e.target.dataset.c) { e.target.dataset.c = 1; e.target.textContent = 'Tap to confirm'; return; } ST.days = {}; ST.sessions = []; saveST(); toast('Stats reset'); renderSettings(); };
}

/* ---------- OCR (offline, for scanned PDFs and broken Indic text layers) ---------- */
function textReady(b) {
  if (!b) return true;
  if (b.ocr) return b.ocr.state === 'done' || (b.ocr.state === 'failed' && !b.scanned);
  return !b.scanned;
}
const ocrActive = b => !!(b.ocr && b.ocr.state !== 'done' && b.ocr.state !== 'failed');
const ocrPct = b => Math.floor(100 * (b.ocr ? b.ocr.done : 0) / Math.max(1, b.pages || 1));
const ocrMsg = b => ocrActive(b) ? `Preparing text: ${ocrPct(b)}%. Speed modes unlock when it's done.` : 'This PDF has no usable text, so only original pages are available.';
const OCRK = { worker: null, lang: null, busy: false, lastUi: 0 };
function loadScript(src) { return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Failed to load ' + src)); document.head.appendChild(s); }); }
async function blobUrl(path) { const r = await fetch(path); if (!r.ok) throw new Error('Missing ' + path); return URL.createObjectURL(await r.blob()); }
function simdOK() { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch (e) { return false; } }
function kv(op, key, val) {
  return new Promise((res, rej) => {
    const q = indexedDB.open('keyval-store'); q.onupgradeneeded = () => q.result.createObjectStore('keyval');
    q.onsuccess = () => { const d = q.result; const t = d.transaction('keyval', op === 'get' ? 'readonly' : 'readwrite'); const st = t.objectStore('keyval'); const r = op === 'get' ? st.get(key) : st.put(val, key); t.oncomplete = () => { d.close(); res(r.result); }; t.onerror = () => { d.close(); rej(t.error); }; };
    q.onerror = () => rej(q.error);
  });
}
async function seedLang(l) {
  if (await kv('get', `./${l}.traineddata`)) return;
  const r = await fetch(`lib/ocr/${l}.traineddata`); if (!r.ok) throw new Error('Missing language data');
  await kv('set', `./${l}.traineddata`, new Uint8Array(await r.arrayBuffer()));
}
async function getOcr(lang) {
  if (OCRK.worker && OCRK.lang === lang) return OCRK.worker;
  if (OCRK.worker) { try { await OCRK.worker.terminate(); } catch (e) { } OCRK.worker = null; }
  await loadScript('lib/ocr/tesseract.min.js');
  for (const l of lang.split('+')) { try { await seedLang(l); } catch (e) { console.warn(e); } }
  const wp = await blobUrl('lib/ocr/worker.min.js');
  const core = await blobUrl('lib/ocr/' + (simdOK() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js'));
  OCRK.worker = await Tesseract.createWorker(lang, 1, { workerPath: wp, corePath: core + '#core.js', langPath: location.origin + '/lib/ocr', gzip: false, workerBlobURL: false });
  OCRK.lang = lang; return OCRK.worker;
}
function ocrParas(text) {
  const out = [];
  for (const block of text.split(/\n\s*\n/)) {
    const lines = block.split('\n').map(l => l.trim()).filter(l => l && !/^[\s\d०-९.,\-–—|•*]+$/.test(l));
    if (!lines.length) continue;
    let t = lines[0];
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i];
      if (/[a-z]-$/.test(t) && /^[a-z]/.test(l)) t = t.slice(0, -1) + l;
      else if (/[-–—]$/.test(t)) t += l;
      else t += ' ' + l;
    }
    if (t.replace(/[^\p{L}]/gu, '').length >= 2) out.push({ t, head: false });
  }
  return out;
}
async function renderForOcr(pdf, i) {
  const pg = await pdf.getPage(i + 1); const v0 = pg.getViewport({ scale: 1 });
  const v = pg.getViewport({ scale: Math.min(3, 1300 / v0.width) });
  const c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  await pg.render({ canvasContext: x, viewport: v }).promise; pg.cleanup();
  return c;
}
function ocrUi() {
  if (Date.now() - OCRK.lastUi < 4000) return; OCRK.lastUi = Date.now();
  if (!R.open && tab === 'library' && !$('#sheet').classList.contains('on')) renderLibrary();
}
async function ocrPump() {
  if (OCRK.busy) return; OCRK.busy = true;
  try { for (;;) { const b = books.find(ocrActive); if (!b) break; await ocrBook(b); } }
  finally { OCRK.busy = false; if (OCRK.worker) { try { await OCRK.worker.terminate(); } catch (e) { } OCRK.worker = null; OCRK.lang = null; } }
}
/* native ML Kit path (Android) */
const OCRN = {};
const hasNativeOcr = () => isAndroid && typeof window.Android.ocrStart === 'function';
function linesToParas(o) {
  if (!o || !o.lines) return [];
  let L = o.lines.map(x => ({ ...x, t: (x.t || '').replace(/\s+/g, ' ').trim() }))
    .filter(x => x.t && !/^[\s\d०-९.,\-–—|•*()]+$/.test(x.t));
  if (!L.length) return [];
  L.sort((a, b) => (Math.abs(a.top - b.top) < (a.b - a.top) * 0.5 ? a.l - b.l : a.top - b.top));
  const hs = L.map(x => x.b - x.top).sort((a, b) => a - b), h = hs[Math.floor(hs.length / 2)] || 20;
  const ls = L.map(x => x.l).sort((a, b) => a - b), minL = ls[Math.floor(ls.length * 0.1)];
  const rs = L.map(x => x.r).sort((a, b) => a - b), maxR = rs[Math.floor(rs.length * 0.9)];
  const span = Math.max(1, maxR - minL);
  const out = []; let p = null, prev = null;
  for (const x of L) {
    let brk = !p;
    if (!brk) {
      const gap = x.top - prev.b;
      if (gap > h * 0.9) brk = true;
      else if (x.l - minL > h * 0.7 && x.l - minL < span * 0.4) brk = true;
      else if (prev.r < maxR - span * 0.18 && /[.!?:"”’)।]$/.test(prev.t)) brk = true;
    }
    if (brk) { p = { t: x.t, head: false }; out.push(p); }
    else if (/[a-z]-$/.test(p.t) && /^[a-z]/.test(x.t)) p.t = p.t.slice(0, -1) + x.t;
    else if (/[-–—]$/.test(p.t)) p.t += x.t;
    else p.t += ' ' + x.t;
    prev = x;
  }
  return out.filter(q => q.t.replace(/[^\p{L}]/gu, '').length >= 2);
}
window.__ocrPage = (job, p, json) => {
  const j = OCRN[job]; if (!j) return;
  j.chain = j.chain.then(async () => {
    let o = null; try { o = JSON.parse(json); } catch (e) { }
    await DB.put('ocr', `${job}:${p}`, linesToParas(o));
    j.b.ocr.done = p + 1; j.b.ocr.state = 'running'; await saveBook(j.b); ocrUi();
  });
};
window.__ocrDone = (job, n, lang) => {
  const j = OCRN[job]; if (!j) return;
  j.chain = j.chain.then(async () => { delete OCRN[job]; j.b.ocr.lang = lang; j.b.pages = n; await rebuildFromOcr(j.b, n); j.resolve('ok'); });
};
window.__ocrError = (job, msg) => {
  const j = OCRN[job]; if (!j) return;
  j.chain = j.chain.then(() => { delete OCRN[job]; j.resolve('error:' + msg); });
};
function ocrBookNative(b) {
  return new Promise(resolve => {
    OCRN[b.id] = { b, resolve, chain: Promise.resolve() };
    native('ocrStart', b.file, b.ocr.done || 0, b.ocr.lang || 'auto', b.id);
  });
}
const ocrImgWait = {};
window.__ocrImg = (job, p, json) => { const k = job + ':' + p; const f = ocrImgWait[k]; if (f) { delete ocrImgWait[k]; f(json); } };
async function ocrBookViaImages(b) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await getData(b)), isEvalSupported: false }).promise;
  try {
    const n = pdf.numPages; b.pages = n; b.ocr.lang = b.ocr.lang || 'mar';
    for (let p = b.ocr.done || 0; p < n; p++) {
      while (Run.on || document.hidden) await sleep(1500);
      if (!books.includes(b) || !b.ocr) return;
      const c = await renderForOcr(pdf, p);
      const json = await new Promise(res => { ocrImgWait[b.id + ':' + p] = res; native('ocrImage', b.id, p, c.toDataURL('image/jpeg', 0.88), b.ocr.lang); });
      let o = null; try { o = JSON.parse(json); } catch (e) { }
      await DB.put('ocr', `${b.id}:${p}`, linesToParas(o));
      b.ocr.done = p + 1; b.ocr.state = 'running'; await saveBook(b); ocrUi();
    }
    await rebuildFromOcr(b, n);
  } finally { pdf.destroy(); }
}

async function ocrBook(b) {
  if (hasNativeOcr() && b.file) {
    b.ocr.state = 'running'; await saveBook(b);
    const r = await ocrBookNative(b);
    if (r === 'ok') return;
    console.warn('Native OCR failed, using image path', r);
    try { await ocrBookViaImages(b); return; } catch (e) { console.error(e); b.ocr.fail = (b.ocr.fail || 0) + 1; if (b.ocr.fail >= 3) { b.ocr.state = 'failed'; toast(`Couldn't prepare text for "${b.title}"`); } await saveBook(b); await sleep(2000); return; }
  }
  return ocrBookJs(b);
}
async function ocrBookJs(b) {
  let pdf = null;
  try {
    pdf = await pdfjsLib.getDocument({ data: new Uint8Array(await getData(b)), isEvalSupported: false }).promise;
    const n = pdf.numPages; b.pages = n;
    if (!b.ocr.lang) {
      const w = await getOcr('mar'); const r = await w.recognize(await renderForOcr(pdf, Math.min(n - 1, Math.floor(n / 3))));
      const letters = (r.data.text.match(/\p{L}/gu) || []).length, deva = (r.data.text.match(/[ऀ-ॿ]/g) || []).length;
      b.ocr.lang = letters && deva / letters > 0.5 ? 'mar' : 'eng'; await saveBook(b);
    }
    const w = await getOcr(b.ocr.lang);
    b.ocr.state = 'running';
    for (let p = b.ocr.done; p < n; p++) {
      while (Run.on || document.hidden) await sleep(1500);
      if (!books.includes(b) || !b.ocr) return;
      const r = await w.recognize(await renderForOcr(pdf, p));
      await DB.put('ocr', `${b.id}:${p}`, r.data.confidence < 30 ? [] : ocrParas(r.data.text));
      b.ocr.done = p + 1; await saveBook(b); ocrUi();
      await sleep(30);
    }
    await rebuildFromOcr(b, n);
  } catch (e) {
    console.error('OCR', e);
    if (!b.ocr) return;
    b.ocr.fail = (b.ocr.fail || 0) + 1;
    if (b.ocr.fail >= 3) { b.ocr.state = 'failed'; toast(`Couldn't prepare text for "${b.title}"`); }
    await saveBook(b); await sleep(2000);
  } finally { if (pdf) pdf.destroy(); }
}
async function rebuildFromOcr(b, n) {
  const old = await DB.get('content', b.id); if (!old) return;
  const opm = old.pageMap || [];
  const ranges = old.chapters.map((c, ch) => { let a = -1, z = -1; opm.forEach((m, p) => { if (m && m.ch === ch) { if (a < 0) a = p; z = p; } }); return { a, b: z + 1, t: c.title }; }).filter(r => r.a >= 0);
  if (!ranges.length) for (let p = 0; p < n; p += 10) ranges.push({ a: p, b: Math.min(n, p + 10), t: `Pages ${p + 1}–${Math.min(n, p + 10)}` });
  const pages = []; for (let p = 0; p < n; p++) pages.push((await DB.get('ocr', `${b.id}:${p}`)) || []);
  const built = buildPdfChapters(ranges, pages);
  let page = 0; const pos = b.pos || { ch: 0, w: 0 };
  opm.forEach((m, p) => { if (m && (m.ch < pos.ch || (m.ch === pos.ch && m.w <= pos.w))) page = p; });
  if (R.open && R.book === b && !$('#orig').classList.contains('hidden')) page = R.origPage;
  b.pos = built.pageMap[page] || { ch: 0, w: 0 };
  b.chWords = built.chapters.map(c => c.words); b.words = b.chWords.reduce((x, y) => x + y, 0);
  b.ocr.state = 'done'; b.scanned = false;
  const content = { chapters: built.chapters, toc: built.toc, pageMap: built.pageMap };
  await DB.put('content', b.id, content); await saveBook(b);
  for (let p = 0; p < n; p++) DB.del('ocr', `${b.id}:${p}`).catch(() => { });
  if (R.open && R.book === b) { R.content = content; if ($('#orig').classList.contains('hidden')) await renderChapter(b.pos.ch, b.pos.w); }
  toast(`Text ready for "${b.title}". Speed modes are on.`);
  OCRK.lastUi = 0; ocrUi();
}

/* ---------- boot ---------- */
(async function boot() {
  try { await DB.open(); } catch (e) { toast('Storage unavailable'); return; }
  books = (await DB.all('books')) || [];
  for (const b of books) { const c = await DB.get('covers', b.id); if (c) covers[b.id] = c; }
  native('setOrientation', S.orient); native('setBarColor', '#0E0E10');
  for (const b of books) {
    if (b.ext === 'pdf' && !b.ocrChecked) {
      b.ocrChecked = true;
      try {
        const c = await DB.get('content', b.id);
        const txt = c ? c.chapters.map(x => x.html.replace(/<[^>]+>/g, ' ')).join(' ') : '';
        const deva = (txt.match(/[\u0900-\u097F]/g) || []).length;
        if (b.scanned || brokenIndic(txt)) b.ocr = { state: 'pending', done: 0, lang: deva > 50 ? 'mar' : null };
      } catch (e) { }
      await saveBook(b);
    }
  }
  showTab('library');
  setTimeout(ocrPump, 1500);
  const p = native('ready');
  if (p) { try { JSON.parse(p).forEach(o => window.__imported(o)); } catch (e) { } }
})();
