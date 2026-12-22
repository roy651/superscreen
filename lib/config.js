// ─────────────────────────────────────────────────────────────────────────────
// Your household. This is the one file you should need to edit. The family members, fonts,
// news, alerts, the screensaver and the joke key can also be changed on the settings page (/settings), which wins over the defaults here.
// Secrets (calendar feed URLs, the photo album link, API keys) never go here:
// they live in environment variables (see .env.example).
// ─────────────────────────────────────────────────────────────────────────────

// Shown on the night clock ("לילה טוב, …") and in the browser tab.
export const HOUSEHOLD = 'משפחת ריברה';

// Your time zone and home location (for the weather). Find lat/lon by right-clicking a spot in Google Maps.
export const TZ = 'Asia/Jerusalem';
export const HOME = { name: 'תל אביב', lat: 32.0853, lon: 34.7818 };
export const UNITS = 'celsius'; // or 'fahrenheit'

// The two fonts used everywhere: 'rubik' (Rubik + Heebo, modern), 'fredoka' (Fredoka + Assistant, playful)
// or 'frank' (Frank Ruhl Libre + Heebo, newspaper style). Defined in lib/fonts.js.
export const FONTS = 'rubik';

// One entry per person, plus a shared "family" lane. Each person gets a column on the Today screen.
// `rgb` is the same colour as `color`, written as three numbers (used for translucent tints).
// `ink` is the text colour that reads well on top of `color`.
// Names, colours and who's a child can be changed on the settings page, which then replaces this list (keep the
// ids: CALENDARS below refers to them). Set `kid: true` on a child who has no calendar of their own (see KID_RULES below).
export const PEOPLE = [
  { id: 'alex', name: 'אלכס', color: '#2D5BFF', rgb: '45 91 255', ink: '#FFFFFF' },
  { id: 'sam', name: 'סם', color: '#E4007C', rgb: '228 0 124', ink: '#FFFFFF' },
  { id: 'kid', name: 'מאיה', color: '#FFB000', rgb: '255 176 0', ink: '#111111', kid: true },
  { id: 'family', name: 'משפחה', color: '#111111', rgb: '17 17 17', ink: '#FFFFFF' },
];
export const FAMILY = 'family'; // the id of the shared lane above
const KID = PEOPLE.find((p) => p.kid);

// Calendar feeds. Each `env` names an environment variable holding a calendar's private iCal address
// (Google Calendar → Settings → pick the calendar → "Secret address in iCal format").
// `kind: 'work'` events are folded into a single 💼 row on Today so they don't crowd out home life.
// Feeds whose env var isn't set are simply skipped, so it's fine to leave extras here.
export const CALENDARS = [
  { id: 'alex-personal', person: 'alex', kind: 'personal', env: 'CAL_ALEX_PERSONAL' },
  { id: 'alex-work', person: 'alex', kind: 'work', env: 'CAL_ALEX_WORK' },
  { id: 'sam-personal', person: 'sam', kind: 'personal', env: 'CAL_SAM_PERSONAL' },
  { id: 'sam-work', person: 'sam', kind: 'work', env: 'CAL_SAM_WORK' },
];

