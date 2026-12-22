// What the family changes on the settings page (/settings), layered over the defaults in config.js.
// This file never touches the database: callers pass in what's saved and store what comes back.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { FONTS, NEWS, NEWS_SITES, ALERTS, SCREENSAVER_MINUTES, VOICE_REPLIES, HOUSEHOLD, JOKE_API_KEY_ENV } from './config.js';
import { COLORS, MAX_PEOPLE, savedPeople, peopleOf, jokeAudience } from './people.js';
import { FONT_PAIRS } from './fonts.js';
import { readFeed } from './news.js';
import { loadAlbum } from './photos.js';

export const ALERT_CHOICES = [5, 10, 15, 30, 60];
export const SCREENSAVER_CHOICES = [1, 3, 5, 10, 0]; // 0 = never
export const SECONDS_CHOICES = [10, 15, 30, 60];
const MAX_FEEDS = 20;

export class SettingsError extends Error {} // its message is shown to the person, so it's in Hebrew

// Secrets are encrypted with a key derived from FRAME_TOKEN, so a copy of the database doesn't reveal them.
// Changing FRAME_TOKEN makes them unreadable, and they have to be entered again.
const cipherKey = () => Buffer.from(hkdfSync('sha256', process.env.FRAME_TOKEN || '', 'superscreen', 'settings', 32));
export function seal(text) {
  if (!process.env.FRAME_TOKEN) throw new Error('FRAME_TOKEN is not set');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', cipherKey(), iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
export function unseal(sealed) {
  if (!sealed) return '';
  try {
    const b = Buffer.from(sealed, 'base64');
    const d = createDecipheriv('aes-256-gcm', cipherKey(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return ''; }
}

// Everything the server needs, secrets included. Never send this to a page.
export function effective(saved) {
  const s = saved || {};
  const sites = (s.sites || NEWS.sites).filter((id) => NEWS_SITES[id]);
  return {
    household: s.household || HOUSEHOLD,
    people: peopleOf(s),
    jokeAudience: jokeAudience(s),
    fonts: FONT_PAIRS[s.fonts] ? s.fonts : FONTS,
    sites,
    custom: s.custom || [],
    feeds: [...sites.map((id) => NEWS_SITES[id]), ...(s.custom || [])],
    newsSeconds: s.newsSeconds || NEWS.seconds,
    alerts: { ...ALERTS, ...s.alerts },
    screensaverMinutes: s.screensaverMinutes ?? SCREENSAVER_MINUTES,
    voiceReplies: s.voiceReplies ?? VOICE_REPLIES,
    albumUrl: unseal(s.album) || process.env.ALBUM_URL || '',
    jokeKey: unseal(s.jokeKey) || process.env[JOKE_API_KEY_ENV] || '',
  };
}

// What the settings page sees: choices and current values, but only whether a secret is set.
export function view(saved) {
  const e = effective(saved);
  const from = (sealed, env) => (unseal(sealed) ? 'settings' : env ? 'env' : null);
  return {
    household: e.household, people: e.people, colors: COLORS, maxPeople: MAX_PEOPLE,
    fonts: e.fonts, fontPairs: Object.entries(FONT_PAIRS).map(([id, p]) => ({ id, display: p.display, text: p.text, label: p.label })),
    sites: e.sites, catalog: Object.entries(NEWS_SITES).map(([id, s]) => ({ id, name: s.name, group: s.group || '' })),
    custom: e.custom, newsSeconds: e.newsSeconds, alerts: e.alerts, screensaverMinutes: e.screensaverMinutes, voiceReplies: e.voiceReplies,
    album: from(saved?.album, process.env.ALBUM_URL), jokeKey: from(saved?.jokeKey, process.env[JOKE_API_KEY_ENV]),
    choices: { alerts: ALERT_CHOICES, screensaver: SCREENSAVER_CHOICES, seconds: SECONDS_CHOICES },
  };
}

function publicUrl(raw) {
  let u;
  try { u = new URL(String(raw || '').trim()); } catch { throw new SettingsError('הכתובת לא תקינה. היא צריכה להתחיל ב־https://'); }
  // Names only: no IP addresses or machines on a private network.
  if (!/^https?:$/.test(u.protocol) || u.username || u.port || !/\.[a-z]{2,}$/i.test(u.hostname) || /\.(local|internal|localhost)$/i.test(u.hostname)) throw new SettingsError('הכתובת לא תקינה.');
  return u.href;
}

export async function checkClaudeKey(apiKey) {
  if (apiKey.startsWith('sk-ant-admin')) throw new SettingsError('זה מפתח ניהול (Admin). צריך מפתח רגיל, מהעמוד API keys.');
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  try { await new Anthropic({ apiKey, maxRetries: 0, timeout: 10000 }).models.list({ limit: 1 }); } catch (err) {
    console.error(`claude key: ${err.message}`);
    // The request itself is always valid, so a 400 means a key for the whole organization, which needs a workspace named too.
    if (err.status === 400) throw new SettingsError('המפתח נוצר עבור כל הארגון. צרו מפתח חדש, ובשדה Scope בחרו Workspace אחד (למשל Default) ולא Organization.');
    if (err.status === 401) throw new SettingsError('Claude לא קיבל את המפתח. בדקו שהעתקתם את כולו ושהוא לא פג או נמחק.');
    if (err.status === 403) throw new SettingsError('למפתח הזה אין הרשאה להשתמש ב־Claude. צרו מפתח חדש עם החשבון שלכם.');
    throw new SettingsError('לא הצלחנו לבדוק את המפתח מול Claude. נסו שוב עוד רגע.');
  }
}

function personName(raw, others) {
  const name = String(raw || '').replace(/[\s<>&"]+/g, ' ').trim().slice(0, 20).trim();
  if (!name) throw new SettingsError('חסר שם.');
  if (others.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new SettingsError('כבר יש מישהו בשם הזה.');
  return name;
}

const pickFrom = (choices, v) => { if (!choices.includes(v)) throw new SettingsError('ערך לא מוכר.'); return v; };

// Applies one change and returns the new saved value. `checks` can be replaced in tests.
export async function change(saved, body, checks = { readFeed, loadAlbum, checkClaudeKey }) {
  const s = { ...saved };
  if ('household' in body) {
    const name = String(body.household || '').trim().slice(0, 40);
    if (name) s.household = name; else delete s.household;
  }
  if ('addPerson' in body) {
    const all = savedPeople(s);
    if (all.length >= MAX_PEOPLE) throw new SettingsError(`יש מקום לעד ${MAX_PEOPLE} בני משפחה.`);
    const name = personName(body.addPerson?.name, [...all, ...peopleOf(s)]);
    s.people = [...all, { id: `p${randomBytes(4).toString('hex')}`, name, color: COLORS.find((c) => !all.some((p) => p.color === c)) || COLORS[0], kid: !!body.addPerson.kid }];
  }
  if ('person' in body) {
    const { id, ...set } = body.person || {};
    const all = savedPeople(s), old = all.find((p) => p.id === id);
    if (!old) throw new SettingsError('בן או בת המשפחה כבר לא ברשימה.');
    const p = { ...old };
    if ('name' in set) p.name = personName(set.name, peopleOf(s).filter((x) => x.id !== id));
    if ('color' in set) p.color = pickFrom(COLORS, set.color);
    if ('kid' in set) p.kid = !!set.kid;
    s.people = all.map((x) => (x.id === id ? p : x));
  }
  if ('removePerson' in body) {
    const left = savedPeople(s).filter((p) => p.id !== body.removePerson);
    if (!left.length) throw new SettingsError('צריך להישאר לפחות אדם אחד.');
    s.people = left;
    if (s.google) s.google = { ...s.google, calendars: (s.google.calendars || []).filter((c) => c.person !== body.removePerson) };
  }
  if ('fonts' in body) s.fonts = pickFrom(Object.keys(FONT_PAIRS), body.fonts);
  if ('sites' in body) s.sites = Object.keys(NEWS_SITES).filter((id) => Array.isArray(body.sites) && body.sites.includes(id));
  if ('newsSeconds' in body) s.newsSeconds = pickFrom(SECONDS_CHOICES, body.newsSeconds);
  if ('screensaverMinutes' in body) s.screensaverMinutes = pickFrom(SCREENSAVER_CHOICES, body.screensaverMinutes);
  if ('voiceReplies' in body) s.voiceReplies = !!body.voiceReplies;
  if ('alerts' in body) {
    const a = body.alerts || {};
    s.alerts = { ...ALERTS, ...s.alerts };
    if (Array.isArray(a.minutes)) s.alerts.minutes = ALERT_CHOICES.filter((m) => a.minutes.includes(m));
    if ('sound' in a) s.alerts.sound = !!a.sound;
    if ('work' in a) s.alerts.work = !!a.work;
  }
  if ('addFeed' in body) {
    const url = publicUrl(body.addFeed?.url);
    const custom = s.custom || [];
    if (custom.some((f) => f.url === url) || Object.values(NEWS_SITES).some((f) => f.url === url)) throw new SettingsError('הפיד הזה כבר ברשימה.');
    if (custom.length >= MAX_FEEDS) throw new SettingsError(`אפשר להוסיף עד ${MAX_FEEDS} פידים.`);
    let feed;
    try { feed = await checks.readFeed(url); } catch (err) { console.error(`feed ${url}: ${err.message}`); throw new SettingsError('לא מצאנו כותרות בכתובת הזאת. ודאו שזו כתובת RSS.'); }
    s.custom = [...custom, { url, name: String(body.addFeed.name || '').trim().slice(0, 40) || feed.title.slice(0, 40) || new URL(url).hostname }];
  }
  if ('removeFeed' in body) s.custom = (s.custom || []).filter((f) => f.url !== body.removeFeed);
  if ('album' in body) {
    if (!body.album) delete s.album;
    else {
      const url = publicUrl(body.album);
      if (!/^https:\/\/photos\.(app\.goo\.gl|google\.com)\//.test(url)) throw new SettingsError('זה לא קישור לאלבום ב־Google Photos.');
      try { await checks.loadAlbum(url); } catch (err) { console.error(`album: ${err.message}`); throw new SettingsError('לא מצאנו תמונות באלבום. ודאו שהשיתוף באמצעות קישור פעיל.'); }
      s.album = seal(url);
    }
  }
  if ('jokeKey' in body) {
    const key = String(body.jokeKey || '').replace(/[^\x21-\x7e]/g, ''); // pasting can add spaces and invisible direction marks
    if (!key) delete s.jokeKey;
    else { await checks.checkClaudeKey(key); s.jokeKey = seal(key); }
  }
  return s;
}
