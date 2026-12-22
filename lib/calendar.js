import IcalExpander from 'ical-expander';
import { CALENDARS, TZ, PEOPLE, FAMILY } from './config.js';
import { kidLane } from './people.js';
import { ReconnectError } from './google.js';

const DAY = 86400000;
const CANCELLED = /^(?:(?:declined|canceled|cancelled)\b|(?:מ?בוטלת?|בוטלה)(?!\p{L}))/iu;

// YYYY-MM-DD for an ical.js all-day date (no time zone shift).
const ymd = (t) => `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;

function toEvent(cal, item, startDate, endDate) {
  const allDay = startDate.isDate;
  return {
    id: `${cal.id}:${item.uid}:${startDate.toString()}`,
    uid: item.uid,
    title: (item.summary || 'תפוס').trim(),
    loc: (item.location || '').split('\n')[0].trim(),
    notes: (item.description || '').slice(0, 600), // only used for lane rules; not sent to the frame
    person: cal.person,
    kind: cal.kind,
    allDay,
    start: allDay ? ymd(startDate) : startDate.toJSDate().toISOString(),
    end: allDay ? ymd(endDate || startDate) : (endDate || startDate).toJSDate().toISOString(),
  };
}

async function loadFeed(cal, url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'superscreen/1.0' }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${cal.id}: HTTP ${res.status}`);
  const ics = await res.text();
  if (!ics.includes('BEGIN:VCALENDAR')) throw new Error(`${cal.id}: not an iCal feed`);
  const from = new Date(Date.now() - 2 * DAY);
  const to = new Date(Date.now() + 42 * DAY);
  const { events, occurrences } = new IcalExpander({ ics, maxIterations: 2000 }).between(from, to);
  return [
    ...events.map((e) => toEvent(cal, e, e.startDate, e.endDate)),
    ...occurrences.map((o) => toEvent(cal, o.item, o.startDate, o.endDate)),
  ];
}

// Fetches every configured feed, plus the calendars chosen after signing in to Google (googleFeeds in lib/google.js).
// A feed that fails keeps its previous events. `reconnect` lists accounts that have to sign in again.
export async function loadCalendars(previous, chosen = []) {
  const prevBy = previous?.byCal || {};
  const byCal = {};
  const errors = [];
  const reconnect = new Set();
  const feeds = CALENDARS.filter((cal) => process.env[cal.env]).map((cal) => ({ id: cal.id, load: () => loadFeed(cal, process.env[cal.env]) })).concat(chosen);
  await Promise.all(feeds.map(async (cal) => {
    try {
      byCal[cal.id] = (await cal.load()).filter((e) => !CANCELLED.test(e.title));
    } catch (err) {
      errors.push(err.message);
      if (err instanceof ReconnectError) reconnect.add(err.message);
      if (prevBy[cal.id]) byCal[cal.id] = prevBy[cal.id];
    }
  }));
  if (errors.length && !reconnect.size && !Object.keys(byCal).length) throw new Error(errors.join('; '));
  return { byCal, errors, reconnect: [...reconnect], configured: feeds.length };
}

// Assigns lanes: kid events to the kid, anything on two people's calendars to Family.
export function laneEvents(byCal, overrides = {}, people = PEOPLE) {
  const known = (id) => people.some((p) => p.id === id);
  // Calendars of someone who was removed from the family show in the shared lane.
  const all = Object.values(byCal).flat().map((e) => (known(e.person) ? e : { ...e, person: FAMILY }));
  const key = (e) => `${e.title.toLowerCase()}|${e.start}`;
  const owners = new Map();
  for (const e of all) {
    const set = owners.get(key(e)) || new Set();
    set.add(e.person);
    owners.set(key(e), set);
  }
  const seen = new Set();
  const out = [];
  for (const e of all) {
    let lane = e.person;
    const kid = e.kind !== 'work' && kidLane(`${e.title}\n${e.loc}\n${e.notes || ''}`, people);
    if (kid) lane = kid;
    else if (owners.get(key(e)).size > 1) lane = FAMILY;
    if (known(overrides[e.uid])) lane = overrides[e.uid]; // set by tapping the event on the frame
    const k = `${lane}|${key(e)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const { notes, ...pub } = e;
    out.push({ ...pub, lane });
  }
  return out.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

export const todayInTz = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
