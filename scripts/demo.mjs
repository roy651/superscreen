// Demo mode: runs the screen on your computer with made-up events, lists and photos.
// No accounts, no database. Real weather for HOME if you're online.
//   npm run demo   →   open http://localhost:4180/?k=demo
// What you set up (settings, lists, events moved between people) is kept in .local/home.json, which git ignores.
// --fresh starts from the made-up family and saves nothing.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { laneEvents, loadCalendars, todayInTz } from '../lib/calendar.js';
import { loadAlbum } from '../lib/photos.js';
import { loadWeather } from '../lib/weather.js';
import { loadNews } from '../lib/news.js';
import { fontsCss } from '../lib/fonts.js';
import { googleRoute, googleFeeds, addTargets, addEvent } from '../lib/google.js';
import { understand } from '../lib/voice.js';
import { effective, view, change, SettingsError } from '../lib/settings.js';
import * as cfg from '../lib/config.js';

try { process.loadEnvFile('.env'); } catch {} // optional: GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, to try the sign-in
process.env.FRAME_TOKEN = 'demo'; // encrypts what you enter on the settings page (scripts/deploy.mjs relies on this value); it's no secret, so treat .local/home.json as private
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const HOME_FILE = path.join(ROOT, '.local', 'home.json');
const fresh = process.argv.includes('--fresh');
let kept = {};
if (!fresh && fs.existsSync(HOME_FILE)) {
  try { kept = JSON.parse(fs.readFileSync(HOME_FILE, 'utf8')); } catch (err) {
    console.error(`Can't read ${HOME_FILE} (${err.message}). Nothing was changed. Fix or move that file, or run with --fresh.`);
    process.exit(1);
  }
}
let saved = kept.settings || {};
const PORT = Number(process.env.PORT) || 4180;
const PUBLIC = path.join(ROOT, 'public');

// ── made-up data ────────────────────────────────────────────
const at = (dayOffset, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + dayOffset); d.setHours(h, m, 0, 0); return d; };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const [a, b] = cfg.PEOPLE.filter((p) => !p.kid && p.id !== cfg.FAMILY).map((p) => p.id);
let n = 0;
const ev = (person, kind, title, day, h, m, mins, loc = '') => ({
  id: `demo:${n}`, uid: `demo-${n++}`, title, loc, person, kind, allDay: false,
  start: at(day, h, m).toISOString(), end: new Date(+at(day, h, m) + mins * 60000).toISOString(),
});
const allDay = (person, title, day, days = 1) => ({
  id: `demo:${n}`, uid: `demo-${n++}`, title, loc: '', person, kind: 'personal', allDay: true,
  start: ymd(at(day, 0)), end: ymd(at(day + days, 0)),
});
const byCal = { demo: [
  ev(a, 'work', 'סטנדאפ צוות', 0, 9, 30, 30), ev(a, 'work', 'סקירת תכנון', 0, 13, 0, 60),
  ev(a, 'personal', 'רופא שיניים', 0, 16, 0, 45, 'רחוב הרצל 12'),
  ev(b, 'personal', 'קבוצת ריצה', 0, 7, 0, 60), ev(b, 'work', 'שיחה עם לקוח', 0, 11, 0, 60),
  ev(b, 'personal', 'איסוף מהגן', 0, 15, 0, 30), ev(b, 'personal', 'שיעור שחייה', 0, 17, 0, 45, 'המרכז הקהילתי'),
  ev(a, 'personal', 'ארוחת ערב עם השכנים', 0, 18, 30, 120), ev(b, 'personal', 'ארוחת ערב עם השכנים', 0, 18, 30, 120),
  allDay(b, 'יום פיג׳מות בגן', 1), ev(a, 'personal', 'חוג כדורגל', 2, 10, 0, 60),
  ev(b, 'work', 'יום גיבוש', 3, 9, 0, 480), allDay(a, 'סבתא מתארחת', 4, 3), ev(a, 'personal', 'שוק איכרים', 5, 9, 0, 90),
] };
// After signing in to Google and choosing calendars, their real events replace the made-up ones.
let real = null;
async function refreshEvents() { real = googleFeeds(saved).length ? await loadCalendars(real, googleFeeds(saved)) : null; }
const googleStore = { get: async () => saved, save: async (s) => { saved = s; await refreshEvents(); } };
let lanes = kept.lanes || {};
let items = kept.items || [
  ...['חלב', 'ביצים', 'בננות', 'קפה', 'סבון כלים', 'נרות יום הולדת'].map((text, i) => ({ list: 'shopping', text, done: i === 3 })),
  ...['להזמין טיסות', 'להחזיר ספרים לספרייה', 'לקבוע טיפול לרכב'].map((text) => ({ list: 'todo', text, done: false })),
].map((i) => ({ id: randomUUID(), created_at: new Date().toISOString(), done_at: null, ...i }));
let notes = { digest: null, reminders: [{ id: '1', title: 'להחזיר ספרים לספרייה עד שישי', body: 'שלושה ספרים בסלסלה ליד הדלת.', who: '', urgent: false, created_at: new Date().toISOString() }] };
if (process.argv.includes('--digest')) {
  notes.digest = { id: 2, created_at: new Date().toISOString(), title: 'צהריים עמוסים, ערב רגוע',
    body: `${cfg.PEOPLE[0].name} – סטנדאפ בבוקר, סקירת תכנון אחרי הצהריים ורופא שיניים ב־16:00.\n${cfg.PEOPLE[1].name} – איסוף מהגן ב־15:00 ושחייה ב־17:00.\nארוחת ערב עם השכנים ב־18:30.\n- **לארוז תיק שחייה**\n- לקנות נרות יום הולדת` };
}
// Picsum serves free sample photos.
let photos = Array.from({ length: 12 }, (_, i) => {
  const portrait = i % 4 === 3;
  return { url: `https://picsum.photos/seed/superscreen${i}/${portrait ? '1080/1440' : '1920/1080'}#`, w: portrait ? 1080 : 1920, h: portrait ? 1440 : 1080, taken: Date.now() - i * 40 * 86400000 };
});

