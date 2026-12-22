import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
process.env.FRAME_TOKEN = 'test-token';
process.env.GOOGLE_CLIENT_ID = 'id'; process.env.GOOGLE_CLIENT_SECRET = 'secret';
const { googleRoute, googleFeeds, addTargets, addEvent, newEvent, ReconnectError } = await import('../lib/google.js');
const { loadCalendars } = await import('../lib/calendar.js');
const { SettingsError } = await import('../lib/settings.js');
const { PEOPLE, TZ } = await import('../lib/config.js');

const SCOPE = 'openid https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events';
const who = PEOPLE[0].id;
let saved, sent, grant, n = 0;
const store = { get: async () => saved, save: async (s) => { saved = s; } };
const req = (path, { body, cookie, query = '' } = {}) => new Request(`https://wall.example/api/${path}${query}`, { method: body ? 'POST' : 'GET', headers: cookie ? { cookie } : {}, body: body && JSON.stringify(body) });
const call = (path, opts) => googleRoute(path, req(path, opts), store);

beforeEach((t) => {
  saved = {}; sent = [];
  grant = { scope: SCOPE, refresh_token: `refresh-${n++}`, access_token: 'at', expires_in: 3600, id_token: `x.${Buffer.from(JSON.stringify({ sub: '42', email: 'a@example.com' })).toString('base64url')}.x` };
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (u, o = {}) => {
    const url = new URL(u); sent.push({ url, o });
    if (url.pathname === '/token') return Response.json(grant, { status: grant.error ? 400 : 200 });
    if (url.pathname.endsWith('/calendarList')) return Response.json(url.searchParams.get('pageToken')
      ? { items: [{ id: 'hol@x', summary: 'חגים', accessRole: 'reader' }] } : { nextPageToken: '2', items: [{ id: 'me@x', summary: 'אישי', primary: true, accessRole: 'owner' }] });
    if (o.method === 'POST') return Response.json({ id: 'new' });
    return Response.json({ items: [
      { id: '1', iCalUID: 'u1', summary: 'רופא', start: { dateTime: '2027-01-05T16:00:00+02:00' }, end: { dateTime: '2027-01-05T17:00:00+02:00' } },
      { id: '2', summary: 'חופש', start: { date: '2027-01-06' }, end: { date: '2027-01-07' } },
      { id: '3', summary: 'סירבתי', start: { date: '2027-01-06' }, end: { date: '2027-01-07' }, attendees: [{ self: true, responseStatus: 'declined' }] },
      { id: '4', summary: 'בוטל: ישיבה', start: { date: '2027-01-06' }, end: { date: '2027-01-07' } },
    ] });
  });
});

async function signIn() {
  const r = await call('google/start', { body: { from: 'wall', site: 'https://wall.example' } });
  assert.match(r.headers.get('cache-control'), /private/);
  assert.equal((await call('google/start', { body: { site: 'http://evil.example' } })).status, 400);
  const url = new URL((await r.json()).url);
  return { url, cookie: r.headers.get('set-cookie').split(';')[0], header: r.headers.get('set-cookie'), query: `?code=c&state=${url.searchParams.get('state')}` };
}

test('sign in, choose a calendar, see events, add one, disconnect', async () => {
  const s = await signIn();
  assert.equal(s.url.searchParams.get('redirect_uri'), 'https://wall.example/api/google/callback');
  assert.match(s.header, /HttpOnly; SameSite=Lax.*Secure/);
  const done = await call('google/callback', s);
  assert.equal(done.headers.get('location'), '/settings?google=ok&from=wall');
  assert.ok(!JSON.stringify(saved).includes(grant.refresh_token), 'token is stored encrypted');

  let g = await (await call('google')).json();
  assert.deepEqual(g.accounts[0].calendars.map((c) => [c.name, c.writable]), [['אישי', true], ['חגים', false]]);
  assert.ok(!JSON.stringify(g).includes('token'));
  for (const id of ['me@x', 'hol@x']) g = await (await call('google/calendar', { body: { account: '42', id, person: who } })).json();
  assert.ok(g.accounts[0].calendars.every((c) => c.person === who));

  const { byCal, configured } = await loadCalendars(null, googleFeeds(saved));
  assert.equal(configured, 2);
  assert.deepEqual(byCal['google:42:me@x'].map((e) => [e.title, e.start]), [['רופא', '2027-01-05T14:00:00.000Z'], ['חופש', '2027-01-06']]);

  assert.deepEqual(addTargets(saved).map((c) => c.name), ['אישי']); // the read-only one can't take new events
  await addEvent(saved, { calendar: 'google:42:me@x', title: 'שחייה', date: '2027-01-05', time: '23:30', minutes: 60 });
  assert.deepEqual(JSON.parse(sent.at(-1).o.body), { summary: 'שחייה', start: { dateTime: '2027-01-05T23:30:00', timeZone: TZ }, end: { dateTime: '2027-01-06T00:30:00', timeZone: TZ } });
  await assert.rejects(addEvent(saved, { calendar: 'google:42:hol@x', title: 'x', date: '2027-01-05' }), SettingsError);

  await call('google/disconnect', { body: { account: '42' } });
  assert.ok(sent.some((x) => x.url.pathname === '/revoke'));
  assert.deepEqual(saved.google, { accounts: [], calendars: [] });
});

test('a sign-in that this browser did not start is refused', async () => {
  const s = await signIn();
  for (const o of [{ query: s.query }, { query: '?code=c&state=other', cookie: s.cookie }, { query: s.query, cookie: 'frame-google=junk' }])
    assert.match((await call('google/callback', o)).headers.get('location'), /google=expired/);
  assert.deepEqual(saved, {});
});

test('unticked permissions and cancelling are explained', async () => {
  const s = await signIn();
  grant.scope = 'openid';
  assert.match((await call('google/callback', s)).headers.get('location'), /google=partial/);
  assert.match((await call('google/callback', { ...s, query: `${s.query}&error=access_denied` })).headers.get('location'), /google=denied/);
  assert.deepEqual(saved, {});
});

test('an expired sign-in asks to reconnect and keeps the last events', async () => {
  const { seal } = await import('../lib/settings.js');
  saved = { google: { accounts: [{ id: '9', email: 'b@example.com', token: seal('dead') }], calendars: [{ account: '9', id: 'c', name: 'c', writable: true, person: who, kind: 'personal' }] } };
  grant = { error: 'invalid_grant' };
  const old = { byCal: { 'google:9:c': [{ title: 'ישן' }] } };
  const out = await loadCalendars(old, googleFeeds(saved));
  assert.deepEqual(out.reconnect, ['b@example.com']);
  assert.equal(out.byCal['google:9:c'][0].title, 'ישן');
  assert.deepEqual((await loadCalendars(null, googleFeeds(saved))).reconnect, ['b@example.com']);
  assert.equal((await (await call('google')).json()).accounts[0].error, 'reconnect');
  await assert.rejects(addEvent(saved, { calendar: 'google:9:c', title: 'x', date: '2027-01-05' }), SettingsError);
});

test('new events: all day, and bad input', () => {
  assert.deepEqual(newEvent({ title: ' טיול ', date: '2027-02-28' }), { summary: 'טיול', start: { date: '2027-02-28' }, end: { date: '2027-03-01' } });
  for (const bad of [{ title: '' }, { date: '2027-02-30' }, { date: undefined }, { time: '25:00', minutes: 60 }, { time: '10:00', minutes: 0 }])
    assert.throws(() => newEvent({ title: 'x', date: '2027-01-05', ...bad }), SettingsError);
});
