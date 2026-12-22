// The settings page. Every change is saved at once; the wall screen picks it up on its next refresh.
import { api, token, esc, dir, useFonts } from './shared.js';

const $ = (s, el = document) => el.querySelector(s);
const fromWall = new URLSearchParams(location.search).get('from') === 'wall';
let V = null; // what the server returned (lib/settings.js, view)
let G = null; // Google accounts and their calendars (lib/google.js, overview); loads after the rest

if (fromWall) {
  $('#back').href = '/';
  // Nobody should have to walk back to the wall to close the settings.
  let idle;
  const reset = () => { clearTimeout(idle); idle = setTimeout(() => { location.href = '/'; }, 3 * 60000); };
  ['pointerdown', 'keydown', 'scroll'].forEach((t) => addEventListener(t, reset, true));
  reset();
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('is-on');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('is-on'), msg.length > 20 ? 5000 : 2200);
}

const chip = (key, value, label, on) => `<button class="chip" data-key="${key}" data-value="${esc(value)}" aria-pressed="${!!on}">${esc(label)}</button>`;
const SIGNED = { ok: 'החשבון מחובר. עכשיו בחרו יומנים.', denied: 'ההתחברות בוטלה.', partial: 'כדי שהיומן יעבוד צריך לאשר את כל ההרשאות. נסו שוב.', expired: 'ההתחברות לא הושלמה בזמן. נסו שוב.', failed: 'ההתחברות ל־Google נכשלה. נסו שוב.' };
function googleSection() {
  if (!G) return '<p class="hint">טוען…</p>';
  if (G.error) return '<p class="hint">לא הצלחנו לטעון את היומנים. נסו לרענן.</p>';
  if (!G.ready) return `<p class="hint">לפני ההתחברות הראשונה צריך הגדרה חד־פעמית ב־Google Cloud. השלבים מופיעים ב־README, תחת ״להתחבר ל־Google״. זו הכתובת שתתבקשו להזין שם:</p><code dir="ltr">${esc(location.origin)}/api/google/callback</code>`;
  return `${G.accounts.length ? '<p class="hint">לכל יומן שתרצו להציג, בחרו של מי הוא.</p>' : '<p class="hint">התחברו כדי לבחור יומנים ולהוסיף אירועים מהמסך. אם Google לא מאפשרת להתחבר מהטאבלט, פתחו את הדף הזה בטלפון.</p>'}
    ${G.accounts.map((a) => `<div class="account"><div class="status"><span dir="ltr">${esc(a.email)}</span><button class="link" data-disconnect="${esc(a.id)}">ניתוק</button></div>
      ${a.error ? `<p class="error">${a.error === 'reconnect' ? 'החיבור פג. התחברו שוב לחשבון הזה.' : 'לא הצלחנו לקרוא את היומנים כרגע.'}</p>` : a.calendars.map((c) => ({ ...c, person: V.people.some((p) => p.id === c.person) ? c.person : null })).map((c) => `<div class="cal"><b dir="${dir(c.name)}">${esc(c.name)}</b><div class="chips" data-account="${esc(a.id)}" data-cal="${esc(c.id)}" data-kind="${c.kind}" data-person="${c.person || ''}">
        ${V.people.map((p) => `<button class="chip" data-person="${p.id}" aria-pressed="${p.id === c.person}" ${p.id === c.person ? `style="background:${p.color};color:${p.ink}"` : ''}>${esc(p.name)}</button>`).join('')}
        ${c.person ? `<button class="chip" data-work aria-pressed="${c.kind === 'work'}">יומן עבודה</button>` : ''}</div></div>`).join('')}</div>`).join('')}
    <button class="btn" data-google>${G.accounts.length ? 'חיבור חשבון נוסף' : 'התחברות עם Google'}</button>`;
}

