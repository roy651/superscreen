import { test } from 'node:test';
import assert from 'node:assert/strict';
const { understand, context, tidy } = await import('../lib/voice.js');
const { SettingsError } = await import('../lib/settings.js');
const { PEOPLE } = await import('../lib/config.js');

const state = {
  people: PEOPLE, place: 'תל אביב', weather: null,
  items: [{ id: 'a', list: 'shopping', text: 'חלב', done: false }, { id: 'b', list: 'todo', text: 'כביסה', done: true }],
  events: [
    { title: 'רופא', loc: '', lane: PEOPLE[0].id, allDay: false, start: '2027-01-05T14:00:00Z', end: '2027-01-05T15:00:00Z' },
    { title: 'עבר', loc: '', lane: PEOPLE[0].id, allDay: false, start: '2027-01-05T06:00:00Z', end: '2027-01-05T07:00:00Z' },
  ],
  calendars: { addTo: [{ id: 'g1', name: 'אישי', person: PEOPLE[0].id }, { id: 'g2', name: 'בית', person: PEOPLE[1].id }] },
};
const plan = { add: [], check: [], events: [], reply: 'בסדר' };
const event = { title: 'שחייה', date: '2027-01-07', time: '16:00', minutes: 45, calendar: 1 };
const answer = (over = {}) => ({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(plan) }], usage: {}, ...over });
const ask = (text = 'שלום', apiKey = 'k') => understand({ text, apiKey, state });

test('Claude sees local times, weekdays and only what is still ahead', () => {
  const c = context(state, new Date('2027-01-05T08:00:00Z'));
  assert.match(c, /Now: 2027-01-05 10:00/);
  assert.match(c, /2027-01-07 יום חמישי/);
  assert.match(c, /2027-01-05 16:00-17:00 .*רופא/);
  assert.doesNotMatch(c, /עבר/);
});

test('a plan is checked before anything is done', () => {
  const p = tidy({ ...plan, add: [{ list: 'shopping', text: ' לחם ' }, { list: 'todo', text: ' ' }], check: [0, 0, 1, 99, -1], events: [event, { ...event, date: 'מחר' }, { ...event, time: null, calendar: 9 }] }, state);
  assert.deepEqual(p.add, [{ list: 'shopping', text: 'לחם' }]);
  assert.deepEqual(p.check, ['a']); // done and missing items are left alone
  assert.deepEqual(p.events, [{ ...event, calendar: 'g2' }, { ...event, time: null, minutes: 0, calendar: 'g1' }]);
  assert.deepEqual(tidy({ ...plan, events: [event] }, { ...state, calendars: {} }).events, []);
});

test('the request, and answers that must not be used', async (t) => {
  let body, next = answer();
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async (u, o) => { body = JSON.parse(o.body); return next instanceof Response ? next : Response.json(next); });
  assert.equal((await ask('תוסיפו לחם')).reply, 'בסדר');
  assert.match(body.messages[0].content, /תוסיפו לחם/);
  for (const stop_reason of ['refusal', 'max_tokens', 'schema_enforcement_failed']) { next = answer({ stop_reason, content: [] }); await assert.rejects(ask(), SettingsError); }
  next = Response.json({ type: 'error', error: { type: 'authentication_error', message: 'bad' } }, { status: 401 });
  await assert.rejects(ask(), /בהגדרות/);
  await assert.rejects(ask('  '), SettingsError);
  await assert.rejects(ask('שלום', ''), /בהגדרות/);
});
