// Headlines from the RSS feeds chosen in config.js (NEWS). Only titles are used: no images, no links.
import { NEWS, NEWS_SITES } from './config.js';

const PER_SITE = 10;
const MAX = 20;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };
const codePoint = (n) => { try { return String.fromCodePoint(n); } catch { return ''; } };
const decode = (s) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (m, hex, dec, name) =>
  (hex ? codePoint(parseInt(hex, 16)) : dec ? codePoint(+dec) : ENTITIES[name.toLowerCase()] ?? m));
const tag = (xml, name) => xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))?.[1] || '';
// Titles arrive as plain text, CDATA or escaped HTML, sometimes escaped twice.
const clean = (s) => decode(decode(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'))).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

export function parseFeed(xml, site) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(([item]) => {
    const at = Date.parse(clean(tag(item, 'pubDate')) || clean(tag(item, 'dc:date')));
    return { title: clean(tag(item, 'title')).slice(0, 200), site, at: Number.isNaN(at) ? null : new Date(at).toISOString() };
  }).filter((h) => h.title).sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, PER_SITE);
}

async function loadSite(id) {
  const { name, url } = NEWS_SITES[id];
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; superscreen/1.0)' }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const items = parseFeed(xml, name);
  if (!items.length) throw new Error(`no headlines in the reply, which starts: ${xml.slice(0, 120).replace(/\s+/g, ' ')}`);
  return items;
}

// { bySite, items }. A site that fails keeps its previous headlines.
export async function loadNews(previous) {
  const bySite = {};
  await Promise.all(NEWS.sites.map(async (id) => {
    try {
      if (!NEWS_SITES[id]) throw new Error('not listed in NEWS_SITES');
      bySite[id] = await loadSite(id);
    } catch (err) {
      console.error(`news ${id}: ${err.message}`);
      if (previous?.bySite?.[id]) bySite[id] = previous.bySite[id];
    }
  }));
  if (!Object.keys(bySite).length) throw new Error('no news feed could be read');
  const seen = new Set();
  const items = Object.values(bySite).flat().filter((h) => !seen.has(h.title) && seen.add(h.title))
    .sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, MAX);
  return { bySite, items };
}
