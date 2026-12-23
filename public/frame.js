// The wall display. Plain ES modules, no build step.
import { api, token, ICONS, esc, dir, inline, ltr, useFonts } from './shared.js';

const $ = (s, el = document) => el.querySelector(s);
const MIN = 60000;
const IDLE_TO_TODAY = 1 * MIN;    // any other view → Today
const NIGHT = { from: 21.5, to: 6 }; // 9:30 PM – 6 AM

let S = null;           // last /api/state
let view = 'today';
let lastTouch = Date.now();
let jokeOpen = false;
let nightPeek = 0;

// ── time helpers ─────────────────────────────────────────
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const clk = (d) => `${d.getHours()}:${pad(d.getMinutes())}`; // 24-hour, as usual in Hebrew
// "10:00 – 11:30", always laid out left to right.
const timeRange = (e) => {
  const s = new Date(e.start), en = new Date(e.end);
  return ltr(en - s < 60000 ? clk(s) : `${clk(s)} – ${clk(en)}`);
};
// Multi-day all-day events: "עד שבת" (the end date is exclusive in iCal).
const thru = (e) => {
  const last = addDays(new Date(`${e.end}T00:00:00`), -1);
  return dayKey(last) > e.start ? ` · עד ${DOW_SHORT[last.getDay()]}` : '';
};
const DOW = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DOW_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'];
const dayName = (d) => (d.getDay() === 6 ? 'שבת' : `יום ${DOW[d.getDay()]}`);
const MON = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const dateName = (d) => `${d.getDate()} ב${MON[d.getMonth()]}`;
// Hebrew counts: a dual form for two, plural up to ten, singular from eleven.
const inDays = (n) => (n === 0 ? 'היום!' : n === 1 ? 'מחר' : n === 2 ? 'בעוד יומיים' : `בעוד ${n} ${n <= 10 ? 'ימים' : 'יום'}`);
const yearsAgo = (n) => `היום לפני ${n === 1 ? 'שנה' : n === 2 ? 'שנתיים' : `${n} ${n <= 10 ? 'שנים' : 'שנה'}`}`;

function onDay(e, key) {
  if (e.allDay) return e.start <= key && key < e.end;
  const s = new Date(e.start), en = new Date(e.end);
  const k0 = new Date(`${key}T00:00:00`), k1 = addDays(k0, 1);
  return s < k1 && en > k0;
}
const person = (id) => S.people.find((p) => p.id === id) || S.people.find((p) => p.id === S.family) || S.people[0];
const colorVars = (p) => `--c:${p.color};--c-rgb:${p.rgb};--c-ink:${p.ink}`;
const daysUntil = (ymd) => Math.round((new Date(`${ymd}T00:00:00`) - new Date(`${dayKey(new Date())}T00:00:00`)) / 86400000);

// ── today ────────────────────────────────────────────────
function renderClock() {
  const now = new Date();
  const cd = (S?.countdowns || []).map((c) =>
    `<span class="countdown">${c.emoji} ${inline(c.label)} ${inDays(daysUntil(c.date))}</span>`).concat((S?.birthdays || []).filter((b) => b.in > 0).slice(0, 3).map((b) =>
    `<span class="countdown">🎂 ${inline(b.name)} ${inDays(b.in)}</span>`)).join(' · ');
  return `<div class="clock top">
    <div class="clock-time num">${ltr(clk(now))}</div>
    <div><div class="clock-date"><b>${dayName(now)}</b><span class="serif">${dateName(now)}</span></div>${cd}</div>
  </div>`;
}

function renderWeather() {
  const w = S.weather;
  if (!w) return `<div class="wx top"><div class="wx-advice">מזג האוויר יצא לנמנם.</div></div>`;
  return `<${w.more ? 'button data-wx' : 'div'} class="wx top">
    <div class="wx-now">${ICONS[w.now.icon]}<span class="wx-temp num">${ltr(`${w.now.t}°`)}</span></div>
    <div class="wx-meta"><b>${esc(w.now.text)}</b><span>${ltr(`${w.lo}° – ${w.hi}°`)} · מרגיש כמו ${ltr(`${w.now.feels}°`)}</span></div>
    ${w.more ? '<span class="wx-more">לפירוט ›</span>' : ''}
    <div class="wx-advice">${esc(w.advice)}</div>
    <div class="wx-hours">${w.hours.map((h) => `<div class="wx-hour"><span class="lbl">${h.label}</span>${ICONS[h.icon]}<span class="num">${ltr(`${h.t}°`)}</span><span class="pop">${h.pop >= 30 ? `${h.pop}%` : ''}</span></div>`).join('')}</div>
  </${w.more ? 'button' : 'div'}>`;
}

const uvWord = (n) => (n >= 8 ? 'גבוה מאוד' : n >= 6 ? 'גבוה' : n >= 3 ? 'בינוני' : 'נמוך');
function openWeather() {
  const w = S.weather, m = w.more, now = new Date();
  const fact = (name, value) => `<div class="wd-fact"><span>${name}</span><b>${value}</b></div>`;
  const time = (iso) => ltr(iso.slice(11, 16));
  const lo = Math.min(...w.days.map((d) => d.lo)), span = Math.max(1, Math.max(...w.days.map((d) => d.hi)) - lo);
  const sheet = $('#sheet');
  sheet.innerHTML = `<div class="sheet-card sheet-wx">
    <div class="wd-head">${ICONS[w.now.icon]}<h2>${ltr(`${w.now.t}°`)} ${esc(w.now.text)}</h2><button class="btn btn--ghost" data-close>סגירה</button></div>
    <div class="wd-facts">${fact('מרגיש כמו', ltr(`${w.now.feels}°`))}${fact('רוח', `${m.wind} ${m.windUnit}`)}${fact('משבים', `${m.gusts} ${m.windUnit}`)}${fact('לחות', ltr(`${m.humidity}%`))}${fact('קרינת UV היום', `${m.uv} · ${uvWord(m.uv)}`)}${fact('זריחה', time(w.sunrise))}${fact('שקיעה', time(w.sunset))}</div>
    <div class="label">24 השעות הקרובות</div>
    <div class="wx-hours">${m.hours.map((h) => `<div class="wx-hour"><span class="lbl">${h.label}</span>${ICONS[h.icon]}<span class="num">${ltr(`${h.t}°`)}</span><span class="pop">${h.pop >= 10 ? `${h.pop}%` : ''}</span></div>`).join('')}</div>
    <div class="label">7 ימים</div>
    <div class="wd-days">${w.days.map((d) => {
    const day = new Date(`${d.date}T12:00`);
    return `<div class="wd-day"><b>${d.date === dayKey(now) ? 'היום' : dayName(day)}</b>${ICONS[d.icon]}<span>${esc(d.text)}</span>
      <span class="wd-rain">${d.pop >= 10 ? `גשם ${ltr(`${d.pop}%`)}${d.rain ? ` · ${d.rain} מ״מ` : ''}` : ''}</span><span>רוח עד ${d.wind} ${m.windUnit}</span>
      <span class="num">${ltr(`${d.lo}°`)}</span><i class="wd-bar"><i style="right:${(d.lo - lo) / span * 100}%;width:${Math.max(4, (d.hi - d.lo) / span * 100)}%"></i></i><b class="num">${ltr(`${d.hi}°`)}</b></div>`;
  }).join('')}</div>
  </div>`;
  sheet.classList.add('is-on');
  sheet.onclick = (ev) => { if (ev.target === sheet || ev.target.closest('[data-close]')) closeSheet(); };
}

