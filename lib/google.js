// Google sign-in, choosing calendars, and adding events. Several people can each connect their own account.
// Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (README: "להתחבר ל־Google"). Refresh tokens are stored encrypted.
import { createHash, randomBytes } from 'node:crypto';
import { seal, unseal, SettingsError } from './settings.js';
import { TZ } from './config.js';
import { peopleOf } from './people.js';

const DAY = 86400000;
const API = 'https://www.googleapis.com/calendar/v3';
// Only what's needed: read the names of the calendars, and read and write events.
const SCOPES = ['https://www.googleapis.com/auth/calendar.calendarlist.readonly', 'https://www.googleapis.com/auth/calendar.events'];
const COOKIE = '__session'; // the only cookie name Firebase Hosting passes on

const client = () => ({ client_id: process.env.GOOGLE_CLIENT_ID || '', client_secret: process.env.GOOGLE_CLIENT_SECRET || '' });
export const googleReady = () => !!(client().client_id && client().client_secret);

export class ReconnectError extends Error {} // the saved sign-in no longer works

const post = (url, form) => fetch(url, { method: 'POST', body: new URLSearchParams(form), signal: AbortSignal.timeout(15000) });

// Access tokens last an hour; they're kept in memory and never stored.
const access = new Map();
async function accessToken(account) {
  const hit = access.get(account.token);
  if (hit && hit.until > Date.now()) return hit.token;
  const refresh_token = unseal(account.token);
  if (!refresh_token) throw new ReconnectError(account.email);
  const res = await post('https://oauth2.googleapis.com/token', { ...client(), refresh_token, grant_type: 'refresh_token' });
  const data = await res.json().catch(() => ({}));
  if (data.error === 'invalid_grant') throw new ReconnectError(account.email);
  if (!res.ok) throw new Error(`Google sign-in: ${data.error || `HTTP ${res.status}`}`);
  access.set(account.token, { token: data.access_token, until: Date.now() + (data.expires_in - 120) * 1000 });
  return data.access_token;
}