// Family members. Names save when you leave the field; tapping the coloured circle shows the colours.
let palette = null; // whose colours are showing
function familySection() {
  const all = V.people.filter((p) => p.id !== 'family');
  return `<h2>המשפחה</h2><p class="hint">לכל אחד ואחת יש עמודה וצבע. אירועים שמזכירים ילד או ילדה בשם עוברים לעמודה שלהם.</p>
    <label class="field">שם המשפחה<input data-household maxlength="40" value="${esc(V.household)}"></label>
    ${all.map((p) => `<div class="person" data-id="${p.id}"><button class="dot" data-palette aria-label="צבע" aria-expanded="${palette === p.id}" style="background:${p.color};color:${p.ink}">${esc([...p.name][0])}</button>
      <input data-name maxlength="20" value="${esc(p.name)}" aria-label="שם"><button class="chip" data-kid aria-pressed="${!!p.kid}">ילד/ה</button>${all.length > 1 ? '<button class="link" data-remove>הסרה</button>' : ''}
      ${palette === p.id ? `<div class="chips colors">${V.colors.map((c) => `<button class="dot" data-color="${c}" aria-label="${c}" aria-pressed="${c === p.color}" style="background:${c}"></button>`).join('')}</div>` : ''}</div>`).join('')}
    ${all.length < V.maxPeople ? '<form data-form="addPerson"><input name="name" maxlength="20" required placeholder="שם" aria-label="שם"><button class="btn">הוספה</button><p class="error" role="alert"></p></form>' : ''}`;
}
async function familyClick(b) {
  const id = b.closest('[data-id]')?.dataset.id;
  if (!id) return;
  if (b.dataset.palette !== undefined) { palette = palette === id ? null : id; $('#family').innerHTML = familySection(); return; }
  if (b.dataset.remove !== undefined && !b.dataset.sure) { // a second tap confirms
    b.dataset.sure = '1'; b.textContent = 'להסיר?';
    setTimeout(() => { delete b.dataset.sure; b.textContent = 'הסרה'; }, 4000);
    return;
  }
  const p = V.people.find((x) => x.id === id);
  if (b.dataset.color) palette = null;
  try {
    await save(b.dataset.remove !== undefined ? { removePerson: id } : { person: { id, ...(b.dataset.color ? { color: b.dataset.color } : { kid: !p.kid }) } });
  } catch (err) { toast(err.detail || 'לא הצלחנו לשמור'); }
}
// Only what changed is redrawn, so moving on to the next field keeps working.
async function familyInput(el) {
  const id = el.closest('[data-id]')?.dataset.id;
  try {
    await send(id ? { person: { id, name: el.value } } : { household: el.value });
    if (id) { const p = V.people.find((x) => x.id === id); el.value = p.name; $('[data-palette]', el.parentElement).textContent = [...p.name][0]; }
    else el.value = V.household;
    drawGoogle();
    toast('נשמר');
  } catch (err) {
    el.value = id ? V.people.find((x) => x.id === id)?.name : V.household;
    toast(err.detail || 'לא הצלחנו לשמור');
  }
}

const minutes = (m) => (m === 0 ? 'אף פעם' : m === 1 ? 'דקה' : m === 60 ? 'שעה' : `${m} ${m <= 10 ? 'דקות' : 'דקה'}`);
const secret = (id, state, on, form) => (state === 'settings'
  ? `<div class="status"><span>✓ ${on}</span><button class="link" data-clear="${id}">ניתוק</button></div>`
  : `${state === 'env' ? `<div class="status"><span>✓ ${on} (מוגדר ב־<bdi dir="ltr">.env</bdi>)</span></div>` : ''}${form}`);

