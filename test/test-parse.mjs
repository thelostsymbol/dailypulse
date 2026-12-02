// Offline tests for the feed parser & cross-source clustering
import assert from 'node:assert/strict';
import { parseFeed, cluster, stripHtml } from '../scripts/build-feed.mjs';

const now = new Date().toUTCString();
const rss = `<?xml version="1.0"?><rss xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
<item><title>Copper prices hit record high as Chile mine output falls</title>
<link>https://www.mining.com/copper-record/?utm_source=rss</link><pubDate>${now}</pubDate>
<description><![CDATA[<p>Copper prices hit record high as Chile mine output falls. Benchmark copper on the LME rose 3.2% to $11,900 a tonne&nbsp;after Codelco cut guidance.</p><p>The post Copper appeared first on MINING.COM.</p>]]></description>
<media:content url="https://img.example.com/cu.jpg" medium="image"/></item>
<item><title>Short</title><link>https://x.com/a</link><pubDate>${now}</pubDate></item>
</channel></rss>`;

const gnews = `<?xml version="1.0"?><rss><channel>
<item><title>Copper price hits record high after Chile mine output falls - Reuters</title>
<link>https://news.google.com/rss/articles/abc</link><pubDate>${now}</pubDate>
<description>&lt;ol&gt;&lt;li&gt;&lt;a href="https://news.google.com/x1" target="_blank"&gt;Copper hits record&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font color="#6f6f6f"&gt;Bloomberg&lt;/font&gt;&lt;/li&gt;&lt;li&gt;&lt;a href="https://news.google.com/x2"&gt;Copper surges&lt;/a&gt;&amp;nbsp;&lt;font color="#6f6f6f"&gt;Economic Times&lt;/font&gt;&lt;/li&gt;&lt;/ol&gt;</description>
<source url="https://www.reuters.com">Reuters</source></item>
<item><title>India beat Australia in thrilling final over at Perth - ESPNcricinfo</title>
<link>https://news.google.com/rss/articles/def</link><pubDate>${now}</pubDate><description>x</description><source url="https://espncricinfo.com">ESPNcricinfo</source></item>
</channel></rss>`;

const atom = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
<entry><title type="html">New Apple Vision headset launches with M5 chip</title>
<link rel="alternate" href="https://www.theverge.com/apple-vision"/><link rel="replies" href="https://x/comments"/>
<published>${new Date().toISOString()}</published><content type="html">&lt;img src="https://cdn/v.jpg"&gt;&lt;p&gt;Apple's new headset is lighter.&lt;/p&gt;</content></entry></feed>`;

const a = parseFeed(rss, { cat: 'mining', type: 'rss', name: 'MINING.COM' });
assert.equal(a.length, 2);
assert.equal(a[0].img, 'https://img.example.com/cu.jpg');
assert.equal(a[0].url, 'https://www.mining.com/copper-record/');
assert.ok(a[0].summary.startsWith('Benchmark copper'), a[0].summary);
assert.ok(!a[0].summary.includes('appeared first'));

const g = parseFeed(gnews, { cat: 'mining', type: 'gnews' });
assert.equal(g[0].title, 'Copper price hits record high after Chile mine output falls');
assert.deepEqual(g[0].sources.map((s) => s.n), ['Reuters', 'Bloomberg', 'Economic Times']);

const v = parseFeed(atom, { cat: 'tech', type: 'rss', name: 'The Verge' });
assert.equal(v[0].url, 'https://www.theverge.com/apple-vision');
assert.equal(v[0].img, 'https://cdn/v.jpg');
assert.equal(v[0].summary, "Apple's new headset is lighter.");

const cl = cluster([...a, ...g, ...v].filter((x) => x.title.length > 12).map((x) => ({ ...x, firstSeen: Date.now() })));
const cu = cl.find((c) => /copper/i.test(c.title));
assert.equal(cl.filter((c) => /copper/i.test(c.title)).length, 1, 'copper story should merge');
assert.equal(cu.v, 4, 'MINING.COM + Reuters + Bloomberg + ET');
assert.ok(cu.summary.startsWith('Benchmark'));
assert.equal(cu.img, 'https://img.example.com/cu.jpg');
assert.equal(cl.length, 3);

// stable ids: re-clustering the output with a fresh duplicate keeps the id
const again = cluster([...cl, ...g.map((x) => ({ ...x, firstSeen: Date.now() }))]);
assert.equal(again.find((c) => /copper/i.test(c.title)).id, cu.id);
assert.equal(again.length, 3);

assert.equal(stripHtml('&lt;b&gt;Hi&lt;/b&gt; &amp; bye'), 'Hi & bye');
console.log('All parser/cluster tests passed ✓');
