import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.FRAME_TOKEN = 'test-token';
delete process.env.ANTHROPIC_API_KEY; delete process.env.ALBUM_URL;
const { change, effective, view, seal, unseal, SettingsError } = await import('../lib/settings.js');
const { NEWS_SITES } = await import('../lib/config.js');

const checks = { readFeed: async () => ({ title: 'ערוץ', items: [{}] }), loadAlbum: async () => [{}], checkClaudeKey: async () => {} };
const KEY = 'sk-ant-secret-value';

test('with nothing saved, the defaults from config.js apply', () => {
  assert.ok(effective({}).feeds.every((f) => f.url && f.name));
  assert.equal(view({}).jokeKey, null);
});

test('secrets are stored encrypted and never shown', async () => {
  const s = await change(await change({}, { jokeKey: KEY }, checks), { album: 'https://photos.app.goo.gl/abc' }, checks);
  assert.ok(!JSON.stringify(s).includes(KEY) && !JSON.stringify(s).includes('goo.gl'));
  assert.ok(!JSON.stringify(view(s)).includes(KEY) && !JSON.stringify(view(s)).includes('goo.gl'));
  assert.equal(effective(s).jokeKey, KEY);
  assert.equal(view(s).jokeKey, 'settings');
  assert.equal(view(await change(s, { jokeKey: '' }, checks)).jokeKey, null);
});

test('a changed FRAME_TOKEN makes secrets unreadable instead of crashing', () => {
  const sealed = seal(KEY);
  process.env.FRAME_TOKEN = 'other';
  assert.equal(unseal(sealed), '');
  process.env.FRAME_TOKEN = 'test-token';
});

test('several news topics and extra feeds', async () => {
  let s = await change({}, { sites: ['haaretz-science', 'haaretz-food', 'nope'] }, checks);
  assert.deepEqual([...s.sites].sort(), ['haaretz-food', 'haaretz-science']);
  s = await change(s, { addFeed: { url: 'https://example.com/rss' } }, checks);
  assert.equal(effective(s).feeds.length, 3);
  assert.equal(s.custom[0].name, 'ערוץ');
  await assert.rejects(change(s, { addFeed: { url: 'https://example.com/rss' } }, checks), SettingsError);
  assert.equal((await change(s, { removeFeed: 'https://example.com/rss' }, checks)).custom.length, 0);
  assert.equal(effective(await change(s, { sites: [], removeFeed: 'https://example.com/rss' }, checks)).feeds.length, 0);
});

test('bad addresses and values are refused', async () => {
  for (const url of ['', 'ftp://example.com/x', 'http://localhost/rss', 'http://127.0.0.1/rss', 'http://169.254.169.254/latest', 'http://[::1]/', 'https://nas.local/rss'])
    await assert.rejects(change({}, { addFeed: { url } }, checks), SettingsError, url);
  await assert.rejects(change({}, { album: 'https://example.com/album' }, checks), SettingsError);
  await assert.rejects(change({}, { fonts: 'comic' }, checks), SettingsError);
  await assert.rejects(change({}, { screensaverMinutes: 7 }, checks), SettingsError);
});

test('alert settings change one at a time', async () => {
  const s = await change(await change({}, { alerts: { minutes: [30, 5, 999] } }, checks), { alerts: { sound: false } }, checks);
  assert.deepEqual(s.alerts, { minutes: [5, 30], sound: false, work: false });
});

test('all the Haaretz topics are there', () => {
  assert.equal(Object.values(NEWS_SITES).filter((s) => s.group === 'הארץ').length, 14);
});

test('family members: add, change, remove', async () => {
  const names = (s) => effective(s).people.map((p) => p.name);
  let s = await change({ google: { accounts: [], calendars: [{ id: 'c', person: 'sam' }, { id: 'd', person: 'alex' }] } }, { person: { id: 'alex', name: ' דנה ' } }, checks);
  assert.deepEqual(names(s), ['דנה', 'סם', 'מאיה', 'משפחה']);
  s = await change(s, { addPerson: { name: 'יואב' } }, checks);
  assert.deepEqual(names(s), ['דנה', 'סם', 'יואב', 'מאיה', 'משפחה']); // grown-ups first
  const yoav = effective(s).people[2];
  assert.match(yoav.rgb, /^\d+ \d+ \d+$/);
  assert.equal(new Set(effective(s).people.map((p) => p.color)).size, 5);
  s = await change(s, { person: { id: yoav.id, kid: true, color: '#FFB000' } }, checks);
  assert.equal(effective(s).people.find((p) => p.id === yoav.id).ink, '#111111');
  s = await change(s, { removePerson: 'sam' }, checks);
  assert.deepEqual(s.google.calendars.map((c) => c.id), ['d']);
  for (const bad of [{ addPerson: { name: '' } }, { addPerson: { name: 'דנה' } }, { addPerson: { name: 'משפחה' } }, { person: { id: 'nope', name: 'x' } }, { person: { id: 'alex', color: 'red' } }])
    await assert.rejects(change(s, bad, checks), SettingsError);
  for (const p of s.people.slice(1)) s = await change(s, { removePerson: p.id }, checks);
  await assert.rejects(change(s, { removePerson: s.people[0].id }, checks), SettingsError);
  assert.equal(effective(await change(s, { household: 'משפחת כהן' }, checks)).household, 'משפחת כהן');
});

test('a refused Claude key says why', async () => {
  const { checkClaudeKey } = await import('../lib/settings.js');
  const real = globalThis.fetch;
  try {
    for (const [status, why] of [[400, /Scope/], [401, /לא קיבל/], [403, /הרשאה/], [500, /נסו שוב/]]) {
      globalThis.fetch = async () => new Response(JSON.stringify({ type: 'error', error: { type: 'x', message: 'x' } }), { status, headers: { 'content-type': 'application/json' } });
      await assert.rejects(checkClaudeKey('sk-ant-api03-x'), (e) => e instanceof SettingsError && why.test(e.message));
    }
  } finally { globalThis.fetch = real; }
  await assert.rejects(checkClaudeKey('sk-ant-admin01-x'), /Admin/);
  const s = await change({}, { jokeKey: ` \u200f${KEY}\u200e\n` }, checks);
  assert.equal(effective(s).jokeKey, KEY);
});