async function google(account, path, { method = 'GET', body } = {}) {
  const res = await fetch(`${API}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${await accessToken(account)}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 401) { access.delete(account.token); throw new ReconnectError(account.email); }
  if (!res.ok) throw new Error(`Google Calendar: ${(await res.json().catch(() => null))?.error?.message || `HTTP ${res.status}`}`);
  return res.json();
}

async function pages(account, path, params) {
  const items = [];
  let pageToken;
  do {
    const page = await google(account, `${path}?${new URLSearchParams({ ...params, ...(pageToken ? { pageToken } : {}) })}`);
    items.push(...(page.items || []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return items;
}

const calendarsOf = async (account) => (await pages(account, 'users/me/calendarList', { maxResults: 250 }))
  .map((c) => ({ id: c.id, name: c.summaryOverride || c.summary, primary: !!c.primary, writable: ['owner', 'writer'].includes(c.accessRole) }))
  .sort((a, b) => b.primary - a.primary || b.writable - a.writable || a.name.localeCompare(b.name, 'he'));

const accountsOf = (saved) => saved?.google?.accounts || [];
const chosenOf = (saved) => (saved?.google?.calendars || []).filter((c) => peopleOf(saved).some((p) => p.id === c.person) && accountsOf(saved).some((a) => a.id === c.account));
const keyOf = (c) => `google:${c.account}:${c.id}`;

export function toEvent(cal, e) {
  const allDay = !!e.start.date;
  const start = allDay ? e.start.date : new Date(e.start.dateTime).toISOString();
  return {
    id: `${keyOf(cal)}:${e.id}`,
    uid: e.iCalUID || e.id,
    title: (e.summary || 'תפוס').trim(),
    loc: (e.location || '').split('\n')[0].trim(),
    notes: (e.description || '').slice(0, 600), // only used for lane rules; not sent to the frame
    person: cal.person, kind: cal.kind, allDay, start,
    end: allDay ? e.end?.date || start : new Date(e.end?.dateTime || start).toISOString(),
  };
}
const showEvent = (e) => e.status !== 'cancelled' && e.start && e.eventType !== 'workingLocation'
  && !e.attendees?.some((a) => a.self && a.responseStatus === 'declined');

// The chosen calendars, in the form loadCalendars() (lib/calendar.js) takes.
export const googleFeeds = (saved) => chosenOf(saved).map((cal) => ({
  id: keyOf(cal),
  load: async () => (await pages(accountsOf(saved).find((a) => a.id === cal.account), `calendars/${encodeURIComponent(cal.id)}/events`, {
    singleEvents: 'true', orderBy: 'startTime', maxResults: '2500',
    timeMin: new Date(Date.now() - 2 * DAY).toISOString(), timeMax: new Date(Date.now() + 42 * DAY).toISOString(),
  })).filter(showEvent).map((e) => toEvent(cal, e)),
}));

// Calendars new events can be added to, for the wall screen.
export const addTargets = (saved) => chosenOf(saved).filter((c) => c.writable).map((c) => ({ id: keyOf(c), name: c.name, person: c.person }));

// The Google event for what was typed on the wall screen. Times are local to the household (TZ).
export function newEvent({ title, date, time, minutes }) {
  const summary = String(title || '').trim().slice(0, 200);
  if (!summary) throw new SettingsError('חסר שם לאירוע.');
  const day = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(date || '') || isNaN(day) || day.toISOString().slice(0, 10) !== date) throw new SettingsError('התאריך לא תקין.');
  if (!time) return { summary, start: { date }, end: { date: new Date(+day + DAY).toISOString().slice(0, 10) } };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new SettingsError('השעה לא תקינה.');
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1440) throw new SettingsError('משך האירוע לא תקין.');
  const end = new Date(+new Date(`${date}T${time}:00Z`) + minutes * 60000).toISOString().slice(0, 19);
  return { summary, start: { dateTime: `${date}T${time}:00`, timeZone: TZ }, end: { dateTime: end, timeZone: TZ } };
}

export async function addEvent(saved, body) {
  const cal = chosenOf(saved).find((c) => c.writable && keyOf(c) === body.calendar);
  if (!cal) throw new SettingsError('היומן הזה כבר לא מחובר.');
  const event = newEvent(body);
  try {
    await google(accountsOf(saved).find((a) => a.id === cal.account), `calendars/${encodeURIComponent(cal.id)}/events`, { method: 'POST', body: event });
  } catch (err) {
    if (err instanceof ReconnectError) throw new SettingsError('החיבור ל־Google פג. התחברו מחדש בהגדרות.');
    throw err;
  }
}

// ── sign-in ───────────────────────────────────────────────
// The page says which address it's on, because hosting in between can hide it from us. Google only sends people
// back to addresses registered for this app.
function siteOf(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new SettingsError('ערך לא מוכר.'); }
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new SettingsError('התחברות ל־Google אפשרית רק מכתובת שמתחילה ב־https.');
  return url.origin;
}
const callbackUrl = (site) => `${site}/api/google/callback`;
const cookie = (site, value, age) => `${COOKIE}=${value}; Path=/api/google; HttpOnly; SameSite=Lax; Max-Age=${age}${site.startsWith('https') ? '; Secure' : ''}`;
const PRIVATE = 'private, no-store'; // without "private", Firebase Hosting drops the cookie

// The sealed cookie ties the answer from Google to the browser that asked, so nobody can slip their own account in.
function start({ from, site: page }) {
  if (!googleReady()) throw new SettingsError('חסרים פרטי החיבור ל־Google.');
  const site = siteOf(page);
  const state = randomBytes(24).toString('base64url'), verifier = randomBytes(48).toString('base64url');
  const sealed = encodeURIComponent(seal(JSON.stringify({ state, verifier, site, from: from === 'wall' ? 'wall' : '', until: Date.now() + 10 * 60000 })));
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: client().client_id, redirect_uri: callbackUrl(site), response_type: 'code', scope: ['openid', 'email', ...SCOPES].join(' '),
    access_type: 'offline', prompt: 'consent select_account', state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  })}`;
  return new Response(JSON.stringify({ url }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': PRIVATE, 'Set-Cookie': cookie(site, sealed, 600) } });
}

async function finish(request, store) {
  const q = new URL(request.url).searchParams;
  let ask = null;
  try { ask = JSON.parse(unseal(decodeURIComponent((request.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1] || ''))); } catch {}
  const back = (result) => new Response(null, { status: 303, headers: {
    Location: `/settings?google=${result}${ask?.from === 'wall' ? '&from=wall' : ''}`, 'Cache-Control': PRIVATE, 'Set-Cookie': cookie(ask?.site || 'https:', '', 0),
  } });
  if (!ask || ask.until < Date.now() || ask.state !== q.get('state')) return back('expired');
  if (q.get('error')) return back(q.get('error') === 'access_denied' ? 'denied' : 'failed');
  try {
    const res = await post('https://oauth2.googleapis.com/token', {
      ...client(), code: q.get('code') || '', code_verifier: ask.verifier, redirect_uri: callbackUrl(ask.site), grant_type: 'authorization_code',
    });
    const data = await res.json();
    if (!res.ok || !data.refresh_token) throw new Error(data.error || 'no refresh token');
    // Google lets people untick single permissions.
    if (!SCOPES.every((s) => (data.scope || '').split(' ').includes(s))) return back('partial');
    // The ID token came straight from Google over HTTPS, so its signature doesn't need checking.
    const { sub, email } = JSON.parse(Buffer.from(data.id_token.split('.')[1], 'base64url'));
    const saved = await store.get();
    await store.save({ ...saved, google: {
      calendars: saved.google?.calendars || [],
      accounts: [...accountsOf(saved).filter((a) => a.id !== sub), { id: sub, email, token: seal(data.refresh_token) }],
    } });
    return back('ok');
  } catch (err) {
    console.error(`google sign-in: ${err.message}`);
    return back('failed');
  }
}

// ── what the settings page needs ──────────────────────────
async function overview(saved) {
  const chosen = chosenOf(saved);
  return {
    ready: googleReady(),
    accounts: await Promise.all(accountsOf(saved).map(async (a) => {
      try {
        return { id: a.id, email: a.email, calendars: (await calendarsOf(a)).map((c) => {
          const pick = chosen.find((x) => x.account === a.id && x.id === c.id);
          return { ...c, person: pick?.person || null, kind: pick?.kind || 'personal' };
        }) };
      } catch (err) {
        console.error(`google ${err.message}`);
        return { id: a.id, email: a.email, error: err instanceof ReconnectError ? 'reconnect' : 'failed' };
      }
    })),
  };
}

async function choose(saved, { account, id, person, kind }) {
  const a = accountsOf(saved).find((x) => x.id === account);
  if (!a) throw new SettingsError('החשבון הזה כבר לא מחובר.');
  const others = (saved.google.calendars || []).filter((c) => !(c.account === account && c.id === id));
  if (!person) return { ...saved, google: { ...saved.google, calendars: others } };
  if (!peopleOf(saved).some((p) => p.id === person)) throw new SettingsError('ערך לא מוכר.');
  const cal = (await calendarsOf(a)).find((c) => c.id === id);
  if (!cal) throw new SettingsError('היומן הזה לא נמצא בחשבון.');
  return { ...saved, google: { ...saved.google, calendars: [...others, { account, id, name: cal.name, writable: cal.writable, person, kind: kind === 'work' ? 'work' : 'personal' }] } };
}

async function disconnect(saved, { account }) {
  const a = accountsOf(saved).find((x) => x.id === account);
  const token = a && unseal(a.token);
  if (token) await post('https://oauth2.googleapis.com/revoke', { token }).catch((err) => console.error(`google revoke: ${err.message}`));
  return { ...saved, google: { accounts: accountsOf(saved).filter((x) => x.id !== account), calendars: (saved.google?.calendars || []).filter((c) => c.account !== account) } };
}

// Handles /api/google/…; store is { get, save }, and save() must also drop cached events.
// Everything but the callback needs the household's access key, which the caller checks.
export async function googleRoute(path, request, store) {
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (path === 'google/callback') return finish(request, store);
  try {
    if (path === 'google' && request.method === 'GET') return json(await overview(await store.get()));
    if (request.method !== 'POST') return json({ error: 'not found' }, 404);
    const body = await request.json();
    if (path === 'google/start') return start(body);
    const edit = { 'google/calendar': choose, 'google/disconnect': disconnect }[path];
    if (!edit) return json({ error: 'not found' }, 404);
    const saved = await edit(await store.get(), body);
    await store.save(saved);
    return json(await overview(saved));
  } catch (err) {
    if (err instanceof SettingsError) return json({ error: err.message }, 400);
    throw err;
  }
}
