// Shopping + to-do lists. Backed by Todoist when TODOIST_TOKEN and both project ids are set,
// otherwise kept in your database (works fine on its own).
//
// Checking an item on the frame is a soft check: it's crossed out but stays in Todoist, and tapping
// again un-checks it. "Clear" completes the checked items in Todoist.
// The soft check is a Todoist label.
import { randomUUID } from 'node:crypto';
import { read, update } from './db.js';

const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const entry = (list, text, done = false) => ({ id: randomUUID(), list, text, done, created_at: new Date().toISOString(), done_at: null });
const TODOIST_PROJECTS = { shopping: process.env.TODOIST_SHOPPING_PROJECT, todo: process.env.TODOIST_TODO_PROJECT };

const API = 'https://api.todoist.com/api/v1';
const CHECK = 'frame-checked';

export const useTodoist = () => !!(process.env.TODOIST_TOKEN && TODOIST_PROJECTS.shopping && TODOIST_PROJECTS.todo);

async function td(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${process.env.TODOIST_TOKEN}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Todoist ${method} ${path.split('?')[0]}: HTTP ${res.status}`);
  return res.status === 204 ? null : res.json().catch(() => null);
}

async function openTasks(list) {
  const out = [];
  let cursor = null;
  do {
    const q = new URLSearchParams({ project_id: TODOIST_PROJECTS[list], limit: '200', ...(cursor ? { cursor } : {}) });
    const page = await td(`/tasks?${q}`);
    out.push(...page.results);
    cursor = page.next_cursor;
  } while (cursor);
  return out.filter((t) => !t.parent_id).map((t) => ({
    id: t.id, list, text: t.content, done: (t.labels || []).includes(CHECK), created_at: t.added_at, done_at: null,
    due: t.due?.date || null, labels: t.labels || [],
  }));
}


const byOrder = (a, b) => (a.done - b.done) || (a.created_at < b.created_at ? -1 : 1);

export async function listItems() {
  if (!useTodoist()) return (await read('items', [])).sort(byOrder);
  const [shopping, todo] = await Promise.all([openTasks('shopping'), openTasks('todo')]);
  return [...shopping, ...todo].map(({ labels, ...i }) => i).sort(byOrder);
}

export async function addItem(list, text) {
  if (!useTodoist()) {
    const item = entry(list, text);
    await update('items', [], (all) => (all.some((i) => i.list === list && !i.done && same(i.text, text)) ? all : [...all, item]));
    return;
  }
  const existing = await openTasks(list);
  if (existing.some((i) => i.text.toLowerCase() === text.toLowerCase())) return;
  await td('/tasks', { method: 'POST', body: { content: text, project_id: TODOIST_PROJECTS[list] } });
}

export async function toggleItem(id) {
  if (!useTodoist()) {
    await update('items', [], (all) => all.map((i) => (i.id === id ? { ...i, done: !i.done, done_at: i.done ? null : new Date().toISOString() } : i)));
    return;
  }
  const task = await td(`/tasks/${id}`);
  const labels = task.labels || [];
  const next = labels.includes(CHECK) ? labels.filter((l) => l !== CHECK) : [...labels, CHECK];
  await td(`/tasks/${id}`, { method: 'POST', body: { labels: next } });
}

// Completes every checked item on one list (in Todoist, or deletes them locally).
export async function clearChecked(list) {
  if (!useTodoist()) {
    await update('items', [], (all) => all.filter((i) => !(i.list === list && i.done)));
    return;
  }
  const targets = (await openTasks(list)).filter((i) => i.done);
  await Promise.all(targets.map((i) => td(`/tasks/${i.id}/close`, { method: 'POST' })));
}

export async function deleteItem(id) {
  if (!useTodoist()) { await update('items', [], (all) => all.filter((i) => i.id !== id)); return; }
  await td(`/tasks/${id}`, { method: 'DELETE' });
}

// Lists from the demo; anything already here stays, and isn't doubled.
export async function importItems(items) {
  const clean = items.filter((i) => ['shopping', 'todo'].includes(i.list) && String(i.text || '').trim()).map((i) => entry(i.list, String(i.text).trim().slice(0, 120), !!i.done));
  if (useTodoist()) { for (const i of clean) if (!i.done) await addItem(i.list, i.text); return; }
  await update('items', [], (all) => [...all, ...clean.filter((n) => !all.some((i) => i.list === n.list && same(i.text, n.text)))]);
}
