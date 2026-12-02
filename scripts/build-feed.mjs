// ─────────────────────────────────────────────────────────────
// Daily Pulse — feed builder
// Runs on GitHub Actions every 3 hours. Fetches every source,
// cleans items, groups the same story across publishers
// (→ "verified by N sources"), merges with the previous feed
// (rolling 7 days) and writes public/feed.json.
// ─────────────────────────────────────────────────────────────
import { XMLParser } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { SOURCES, CATEGORIES } from './sources.mjs';

const OUT = process.env.OUT || 'public/feed.json';
const PREV_FEED_URL = process.env.PREV_FEED_URL || '';
const KEEP_MS = 7 * 864e5;          // server keeps 7 days; phone keeps 30
const NEWS_MAX_AGE = 3 * 864e5;
const PAPER_MAX_AGE = 21 * 864e5;
const UA = 'Mozilla/5.0 (compatible; DailyPulseBot/1.0; personal feed reader)';
const NOW = Date.now();

// ── helpers ──────────────────────────────────────────────────
export const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  htmlEntities: true,
  isArray: (n) => ['item', 'entry', 'link', 'media:content', 'media:thumbnail', 'enclosure', 'author'].includes(n),
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const txt = (v) => {
  if (v == null) return '';
  if (Array.isArray(v)) return txt(v[0]);
  if (typeof v === 'object') return txt(v['#text'] ?? v['@_href'] ?? '');
  return String(v);
};
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export function decode(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}
export function stripHtml(s) {
  return decode(
    decode(String(s || ''))
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>|<\/p>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}
const clip = (s, n) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s);
export function cleanUrl(u) {
  try {
    const url = new URL(u);
    [...url.searchParams.keys()].forEach((k) => { if (/^(utm_|fbclid|gclid|ref$|cmpid|ito)/i.test(k)) url.searchParams.delete(k); });
    url.hash = '';
    return url.toString();
  } catch { return u; }
}
const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 14);
const toTime = (d) => { const t = Date.parse(d); return Number.isFinite(t) ? t : NaN; };

