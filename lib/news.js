// Headlines from the RSS feeds chosen on the settings page. Only titles are used: no images, no links.
const PER_SITE = 10;
const MAX = 40;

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

// Reads one feed: { title, items }. Throws when there are no headlines in it.
export async function readFeed(url, name = '') {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; superscreen/1.0)' }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const items = parseFeed(xml, name);
  if (!items.length) throw new Error(`no headlines in the reply, which starts: ${xml.slice(0, 120).replace(/\s+/g, ' ')}`);
  return { title: clean(tag(xml.split(/<item[\s>]/i)[0], 'title')), items };
}

// feeds: [{ name, url, group? }]. Returns { byUrl, items }. A feed that fails keeps its previous headlines.
export async function loadNews(feeds, previous) {
  const byUrl = {};
  await Promise.all(feeds.map(async ({ url, name, group }) => {
    try {
      byUrl[url] = (await readFeed(url, group ? `${group} · ${name}` : name)).items;
    } catch (err) {
      console.error(`news ${group || ''} ${name}: ${err.message}`);
      if (previous?.byUrl?.[url]) byUrl[url] = previous.byUrl[url];
    }
  }));
  if (!Object.keys(byUrl).length) throw new Error('no news feed could be read');
  // Newest first within each feed, taking turns between feeds so a busy one doesn't crowd out the rest.
  const seen = new Set(), items = [];
  const lists = Object.values(byUrl);
  for (let i = 0; i < PER_SITE; i++) for (const l of lists) {
    if (l[i] && !seen.has(l[i].title)) { seen.add(l[i].title); items.push(l[i]); }
  }
  return { byUrl, items: items.slice(0, MAX) };
}