function renderJoke() {
  const j = S.joke;
  if (!j) return `<div class="joke"></div>`;
  return `<button class="joke ${jokeOpen ? 'open' : ''}" data-act="joke">
    <div class="label"><span>הבדיחה היומית</span></div>
    <div class="joke-q">${esc(j.setup)}</div>
    <div class="joke-a">${jokeOpen ? esc(j.punchline) : 'הקישו לתשובה'}</div>
    <div class="joke-emoji">${esc(j.emoji || '😄')}</div>
  </button>`;
}

function renderNext() {
  const now = new Date();
  const timed = S.events.filter((e) => !e.allDay);
  const cur = timed.find((e) => new Date(e.start) <= now && new Date(e.end) > now && dayKey(new Date(e.start)) === dayKey(now));
  const next = timed.find((e) => new Date(e.start) > now && dayKey(new Date(e.start)) === dayKey(now));
  const e = next || null;
  if (!e) {
    const tmrw = timed.find((x) => dayKey(new Date(x.start)) === dayKey(addDays(now, 1)));
    return `<div class="next next--calm">
      <div><div class="label">${cur ? `עכשיו · ${esc(person(cur.lane).name)}` : 'בהמשך היום'}</div>
      <div class="next-title" dir="${cur ? dir(cur.title) : 'rtl'}">${cur ? esc(cur.title) : 'אין עוד תוכניות.'}</div>
      <div class="next-sub">${tmrw ? `מחר מתחיל עם ${inline(tmrw.title)} בשעה ${clk(new Date(tmrw.start))}` : 'תיהנו מהשקט.'}</div></div>
    </div>`;
  }
  const p = person(e.lane);
  const mins = Math.round((new Date(e.start) - now) / MIN);
  const count = mins < 90 ? `<b class="num">${mins}</b><span>דק׳</span>` : `<b class="num is-time">${ltr(clk(new Date(e.start)))}</b>`;
  return `<button class="next" style="${colorVars(p)}" data-ev="${esc(e.id)}">
    <div style="min-width:0"><div class="label">הבא בתור · ${esc(p.name)}${e.kind === 'work' ? ' · עבודה' : ''}</div>
    <div class="next-title" dir="${dir(e.title)}">${esc(e.title)}</div>
    <div class="next-sub">${timeRange(e)}${e.loc ? ` · ${inline(e.loc)}` : ''}</div></div>
    <div class="next-count">${count}</div>
  </button>`;
}

let remIdx = 0;
function renderNextRow() {
  const rs = S.notes?.reminders || [];
  const lead = isTodayDispatch(S.notes?.digest) ? renderDispatch() : renderNext();
  if (!rs.length) return lead;
  const r = rs[remIdx % rs.length];
  const p = S.people.find((x) => x.name.toLowerCase() === (r.who || '').toLowerCase());
  return `<div class="next-row">${lead}
    <div class="remind ${r.urgent ? 'urgent' : ''}" ${p ? `style="${colorVars(p)}"` : ''}>
      <div class="remind-head"><span>🔔 ${r.urgent ? 'חשוב' : 'תזכורת'}${p ? ` · ${esc(p.name)}` : ''}</span>
        ${rs.length > 1 ? `<button class="remind-more" data-rem-next>${(remIdx % rs.length) + 1} מתוך ${rs.length} ›</button>` : ''}</div>
      <div class="remind-title" dir="${dir(r.title || r.body)}">${esc(r.title || r.body)}</div>
      ${r.title && r.body ? `<div class="remind-body" dir="${dir(r.body)}">${esc(r.body)}</div>` : ''}
      <button class="remind-x" data-rem-dismiss="${r.id}" aria-label="סגירה">✕</button>
    </div></div>`;
}

function evHtml(e, now) {
  const p = person(e.lane);
  if (e.allDay) return `<button class="ev ev--all" style="${colorVars(p)}" data-ev="${esc(e.id)}"><div class="ev-title" dir="${dir(e.title)}">${esc(e.title)}${thru(e)}</div></button>`;
  const s = new Date(e.start), en = new Date(e.end);
  const cls = ['ev', e.kind === 'work' && 'ev--work', en <= now && 'ev--past', s <= now && en > now && 'ev--now'].filter(Boolean).join(' ');
  return `<button class="${cls}" style="${colorVars(p)}" data-ev="${esc(e.id)}"><div class="ev-time num">${timeRange(e)}</div><div class="ev-title" dir="${dir(e.title)}">${esc(e.title)}</div></button>`;
}