const STOP = new Set('a an the and or of to in on for with at by from as is are was were be been it its this that after over into new says said amid vs how why what who will can could may has have had not no more than about up out his her their they you we our'.split(' '));
export function tokens(title) {
  return new Set(
    title.toLowerCase().replace(/[’'`]/g, '').replace(/[^a-z0-9₹$%.\s]/g, ' ').split(/\s+/)
      .map((w) => w.replace(/\.$/, '')).filter((w) => w.length > 1 && !STOP.has(w))
  );
}
function jaccard(a, b) {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

// ── fetch ────────────────────────────────────────────────────
async function get(url, { json = false, timeout = 20000 } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: json ? 'application/json' : 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' }, signal: ctl.signal, redirect: 'follow' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return json ? await r.json() : await r.text();
  } finally { clearTimeout(t); }
}

// ── parsers ──────────────────────────────────────────────────
function imageOf(it, html) {
  const mc = it['media:content'] || [];
  for (const m of mc) if (m['@_url'] && (!m['@_medium'] || m['@_medium'] === 'image') && !/\.(mp4|mp3)$/i.test(m['@_url'])) return m['@_url'];
  for (const m of mc) if (m['media:thumbnail']) return txt(m['media:thumbnail']?.[0]?.['@_url']);
  const th = it['media:thumbnail'];
  if (th?.[0]?.['@_url']) return th[0]['@_url'];
  for (const e of it.enclosure || []) if (/image/.test(e['@_type'] || '') || /\.(jpe?g|png|webp)/i.test(e['@_url'] || '')) return e['@_url'];
  if (it['media:group']?.['media:content']?.[0]?.['@_url']) return it['media:group']['media:content'][0]['@_url'];
  const m = /<img[^>]+src=["']([^"']+)["']/i.exec(decode(html || ''));
  return m ? m[1] : '';
}

function linkOf(it) {
  const l = it.link;
  if (!l) return txt(it.guid);
  if (Array.isArray(l)) {
    const alt = l.find((x) => typeof x === 'object' && x['@_href'] && (!x['@_rel'] || x['@_rel'] === 'alternate'));
    if (alt) return alt['@_href'];
    return txt(l[0]);
  }
  return txt(l);
}

/** Parse RSS 2.0 / Atom / RDF text into raw items */
export function parseFeed(xml, src) {
  const doc = parser.parse(xml);
  const list = doc?.rss?.channel?.item || doc?.feed?.entry || doc?.['rdf:RDF']?.item || [];
  const out = [];
  for (const it of list) {
    const rawDesc = txt(it['content:encoded']) || txt(it.description) || txt(it.summary) || txt(it.content);
    let title = stripHtml(txt(it.title));
    let url = linkOf(it);
    if (!title || !url) continue;
    let publisher = src.name || '';
    const extra = [];
    let summary = stripHtml(rawDesc);

    if (src.type === 'gnews') {
      publisher = stripHtml(txt(it.source)) || publisher;
      const suffix = ` - ${publisher}`;
      if (publisher && title.endsWith(suffix)) title = title.slice(0, -suffix.length);
      // Google News "full coverage" lists other publishers of the same story
      const html = decode(rawDesc);
      const re = /<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>(?:\s|&nbsp;| )*<font[^>]*>([\s\S]*?)<\/font>/gi;
      let m;
      while ((m = re.exec(html))) {
        const pub = stripHtml(m[3]);
        if (pub && pub !== publisher) extra.push({ n: pub, u: m[1] });
      }
      summary = ''; // GN descriptions are only headline lists
    }
    // drop summaries that only repeat the headline
    const nt = title.toLowerCase().replace(/\W+/g, '');
    if (summary.toLowerCase().replace(/\W+/g, '').startsWith(nt)) summary = summary.slice(title.length).trim();
    summary = summary.replace(/^(\W\s)+/, '').replace(/(The post|Read more|Continue reading|appeared first on)[\s\S]*$/i, '').trim();

    const date = toTime(txt(it.pubDate) || txt(it.published) || txt(it.updated) || txt(it['dc:date']));
    out.push({
      cat: src.cat, kind: 'news', title, url: cleanUrl(url), summary: clip(summary, 420),
      img: imageOf(it, rawDesc), date: Number.isFinite(date) ? Math.min(date, NOW) : NOW,
      sources: [{ n: publisher || hostOf(url), u: cleanUrl(url) }, ...extra],
    });
  }
  return out;
}

function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'web'; } }

function parseArxiv(xml, src) {
  const doc = parser.parse(xml);
  return (doc?.feed?.entry || []).map((e) => {
    const authors = (e.author || []).map((a) => txt(a.name)).filter(Boolean);
    const absUrl = linkOf(e).replace(/v\d+$/, '');
    return {
      cat: src.cat, kind: 'paper', title: stripHtml(txt(e.title)), url: absUrl,
      summary: clip(stripHtml(txt(e.summary)), 600), img: '',
      date: toTime(txt(e.published)) || NOW,
      authors: authors.slice(0, 4).join(', ') + (authors.length > 4 ? ' et al.' : ''),
      sources: [{ n: 'arXiv', u: absUrl }],
    };
  }).filter((x) => x.title);
}

function parseOpenAlex(json, src) {
  return (json?.results || []).map((w) => {
    let abs = '';
    if (w.abstract_inverted_index) {
      const pos = [];
      for (const [word, idx] of Object.entries(w.abstract_inverted_index)) for (const i of idx) pos[i] = word;
      abs = pos.filter(Boolean).join(' ');
    }
    const url = w.primary_location?.landing_page_url || w.doi || w.id;
    const venue = w.primary_location?.source?.display_name || 'Journal';
    const authors = (w.authorships || []).map((a) => a.author?.display_name).filter(Boolean);
    return {
      cat: src.cat, kind: 'paper', title: stripHtml(w.title || w.display_name || ''), url,
      summary: clip(stripHtml(abs), 600), img: '',
      date: toTime(w.publication_date) || NOW,
      authors: authors.slice(0, 4).join(', ') + (authors.length > 4 ? ' et al.' : ''),
      venue, sources: [{ n: venue, u: url }],
    };
  }).filter((x) => x.title);
}

