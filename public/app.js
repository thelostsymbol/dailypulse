/* Daily Pulse — client app (no framework, works offline) */
'use strict';

const KEEP_DAYS = 30;
const BATCH = 12;
const AUTO_REFRESH_MIN = 15;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DEFAULT_CATS = {
  tech: { label: 'Tech Launches', icon: '📱' }, startups: { label: 'Startups', icon: '🚀' }, ai: { label: 'AI', icon: '🧠' },
  robotics: { label: 'Robotics', icon: '🤖' }, automation: { label: 'Industrial Automation', icon: '🏭' }, sensors: { label: 'Sensors', icon: '📡' },
  metallurgy: { label: 'Metallurgy & Copper', icon: '🔥' }, mining: { label: 'Metals & Mining', icon: '⛏️' }, miningstart: { label: 'Mining Startups', icon: '💎' },
  markets: { label: 'Share Market', icon: '📈' }, economy: { label: 'Economics', icon: '💰' }, geopolitics: { label: 'Geopolitics', icon: '🌍' },
  sports: { label: 'Sports', icon: '🏏' }, bollywood: { label: 'Bollywood', icon: '🎬' }, hollywood: { label: 'Hollywood', icon: '🎥' },
  shows: { label: 'Shows & Series', icon: '📺' }, bizarre: { label: 'Bizarre & Interesting', icon: '🛸' },
};

const COLORS = {
  tech: '#5B8CFF', startups: '#FF7A59', ai: '#B38CFF', robotics: '#22D3EE', automation: '#F59E0B', sensors: '#34D399',
  metallurgy: '#FF7A3D', mining: '#E0B07A', miningstart: '#F472B6', markets: '#4ADE80', economy: '#FACC15',
  geopolitics: '#7DB7FF', sports: '#2EE6A8', bollywood: '#FF5A7A', hollywood: '#FFC94D', shows: '#E879F9', bizarre: '#A3E635',
};
const colorOf = (c) => COLORS[c] || '#ffffff';
const SVG = {
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  starF: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
};
const initials = (n) => (n || '?').replace(/^the\s+/i, '').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

const state = {
  items: new Map(),
  cats: JSON.parse(localStorage.getItem('dp.cats') || 'null') || DEFAULT_CATS,
  learn: null,
  filter: 'all',
  queue: [],
  rendered: 0,
  lastFetch: +localStorage.getItem('dp.lastFetch') || 0,
  feedGenerated: localStorage.getItem('dp.generated') || '',
  opts: Object.assign({ theme: 'dark', showSeen: true, verifiedFirst: false }, JSON.parse(localStorage.getItem('dp.opts') || '{}')),
  refreshing: false,
};
const saveOpts = () => localStorage.setItem('dp.opts', JSON.stringify(state.opts));