// Today, one column per person. Family events show in every column; each person's work is
// folded into one line. The Week tab has everything else.
function todayColumn(p, evs, now) {
  const left = evs.filter((e) => e.allDay || new Date(e.end) > now);
  const rows = [];
  for (const e of left.filter((x) => x.allDay)) {
    rows.push(`<button class="c-row c-all" style="${colorVars(person(e.lane))}" data-ev="${esc(e.id)}" dir="${dir(e.title)}">${esc(e.title)}${thru(e)}</button>`);
  }
  const timed = left.filter((e) => !e.allDay);
  const work = timed.filter((e) => e.kind === 'work' && e.lane === p.id);
  const rest = timed.filter((e) => !work.includes(e));
  const items = rest.map((e) => ({ at: +new Date(e.start), e }));
  if (work.length) items.push({ at: +new Date(work[0].start), work });
  items.sort((x, y) => x.at - y.at);
  const MAX = 5 - Math.min(2, rows.length);
  for (const it of items.slice(0, MAX)) {
    if (it.work) {
      const w = it.work, a = new Date(w[0].start), z = new Date(Math.max(...w.map((e) => +new Date(e.end))));
      const range = w.length === 1 ? timeRange(w[0]) : ltr(`${clk(a)} – ${clk(z)}`);
      rows.push(`<button class="c-row c-work" data-go="week"><span class="c-time">${range}</span><span class="c-title" dir="${w.length === 1 ? dir(w[0].title) : 'rtl'}">💼 ${w.length === 1 ? esc(w[0].title) : `${w.length} אירועי עבודה`}</span></button>`);
      continue;
    }
    const e = it.e, st = new Date(e.start), live = st <= now;
    const fam = e.lane !== p.id;
    rows.push(`<button class="c-row${live ? ' c-now' : ''}${fam ? ' c-fam' : ''}" style="${colorVars(person(e.lane))}" data-ev="${esc(e.id)}"><span class="c-time">${live ? 'עכשיו' : clk(st)}</span><span class="c-title" dir="${dir(e.title)}">${esc(e.title)}</span></button>`);
  }
  if (items.length > MAX) rows.push(`<button class="c-more" data-go="week">ועוד ${items.length - MAX}</button>`);
  const empty = p.kid ? 'זמן לשחק!' : evs.length ? 'סיימנו להיום.' : 'יום פנוי.';
  return `<div class="c-col" style="${colorVars(p)}">
    <div class="c-head"><div class="avatar">${esc([...p.name][0])}</div><div class="c-name">${esc(p.name)}</div></div>
    ${rows.join('') || `<div class="c-empty">${empty}</div>`}
  </div>`;
}

function renderLanes() {
  const now = new Date();
  const key = dayKey(now);
  const today = S.events.filter((e) => onDay(e, key));
  const cols = S.people.filter((p) => p.id !== S.family).map((p) =>
    todayColumn(p, today.filter((e) => e.lane === p.id || e.lane === S.family), now)).join('');
  return `<div class="glance" style="--cols:${S.people.filter((p) => p.id !== S.family).length}">
    <div class="g-head"><div class="label">היום${S.calendars?.reconnect?.length ? '<a class="g-warn" href="/settings?from=wall">יומן Google התנתק. הקישו כדי להתחבר</a>' : ''}</div>
      <div class="g-acts">${S.calendars?.addTo?.length ? `<button class="g-add" data-new-event>${ICONS.plus}אירוע חדש</button>` : ''}<button class="g-week" data-go="week">לכל השבוע ›</button></div></div>
    <div class="c-cols">${cols}</div>
  </div>`;
}

function renderList(list, title, full) {
  const items = S.items.filter((i) => i.list === list);
  const open = items.filter((i) => !i.done).length;
  const done = items.length - open;
  return `<div class="card card--${list}">
    <div class="card-head"><div class="label">${title}<span class="count">${open || ''}</span></div>
      <div class="card-acts">${done ? `<button class="clear-btn" data-clear="${list}">ניקוי ${done} ✓</button>` : ''}
      <button class="add-btn" data-add="${list}" aria-label="הוספה">${ICONS.plus}</button></div></div>
    <div class="items ${list === 'shopping' && !full ? 'items--two' : ''}">${items.map((i) => `<button class="item ${i.done ? 'done' : ''}" data-item="${i.id}"><span class="check">${ICONS.check}</span><span class="item-t" dir="${dir(i.text)}">${esc(i.text)}</span></button>${full ? `<button class="item-x" data-item-del="${i.id}" aria-label="מחיקה: ${esc(i.text)}">✕</button>` : ''}`).join('')
      || `<div class="empty">${list === 'shopping' ? 'אין מה לקנות.' : 'הכול בוצע. יופי!'}</div>`}</div>
  </div>`;
}

// Both lists, full height. They scroll, so a redraw keeps the place.
function renderLists() {
  const el = $('#view-lists');
  const at = [...el.querySelectorAll('.items')].map((x) => x.scrollTop);
  el.innerHTML = `<div class="lists">${renderList('shopping', 'קניות', true)}${renderList('todo', 'משימות', true)}</div>`;
  el.querySelectorAll('.items').forEach((x, i) => { x.scrollTop = at[i] || 0; });
}

// A large headline with the next ones beside it; only one headline when a daily dispatch needs the room. rotateNews() swaps it in place, so the rest of the screen isn't redrawn.
let newsIdx = 0;
const newsFirst = () => !!S.news?.items?.length && !isTodayDispatch(S.notes?.digest);
function renderNews(isNew) {
  const items = S.news?.items || [];
  if (!items.length) return '';
  const h = items[newsIdx % items.length];
  const after = Array.from({ length: Math.min(S.notes?.reminders?.length ? 2 : 3, items.length - 1) }, (_, i) => items[(newsIdx + 1 + i) % items.length]);
  const lead = `<div class="label">חדשות · ${inline(h.site)}${h.at ? ` · ${clk(new Date(h.at))}` : ''}</div>
    <div class="news-title" dir="${dir(h.title)}">${esc(h.title)}</div>`;
  if (!newsFirst()) return `<div class="news ${isNew ? 'is-new' : ''}">${lead}</div>`;
  return `<div class="news news--lead ${S.notes?.reminders?.length ? 'news--tight' : ''} ${isNew ? 'is-new' : ''}"><div>${lead}</div>
    ${after.length ? `<div class="news-after">${after.map((x) => `<div dir="${dir(x.title)}">${esc(x.title)}</div>`).join('')}</div>` : ''}</div>`;
}
function rotateNews() {
  const el = $('.news');
  if (!el || view !== 'today' || S.news.items.length < 2) return;
  newsIdx = (newsIdx + 1) % S.news.items.length;
  el.outerHTML = renderNews(true);
}

// Biggest type that still fits the dispatch card.
function fitDispatch() {
  const card = document.querySelector('.dispatch');
  if (!card) return;
  const body = card.querySelector('.d-body');
  for (let fs = 36; fs >= 18; fs -= 1) {
    card.style.setProperty('--dfs', `${fs}px`);
    if (body.scrollHeight <= body.clientHeight + 1) break;
  }
}

