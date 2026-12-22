// Single API function. vercel.json rewrites /api/<path> here as ?path=<path>.
import { timingSafeEqual } from 'node:crypto';
import { sql, cached, cacheGet, ensureSchema, getSettings, saveSettings } from '../lib/db.js';
import { loadCalendars, laneEvents, todayInTz } from '../lib/calendar.js';
import { loadWeather } from '../lib/weather.js';
import { jokeOfTheDay, skipJoke } from '../lib/joke.js';
import { loadAlbum } from '../lib/photos.js';
import { loadNews } from '../lib/news.js';
import { fontsCss } from '../lib/fonts.js';
import { effective, view, change, SettingsError } from '../lib/settings.js';
import { googleRoute, googleFeeds, addTargets, addEvent } from '../lib/google.js';
import { understand } from '../lib/voice.js';
import { postNote, activeNotes, dismissNote } from '../lib/notes.js';
import { upcomingBirthdays, saveBirthdays, allBirthdays, deleteBirthday } from '../lib/birthdays.js';
import { listItems, addItem, toggleItem, deleteItem, clearChecked, useTodoist } from '../lib/lists.js';
import { FAMILY, COUNTDOWNS, USUALS, CHORES, TZ, HOME } from '../lib/config.js';

const MIN = 60000;
const VERSION = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || 'dev';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// Your AI assistant gets its own key that can only post notes (see docs/ai-inbox.md).
function inboxAuthorized(request, url) {
  const given = Buffer.from((request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('k') || '');
  const expected = Buffer.from(process.env.INBOX_TOKEN || '');
  return expected.length > 0 && given.length === expected.length && timingSafeEqual(given, expected);
}

function authorized(request) {
  const header = request.headers.get('authorization') || '';
  const given = Buffer.from(header.replace(/^Bearer\s+/i, ''));
  return [process.env.FRAME_TOKEN, process.env.CRON_SECRET].filter(Boolean).some((secret) => {
    const expected = Buffer.from(secret);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

const settle = async (p, fallback = null) => { try { return await p; } catch (err) { console.error(err.message); return fallback; } };

const forgetEvents = () => sql`UPDATE frame_cache SET updated = 'epoch' WHERE key = 'calendars'`; // reload, but keep the old events if that fails
const googleStore = { get: getSettings, save: async (saved) => { await saveSettings(saved); await forgetEvents(); } };

async function state() {
  const today = todayInTz();
  const saved = await settle(getSettings(), {});
  const set = effective(saved);
  const birthdays = await settle(upcomingBirthdays(today), []);
  const [cal, weather, joke, items, photos, lanes, notes, news] = await Promise.all([
    settle(cached('calendars', 10 * MIN, (prev) => loadCalendars(prev, googleFeeds(saved))), { byCal: {}, errors: ['calendar unavailable'] }),
    settle(cached('weather', 15 * MIN, () => loadWeather(set.people.filter((p) => p.kid).map((p) => p.name)))),
    settle(jokeOfTheDay(today, set.jokeKey, set.jokeAudience)),
    settle(listItems(), []),
    set.albumUrl ? settle(cached('photos', 6 * 60 * MIN, () => loadAlbum(set.albumUrl)), []) : [],
    settle(sql`SELECT uid, lane FROM frame_lanes`, []),
    settle(activeNotes(), { digest: null, reminders: [] }),
    set.feeds.length ? settle(cached('news', 15 * MIN, (prev) => loadNews(set.feeds, prev))) : null,
  ]);
  return {
    version: VERSION, today, tz: TZ, place: HOME.name, household: set.household,
    people: set.people, family: FAMILY,
    events: laneEvents(cal.byCal || {}, Object.fromEntries(lanes.map((r) => [r.uid, r.lane])), set.people),
    calendars: { configured: cal.configured || 0, errors: cal.errors || [], reconnect: cal.reconnect || [], addTo: addTargets(saved) },
    weather, items, usuals: USUALS, chores: CHORES, listsLive: useTodoist(),
    joke: joke && { setup: joke.setup, punchline: joke.punchline, emoji: joke.emoji },
    countdowns: COUNTDOWNS.filter((c) => c.date >= today),
    photos, notes,
    news: { items: news?.items || [], seconds: set.newsSeconds },
    fonts: set.fonts, alerts: set.alerts, screensaverMinutes: set.screensaverMinutes, voiceReplies: set.voiceReplies,
    birthdays: birthdays.map(({ name, date, in: n, turns }) => ({ name, date, in: n, turns })),
  };
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const path = url.searchParams.get('path') || '';
    if (path === 'version') return json({ version: VERSION });
    if (path === 'fonts.css') return new Response(fontsCss(url.searchParams.get('pair')), { headers: { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-cache' } });
    if (path === 'inbox' && request.method === 'POST') {
      if (!inboxAuthorized(request, url)) return json({ error: 'unauthorized' }, 401);
      try {
        await ensureSchema();
        const ct = request.headers.get('content-type') || '';
        const body = ct.includes('json') ? await request.json() : Object.fromEntries(await request.formData());
        const id = await postNote(body);
        if (!ct.includes('json')) return new Response('<!doctype html><html lang="he" dir="rtl"><meta name=viewport content="width=device-width"><body style="font:20px system-ui;padding:40px">פורסם על המסך. ✓</body>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
        return json({ ok: true, id });
      } catch (err) { return json({ error: err.message }, 400); }
    }
    // Google sends people back here without our key; the sign-in cookie proves who asked.
    if (path === 'google/callback') { await ensureSchema(); return googleRoute(path, request, googleStore); }
    if (!authorized(request)) return json({ error: 'unauthorized' }, 401);

    try {
      // List calls go straight to Todoist; skipping the schema check keeps them off the database.
      if (!(path.startsWith('items') && useTodoist())) await ensureSchema();
      if (path === 'state' && request.method === 'GET') return json(await state());
      if (path === 'items' && request.method === 'GET') return json({ items: await listItems() });

      if (path === 'items' && request.method === 'POST') {
        const { list, text } = await request.json();
        const clean = String(text || '').trim().slice(0, 120);
        if (!['shopping', 'todo'].includes(list) || !clean) return json({ error: 'bad item' }, 400);
        await addItem(list, clean); // no-op if it's already on the list
        return json({ items: await listItems() });
      }
      if (path === 'items/toggle' && request.method === 'POST') {
        const { id } = await request.json();
        await toggleItem(String(id));
        return json({ items: await listItems() });
      }
      if (path === 'items/clear' && request.method === 'POST') {
        const { list } = await request.json();
        if (!['shopping', 'todo'].includes(list)) return json({ error: 'bad list' }, 400);
        await clearChecked(list);
        return json({ items: await listItems() });
      }
      if (path === 'items/delete' && request.method === 'POST') {
        const { id } = await request.json();
        await deleteItem(String(id));
        return json({ items: await listItems() });
      }
      if (path === 'voice' && request.method === 'POST') {
        const { text } = await request.json();
        try {
          const plan = await understand({ text, apiKey: effective(await getSettings()).jokeKey, state: await state() });
          for (const a of plan.add) await addItem(a.list, a.text);
          for (const id of plan.check) await toggleItem(id);
          return json({ ...plan, items: await listItems() });
        } catch (err) {
          if (err instanceof SettingsError) return json({ error: err.message }, 400);
          throw err;
        }
      }
      if (path === 'google' || path.startsWith('google/')) return await googleRoute(path, request, googleStore);
      if (path === 'events' && request.method === 'POST') {
        try { await addEvent(await getSettings(), await request.json()); } catch (err) {
          if (err instanceof SettingsError) return json({ error: err.message }, 400);
          throw err;
        }
        await forgetEvents();
        return json(await state());
      }
      if (path === 'settings' && request.method === 'GET') return json(view(await getSettings()));
      if (path === 'settings' && request.method === 'POST') {
        const body = await request.json();
        let saved;
        try { saved = await change(await getSettings(), body); } catch (err) {
          if (err instanceof SettingsError) return json({ error: err.message }, 400);
          throw err;
        }
        await saveSettings(saved);
        // Drop what the change made stale, so the screen's next request picks it up.
        if (['sites', 'addFeed', 'removeFeed'].some((k) => k in body)) await sql`DELETE FROM frame_cache WHERE key = 'news'`;
        if (['person', 'addPerson', 'removePerson'].some((k) => k in body)) await sql`UPDATE frame_cache SET updated = 'epoch' WHERE key IN ('calendars', 'weather')`;
        if ('album' in body) await sql`DELETE FROM frame_cache WHERE key = 'photos'`;
        if ('jokeKey' in body) await skipJoke();
        return json(view(saved));
      }
      if (path === 'notes/dismiss' && request.method === 'POST') {
        const { id } = await request.json();
        await dismissNote(id);
        return json({ notes: await activeNotes() });
      }
      if (path === 'lane' && request.method === 'POST') {
        const { uid, lane, title } = await request.json();
        if (!uid) return json({ error: 'missing uid' }, 400);
        if (lane === 'auto') await sql`DELETE FROM frame_lanes WHERE uid = ${uid}`;
        else if (effective(await getSettings()).people.some((p) => p.id === lane)) {
          await sql`INSERT INTO frame_lanes (uid, lane, title) VALUES (${uid}, ${lane}, ${String(title || '').slice(0, 200)})
                    ON CONFLICT (uid) DO UPDATE SET lane = EXCLUDED.lane, updated = now()`;
        } else return json({ error: 'bad lane' }, 400);
        return json(await state());
      }
      if (path === 'birthdays' && request.method === 'GET') return json({ birthdays: await allBirthdays() });
      if (path === 'birthdays' && request.method === 'POST') {
        const body = await request.json();
        if (body.delete) await deleteBirthday(String(body.delete));
        if (Array.isArray(body.birthdays)) await saveBirthdays(body.birthdays);
        return json({ birthdays: await allBirthdays() });
      }
      if (path === 'refresh' && request.method === 'POST') {
        await sql`DELETE FROM frame_cache WHERE key IN ('calendars', 'weather', 'photos', 'news')`;
        return json(await state());
      }
      if (path === 'debug') {
        const cal = await cacheGet('calendars');
        return json({ calendars: cal && { updated: cal.updated, errors: cal.data.errors, counts: Object.fromEntries(Object.entries(cal.data.byCal).map(([k, v]) => [k, v.length])) } });
      }
      return json({ error: 'not found' }, 404);
    } catch (err) {
      console.error(err);
      return json({ error: err.message }, 500);
    }
  },
};