// Kids rarely have their own calendar. A personal event moves to the kid's column when its title,
// location or notes include the kid's name, or match any of these when there's one kid. Add your school, teams and classes.
// Hebrew rules go through he(): JavaScript's \b only understands Latin letters, and Hebrew words take
// one-letter prefixes (לקייטנה, בחוג, ומאיה). English rules are kept for calendars that mix languages.
export const he = (words) => new RegExp(`(?<!\\p{L})[והבכלמש]{0,3}(?:${words})(?!\\p{L})`, 'iu');
export const KID_RULES = [
  he('גן ילדים|גן חובה|טרום[ -]חובה|פעוטון|מעון|צהרון|אין לימודים|יום פיג[׳\'’]?מות|טיול שנתי|אסי?פת הורים|יום הורים'),
  he('(?:איסוף|לאסוף|הסעה|להסיע|הקפצה|להקפיץ|חופש|מסיבה|מסיבת|קבלת שבת|אסי?פה)\\s+[מלבה]{0,2}(?:גן(?! (?:אירועים|חיות))|בית[ -]ה?ספר|קייטנה|חוג)'),
  he('חוג|שיעור שחייה|שעת סיפור|ג[׳\'’]?ימבורי|פליידייט|קייטנה|קייטנת'),
  he('רופאת? ילדים|טיפת חלב|רופאת? שיניים לילדים'),
  he('מסיבת יום[ -]הולדת|יומולדת'),
  /\b(pre-?school|pre-?k|kindergarten|daycare|day care|no school|school resumes|minimum day|pajama day|field trip|assembly|parent[- ]teacher|teacher conference)\b/i,
  /\b(school|class|camp)[- ](drop[- ]?off|pick[- ]?up)\b|\b(drop[- ]?off|pick[- ]?up) (at |from )?(school|camp|class)\b/i,
  /\b(play ?date|swim (lesson|class)|soccer|gymnastics|tumbling|music class|dance class|story ?time|kids? class)\b/i,
  /\b(pediatrician|pediatric|well[- ]child|kid'?s dentist)\b/i,
  /\b(b-?day|birthday) party\b/i, // kids' parties (grown-ups' are just "birthday")
];

// Shown under the date as "✈️ חופשה בים בעוד 12 יום". Past ones drop off automatically.
export const COUNTDOWNS = [
  { label: 'חופשה בים', date: '2027-07-04', emoji: '✈️' },
];

// One-tap chips when adding to the lists.
export const USUALS = ['חלב', 'ביצים', 'בננות', 'לחם', 'עגבניות', 'מלפפונים', 'יוגורט', 'גבינה', 'חומוס', 'קפה', 'נייר סופג'];
export const CHORES = ['כביסה', 'כלים', 'להוריד את הזבל', 'להשקות עציצים', 'לשלם חשבונות'];

// Rotating headlines on the Today screen. List the sites you want from NEWS_SITES, or leave `sites` empty
// to turn news off. `seconds` is how long each headline stays up. To add a site, add its RSS address below.
export const NEWS = { sites: ['haaretz-news'], seconds: 15 };
export const NEWS_SITES = {
  'haaretz-news': { group: 'הארץ', name: 'חדשות', url: 'https://www.haaretz.co.il/srv/rss---feedly' },
  'haaretz-opinion': { group: 'הארץ', name: 'דעות', url: 'https://www.haaretz.co.il/srv/rss-opinion' },
  'haaretz-culture': { group: 'הארץ', name: 'תרבות', url: 'https://www.haaretz.co.il/srv/htz---culture---rss' },
  'haaretz-weekend': { group: 'הארץ', name: 'סוף שבוע', url: 'https://www.haaretz.co.il/srv/%D7%A1%D7%95%D7%A3-%D7%A9%D7%91%D7%95%D7%A2---%D7%94%D7%90%D7%A8%D7%A5-rss' },
  'haaretz-family': { group: 'הארץ', name: 'משפחה', url: 'https://www.haaretz.co.il/srv/rss---%D7%9E%D7%A9%D7%A4%D7%97%D7%94' },
  'haaretz-food': { group: 'הארץ', name: 'אוכל', url: 'https://www.haaretz.co.il/srv/%D7%90%D7%95%D7%9B%D7%9C--%D7%94%D7%90%D7%A8%D7%A5-rss' },
  'haaretz-travel': { group: 'הארץ', name: 'טיולים', url: 'https://www.haaretz.co.il/srv/%D7%98%D7%99%D7%95%D7%9C%D7%99%D7%9D---%D7%94%D7%90%D7%A8%D7%A5-rss' },
  'haaretz-science': { group: 'הארץ', name: 'מדע', url: 'https://www.haaretz.co.il/srv/%D7%9E%D7%93%D7%A2--%D7%94%D7%90%D7%A8%D7%A5-rss' },
  'haaretz-health': { group: 'הארץ', name: 'בריאות', url: 'https://www.haaretz.co.il/srv/%D7%91%D7%A8%D7%99%D7%90%D7%95%D7%AA--%D7%94%D7%90%D7%A8%D7%A5-rss' },
  'haaretz-climate': { group: 'הארץ', name: 'סביבה ואקלים', url: 'https://www.haaretz.co.il/srv/%D7%A1%D7%91%D7%99%D7%91%D7%94-%D7%95%D7%90%D7%A7%D7%9C%D7%99%D7%9D--%D7%94%D7%90%D7%A8%D7%A5-rss' },
  'haaretz-sport': { group: 'הארץ', name: 'ספורט', url: 'https://www.haaretz.co.il/srv/%D7%A1%D7%A4%D7%95%D7%A8%D7%98--%D7%94%D7%90%D7%A8%D7%A5-rss' },
  'haaretz-books': { group: 'הארץ', name: 'ספרים', url: 'https://www.haaretz.co.il/srv/%D7%A1%D7%A4%D7%A8%D7%99%D7%9D--%D7%94%D7%90%D7%A8%D7%A5-rss' },
  'haaretz-podcasts': { group: 'הארץ', name: 'פודקאסטים', url: 'https://www.haaretz.co.il/srv/%D7%A4%D7%95%D7%93%D7%A7%D7%90%D7%A1%D7%98%D7%99%D7%9D--%D7%94%D7%90%D7%A8%D7%A5-rss' },
  'haaretz-labels': { group: 'הארץ', name: 'Labels', url: 'https://www.haaretz.co.il/srv/lableshtz' },
  ynet: { name: 'ynet', url: 'https://www.ynet.co.il/Integration/StoryRss2.xml' },
  walla: { name: 'וואלה', url: 'https://rss.walla.co.il/feed/1' },
  maariv: { name: 'מעריב', url: 'https://www.maariv.co.il/rss/rsschadashot' },
  mako: { name: 'mako', url: 'https://rcs.mako.co.il/rss/news-israel.xml' },
};

// Alerts before calendar events: how many minutes ahead (5, 10, 15, 30, 60), a chime, and whether work counts.
export const ALERTS = { minutes: [10], sound: true, work: false };

// The voice button uses the same Claude key as the jokes. A smaller model (such as 'claude-haiku-5-5') costs less
// and may misunderstand more. VOICE_REPLIES: read the answers aloud (also on the settings page).
export const VOICE_MODEL = 'claude-opus-5-6';
export const VOICE_REPLIES = true;

// Minutes without a touch before the photo slideshow starts (1, 3, 5, 10, or 0 for never).
export const SCREENSAVER_MINUTES = 3;

// The joke of the day. For fresh jokes written by Claude, enter an Anthropic API key on the settings page, or save it as
// an environment variable with this name (in Vercel: Settings → Environment Variables). Without it, the built-in list is used.
// Never paste the key itself here: this file is public on GitHub.
export const JOKE_API_KEY_ENV = 'ANTHROPIC_API_KEY';
// Who the jokes are for, so Claude pitches them right.
export const JOKE_AUDIENCE = KID ? `${KID.name}, who is 5` : 'a family with young kids';