function renderToday() {
  const first = newsFirst();
  $('#view-today').innerHTML = `<div class="today">
    ${renderClock()}${renderWeather()}${renderJoke()}
    <div class="main ${first ? 'main--news' : ''}">${first ? renderNews() : ''}${renderNextRow()}${renderLanes()}</div>
    <div class="side">${renderList('shopping', 'קניות')}${renderList('todo', 'משימות')}${first ? '' : renderNews()}</div>
  </div>`;
  fitDispatch();
}

// ── the dispatch (a digest your AI assistant posts to /api/inbox), on the Today screen ──
const md = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
function dispatchParts(text) {
  const sentences = [], todos = [];
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line || /:$/.test(line) || /^#/.test(line)) continue; // section headings aren't shown
    const bullet = line.match(/^[-*•]\s+(?:\[[ x]\]\s*)?(.*)/i);
    (bullet ? todos : sentences).push(bullet ? bullet[1] : line);
  }
  return { sentences, todos };
}
// Only today's dispatch (posted after 4 AM) shows; a stale one gives way to the Next Up card.
function isTodayDispatch(d) {
  if (!d) return false;
  const t = new Date(d.created_at), now = new Date();
  return dayKey(t) === dayKey(now) && t.getHours() >= 4;
}

function nextLine() {
  const now = new Date();
  const e = S.events.find((x) => !x.allDay && new Date(x.start) > now && dayKey(new Date(x.start)) === dayKey(now));
  if (!e) return '';
  const p = person(e.lane);
  const mins = Math.round((new Date(e.start) - now) / MIN);
  const when = mins < 90 ? `בעוד ${mins} דק׳` : clk(new Date(e.start));
  return `<button class="d-next" style="${colorVars(p)}" data-ev="${esc(e.id)}"><span class="d-dot"></span>הבא: <b dir="${dir(e.title)}">${esc(e.title)}</b> · ${when}</button>`;
}

function renderDispatch() {
  const d = S.notes?.digest;
  const { sentences, todos } = dispatchParts(d.body);
  return `<div class="dispatch">
    <div class="d-head"><div class="d-title" dir="${dir(d.title || '')}">${md(d.title || 'היום')}</div>${nextLine()}</div>
    <div class="d-body">
      ${sentences.length ? `<div class="d-text">${sentences.map((t) => `<p dir="${dir(t)}">${md(t)}</p>`).join('')}</div>` : ''}
      ${todos.length ? `<ul class="d-todos">${todos.slice(0, 6).map((t) => `<li dir="${dir(t)}">${md(t)}</li>`).join('')}</ul>` : ''}
    </div>
  </div>`;
}

// ── week ─────────────────────────────────────────────────
function renderWeek() {
  const now = new Date();
  const days = Array.from({ length: 7 }, (_, i) => addDays(now, i));
  $('#view-week').innerHTML = `<div class="week">${days.map((d, i) => {
    const key = dayKey(d);
    const wx = S.weather?.days.find((x) => x.date === key);
    const evs = S.events.filter((e) => onDay(e, key)).sort((a, b) => (b.allDay - a.allDay) || (a.start < b.start ? -1 : 1));
    return `<div class="day ${i === 0 ? 'is-today' : ''}">
      <div class="day-head"><div><b>${i === 0 ? 'היום' : DOW[d.getDay()]}</b><span class="serif">${d.getDate()}</span></div>
      ${wx ? `<div class="day-wx">${ICONS[wx.icon]}${ltr(`<b class="num">${wx.hi}°</b> <span class="num">${wx.lo}°</span>`)}</div>` : ''}</div>
      <div class="day-list">${evs.slice(0, 11).map((e) => evHtml(e, i === 0 ? now : new Date(0))).join('') || '<div class="lane-empty">יום פנוי.</div>'}
      ${evs.length > 11 ? `<div class="lane-more">ועוד ${evs.length - 11}</div>` : ''}</div>
    </div>`;
  }).join('')}</div>`;
}