// ── source runners ───────────────────────────────────────────
function urlFor(src) {
  if (src.type === 'rss') return src.url;
  if (src.type === 'gnews')
    return `https://news.google.com/rss/search?q=${encodeURIComponent(src.q + ' when:2d')}&hl=en-IN&gl=IN&ceid=IN:en`;
  if (src.type === 'arxiv')
    return `https://export.arxiv.org/api/query?search_query=${encodeURIComponent(src.query)}&sortBy=submittedDate&sortOrder=descending&max_results=${src.max}`;
  if (src.type === 'openalex') {
    const since = new Date(NOW - PAPER_MAX_AGE).toISOString().slice(0, 10);
    return `https://api.openalex.org/works?search=${encodeURIComponent(src.search)}&filter=from_publication_date:${since},type:article&sort=publication_date:desc&per-page=${src.max}&mailto=dailypulse@example.com`;
  }
}

async function runSource(src) {
  const url = urlFor(src);
  if (src.type === 'openalex') return parseOpenAlex(await get(url, { json: true }), src);
  const xml = await get(url);
  if (src.type === 'arxiv') return parseArxiv(xml, src);
  return parseFeed(xml, src);
}

async function fetchAll() {
  const status = [];
  const items = [];
  const run = async (src) => {
    const t0 = Date.now();
    try {
      const got = await runSource(src);
      items.push(...got);
      status.push({ id: src.id, cat: src.cat, ok: true, n: got.length, ms: Date.now() - t0 });
    } catch (e) {
      status.push({ id: src.id, cat: src.cat, ok: false, err: String(e.message || e), ms: Date.now() - t0 });
    }
  };
  // arXiv asks for ≥3 s between calls → sequential lane
  const arx = SOURCES.filter((s) => s.type === 'arxiv');
  const rest = SOURCES.filter((s) => s.type !== 'arxiv');
  const arxLane = (async () => { for (const s of arx) { await run(s); await sleep(3500); } })();
  const pool = async () => { while (rest.length) await run(rest.shift()); };
  await Promise.all([arxLane, ...Array.from({ length: 8 }, pool)]);
  return { items, status };
}

// ── clustering: same story from different publishers ─────────
export function cluster(entries) {
  // entries may be previous clusters (with id, firstSeen) or raw items
  const clusters = [];
  const index = new Map(); // token -> cluster indices
  const byUrl = new Map(); // exact url -> cluster index
  for (const e of entries) {
    if (byUrl.has(e.url)) { clusters[byUrl.get(e.url)].members.push(e); continue; }
    const tk = tokens(e.title);
    let best = -1, bestScore = 0;
    if (tk.size >= 4 && e.kind !== 'paper') {
      const cand = new Set();
      for (const t of tk) for (const ci of index.get(t) || []) cand.add(ci);
      for (const ci of cand) {
        const c = clusters[ci];
        if (c.kind === 'paper') continue;
        if (Math.abs(c.date - e.date) > 2.5 * 864e5) continue;
        const s = jaccard(tk, c._tk);
        if (s > bestScore) { bestScore = s; best = ci; }
      }
    }
    if (best >= 0 && bestScore >= 0.5) {
      clusters[best].members.push(e);
      byUrl.set(e.url, best);
    } else {
      // papers: dedupe by exact normalized title
      if (e.kind === 'paper') {
        const key = [...tk].join(' ');
        const di = clusters.findIndex((c) => c.kind === 'paper' && c._key === key);
        if (di >= 0) { clusters[di].members.push(e); byUrl.set(e.url, di); continue; }
      }
      const c = { kind: e.kind, date: e.date, _tk: tk, _key: [...tk].join(' '), members: [e] };
      clusters.push(c);
      byUrl.set(e.url, clusters.length - 1);
      for (const t of tk) { if (!index.has(t)) index.set(t, []); index.get(t).push(clusters.length - 1); }
    }
  }
  return clusters.map(finalize);
}