function render() {
  const groups = [...new Set(V.catalog.map((c) => c.group))];
  $('#main').innerHTML = `
  <div class="col">
    <section id="family">${familySection()}</section>
    <section id="google"><h2>יומן Google</h2>${googleSection()}</section>
    <section><h2>חדשות</h2><p class="hint">כל הנושאים שתבחרו יתחלפו על המסך.</p>
      ${groups.map((g) => `<h3>${esc(g || 'אתרים נוספים')}</h3><div class="chips">${V.catalog.filter((c) => c.group === g).map((c) => chip('sites', c.id, c.name, V.sites.includes(c.id))).join('')}</div>`).join('')}
      <h3>פידים שהוספתם</h3>
      ${V.custom.length ? `<ul>${V.custom.map((f) => `<li><span dir="${dir(f.name)}">${esc(f.name)}</span><button class="link" data-feed="${esc(f.url)}">הסרה</button></li>`).join('')}</ul>` : '<p class="hint">עוד לא הוספתם. אפשר להדביק כאן כתובת RSS מכל אתר.</p>'}
      <form data-form="addFeed"><input name="url" type="url" dir="ltr" required placeholder="https://example.com/rss" aria-label="כתובת RSS"><input name="name" maxlength="40" placeholder="שם (לא חובה)" aria-label="שם הפיד"><button class="btn">הוספה</button><p class="error" role="alert"></p></form>
      <h3>כל כותרת מוצגת</h3><div class="chips">${V.choices.seconds.map((n) => chip('newsSeconds', n, `${n} שניות`, V.newsSeconds === n)).join('')}</div>
    </section>
  </div>
  <div class="col">
    <section><h2>התראות לפני אירועים</h2><p class="hint">אפשר לבחור כמה זמנים. בלי בחירה, אין התראות.</p>
      <h3>כמה זמן לפני</h3><div class="chips">${V.choices.alerts.map((m) => chip('alerts.minutes', m, minutes(m), V.alerts.minutes.includes(m))).join('')}</div>
      <h3>עוד אפשרויות</h3><div class="chips">${chip('alerts.sound', '', 'צליל', V.alerts.sound)}${chip('alerts.work', '', 'גם אירועי עבודה', V.alerts.work)}</div>
    </section>
    <section><h2>תמונות כשומר מסך</h2>
      ${secret('album', V.album, 'אלבום מחובר', `<p class="hint">ב־Google Photos: פתחו אלבום, צרו קישור לשיתוף והדביקו אותו כאן.</p>
      <form data-form="album"><input name="value" type="url" dir="ltr" required placeholder="https://photos.app.goo.gl/…" aria-label="קישור לאלבום"><button class="btn">חיבור</button><p class="error" role="alert"></p></form>`)}
      <h3>מתחיל אחרי</h3><div class="chips">${V.choices.screensaver.map((m) => chip('screensaverMinutes', m, minutes(m), V.screensaverMinutes === m)).join('')}</div>
    </section>
    <section><h2>גופנים</h2><div class="fonts">${V.fontPairs.map((p) => `<button class="font" data-key="fonts" data-value="${p.id}" aria-pressed="${V.fonts === p.id}">
      <span style="font-family:'${p.text}'">${esc(p.label)}<small dir="ltr" style="text-align:right">${p.display} + ${p.text}</small></span><b style="font-family:'${p.display}'">שלום 10:07</b></button>`).join('')}</div></section>
    <section><h2>Claude</h2>
      ${secret('jokeKey', V.jokeKey, 'מפתח מחובר', `<p class="hint">עם מפתח API של Claude אפשר לדבר עם המסך, ולקבל בדיחות חדשות כל יום. יוצרים מפתח ב־<bdi dir="ltr">platform.claude.com</bdi>, בעמוד <bdi dir="ltr">API keys</bdi>: בשדה <bdi dir="ltr">Scope</bdi> בוחרים <bdi dir="ltr">Workspace</bdi> אחד ולא <bdi dir="ltr">Organization</bdi>, ובשדה <bdi dir="ltr">Expires</bdi> בוחרים <bdi dir="ltr">Never</bdi>. מדביקים כאן. הוא נשמר מוצפן ולא מוצג שוב.</p>
      <form data-form="jokeKey"><input name="value" type="password" dir="ltr" required autocomplete="off" placeholder="sk-ant-…" aria-label="מפתח API של Claude"><button class="btn">חיבור</button><p class="error" role="alert"></p></form>`)}
      <h3>דיבור</h3><div class="chips">${chip('voiceReplies', '', 'להקריא תשובות בקול', V.voiceReplies)}</div>
      <p class="hint" style="margin-top:12px">כשמדברים עם המסך, מה שנאמר נשלח ל־Claude יחד עם האירועים, הרשימות ומזג האוויר.</p>
    </section>
  </div>`;
}

// One request at a time: each one starts from what the last one saved.
let queue = Promise.resolve();
const send = (body) => (queue = queue.catch(() => {}).then(async () => { V = await api('settings', { method: 'POST', body }); }));

async function save(body, done = 'נשמר') {
  await send(body);
  const y = scrollY;
  render();
  scrollTo(0, y);
  useFonts(V.fonts);
  toast(done);
}

