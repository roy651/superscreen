// Posts from your AI assistant (or anything else with the inbox key): a daily digest and pop-up reminders.
// See docs/ai-inbox.md.
import { randomUUID } from 'node:crypto';
import { read, update } from './db.js';

const clip = (s, n) => String(s ?? '').trim().slice(0, n);

export async function postNote({ kind, title, text, who, urgent, expires }) {
  if (!['digest', 'reminder'].includes(kind)) throw new Error('kind must be digest or reminder');
  const t = clip(title, 160), body = clip(text, 6000);
  if (!t && !body) throw new Error('empty post');
  // Reminders expire after 3 days unless told otherwise; digests after a day.
  const days = Math.min(30, Math.max(0.25, Number(expires) || (kind === 'digest' ? 1 : 3)));
  const now = new Date().toISOString();
  const note = { id: randomUUID(), kind, title: t, body, who: clip(who, 40), urgent: !!urgent, created_at: now, expires_at: new Date(Date.now() + days * 86400000).toISOString() };
  // A repeated reminder (same title, still active) refreshes instead of duplicating. Expired ones are cleared out.
  let id;
  await update('notes', [], (all) => {
    const active = all.filter((n) => n.expires_at > now);
    const dup = kind === 'reminder' && t && active.find((n) => n.kind === 'reminder' && n.title.toLowerCase() === t.toLowerCase());
    id = dup ? dup.id : note.id;
    return dup ? active.map((n) => (n === dup ? { ...note, id, created_at: n.created_at } : n)) : [...active, note];
  });
  return id;
}

export async function activeNotes() {
  const now = new Date().toISOString();
  const active = (await read('notes', [])).filter((n) => n.expires_at > now).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const show = ({ kind, expires_at, ...n }) => n;
  const digest = active.find((n) => n.kind === 'digest');
  return { digest: digest ? show(digest) : null, reminders: active.filter((n) => n.kind === 'reminder').sort((a, b) => b.urgent - a.urgent).slice(0, 6).map(show) };
}

export const dismissNote = (id) => update('notes', [], (all) => all.filter((n) => n.id !== id));