const normPub = (n) => n.toLowerCase().replace(/^the\s+/, '').replace(/\s*(news|online|\.com|\.in)$/g, '').replace(/[^a-z0-9]/g, '');

function finalize(c) {
  const m = c.members;
  // representative: prefer member with longest summary, then one with an image
  const rep = [...m].sort((a, b) => (b.summary?.length || 0) - (a.summary?.length || 0) || (b.img ? 1 : 0) - (a.img ? 1 : 0))[0];
  const keep = m.find((x) => x.id) || null; // keep stable id from previous feed
  const seenPub = new Map();
  for (const x of m) for (const s of x.sources || []) {
    const k = normPub(s.n || '');
    if (k && !seenPub.has(k)) seenPub.set(k, { n: s.n, u: s.u });
  }
  const sources = [...seenPub.values()].slice(0, 12);
  const firstSeen = Math.min(...m.map((x) => x.firstSeen || NOW));
  const date = Math.min(...m.map((x) => x.date));
  return {
    id: keep?.id || hash(rep.kind + '|' + rep.url),
    cat: keep?.cat || rep.cat,
    kind: rep.kind,
    title: rep.title,
    summary: rep.summary || m.find((x) => x.summary)?.summary || '',
    url: rep.url,
    img: rep.img || m.find((x) => x.img)?.img || '',
    date,
    firstSeen,
    ...(rep.authors ? { authors: rep.authors } : {}),
    ...(rep.venue ? { venue: rep.venue } : {}),
    sources,
    v: rep.kind === 'paper' ? 0 : sources.length, // # independent publishers
  };
}

// ── main ─────────────────────────────────────────────────────
async function loadPrev() {
  if (!PREV_FEED_URL) return [];
  try {
    const j = await get(PREV_FEED_URL + '?t=' + NOW, { json: true });
    return (j.items || []).filter((x) => NOW - x.firstSeen < KEEP_MS);
  } catch (e) { console.log('No previous feed:', e.message); return []; }
}

async function main() {
  console.log(`Fetching ${SOURCES.length} sources…`);
  const [prev, { items, status }] = await Promise.all([loadPrev(), fetchAll()]);
  const fresh = items.filter((x) => NOW - x.date < (x.kind === 'paper' ? PAPER_MAX_AGE : NEWS_MAX_AGE) && x.title.length > 12)
    .map((x) => ({ ...x, firstSeen: NOW }));
  // previous clusters first → their ids stay stable
  const ids = new Set();
  const all = cluster([...prev, ...fresh]).filter((x) => !ids.has(x.id) && ids.add(x.id)).sort((a, b) => b.firstSeen - a.firstSeen || b.date - a.date);
  const feed = {
    generated: new Date(NOW).toISOString(),
    categories: CATEGORIES,
    count: all.length,
    items: all,
  };
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(feed));
  await writeFile(dirname(OUT) + '/sources-status.json', JSON.stringify({ generated: feed.generated, status }, null, 1));
  const ok = status.filter((s) => s.ok).length;
  const verified = all.filter((x) => x.v >= 2).length;
  console.log(`Sources OK ${ok}/${status.length} · raw ${items.length} · fresh ${fresh.length} · prev ${prev.length} · stories ${all.length} · multi-source ${verified}`);
  for (const s of status.filter((s) => !s.ok)) console.log('  ✗', s.id, '→', s.err);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.error(e); process.exit(1); });