$('#main').addEventListener('click', async (ev) => {
  const b = ev.target.closest('button');
  if (!b || b.type === 'submit' && b.form) return;
  if (b.closest('#google')) return googleClick(b);
  if (b.closest('#family')) return familyClick(b);
  const { key, value } = b.dataset;
  const flip = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const body = key === 'sites' ? { sites: flip(V.sites, value) }
    : key === 'alerts.minutes' ? { alerts: { minutes: flip(V.alerts.minutes, Number(value)) } }
    : key === 'alerts.sound' ? { alerts: { sound: !V.alerts.sound } }
    : key === 'alerts.work' ? { alerts: { work: !V.alerts.work } }
    : key === 'voiceReplies' ? { voiceReplies: !V.voiceReplies }
    : key === 'fonts' ? { fonts: value }
    : key ? { [key]: Number(value) }
    : b.dataset.feed ? { removeFeed: b.dataset.feed }
    : b.dataset.clear ? { [b.dataset.clear]: '' } : null;
  if (!body) return;
  $('#main').inert = true; // one change at a time, so quick taps can't overwrite each other
  try { await save(body); } catch (err) { toast(err.detail || 'לא הצלחנו לשמור'); }
  $('#main').inert = false;
});

$('#main').addEventListener('change', (ev) => { if (ev.target.matches('[data-name], [data-household]')) familyInput(ev.target); });
$('#main').addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.matches('[data-name], [data-household]')) ev.target.blur(); });

async function googleClick(b) {
  await queue.catch(() => {});
  const box = b.closest('[data-cal]')?.dataset;
  $('#main').inert = true;
  try {
    if (b.dataset.google !== undefined) { location.href = (await api('google/start', { method: 'POST', body: { from: fromWall ? 'wall' : '', site: location.origin } })).url; return; }
    G = b.dataset.disconnect ? await api('google/disconnect', { method: 'POST', body: { account: b.dataset.disconnect } })
      : await api('google/calendar', { method: 'POST', body: { account: box.account, id: box.cal,
        person: b.dataset.work !== undefined ? box.person : b.dataset.person === box.person ? null : b.dataset.person,
        kind: b.dataset.work !== undefined ? (box.kind === 'work' ? 'personal' : 'work') : box.kind } });
    render();
    toast('נשמר');
  } catch (err) { toast(err.status === 400 && err.detail || 'לא הצלחנו לשמור'); }
  $('#main').inert = false;
}
addEventListener('pageshow', (ev) => { if (ev.persisted) $('#main').inert = false; }); // back from Google's page

$('#main').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target, btn = $('.btn', f), label = btn.textContent;
  $('.error', f).textContent = '';
  btn.disabled = true;
  btn.textContent = 'בודק…';
  const d = Object.fromEntries(new FormData(f));
  try { await save({ [f.dataset.form]: ['addFeed', 'addPerson'].includes(f.dataset.form) ? d : d.value }, f.dataset.form === 'addPerson' ? 'נוסף' : 'מחובר'); } catch (err) {
    $('.error', f).textContent = err.detail || 'משהו השתבש. נסו שוב.';
    btn.disabled = false;
    btn.textContent = label;
  }
});

// Samples of every pair, so each can be shown in its own fonts.
const samples = document.createElement('link');
samples.rel = 'stylesheet';
samples.href = 'https://fonts.googleapis.com/css2?family=Rubik:wght@300..900&family=Fredoka:wght@300..700&family=Frank+Ruhl+Libre:wght@300..900&family=Heebo:wght@100..900&family=Assistant:wght@200..800&display=swap';
document.head.append(samples);

async function loadGoogle() {
  const page = new URL(location.href), result = page.searchParams.get('google');
  if (result) { page.searchParams.delete('google'); history.replaceState(null, '', page.pathname + page.search); toast(SIGNED[result] || SIGNED.failed); }
  try { G = await api('google'); } catch { G = { error: true }; }
  drawGoogle();
}
function drawGoogle() { $('#google').innerHTML = `<h2>יומן Google</h2>${googleSection()}`; } // only this part, so typing elsewhere isn't lost

token();
try { V = await api('settings'); render(); useFonts(V.fonts); loadGoogle(); } catch (err) {
  $('#loading').textContent = err.status === 401 ? 'כדי להתחבר, פתחו את הדף פעם אחת עם הקישור המלא שכולל את המפתח.' : 'לא הצלחנו לטעון את ההגדרות. נסו לרענן.';
}