/* ── IndexedDB ─────────────────────────────────────────────── */
const db = {
  _db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('dailypulse', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' });
      r.onsuccess = () => { this._db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  all() {
    return new Promise((res, rej) => {
      const r = this._db.transaction('items').objectStore('items').getAll();
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  },
  put(list) {
    if (!list.length) return Promise.resolve();
    return new Promise((res, rej) => {
      const tx = this._db.transaction('items', 'readwrite');
      const st = tx.objectStore('items');
      list.forEach((x) => st.put(x));
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  },
  del(ids) {
    if (!ids.length) return Promise.resolve();
    return new Promise((res, rej) => {
      const tx = this._db.transaction('items', 'readwrite');
      ids.forEach((id) => tx.objectStore('items').delete(id));
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  },
  clear() {
    return new Promise((res) => { const tx = this._db.transaction('items', 'readwrite'); tx.objectStore('items').clear(); tx.oncomplete = res; });
  },
};

// batch "seen"/"saved" writes
const dirty = new Set();
let flushT = 0;
function touch(item) { dirty.add(item.id); clearTimeout(flushT); flushT = setTimeout(flush, 800); }
function flush() { const list = [...dirty].map((id) => state.items.get(id)).filter(Boolean); dirty.clear(); db.put(list); }
addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

/* ── helpers ───────────────────────────────────────────────── */
function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  if (s < 86400 * 7) return Math.floor(s / 86400) + 'd ago';
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
const normTitle = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const catOf = (c) => state.cats[c] || { label: c, icon: '📰' };
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}
function applyTheme() {
  const th = state.opts.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : state.opts.theme;
  document.documentElement.dataset.theme = th;
  document.querySelectorAll('#themeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.opts.theme));
}
function setStatus() {
  const el = $('#status');
  if (!navigator.onLine) { el.textContent = 'Offline · saved stories'; return; }
  el.textContent = state.lastFetch ? 'Updated ' + ago(state.lastFetch) : '';
}

/* ── daily learning cards ──────────────────────────────────── */
function dayNum(offset = 0) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5) - offset;
}
function learnCards(days = 1) {
  if (!state.learn) return [];
  const out = [];
  for (let i = 0; i < days; i++) {
    const n = dayNum(i);
    const p = state.learn.psychology, e = state.learn.english;
    const label = i === 0 ? 'Today' : i === 1 ? 'Yesterday' : new Date(Date.now() - i * 864e5).toLocaleDateString('en-IN', { weekday: 'long' });
    out.push({ type: 'learn', kind: 'psychology', day: label, data: p[n % p.length] });
    out.push({ type: 'learn', kind: 'english', day: label, data: e[(n * 7 + 3) % e.length] });
  }
  return out;
}

/* ── queue (what the feed shows, in order) ─────────────────── */
function buildQueue() {
  const f = state.filter;
  const all = [...state.items.values()];
  let q = [];
  if (f === 'learn') {
    q = learnCards(7);
  } else if (f === 'saved') {
    q = all.filter((x) => x.saved).sort((a, b) => b.saved - a.saved).map((x) => ({ type: 'item', id: x.id }));
    if (!q.length) q.push({ type: 'end', emoji: '☆', title: 'No saved stories', text: 'Tap ☆ or double-tap a card to save it.' });
  } else {
    let list = all;
    if (f === 'verified') list = list.filter((x) => x.v >= 2);
    else if (f !== 'all') list = list.filter((x) => x.cat === f);
    const score = (x) => (state.opts.verifiedFirst ? Math.min(x.v || 0, 6) * 1e13 : 0) + (x.firstSeen || x.date) + x.date / 1e3;
    const unseen = list.filter((x) => !x.seen).sort((a, b) => score(b) - score(a));
    let ordered = unseen;
    if (f === 'all' || f === 'verified') {
      // round-robin across categories so the feed stays varied
      const groups = new Map();
      for (const x of unseen) { if (!groups.has(x.cat)) groups.set(x.cat, []); groups.get(x.cat).push(x); }
      const keys = [...groups.keys()].sort((a, b) => Object.keys(state.cats).indexOf(a) - Object.keys(state.cats).indexOf(b));
      ordered = [];
      for (let i = 0; ordered.length < unseen.length; i++) for (const k of keys) { const g = groups.get(k); if (g[i]) ordered.push(g[i]); }
    }
    if (f === 'all') q.push(...learnCards(1));
    q.push(...ordered.map((x) => ({ type: 'item', id: x.id })));
    if (!state.items.size) {
      q.push({ type: 'end', emoji: navigator.onLine ? '⏳' : '📴', title: navigator.onLine ? 'Loading your first feed…' : 'You are offline', text: navigator.onLine ? 'Pull fresh stories with ⟳ if this takes long.' : 'Connect once to download stories. After that they stay available offline for 30 days.' });
    } else {
      q.push({ type: 'end', emoji: '✅', title: "You're all caught up", text: ordered.length ? `You've seen everything new${f === 'all' ? '' : ' here'}. ${state.opts.showSeen ? 'Older stories below.' : ''}` : 'Nothing new right now. Check back later or tap ⟳.' });
      if (state.opts.showSeen) q.push(...list.filter((x) => x.seen).sort((a, b) => b.date - a.date).map((x) => ({ type: 'item', id: x.id })));
    }
  }
  state.queue = q;
}

/* ── rendering ─────────────────────────────────────────────── */
const feed = () => $('#feed');
let io, moreIO;

function cardHTML(entry, idx) {
  if (entry.type === 'end') {
    return `<section class="card end"><div class="e"><div class="emoji">${entry.emoji}</div><h3>${esc(entry.title)}</h3><p>${esc(entry.text)}</p></div></section>`;
  }
  if (entry.type === 'learn') {
    const d = entry.data;
    if (entry.kind === 'psychology') {
      return `<section class="card learn" data-learn="${idx}" style="--c:#7C3AED;--c2:#DB2777"><div class="bg"></div><div class="lc">
        <div class="kicker">🧠 Psychology · ${esc(entry.day)}</div>
        <h2 class="big">${esc(d.t)}</h2>
        <div class="def">${esc(d.d)}</div>
        <div class="glass"><b>Example</b>${esc(d.ex)}</div>
        <div class="glass"><b>Try today</b>${esc(d.tip)}</div>
      </div></section>`;
    }
    const kindLabel = { word: 'Word', idiom: 'Idiom', phrase: 'Phrase', story: 'Story' }[d.k] || 'Word';
    return `<section class="card learn" data-learn="${idx}" style="--c:#0EA5E9;--c2:#10B981"><div class="bg"></div><div class="lc">
      <div class="kicker">📖 English ${kindLabel} · ${esc(entry.day)}</div>
      <h2 class="big">${esc(d.w)}</h2>
      ${d.k === 'story' ? `<div class="story">${esc(d.m)}</div><div class="glass"><b>Takeaway</b>${esc(d.ex)}</div>`
        : `<div class="def">${esc(d.m)}</div><div class="glass"><b>Use it</b>${esc(d.ex)}</div>`}
    </div></section>`;
  }
  const x = state.items.get(entry.id);
  if (!x) return '';
  const c = catOf(x.cat);
  const col = colorOf(x.cat);
  const vPill = x.kind === 'paper'
    ? `<span class="pill paper">📄 ${x.sources?.[0]?.n === 'arXiv' ? 'Preprint' : 'Journal'}</span>`
    : x.v >= 2 ? `<span class="pill ok">✓ ${x.v} sources</span>` : `<span class="pill one">1 source</span>`;
  const art = `<div class="bg art"><div class="glyph">${c.icon}</div></div>`;
  const bg = x.img
    ? `<div class="bg"><img src="${esc(x.img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.outerHTML=this.closest('.card').dataset.art"></div>`
    : art;
  const sum = x.summary || (x.authors ? 'By ' + x.authors : '');
  const src = x.kind === 'paper' ? (x.venue || x.sources?.[0]?.n || '') : (x.sources?.[0]?.n || '');
  return `<section class="card" data-id="${esc(x.id)}" style="--c:${col}" data-art="${esc(art)}">
    ${bg}<div class="scrim"></div>
    <div class="content">
      <div class="pills"><span class="pill cat">${c.icon} ${esc(c.label)}</span>${vPill}</div>
      <h2 class="title">${esc(x.title)}</h2>
      ${sum ? `<p class="summary">${esc(sum)}</p>` : ''}
      <div class="byline"><span class="av">${esc(initials(src))}</span><b>${esc(src)}</b><span>· ${ago(x.date)}</span></div>
    </div>
    <div class="rail">
      <button class="act ${x.saved ? 'on' : ''}" data-save><i>${x.saved ? SVG.starF : SVG.star}</i><span>Save</span></button>
      <button class="act" data-share><i>${SVG.share}</i><span>Share</span></button>
      <a class="act" data-open href="${esc(x.url)}" target="_blank" rel="noopener"><i>${SVG.open}</i><span>Open</span></a>
    </div>
    <div class="burst">${SVG.starF}</div>
  </section>`;
}

function renderAll() {
  buildQueue();
  state.rendered = 0;
  feed().innerHTML = '';
  feed().scrollTop = 0;
  renderMore();
  renderChips();
}
function renderMore() {
  const end = Math.min(state.rendered + BATCH, state.queue.length);
  if (end <= state.rendered) return;
  const html = [];
  for (let i = state.rendered; i < end; i++) html.push(cardHTML(state.queue[i], i));
  feed().insertAdjacentHTML('beforeend', html.join(''));
  const cards = feed().querySelectorAll('.card');
  for (let i = state.rendered; i < cards.length; i++) io.observe(cards[i]);
  state.rendered = end;
  moreIO.disconnect();
  const trigger = cards[Math.max(0, cards.length - 4)];
  if (trigger && state.rendered < state.queue.length) moreIO.observe(trigger);
}

function renderChips() {
  const unseen = {};
  let total = 0, ver = 0, saved = 0;
  for (const x of state.items.values()) {
    if (!x.seen) { unseen[x.cat] = (unseen[x.cat] || 0) + 1; total++; if (x.v >= 2) ver++; }
    if (x.saved) saved++;
  }
  const chip = (k, label, n) => `<button class="chip ${state.filter === k ? 'on' : ''}" data-f="${k}">${label}${n ? `<span class="n">${n}</span>` : ''}</button>`;
  const html = [chip('all', 'All', total), chip('verified', '✓ Multi-source', ver), chip('learn', '🎓 Learn'), chip('saved', '★ Saved', saved)];
  for (const [k, c] of Object.entries(state.cats)) html.push(chip(k, `${c.icon} ${c.label}`, unseen[k]));
  $('#chips').innerHTML = html.join('');
  $('#chips .chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

/* ── detail sheet ──────────────────────────────────────────── */
function openDetail(x) {
  const c = catOf(x.cat);
  let verify;
  if (x.kind === 'paper') {
    const pre = x.sources?.[0]?.n === 'arXiv';
    verify = `<div class="verify paper"><span class="ic">📄</span><div>${pre ? 'Research preprint on arXiv — not yet peer-reviewed.' : `Published in <b>${esc(x.venue || 'a journal')}</b>.`}</div></div>`;
  } else if (x.v >= 2) {
    verify = `<div class="verify ok"><span class="ic">✓</span><div>Reported by <b>${x.v} independent publishers</b> — cross-checked. Compare them below.</div></div>`;
  } else {
    verify = `<div class="verify one"><span class="ic">!</span><div>Only <b>one source</b> so far. Treat details with caution until others confirm.</div></div>`;
  }
  const srcs = (x.sources || []).map((s) => `<li><a href="${esc(s.u)}" target="_blank" rel="noopener"><span class="av">${esc(initials(s.n))}</span><span>${esc(s.n)}</span><span class="ar">↗</span></a></li>`).join('');
  const date = new Date(x.date).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const body = $('#sheetBody');
  body.style.setProperty('--c', colorOf(x.cat));
  body.innerHTML = `${x.img ? `<div class="hero"><img src="${esc(x.img)}" alt="" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></div>` : '<div class="grab"></div>'}
    <span class="pill cat" style="color:#000">${c.icon} ${esc(c.label)}</span>
    <h2>${esc(x.title)}</h2>
    <div class="dmeta">${esc(date)}${x.authors ? ' · ' + esc(x.authors) : ''}</div>
    <div class="dsum">${esc(x.summary || 'The source did not include a summary. Open the article to read the full story.')}</div>
    ${verify}
    <div class="sec">${x.kind === 'paper' ? 'Read the paper' : 'Sources'}</div>
    <ul class="srclist">${srcs}</ul>
    <div class="actions">
      <a class="btn primary" href="${esc(x.url)}" target="_blank" rel="noopener">Open ${x.kind === 'paper' ? 'paper' : 'article'} ${SVG.open.replace('<svg', '<svg width="18" height="18"')}</a>
      <button class="btn round ${x.saved ? 'on' : ''}" data-dsave>${x.saved ? SVG.starF : SVG.star}</button>
      <button class="btn round" data-share>${SVG.share}</button>
    </div>`;
  body.onclick = (e) => {
    const sb = e.target.closest('[data-dsave]');
    if (sb) { toggleSave(x); sb.classList.toggle('on', !!x.saved); sb.innerHTML = x.saved ? SVG.starF : SVG.star; }
    if (e.target.closest('[data-share]')) share(x);
  };
  showSheet('#sheet');
}
function share(x) {
  if (navigator.share) navigator.share({ title: x.title, url: x.url }).catch(() => {});
  else navigator.clipboard?.writeText(x.url).then(() => toast('Link copied'));
}
function openLearnDetail(entry) {
  const d = entry.data;
  const url = entry.kind === 'psychology'
    ? `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(d.t)}`
    : d.k === 'story' ? null : `https://www.merriam-webster.com/dictionary/${encodeURIComponent(d.w)}`;
  if (!url) return;
  const body = $('#sheetBody');
  body.style.setProperty('--c', entry.kind === 'psychology' ? '#C4B5FD' : '#7DD3FC');
  body.innerHTML = `<div class="grab"></div><h2>${esc(d.t || d.w)}</h2>
    <div class="dsum">${esc(d.d || d.m)}</div>
    <div class="actions"><a class="btn primary" href="${url}" target="_blank" rel="noopener">${entry.kind === 'psychology' ? 'Learn more on Wikipedia' : 'Open in dictionary'} ↗</a></div>`;
  body.onclick = null;
  showSheet('#sheet');
}
function showSheet(sel) {
  const s = $(sel); s.hidden = false;
  const body = s.querySelector('.sheet-body'); body.scrollTop = 0; body.style.transform = '';
}
function closeSheets() { document.querySelectorAll('.sheet').forEach((s) => (s.hidden = true)); }

// swipe-down to close
document.querySelectorAll('.sheet-body').forEach((b) => {
  let y0 = null, dy = 0;
  b.addEventListener('touchstart', (e) => { y0 = b.scrollTop <= 0 ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  b.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); b.style.transform = `translateY(${dy}px)`; }, { passive: true });
  b.addEventListener('touchend', () => { if (y0 != null && dy > 90) closeSheets(); b.style.transform = ''; y0 = null; });
});

function toggleSave(x) {
  x.saved = x.saved ? 0 : Date.now();
  touch(x);
  document.querySelectorAll(`.card[data-id="${CSS.escape(x.id)}"] [data-save]`).forEach((b) => {
    b.classList.toggle('on', !!x.saved); b.querySelector('i').innerHTML = x.saved ? SVG.starF : SVG.star;
  });
  toast(x.saved ? '★ Saved — kept until you unsave' : 'Removed from saved');
}

/* ── data: load, merge, purge ──────────────────────────────── */
async function purge() {
  const cutoff = Date.now() - KEEP_DAYS * 864e5;
  const old = [];
  for (const x of state.items.values()) if (!x.saved && (x.addedAt || x.date) < cutoff) old.push(x.id);
  old.forEach((id) => state.items.delete(id));
  await db.del(old);
  return old.length;
}

async function refresh({ silent = false } = {}) {
  if (state.refreshing) return;
  if (!navigator.onLine) { if (!silent) toast('Offline — showing stories saved on this phone'); setStatus(); return; }
  state.refreshing = true;
  $('#btnRefresh').classList.add('spin');
  try {
    const r = await fetch('feed.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const feedData = await r.json();
    if (feedData.categories) { state.cats = feedData.categories; localStorage.setItem('dp.cats', JSON.stringify(state.cats)); }
    const titles = new Map([...state.items.values()].map((x) => [normTitle(x.title), x.id]));
    const changed = [];
    let added = 0;
    const now = Date.now();
    for (const n of feedData.items || []) {
      const ex = state.items.get(n.id);
      if (ex) {
        if ((n.v || 0) !== (ex.v || 0) || (!ex.img && n.img) || (!ex.summary && n.summary)) {
          Object.assign(ex, { v: n.v, sources: n.sources, img: ex.img || n.img, summary: ex.summary || n.summary });
          changed.push(ex);
        }
        continue;
      }
      if (titles.has(normTitle(n.title))) continue;
      const item = { ...n, addedAt: now, seen: 0, saved: 0 };
      state.items.set(item.id, item);
      titles.set(normTitle(n.title), item.id);
      changed.push(item);
      added++;
    }
    await db.put(changed);
    const removed = await purge();
    state.lastFetch = now; localStorage.setItem('dp.lastFetch', now);
    state.feedGenerated = feedData.generated; localStorage.setItem('dp.generated', feedData.generated || '');
    const atTop = feed().scrollTop < 40 && $('#sheet').hidden;
    if (added && (atTop || state.items.size === added)) renderAll();
    else if (added) { $('#newPill').hidden = false; renderChips(); }
    else renderChips();
    if (!silent || added) toast(added ? `${added} new ${added === 1 ? 'story' : 'stories'}` : 'You are up to date');
    if (removed) console.log('Purged', removed, 'old stories');
  } catch (e) {
    if (!silent) toast('Could not update — showing offline stories');
    console.warn(e);
    if (!state.items.size) renderAll();
  } finally {
    state.refreshing = false;
    $('#btnRefresh').classList.remove('spin');
    setStatus();
  }
}

/* ── events ────────────────────────────────────────────────── */
function bind() {
  // mark cards as seen once they've been on screen
  io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const id = en.target.dataset.id;
      if (!id) continue;
      const x = state.items.get(id);
      if (x && !x.seen) {
        setTimeout(() => {
          const r = en.target.getBoundingClientRect();
          if (r.top < innerHeight * 0.5 && r.bottom > innerHeight * 0.5 && !x.seen) { x.seen = Date.now(); touch(x); }
        }, 900);
      }
    }
  }, { threshold: 0.6 });
  moreIO = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) renderMore(); });

  // tap = details, double-tap = save (like Instagram)
  let lastTap = 0, tapT = 0;
  feed().addEventListener('click', (e) => {
    const card = e.target.closest('.card');
    if (!card) return;
    if (card.dataset.learn) { openLearnDetail(state.queue[+card.dataset.learn]); return; }
    const x = state.items.get(card.dataset.id);
    if (!x) return;
    if (e.target.closest('[data-save]')) { toggleSave(x); return; }
    if (e.target.closest('[data-share]')) { share(x); return; }
    if (e.target.closest('[data-open]')) return;
    const now = Date.now();
    if (now - lastTap < 300) {
      clearTimeout(tapT); lastTap = 0;
      if (!x.saved) toggleSave(x);
      const h = card.querySelector('.burst'); h.classList.remove('go'); void h.offsetWidth; h.classList.add('go');
      return;
    }
    lastTap = now;
    tapT = setTimeout(() => openDetail(x), 280);
  });

  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    flush();
    state.filter = b.dataset.f;
    $('#newPill').hidden = true;
    renderAll();
  });
  $('#newPill').addEventListener('click', () => { $('#newPill').hidden = true; flush(); renderAll(); });
  $('#btnRefresh').addEventListener('click', () => refresh());
  feed().addEventListener('scroll', () => {
    const f = feed(), n = Math.max(1, state.queue.length);
    const i = Math.round(f.scrollTop / Math.max(1, f.clientHeight));
    $('#prog span').style.top = Math.min(88, (i / Math.max(1, n - 1)) * 88) + '%';
  }, { passive: true });
  document.addEventListener('click', (e) => { if (e.target.matches('[data-close]')) closeSheets(); });

  // settings
  $('#btnMenu').addEventListener('click', async () => {
    const all = [...state.items.values()];
    const oldest = all.reduce((m, x) => Math.min(m, x.addedAt || x.date), Date.now());
    let storage = '';
    try { const est = await navigator.storage?.estimate?.(); if (est) storage = ` · ${(est.usage / 1048576).toFixed(1)} MB used`; } catch {}
    $('#stats').innerHTML = `📦 ${all.length} stories on phone${storage}<br>★ ${all.filter((x) => x.saved).length} saved · 👁 ${all.filter((x) => x.seen).length} seen<br>
      🗓 Oldest stored: ${all.length ? new Date(oldest).toLocaleDateString('en-IN') : '—'} (auto-delete after ${KEEP_DAYS} days)<br>
      ☁️ Feed built: ${state.feedGenerated ? new Date(state.feedGenerated).toLocaleString('en-IN') : '—'}`;
    $('#optSeen').checked = state.opts.showSeen;
    $('#optVerifiedFirst').checked = state.opts.verifiedFirst;
    applyTheme();
    showSheet('#settings');
  });
  $('#themeSeg').addEventListener('click', (e) => { const v = e.target.dataset.v; if (v) { state.opts.theme = v; saveOpts(); applyTheme(); } });
  $('#optSeen').addEventListener('change', (e) => { state.opts.showSeen = e.target.checked; saveOpts(); renderAll(); });
  $('#optVerifiedFirst').addEventListener('change', (e) => { state.opts.verifiedFirst = e.target.checked; saveOpts(); renderAll(); });
  $('#btnClearSeen').addEventListener('click', async () => {
    const list = [...state.items.values()].filter((x) => x.seen); list.forEach((x) => (x.seen = 0));
    await db.put(list); closeSheets(); renderAll(); toast('All stories marked unseen');
  });
  $('#btnWipe').addEventListener('click', async () => {
    if (!confirm('Delete all stories stored on this phone (including saved)?')) return;
    await db.clear(); state.items.clear(); state.lastFetch = 0; localStorage.removeItem('dp.lastFetch');
    closeSheets(); renderAll(); refresh();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

  addEventListener('online', () => { setStatus(); refresh({ silent: true }); });
  addEventListener('offline', setStatus);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - state.lastFetch > AUTO_REFRESH_MIN * 60000) refresh({ silent: true });
  });
  setInterval(setStatus, 60000);
}

/* ── boot ──────────────────────────────────────────────────── */
(async function boot() {
  applyTheme();
  bind();
  try { navigator.storage?.persist?.(); } catch {}
  await db.open();
  try { state.learn = await (await fetch('learn.json')).json(); } catch { state.learn = null; }
  (await db.all()).forEach((x) => state.items.set(x.id, x));
  await purge();
  renderAll();
  setStatus();
  refresh({ silent: true });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
