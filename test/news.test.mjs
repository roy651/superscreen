import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, loadNews } from '../lib/news.js';
import { NEWS, NEWS_SITES } from '../lib/config.js';
import { fontsCss, FONT_PAIRS } from '../lib/fonts.js';

const feed = `<?xml version="1.0"?><rss><channel><title>שם הערוץ</title>
<item><title><![CDATA[ראשון &quot;בציטוט&quot;]]></title><pubDate>Tue, 22 Dec 2026 08:00:00 +0200</pubDate></item>
<item><title>שני &amp;quot;כפול&amp;quot; &#1488;</title><pubDate>Tue, 22 Dec 2026 10:00:00 +0200</pubDate></item>
<item><title></title></item></channel></rss>`;

test('headlines are decoded, newest first, without the channel title', () => {
  const out = parseFeed(feed, 'x');
  assert.deepEqual(out.map((h) => h.title), ['שני "כפול" א', 'ראשון "בציטוט"']);
  assert.equal(out[0].at, '2026-12-22T08:00:00.000Z');
});

test('every chosen news site has a feed address', () => {
  for (const id of NEWS.sites) assert.match(NEWS_SITES[id]?.url || '', /^https:/, id);
});

test('a feed that fails keeps its previous headlines', async (t) => {
  const feeds = [{ url: 'https://a.example/rss', name: 'א' }, { url: 'https://b.example/rss', name: 'ב' }];
  const old = { byUrl: { [feeds[0].url]: [{ title: 'ישן', site: 'א', at: null }], 'https://removed.example': [{ title: 'הוסר', site: 'x', at: null }] } };
  t.mock.method(globalThis, 'fetch', async (u) => { if (u === feeds[0].url) throw new Error('offline'); return new Response(feed); });
  t.mock.method(console, 'error', () => {});
  assert.deepEqual((await loadNews(feeds, old)).items.map((h) => h.title), ['ישן', 'שני "כפול" א', 'ראשון "בציטוט"']);
  await assert.rejects(loadNews([feeds[0]]));
});

test('fonts: each pair loads both of its fonts, and a typo falls back', () => {
  for (const [id, p] of Object.entries(FONT_PAIRS)) for (const f of [p.display, p.text]) assert.ok(fontsCss(id).split('\n')[0].includes(f.replaceAll(' ', '+')), `${id}: ${f}`);
  assert.equal(fontsCss('nope'), fontsCss('rubik'));
});