// ── photos ───────────────────────────────────────────────
let photoIdx = -1;
let photoTimer = null;
const isPortrait = (p) => p.h > p.w * 1.05;
const loadImg = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Smarter slideshow: a shuffled deck (no repeats until everything's shown), landscapes dealt twice
// as often, a nudge toward "on this day" photos, and portraits paired with a shot from the same outing.
let deck = [];
const shown = new Set();
function dealFirst(photos) {
  const now = new Date();
  const onThisDay = photos.filter((p) => {
    if (!p.taken || shown.has(p.url)) return false;
    const t = new Date(p.taken);
    return t.getFullYear() < now.getFullYear() && t.getMonth() === now.getMonth() && t.getDate() === now.getDate();
  });
  if (onThisDay.length && Math.random() < 0.35) return pick(onThisDay);
  if (!deck.length) {
    if (shown.size >= photos.length * 0.9) shown.clear();
    deck = photos.filter((p) => !shown.has(p.url)).flatMap((p) => (isPortrait(p) ? [p] : [p, p]));
    for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  }
  let p;
  do { p = deck.pop(); } while (p && shown.has(p.url) && deck.length);
  return p || pick(photos);
}
function partnerFor(first, photos) {
  const BURST = 90 * 1000, SAME_OUTING = 36 * 3600 * 1000;
  const cands = photos.filter((p) => isPortrait(p) && p !== first && !shown.has(p.url)
    && !(first.taken && p.taken && Math.abs(p.taken - first.taken) < BURST));
  if (!cands.length) return null;
  if (!first.taken) return pick(cands);
  const near = cands.filter((p) => p.taken && Math.abs(p.taken - first.taken) < SAME_OUTING);
  if (near.length) return pick(near);
  return cands.reduce((best, p) => (p.taken && Math.abs(p.taken - first.taken) < Math.abs((best.taken || 0) - first.taken) ? p : best));
}

async function showNextPhoto() {
  const el = $('#view-photos');
  const photos = S?.photos || [];
  if (!photos.length) {
    el.innerHTML = `<div class="photo-empty">הוסיפו תמונות לאלבום המשותף ב־Google Photos והן יופיעו כאן.</div>`;
    return;
  }
  const first = dealFirst(photos);
  photoIdx = photos.indexOf(first);
  // Portraits go side by side in pairs so they fill the landscape screen; landscapes go solo.
  const partner = isPortrait(first) ? partnerFor(first, photos) : null;
  const shots = partner ? [first, partner].sort((a, b) => (a.taken || 0) - (b.taken || 0)) : [first];
  shots.forEach((p) => shown.add(p.url));
  const size = shots.length === 2 ? '=w960-h1080' : '=w1920-h1080';
  try { await Promise.all(shots.map((p) => loadImg(p.url + size))); } catch { return; }
  const div = document.createElement('div');
  div.className = `photo ${shots.length === 2 ? 'pair' : !isPortrait(first) && Math.abs(first.w / first.h - 16 / 9) < 0.35 ? 'fill' : ''}`;
  div.innerHTML = shots.length === 2
    ? shots.map((p) => `<img src="${p.url}${size}" alt="">`).join('')
    : `<div class="bg" style="background-image:url('${first.url}${size}')"></div><img src="${first.url}${size}" alt="">`;
  el.querySelector('.photo-empty')?.remove();
  el.prepend(div);
  requestAnimationFrame(() => requestAnimationFrame(() => div.classList.add('is-on')));
  const old = [...el.querySelectorAll('.photo')].slice(1);
  setTimeout(() => old.forEach((o) => o.remove()), 1800);
  renderPhotoHud(first);
}
function renderPhotoHud(p) {
  const el = $('#view-photos');
  el.querySelector('.photo-hud')?.remove();
  const now = new Date();
  const next = S.events.find((e) => !e.allDay && new Date(e.start) > now && dayKey(new Date(e.start)) === dayKey(now));
  let when = '';
  if (p?.taken) {
    const t = new Date(p.taken);
    const yrs = now.getFullYear() - t.getFullYear();
    when = yrs > 0 && t.getMonth() === now.getMonth() && t.getDate() === now.getDate() ? yearsAgo(yrs) : `${MON[t.getMonth()]} ${t.getFullYear()}`;
  }
  const hud = document.createElement('div');
  hud.className = 'photo-hud';
  hud.innerHTML = `<div><div class="t num">${clk(now)}</div>
    <div class="serif">${next ? `הבא: ${inline(next.title)} בשעה ${clk(new Date(next.start))}` : `${dayName(now)}, ${dateName(now)}`}</div></div>
    <div class="r">${S.weather ? `<b class="num">${ltr(`${S.weather.now.t}°`)}</b>${esc(S.weather.now.text)}` : ''}${when ? `<div style="opacity:.75;font-size:22px;margin-top:8px">${when}</div>` : ''}</div>`;
  el.append(hud);
}

// ── night ────────────────────────────────────────────────
function isNight() {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  return h >= NIGHT.from || h < NIGHT.to;
}
function renderNight() {
  const el = $('#night');
  const on = isNight() && Date.now() > nightPeek;
  el.classList.toggle('is-on', on);
  if (!on) return;
  const now = new Date();
  const tmrwKey = dayKey(now.getHours() < 12 ? now : addDays(now, 1));
  const first = S?.events.find((e) => !e.allDay && dayKey(new Date(e.start)) === tmrwKey && new Date(e.start) > now);
  el.innerHTML = `<div class="t num">${clk(now)}</div>
    <div class="serif">${first ? `ראשון מחר: ${inline(first.title)} בשעה ${clk(new Date(first.start))}` : `לילה טוב, ${inline(S.household || 'כולם')}.`}</div>`;
}

// ── alerts before events ─────────────────────────────────
// Each alert fires once: what has fired is kept in localStorage, so a reload doesn't repeat it.
const ALERT_GRACE = 3; // minutes; after that an alert was missed, and showing it late would only confuse
const alerting = [];
let audio = null;
const loadFired = () => { try { return JSON.parse(localStorage.getItem('frame-alerts')) || {}; } catch { return {}; } };
function checkAlerts() {
  if (!S?.alerts?.minutes?.length) return;
  const now = Date.now(), fired = loadFired();
  let changed = false, isNew = false;
  for (const e of S.events) {
    if (e.allDay || (e.kind === 'work' && !S.alerts.work)) continue;
    const left = (new Date(e.start) - now) / MIN;
    if (left <= 0) continue;
    for (const m of S.alerts.minutes) {
      const key = `${e.uid}|${e.start}|${m}`;
      if (left > m || left <= m - ALERT_GRACE || fired[key]) continue;
      fired[key] = now; changed = true;
      if (!alerting.some((x) => x.uid === e.uid && x.start === e.start)) { alerting.push(e); isNew = true; }
    }
  }
  if (changed) {
    for (const k of Object.keys(fired)) if (now - fired[k] > 2 * 86400000) delete fired[k];
    try { localStorage.setItem('frame-alerts', JSON.stringify(fired)); } catch {}
  }
  while (alerting.length && new Date(alerting[0].start) <= now) alerting.shift();
  renderAlert();
  if (isNew && S.alerts.sound && !isNight()) chime();
}
function renderAlert() {
  const el = $('#alert'), e = alerting[0];
  el.classList.toggle('is-on', !!e);
  if (!e) { el.innerHTML = ''; return; }
  const p = person(e.lane), mins = Math.max(1, Math.round((new Date(e.start) - Date.now()) / MIN));
  const when = mins === 1 ? 'בעוד דקה' : mins === 60 ? 'בעוד שעה' : `בעוד ${mins} דקות`;
  el.innerHTML = `<div class="alert-card" style="${colorVars(p)}"><div class="alert-when">${when}</div>
    <div class="alert-title" dir="${dir(e.title)}">${esc(e.title)}</div>
    <div class="alert-sub">${esc(p.name)} · ${timeRange(e)}${e.loc ? ` · ${inline(e.loc)}` : ''}</div>
    <button class="alert-ok" data-alert-ok>הבנתי</button></div>`;
}
// Browsers only allow sound after someone has touched the page once.
function chime() {
  if (!audio || audio.state !== 'running') return;
  [660, 880].forEach((hz, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + i * 0.28;
    o.frequency.value = hz; o.connect(g); g.connect(audio.destination);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.start(t); o.stop(t + 1);
  });
}

// ── navigation + render ─────────────────────────────────
function go(v) {
  view = v;
  document.querySelectorAll('.view').forEach((el) => el.classList.toggle('is-on', el.id === `view-${v}`));
  document.querySelectorAll('.rail-btn[data-go]').forEach((b) => b.classList.toggle('is-on', b.dataset.go === v));
  clearInterval(photoTimer);
  if (v === 'photos') { showNextPhoto(); photoTimer = setInterval(showNextPhoto, 15000); }
  render();
}

function render() {
  if (!S) return;
  if (view === 'today') renderToday();
  if (view === 'week') renderWeek();
  if (view === 'lists') renderLists();

  if (view === 'photos' && (S.photos || []).length) renderPhotoHud(S.photos[photoIdx]);
  renderNight();
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('is-on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('is-on'), 2600);
}

// ── sheets ───────────────────────────────────────────────
function closeSheet() { stopVoice(); $('#sheet').classList.remove('is-on'); $('#sheet').innerHTML = ''; }

function openAdd(list) {
  const sheet = $('#sheet');
  const usuals = list === 'shopping' ? S.usuals : (S.chores || []);
  sheet.innerHTML = `<div class="sheet-card">
    <h2>${list === 'shopping' ? 'הוספה לקניות' : 'הוספת משימה'}</h2>
    <form class="sheet-row"><input id="addText" autocomplete="off" placeholder="${list === 'shopping' ? 'למשל: חלב שיבולת שועל' : 'למשל: להתקשר לאינסטלטור'}"><button class="btn">הוספה</button><button type="button" class="btn btn--ghost" data-close>סיום</button></form>
    <div class="label" style="margin-bottom:12px">הוספה מהירה</div>
    <div class="chips">${usuals.map((u) => `<button class="chip" data-chip="${esc(u)}">${esc(u)}</button>`).join('')}</div>
  </div>`;
  sheet.classList.add('is-on');
  const add = async (text) => {
    const res = await api('items', { method: 'POST', body: { list, text } });
    S.items = res.items;
    render();
  };
  sheet.querySelector('form').onsubmit = async (ev) => {
    ev.preventDefault();
    const input = $('#addText');
    if (!input.value.trim()) return;
    await add(input.value);
    toast(`נוסף: ${input.value.trim()}`);
    input.value = '';
  };
  sheet.querySelectorAll('[data-chip]').forEach((b) => { b.onclick = async () => { b.classList.add('added'); await add(b.dataset.chip); }; });
  sheet.querySelector('[data-close]').onclick = closeSheet;
  sheet.onclick = (ev) => { if (ev.target === sheet) closeSheet(); };
}

// New event, saved to a Google calendar chosen in the settings.
const LENGTHS = [[30, 'חצי שעה'], [60, 'שעה'], [120, 'שעתיים'], [0, 'כל היום']];
// `draft` fills the form in (from the voice button); `then` runs after saving or cancelling.
function openNewEvent(draft, then) {
  const now = new Date(), next = new Date(+now + 60 * MIN);
  next.setMinutes(0, 0, 0);
  const cals = S.calendars.addTo;
  const pick = { calendar: draft?.calendar || cals[0].id, date: draft?.date || dayKey(next), minutes: draft?.minutes ?? 60 };
  const lengths = LENGTHS.some(([m]) => m === pick.minutes) ? LENGTHS : [[pick.minutes, `${pick.minutes} דקות`], ...LENGTHS];
  const days = Array.from({ length: 7 }, (_, i) => addDays(now, i));
  const chips = (key, list) => `<div class="chips pick">${list.map(([v, label, style]) => `<button type="button" class="chip ${String(pick[key]) === String(v) ? 'on' : ''}" ${style ? `style="${style}"` : ''} data-pick="${key}" data-value="${esc(v)}">${label}</button>`).join('')}`;
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="sheet-card sheet-new">
    <h2>${draft ? 'לשמור ביומן?' : 'אירוע חדש'}</h2>
    <div class="sheet-row"><input id="evTitle" autocomplete="off" maxlength="200" placeholder="למשל: רופא שיניים" value="${esc(draft?.title || '')}" aria-label="שם האירוע"></div>
    <div class="label">מתי</div>
    ${chips('date', days.map((d, i) => [dayKey(d), i === 0 ? 'היום' : i === 1 ? 'מחר' : `${dayName(d)} ${d.getDate()}`]))}<input type="date" id="evDate" min="${dayKey(now)}" value="${pick.date}" aria-label="תאריך אחר"></div>
    <div class="label">שעה ומשך</div>
    ${chips('minutes', lengths)}<input type="time" id="evTime" value="${draft?.time || `${pad(next.getHours())}:00`}" ${pick.minutes ? '' : 'hidden'} aria-label="שעת התחלה"></div>
    ${cals.length > 1 ? `<div class="label">יומן</div>${chips('calendar', cals.map((c) => [c.id, `${esc(person(c.person).name)} · ${inline(c.name)}`, colorVars(person(c.person))]))}</div>` : ''}
    <div class="sheet-end"><p class="sheet-err" role="alert"></p><button type="button" class="btn btn--ghost" data-close>ביטול</button><button class="btn">שמירה</button></div>
  </form>`;
  sheet.classList.add('is-on');
  const mark = (key, v) => {
    pick[key] = v;
    sheet.querySelectorAll(`[data-pick=${key}]`).forEach((c) => c.classList.toggle('on', c.dataset.value === String(v)));
    $('#evTime').hidden = !pick.minutes;
  };
  $('#evTitle').oninput = () => { $('.sheet-err', sheet).textContent = ''; };
  $('#evDate').onchange = (ev) => mark('date', ev.target.value);
  sheet.onclick = (ev) => {
    if (ev.target === sheet || ev.target.closest('[data-close]')) { closeSheet(); return then?.(); }
    const b = ev.target.closest('[data-pick]');
    if (!b) return;
    mark(b.dataset.pick, b.dataset.pick === 'minutes' ? Number(b.dataset.value) : b.dataset.value);
    if (b.dataset.pick === 'date') $('#evDate').value = pick.date;
  };
  sheet.querySelector('form').onsubmit = async (ev) => {
    ev.preventDefault();
    const err = $('.sheet-err', sheet), save = $('.sheet-end .btn:last-child', sheet), title = $('#evTitle').value.trim();
    err.textContent = title ? '' : 'איך קוראים לאירוע?';
    if (!title) return;
    save.disabled = true;
    try {
      S = await api('events', { method: 'POST', body: { ...pick, title, time: pick.minutes ? $('#evTime').value : null } });
      closeSheet();
      render();
      toast(`נוסף ליומן: ${title}`);
      then?.();
    } catch (e) { err.textContent = e.detail && e.status === 400 ? e.detail : 'לא הצלחנו לשמור. נסו שוב.'; save.disabled = false; }
  };
}

// ── voice ────────────────────────────────────────────────
// The browser turns speech into text where it can (Chrome; not most kiosk apps). Otherwise people type, or use
// the microphone on the on-screen keyboard. Either way the text goes to /api/voice.
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let listening = null;
function stopVoice() {
  if (listening) { const r = listening; listening = null; r.onresult = r.onerror = r.onend = null; r.abort(); }
  window.speechSynthesis?.cancel();
}
function say(text) {
  if (!S.voiceReplies || !text || !window.speechSynthesis) return;
  const voice = speechSynthesis.getVoices().find((v) => /^(he|iw)\b/i.test(v.lang));
  if (!voice) return; // reading Hebrew with a foreign voice is gibberish
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice; u.lang = voice.lang;
  speechSynthesis.speak(u);
}
const HEAR_ERRORS = { 'not-allowed': 'אין הרשאה למיקרופון. אפשרו אותו בדפדפן, או הקלידו.', 'service-not-allowed': 'הדפדפן הזה לא מאפשר זיהוי דיבור. אפשר להקליד.', 'language-not-supported': 'הדפדפן הזה לא מבין עברית. אפשר להקליד.',
  'audio-capture': 'לא מצאנו מיקרופון. אפשר להקליד.', network: 'זיהוי הדיבור לא זמין כרגע. אפשר להקליד.', 'no-speech': 'לא שמענו כלום. הקישו על המיקרופון ונסו שוב.' };

function openVoice() {
  const sheet = $('#sheet');
  stopVoice();
  window.speechSynthesis?.getVoices(); // some browsers load the voices only once asked
  sheet.innerHTML = `<form class="sheet-card sheet-voice">
    <div class="v-top">${Recognition ? `<button type="button" class="v-mic" aria-label="דיבור"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>` : ''}<p class="v-say" role="status"></p></div>
    <div class="sheet-row"><input id="voiceText" autocomplete="off" maxlength="500" placeholder="תוסיפו חלב וביצים לקניות" aria-label="מה לעשות"><button class="btn">שליחה</button><button type="button" class="btn btn--ghost" data-close>סיום</button></div>
    <div class="v-hints">״מה יש לנו מחר?״ · ״קנינו חלב״ · ״רופא שיניים ביום חמישי בארבע״</div>
  </form>`;
  sheet.classList.add('is-on');
  const input = $('#voiceText'), mic = $('.v-mic', sheet), status = $('.v-say', sheet), send = $('form .btn', sheet);
  const tell = (text, cls = '') => { status.textContent = text; status.className = `v-say ${cls}`; lastTouch = Date.now(); };
  const open = () => sheet.contains(status); // the sheet may have been closed while waiting

  async function submit() {
    const text = input.value.trim();
    if (!text || send.disabled) return;
    stopVoice();
    mic?.classList.remove('is-on');
    send.disabled = true;
    tell('רגע…', 'is-busy');
    try {
      const plan = await api('voice', { method: 'POST', body: { text } });
      S.items = plan.items;
      render();
      if (!open()) return;
      tell(plan.reply || 'בוצע.');
      say(plan.reply);
      input.value = '';
      const drafts = [...plan.events];
      const nextDraft = () => { if (drafts.length) openNewEvent(drafts.shift(), nextDraft); };
      if (drafts.length) setTimeout(() => open() && nextDraft(), 1200); // time to see the answer first
    } catch (err) {
      if (open()) tell(err.status === 400 && err.detail ? err.detail : 'משהו השתבש. נסו שוב.', 'is-error');
    }
    send.disabled = false;
  }

  function listen() {
    stopVoice();
    const r = listening = new Recognition();
    r.lang = 'he-IL'; r.interimResults = true; r.maxAlternatives = 1;
    let problem = '';
    r.onresult = (ev) => { lastTouch = Date.now(); input.value = [...ev.results].map((x) => x[0].transcript).join('').trim(); };
    r.onerror = (ev) => { problem = HEAR_ERRORS[ev.error] || HEAR_ERRORS.network; };
    r.onend = () => {
      listening = null;
      mic.classList.remove('is-on');
      if (problem) return tell(problem, 'is-error');
      if (input.value.trim()) submit(); else tell(HEAR_ERRORS['no-speech']);
    };
    input.value = '';
    try { r.start(); } catch { listening = null; return tell(HEAR_ERRORS.network, 'is-error'); }
    mic.classList.add('is-on');
    tell('מקשיבים…');
  }

  sheet.querySelector('form').onsubmit = (ev) => { ev.preventDefault(); submit(); };
  input.onfocus = () => { if (listening) { stopVoice(); mic.classList.remove('is-on'); tell('אפשר להקליד.'); } };
  sheet.onclick = (ev) => {
    if (ev.target === sheet || ev.target.closest('[data-close]')) return closeSheet();
    if (ev.target.closest('.v-mic') && !send.disabled) { if (listening) listening.stop(); else listen(); }
  };
  if (Recognition) listen(); else { tell('כתבו מה תרצו, או הקישו על המיקרופון שבמקלדת.'); input.focus(); }
}

function openEvent(id) {
  const e = S.events.find((x) => x.id === id);
  if (!e) return;
  const p = person(e.lane);
  const s = new Date(e.start);
  const when = e.allDay ? `כל היום${thru(e)}` : `${dayName(s)} · ${timeRange(e)}`;
  const sheet = $('#sheet');
  sheet.innerHTML = `<div class="sheet-card sheet-ev" style="${colorVars(p)};border-top:10px solid var(--c)">
    <div class="label">${esc(p.name)}${e.kind === 'work' ? ' · עבודה' : ''}</div>
    <h2 dir="${dir(e.title)}">${esc(e.title)}</h2>
    <div class="meta">${when}${e.loc ? `<br>${inline(e.loc)}` : ''}</div>
    <div class="label" style="margin:26px 0 12px">להציג אצל</div>
    <div class="chips lane-pick">${S.people.map((x) => `<button class="chip ${x.id === e.lane ? 'on' : ''}" style="${colorVars(x)}" data-lane="${x.id}">${esc(x.name)}</button>`).join('')}
      <button class="chip chip--auto" data-lane="auto">אוטומטי</button></div>
  </div>`;
  sheet.classList.add('is-on');
  sheet.onclick = async (ev) => {
    const b = ev.target.closest('[data-lane]');
    if (!b) return closeSheet();
    sheet.querySelectorAll('[data-lane]').forEach((c) => c.classList.toggle('on', c === b));
    try {
      S = await api('lane', { method: 'POST', body: { uid: e.uid, lane: b.dataset.lane, title: e.title } });
      toast(b.dataset.lane === 'auto' ? 'חזרה לשיבוץ אוטומטי' : `הועבר אל: ${person(b.dataset.lane).name}`);
    } catch { toast('לא הצלחנו לשמור'); }
    closeSheet();
    render();
  };
}

document.addEventListener('input', () => { lastTouch = Date.now(); }, true); // typing counts as touching

// ── events ───────────────────────────────────────────────
document.addEventListener('pointerdown', () => {
  lastTouch = Date.now();
  try { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch {}
  if (S && Date.now() - lastState > 3 * MIN) loadState(); // someone walked up: catch up on anything missed
  if ($('#night').classList.contains('is-on')) { nightPeek = Date.now() + 2 * MIN; renderNight(); }
}, true);

document.addEventListener('click', async (ev) => {
  const t = ev.target.closest('button');
  if (!t) return;
  if (t.dataset.alertOk !== undefined) { alerting.shift(); return renderAlert(); }
  if (t.dataset.go) return go(t.dataset.go);
  if (t.dataset.remNext !== undefined) { remIdx++; return renderToday(); }
  if (t.dataset.remDismiss) {
    S.notes.reminders = S.notes.reminders.filter((r) => String(r.id) !== t.dataset.remDismiss);
    renderToday();
    try { S.notes = (await api('notes/dismiss', { method: 'POST', body: { id: t.dataset.remDismiss } })).notes; } catch {}
    return;
  }
  if (t.dataset.act === 'joke') {
    jokeOpen = !jokeOpen;
    renderToday();
    if (jokeOpen) { clearTimeout(renderJoke.t); renderJoke.t = setTimeout(() => { jokeOpen = false; if (view === 'today') renderToday(); }, 30000); }
    return;
  }
  if (t.dataset.add) return openAdd(t.dataset.add);
  if (t.dataset.voice !== undefined) return openVoice();
  if (t.dataset.wx !== undefined) return openWeather();
  if (t.dataset.newEvent !== undefined) return openNewEvent();
  if (t.dataset.ev) return openEvent(t.dataset.ev);
  if (t.dataset.itemDel) {
    S.items = S.items.filter((i) => i.id !== t.dataset.itemDel);
    render();
    try { S.items = (await api('items/delete', { method: 'POST', body: { id: t.dataset.itemDel } })).items; } catch { toast('לא הצלחנו למחוק'); loadState(); }
    return render();
  }
  if (t.dataset.item) {
    const item = S.items.find((i) => i.id === t.dataset.item);
    item.done = !item.done;
    t.classList.toggle('done', item.done);
    try { S.items = (await api('items/toggle', { method: 'POST', body: { id: item.id } })).items; } catch { toast('לא הצלחנו לשמור'); }
    setTimeout(render, 500);
    return;
  }
  if (t.dataset.clear) {
    const list = t.dataset.clear;
    const n = S.items.filter((i) => i.list === list && i.done).length;
    S.items = S.items.filter((i) => !(i.list === list && i.done));
    render();
    try { S.items = (await api('items/clear', { method: 'POST', body: { list } })).items; toast(`נוקו: ${n}`); } catch { toast('לא הצלחנו לנקות'); }
    render();
    return;
  }
  if (t.id === 'sync') {
    t.classList.add('spin');
    try { S = await api('refresh', { method: 'POST' }); render(); toast('הכול מעודכן'); } catch { toast('לא הצלחנו לרענן'); }
    t.classList.remove('spin');
  }
});

document.getElementById('view-photos').addEventListener('click', () => go('today'));

// ── data loop ────────────────────────────────────────────
let lastState = 0;
async function loadState() {
  lastState = Date.now();
  try {
    S = await api('state');
    useFonts(S.fonts);
    if (S.household) document.title = `Superscreen · ${S.household}`;
    render();
  } catch (err) {
    console.error(err);
    if (err.status === 401) $('#setup').hidden = false;
  }
}
// New deploy: reload with a fresh address so nothing stale survives. version.json is a plain file, written by
// scripts/deploy.mjs, so checking it often costs nothing.
let running = null;
async function checkVersion() {
  try {
    const { version } = await (await fetch('/version.json', { cache: 'no-store' })).json();
    if (running && version !== running) location.replace(`/?v=${encodeURIComponent(version)}`);
    running = version;
    const tag = document.getElementById('build'); if (tag) tag.textContent = version.slice(-5);
  } catch {}
}
async function loadItems() {
  if (!S || $('#sheet').classList.contains('is-on')) return;
  try {
    const { items } = await api('items');
    if (JSON.stringify(items) !== JSON.stringify(S.items)) { S.items = items; render(); }
  } catch {}
}

function tick() {
  checkAlerts();
  const idle = Date.now() - lastTouch;
  if (view === 'today' && S?.screensaverMinutes && idle > S.screensaverMinutes * MIN && (S?.photos || []).length && !isNight()) go('photos');
  else if ((view === 'week' || view === 'lists') && idle > IDLE_TO_TODAY) go('today');
  else if ($('#sheet').classList.contains('is-on') && idle > IDLE_TO_TODAY) closeSheet();
  else render();
}

if (!token()) $('#setup').hidden = false;
else {
  await loadState();
  window.FRAME_READY = true;
  // Everything is refreshed every 15 minutes by day and hourly at night; lists every 30 seconds by day, so what's
  // added on a phone shows up. That stays far inside the free quota.
  setInterval(() => { if (Date.now() - lastState > (isNight() ? 60 : 15) * MIN) loadState(); }, MIN);
  setInterval(() => { if (!isNight() && S) loadItems(); }, 30000);
  checkVersion();
  setInterval(checkVersion, 2 * MIN);
  setInterval(tick, 20000);
  (function next() { setTimeout(() => { rotateNews(); next(); }, Math.max(5, S?.news?.seconds || 15) * 1000); })();
}