// Sample weather by default (so screenshots look the same any time of day); --live-weather uses HOME's real forecast.
const icons = ['sun', 'sun', 'partly', 'partly', 'cloud', 'rain', 'sun'];
let weather = {
  now: { t: 18, feels: 17, icon: 'sun', text: 'בהיר' }, hi: 22, lo: 11, advice: 'הפרשי טמפרטורה גדולים היום. כדאי להתלבש בשכבות.',
  hours: ['עכשיו', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'].map((label, i) => ({ label, t: 18 + Math.min(i, 4) - Math.max(0, i - 5), pop: 0, icon: i < 4 ? 'sun' : 'partly', text: '' })),
  days: Array.from({ length: 7 }, (_, i) => ({ date: ymd(at(i, 0)), hi: 22 - (i % 3) * 2, lo: 11 - (i % 2), pop: icons[i] === 'rain' ? 70 : 0, rain: icons[i] === 'rain' ? 6 : 0, wind: 14 + i, icon: icons[i], text: { sun: 'בהיר', partly: 'מעונן חלקית', cloud: 'מעונן', rain: 'ממטרים' }[icons[i]] })),
  sunrise: `${ymd(at(0, 0))}T06:34`, sunset: `${ymd(at(0, 0))}T16:41`,
  more: { humidity: 58, wind: 12, gusts: 24, windUnit: 'קמ״ש', uv: 4,
    hours: Array.from({ length: 12 }, (_, i) => ({ label: i ? `${(10 + i * 2) % 24}:00` : 'עכשיו', t: [18, 20, 22, 21, 18, 16, 14, 13, 12, 11, 12, 16][i], pop: i > 8 ? 40 : 0, icon: i < 4 ? 'sun' : i < 9 ? 'moon' : 'cloud', text: '' })) },
};
if (process.argv.includes('--live-weather')) {
  try { weather = await loadWeather(); } catch { console.log('(offline: using sample weather)'); }
}

// Made-up headlines by default; --live-news reads the real sites chosen in lib/config.js.
let news = ['נפתחה ספרייה חדשה בשכונה, עם פינת קריאה לילדים', 'הגשם חוזר: בסוף השבוע צפויים ממטרים ברוב אזורי הארץ', 'מחקר: משפחות שאוכלות יחד צוחקות יותר']
  .map((title, i) => ({ title, site: 'לדוגמה', at: new Date(Date.now() - (i + 1) * 25 * 60000).toISOString() }));
const sampleNews = news;
async function refreshNews() {
  const { feeds } = effective(saved);
  if (!feeds.length) return;
  console.log(`Loading live news from ${feeds.length} feed(s) (up to 10 seconds)…`);
  try { news = (await loadNews(feeds)).items; console.log(`(live news: ${news.length} headlines)`); } catch (err) { news = sampleNews; console.log(`(live news failed: ${err.message}; using sample headlines)`); }
}
const liveNews = process.argv.includes('--live-news');
if (liveNews) await refreshNews();

// Reconnect what was set up last time. Anything that can't be reached keeps its sample data.
if (googleFeeds(saved).length) { console.log('Loading your calendars…'); await refreshEvents().catch((err) => console.log(`(calendars failed: ${err.message})`)); }
if (saved.album) await loadAlbum(effective(saved).albumUrl).then((p) => { photos = p; }, (err) => console.log(`(photo album failed: ${err.message})`));
if (!liveNews && (saved.sites || saved.custom?.length)) await refreshNews();

// Written to a second file first, so a crash halfway can't damage the real one.
const snapshot = () => JSON.stringify({ settings: saved, lanes, items }, null, 2);
let written = snapshot();
function keep() {
  const now = snapshot();
  if (fresh || now === written) return;
  try {
    fs.mkdirSync(path.dirname(HOME_FILE), { recursive: true, mode: 0o700 });
    fs.writeFileSync(`${HOME_FILE}.tmp`, now, { mode: 0o600 });
    fs.renameSync(`${HOME_FILE}.tmp`, HOME_FILE);
    written = now;
  } catch (err) { console.error(`Couldn't save to ${HOME_FILE}: ${err.message}`); }
}

const state = () => ({
  ...(({ feeds, newsSeconds, fonts, alerts, screensaverMinutes, voiceReplies, people, household }) => ({ news: { items: feeds.length ? news : [], seconds: newsSeconds }, fonts, alerts, screensaverMinutes, voiceReplies, people, household }))(effective(saved)),
  today: todayInTz(), tz: cfg.TZ, place: cfg.HOME.name,  family: cfg.FAMILY, events: laneEvents(real?.byCal || byCal, lanes, effective(saved).people),
  calendars: { configured: 1, errors: [], reconnect: real?.reconnect || [], addTo: real ? addTargets(saved) : [{ id: 'demo', name: 'יומן לדוגמה', person: a }] }, weather, items, usuals: cfg.USUALS, chores: cfg.CHORES,
  joke: { setup: 'איך קוראים לדינוזאור שישן חזק?', punchline: 'נוחרוזאור!', emoji: '🦕' },
  countdowns: cfg.COUNTDOWNS.filter((c) => c.date >= todayInTz()), photos, notes,
  birthdays: [{ name: 'סבא', date: ymd(at(3, 0)), in: 3, turns: null }],
});

// ── server ─────────────────────────────────────────────────
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', mp3: 'audio/mpeg', png: 'image/png' };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const json = (d) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(d)); };
  let body = '';
  for await (const c of req) body += c;
  const raw = body;
  body = body && req.headers['content-type']?.includes('json') ? JSON.parse(body) : {};

  if (url.pathname.startsWith('/api/')) {
    res.on('finish', keep);
    const p = url.pathname.slice(5);
    if (p === 'fonts.css') { res.setHeader('Content-Type', 'text/css; charset=utf-8'); return res.end(fontsCss(url.searchParams.get('pair'))); }
    if (p === 'google' || p.startsWith('google/')) {
      const r = await googleRoute(p, new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body: raw || undefined }), googleStore);
      res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v));
      return res.end(await r.text());
    }
    if (p === 'events') {
      try {
        if (real) { await addEvent(saved, body); await refreshEvents(); } else {
          const [h, m] = (body.time || '0:0').split(':').map(Number), d = Math.round((new Date(`${body.date}T00:00`) - at(0, 0)) / 86400000);
          byCal.demo.push(body.time ? ev(a, 'personal', body.title, d, h, m, body.minutes) : allDay(a, body.title, d));
        }
      } catch (err) { res.statusCode = err instanceof SettingsError ? 400 : 500; return json({ error: err.message }); }
      return json(state());
    }
    if (p === 'settings' && req.method === 'GET') return json(view(saved));
    if (p === 'settings') {
      try { saved = await change(saved, body); } catch (err) {
        if (!(err instanceof SettingsError)) throw err;
        res.statusCode = 400; return json({ error: err.message });
      }
      if (['sites', 'addFeed', 'removeFeed'].some((k) => k in body) && (liveNews || 'addFeed' in body)) await refreshNews();
      if (body.album) photos = await loadAlbum(effective(saved).albumUrl);
      return json(view(saved));
    }
    if (p === 'state' || p === 'refresh') return json(state());
    if (p === 'items' && req.method === 'GET') return json({ items });
    const addItem = (list, text) => { if (!items.some((i) => !i.done && i.list === list && i.text.toLowerCase() === text.toLowerCase())) items.push({ id: randomUUID(), list, text, done: false, created_at: new Date().toISOString() }); };
    if (p === 'items') { addItem(body.list, body.text.trim()); return json({ items }); }
    if (p === 'voice') {
      try {
        const plan = await understand({ text: body.text, apiKey: effective(saved).jokeKey, state: state() });
        plan.add.forEach((a) => addItem(a.list, a.text));
        items = items.map((i) => (plan.check.includes(i.id) ? { ...i, done: true } : i));
        return json({ ...plan, items });
      } catch (err) { res.statusCode = err instanceof SettingsError ? 400 : 500; return json({ error: err.message }); }
    }
    if (p === 'items/toggle') { items = items.map((i) => (i.id === body.id ? { ...i, done: !i.done } : i)); return json({ items }); }
    if (p === 'items/clear') { items = items.filter((i) => !(i.list === body.list && i.done)); return json({ items }); }
    if (p === 'items/delete') { items = items.filter((i) => i.id !== body.id); return json({ items }); }
    if (p === 'notes/dismiss') { notes.reminders = notes.reminders.filter((r) => r.id !== body.id); return json({ notes }); }
    if (p === 'lane') { if (body.lane === 'auto') delete lanes[body.uid]; else lanes[body.uid] = body.lane; return json(state()); }
    res.statusCode = 404; return json({ error: 'not found' });
  }
  if (url.pathname === '/version.json') return json({ version: 'dev' });
  const rel = url.pathname === '/' ? 'index.html' : url.pathname === '/lists' ? 'lists.html' : url.pathname === '/settings' ? 'settings.html' : url.pathname === '/inbox' ? 'inbox.html' : url.pathname.slice(1);
  const file = path.join(PUBLIC, rel);
  if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('Content-Type', TYPES[file.split('.').pop()] || 'application/octet-stream');
  let out = fs.readFileSync(file);
  // ?at=09:05 pretends it's that time of day (handy for screenshots).
  const fake = /^\d{1,2}:\d{2}$/.test(url.searchParams.get('at') || '') && rel === 'index.html' && url.searchParams.get('at');
  if (fake) out = String(out).replace('<head>', `<head><script>(function(){var D=Date,t=new D(),p='${fake}'.split(':');t.setHours(+p[0],+p[1],0,0);var off=t-D.now();
    function F(){return arguments.length?new (Function.prototype.bind.apply(D,[null].concat([].slice.call(arguments))))():new D(D.now()+off)}
    F.prototype=D.prototype;F.now=function(){return D.now()+off};F.parse=D.parse;F.UTC=D.UTC;window.Date=F;})()</script>`);
  res.end(out);
}).listen(PORT, '127.0.0.1', () => console.log(`
Superscreen is running. Open these in your browser:
  Wall screen:  http://localhost:${PORT}/?k=demo
  Phone lists:  http://localhost:${PORT}/lists?k=demo
  Settings:     http://localhost:${PORT}/settings?k=demo
${fresh ? 'Nothing you change will be saved (--fresh).' : 'Your settings and lists are saved in .local/home.json, on this computer only.'}
Keep this window open. Press Ctrl+C to stop.`));
