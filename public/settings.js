// The settings page. Every change is saved at once; the wall screen picks it up on its next refresh.
import { api, token, esc, dir, useFonts } from './shared.js';

const $ = (s, el = document) => el.querySelector(s);
const fromWall = new URLSearchParams(location.search).get('from') === 'wall';
let V = null; // what the server returned (lib/settings.js, view)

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
  toast.t = setTimeout(() => t.classList.remove('is-on'), 2200);
}

const chip = (key, value, label, on) => `<button class="chip" data-key="${key}" data-value="${esc(value)}" aria-pressed="${!!on}">${esc(label)}</button>`;
const minutes = (m) => (m === 0 ? 'אף פעם' : m === 1 ? 'דקה' : m === 60 ? 'שעה' : `${m} ${m <= 10 ? 'דקות' : 'דקה'}`);
const secret = (id, state, on, form) => (state === 'settings'
  ? `<div class="status"><span>✓ ${on}</span><button class="link" data-clear="${id}">ניתוק</button></div>`
  : `${state === 'env' ? `<div class="status"><span>✓ ${on} (מוגדר ב־Vercel)</span></div>` : ''}${form}`);

function render() {
  const groups = [...new Set(V.catalog.map((c) => c.group))];
  $('#main').innerHTML = `
  <div class="col">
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
    <section><h2>בדיחות מ־Claude</h2>
      ${secret('jokeKey', V.jokeKey, 'מפתח מחובר', `<p class="hint">עם מפתח API של Claude תקבלו בדיחות חדשות כל יום. בלעדיו יש רשימה מובנית. המפתח נשמר מוצפן ולא מוצג שוב.</p>
      <form data-form="jokeKey"><input name="value" type="password" dir="ltr" required autocomplete="off" placeholder="sk-ant-…" aria-label="מפתח API של Claude"><button class="btn">חיבור</button><p class="error" role="alert"></p></form>`)}
    </section>
  </div>`;
}

async function save(body, done = 'נשמר') {
  V = await api('settings', { method: 'POST', body });
  const y = scrollY;
  render();
  scrollTo(0, y);
  useFonts(V.fonts);
  toast(done);
}

$('#main').addEventListener('click', async (ev) => {
  const b = ev.target.closest('button');
  if (!b || b.type === 'submit' && b.form) return;
  const { key, value } = b.dataset;
  const flip = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const body = key === 'sites' ? { sites: flip(V.sites, value) }
    : key === 'alerts.minutes' ? { alerts: { minutes: flip(V.alerts.minutes, Number(value)) } }
    : key === 'alerts.sound' ? { alerts: { sound: !V.alerts.sound } }
    : key === 'alerts.work' ? { alerts: { work: !V.alerts.work } }
    : key === 'fonts' ? { fonts: value }
    : key ? { [key]: Number(value) }
    : b.dataset.feed ? { removeFeed: b.dataset.feed }
    : b.dataset.clear ? { [b.dataset.clear]: '' } : null;
  if (!body) return;
  $('#main').inert = true; // one change at a time, so quick taps can't overwrite each other
  try { await save(body); } catch (err) { toast(err.detail || 'לא הצלחנו לשמור'); }
  $('#main').inert = false;
});

$('#main').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target, btn = $('.btn', f), label = btn.textContent;
  $('.error', f).textContent = '';
  btn.disabled = true;
  btn.textContent = 'בודק…';
  const d = Object.fromEntries(new FormData(f));
  try { await save({ [f.dataset.form]: f.dataset.form === 'addFeed' ? d : d.value }, 'מחובר'); } catch (err) {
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

token();
try { V = await api('settings'); render(); useFonts(V.fonts); } catch (err) {
  $('#loading').textContent = err.status === 401 ? 'כדי להתחבר, פתחו את הדף פעם אחת עם הקישור המלא שכולל את המפתח.' : 'לא הצלחנו לטעון את ההגדרות. נסו לרענן.';
}
