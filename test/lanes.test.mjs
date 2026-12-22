// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laneEvents } from '../lib/calendar.js';
import { PEOPLE, FAMILY } from '../lib/config.js';
import { kidLane, peopleOf } from '../lib/people.js';

const KID = PEOPLE.find((p) => p.kid);
const isKidEvent = (text) => !!kidLane(text, PEOPLE);

const [a, b] = PEOPLE.filter((p) => !p.kid && p.id !== FAMILY).map((p) => p.id);
const ev = (person, title, kind = 'personal', start = '2027-01-05T17:00:00.000Z') =>
  ({ id: `${person}:${title}`, uid: `${person}-${title}`, title, loc: '', notes: '', person, kind, allDay: false, start, end: start });

test('config has people, a family lane and colours', () => {
  assert.ok(PEOPLE.some((p) => p.id === FAMILY), 'PEOPLE needs an entry whose id matches FAMILY');
  for (const p of PEOPLE) assert.match(p.color, /^#[0-9a-f]{6}$/i, `${p.name} needs a hex colour`);
});

test('an event on two calendars goes to Family, once', () => {
  const out = laneEvents({ x: [ev(a, 'Dinner out')], y: [ev(b, 'Dinner out')] });
  assert.equal(out.length, 1);
  assert.equal(out[0].lane, FAMILY);
});

test('kid events go to the kid; work events never do', { skip: !KID }, () => {
  assert.ok(isKidEvent('Swim lesson'));
  const out = laneEvents({ x: [ev(a, 'Preschool pick-up'), ev(a, `Talk about ${KID.name} with boss`, 'work')] });
  assert.equal(out.find((e) => e.title === 'Preschool pick-up').lane, KID.id);
  assert.equal(out.find((e) => e.kind === 'work').lane, a);
});

test('Hebrew kid events match with prefixes, and lookalikes do not', { skip: !KID }, () => {
  for (const t of ['איסוף מהגן', 'לקייטנה עם סבתא', 'שיעור שחייה', 'יום פיג׳מות בגן', "ג'ימבורי", 'אסיפת הורים', 'תור לרופאת ילדים', 'מסיבת יום הולדת לנועם', `תור ל${KID.name}`]) assert.ok(isKidEvent(t), t);
  for (const t of ['מגן דוד אדום', 'מסיבה ברמת גן', 'הסעה לרמת גן', 'מסיבה בגן אירועים', 'רופא שיניים', 'יום הולדת לסבא', 'מעונות סטודנטים']) assert.ok(!isKidEvent(t), t);
});

test('a tapped override wins', () => {
  const e = ev(a, 'Haircut');
  assert.equal(laneEvents({ x: [e] }, { [e.uid]: b })[0].lane, b);
});

test('event notes never reach the screen', () => {
  assert.equal('notes' in laneEvents({ x: [ev(a, 'Haircut')] })[0], false);
});

test('with several kids, the name decides', () => {
  const people = peopleOf({ people: [{ id: 'mom', name: 'דנה', color: '#2D5BFF', kid: false }, { id: 'k1', name: 'נועם', color: '#FFB000', kid: true }, { id: 'k2', name: 'לי', color: '#E4007C', kid: true }] });
  const lane = (title) => laneEvents({ x: [ev('mom', title)] }, {}, people)[0].lane;
  assert.equal(lane('חוג ציור לנועם'), 'k1');
  assert.equal(lane('לי רופאת ילדים'), 'k2');
  assert.equal(lane('נועם ו לי אצל סבתא'), FAMILY);
  assert.equal(lane('שיעור שחייה'), 'mom'); // could be either kid
  assert.equal(lane('הטיפול שלי'), 'mom');
});

test('events and choices of someone who was removed move to Family', () => {
  const people = peopleOf({ people: [{ id: 'mom', name: 'דנה', color: '#2D5BFF', kid: false }] });
  assert.equal(laneEvents({ x: [ev('gone', 'פגישה')] }, {}, people)[0].lane, FAMILY);
  assert.equal(laneEvents({ x: [ev('mom', 'פגישה')] }, { 'mom-פגישה': 'gone' }, people)[0].lane, 'mom');
});
