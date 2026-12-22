// The family members: from the settings page once someone has changed them there, otherwise PEOPLE in config.js.
import { PEOPLE, FAMILY, KID_RULES, JOKE_AUDIENCE, he } from './config.js';

export const COLORS = ['#2D5BFF', '#E4007C', '#FFB000', '#087A4D', '#7A3FF2', '#F26A1B', '#0091A8', '#D62839', '#8A5A3C'];
export const MAX_PEOPLE = 6; // columns that still fit on the Today screen

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => channels(hex).map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const ink = (hex) => (1.05 / (luminance(hex) + 0.05) > (luminance(hex) + 0.05) / (luminance('#111111') + 0.05) ? '#FFFFFF' : '#111111');

// What gets saved: { id, name, color, kid }, without the shared family lane.
export const savedPeople = (saved) => saved?.people || PEOPLE.filter((p) => p.id !== FAMILY).map(({ id, name, color, kid }) => ({ id, name, color, kid: !!kid }));

// Everyone, grown-ups first, then kids, then the family lane. The form the screen uses.
export function peopleOf(saved) {
  if (!saved?.people) return PEOPLE;
  const full = saved.people.map((p) => ({ ...p, rgb: channels(p.color).join(' '), ink: ink(p.color) }));
  return [...full.filter((p) => !p.kid), ...full.filter((p) => p.kid), PEOPLE.find((p) => p.id === FAMILY)];
}

export const jokeAudience = (saved) => (!saved?.people ? JOKE_AUDIENCE : saved.people.some((p) => p.kid) ? 'a family with young kids' : 'a family');

// Which kid's column an event belongs in, or null. A name wins; two names make it a family event. Words like
// "חוג" only settle it when there's one kid.
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const named = (name, text) => (name.length < 3
  ? new RegExp(`(?<!\\p{L})${escape(name)}(?!\\p{L})`, 'iu') // with prefixes, "לי" would match "שלי"
  : he(escape(name))).test(text);
export function kidLane(text, people) {
  const kids = people.filter((p) => p.kid);
  const hits = kids.filter((k) => named(k.name, text));
  if (hits.length) return hits.length > 1 ? FAMILY : hits[0].id;
  return kids.length === 1 && KID_RULES.some((re) => re.test(text)) ? kids[0].id : null;
}
