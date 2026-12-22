import Anthropic from '@anthropic-ai/sdk';
import { cacheGet, cacheSet } from './db.js';
import { TZ } from './config.js';

// Used when there's no API key or the call fails. Written for Hebrew: English puns don't survive translation.
const FALLBACK = [
  ['מה אמר קיר אחד לקיר השני?', 'ניפגש בפינה!'],
  ['מה אמר האפס לשמונה?', 'איזו חגורה יפה!'],
  ['למה הדגים לא משחקים טניס?', 'כי הם מפחדים מהרשת!'],
  ['למה הפיל לא משתמש במחשב?', 'כי הוא מפחד מהעכבר!'],
  ['למה העגבנייה הסמיקה?', 'כי היא ראתה את המלפפון בלי קליפה!'],
  ['למי יש שיניים אבל הוא לא נושך?', 'למסרק!'],
  ['מה תמיד עולה ואף פעם לא יורד?', 'הגיל!'],
  ['מה נהיה רטוב כשהוא מייבש?', 'מגבת!'],
  ['למה האופניים נשענו על הקיר?', 'כי נגמר להם האוויר!'],
  ['איך קוראים לדוב בלי שיניים?', 'דובי גומי!'],
  ['מה יוצא מפרה שקופצת על טרמפולינה?', 'מילקשייק!'],
  ['איך יודעים שהיה פיל במקרר?', 'לפי העקבות בחמאה!'],
  ['מה אמרה הנורה למתג?', 'אתה מדליק!'],
  ['מה אמר הים לחוף?', 'כלום. הוא רק עשה גלים!'],
  ['למה הירח ויתר על ארוחת הערב?', 'כי הוא כבר היה מלא!'],
  ['למה הים מלוח?', 'כי הדגים שפכו את המלח!'],
  ['למה הדובי לא רצה קינוח?', 'כי הוא כבר היה ממולא!'],
  ['לאן הולכת הפרה להסתפר?', 'למס-פרה!'],
  ['מה הפרה הכי אוהבת ללמוד?', 'מוּ-זיקה!'],
  ['מה השיעור האהוב על הנחש?', 'היססססטוריה!'],
  ['איך קוראים לדינוזאור שישן חזק?', 'נוחרוזאור!'],
  ['איך קוראים לדינוזאור שכל הזמן נתקע בדברים?', 'אופסוזאור!'],
  ['למה הבננה הלכה לרופא?', 'כי היא הרגישה קצת מעוכה!'],
  ['למה הבננה מרחה קרם הגנה?', 'כדי לא להתקלף!'],
  ['מה אמרה צלחת אחת לצלחת השנייה?', 'הארוחה עליי!'],
  ['למה העוגייה הלכה לרופא?', 'כי היא הרגישה מפוררת!'],
  ['אילו שתי מילים כולם כותבים לא נכון?', '״לא נכון״!'],
  ['מה אפשר לתפוס אבל אי אפשר לזרוק?', 'הצטננות!'],
  ['מה שייך לך, אבל אחרים משתמשים בו יותר?', 'השם שלך!'],
  ['מה נשבר ברגע שאומרים את השם שלו?', 'השקט!'],
  ['למי יש ארבע רגליים אבל הוא לא הולך?', 'לשולחן!'],
  ['מה מלא חורים ובכל זאת מחזיק מים?', 'ספוג!'],
  ['מה נמצא בדיוק באמצע הים?', 'האות י׳!'],
  ['מה בא בסוף הקיץ?', 'האות ץ!'],
  ['באיזה חודש יש 28 ימים?', 'בכולם!'],
  ['למה התרנגולת חצתה את הכביש?', 'כדי להגיע לצד השני!'],
  ['למה הדינוזאור חצה את הכביש?', 'כי עוד לא היו תרנגולות!'],
  ['איך מצחיקים תמנון?', 'מדגדגים אותו בשמונה ידיים!'],
  ['מה המשקה האהוב על הצפרדע?', 'קווה-קווה-קולה!'],
  ['מה עושים כשרואים איש ירוק?', 'חוצים את הכביש!'],
  ['מה אמר הרמזור למכונית?', 'אל תסתכלי, אני מתחלף!'],
  ['למה ספר החשבון היה עצוב?', 'כי היו לו המון בעיות!'],
  ['למה התלמיד הביא סולם לבית הספר?', 'כי הוא רצה לעלות כיתה!'],
  ['למה הילדה זרקה שעון באוויר?', 'כדי לראות איך הזמן עף!'],
  ['מה עושה העכביש במחשב?', 'בונה אתר ברשת!'],
  ['מה אמר הנדל בחנות הנעליים?', 'יש לכם עוד 49 זוגות?!'],
  ['מה אמר החילזון כשרכב על הצב?', 'יוהו, איזו מהירות!'],
  ['מה אמרה הנמלה לפיל?', 'זוז, אתה מסתיר לי את השמש!'],
  ['מה אפור ומסתובב ומסתובב?', 'פיל במכונת כביסה!'],
  ['מה שחור, לבן ואדום?', 'פינגווין ששכח קרם הגנה!'],
  ['איך קוראים לפינגווין במדבר?', 'אבוד!'],
  ['למה איש השלג לא אוכל מרק?', 'כי הוא נמס ממנו!'],
  ['מה נופל בחורף ואף פעם לא מקבל מכה?', 'הגשם!'],
  ['מה אמר ענן אחד לענן השני?', 'זהירות, אני עומד לבכות!'],
  ['למה השמש הלכה לבית הספר?', 'כדי להיות עוד יותר מבריקה!'],
  ['מה אמר הר הגעש לחברים שלו?', 'סליחה שאני מתפרץ!'],
  ['מה אמר הגזר לארנב?', 'אולי תאכל היום משהו אחר?!'],
  ['איזה תפוח לא גדל על עץ?', 'תפוח אדמה!'],
  ['איזו רכבת לא צריכה מסילה?', 'רכבת של ילדים!'],
  ['איזה כלב לא נובח?', 'כלב ים!'],
  ['איזה סוס לא אוהב חציר?', 'סוס ים!'],
  ['איזה אריה יודע לשחות מצוין?', 'אריה ים!'],
  ['איזו שן אף פעם לא כואבת?', 'שן הארי!'],
  ['לאיזה ירק יש שיניים?', 'לשום!'],
  ['לאיזה ראש אין שערות?', 'לראש כרוב!'],
  ['מה החתול אוכל לארוחת בוקר?', 'מיאו-זלי!'],
  ['איך קוראים לפיצה שנרדמה?', 'פיצצצצצה!'],
  ['איך קוראים לבומרנג שלא חוזר?', 'מקל!'],
  ['מה יותר גרוע ממציאת תולעת בתפוח?', 'מציאת חצי תולעת!'],
  ['מי הולך לישון עם הנעליים?', 'הסוס!'],
  ['מה גדול כמו פיל אבל לא שוקל כלום?', 'הצל של הפיל!'],
  ['למי יש צוואר אבל אין ראש?', 'לבקבוק!'],
  ['מה הולך כל היום ולא מגיע לשום מקום?', 'השעון!'],
  ['איזה מפתח לא פותח שום דלת?', 'מפתח סול!'],
  ['באיזה בית אף אחד לא גר?', 'בבית של שיר!'],
  ['איזו עוגה לא כדאי לאכול?', 'עוגה מחול!'],
  ['איפה יש ים בלי טיפת מים?', 'על המפה!'],
  ['מה עף בלי כנפיים?', 'הזמן!'],
];

const system = (audience) => `You write one joke a day for ${audience}. It shows on the family's kitchen
display, and a grown-up may read it aloud.

Rules:
- Write in natural, everyday Hebrew, without niqqud. Any wordplay must work in Hebrew: never
  translate an English pun.
- A question-and-answer joke: a short setup question and a short punchline.
- A preschooler should get it: simple words, silly sounds, animals, food, vehicles, dinosaurs,
  space, bodies of water, weather. Puns are great if the pun is on a word a little kid knows.
- Gentle and kind. No potty humor, no scary or mean jokes, nothing about real people.
- Not one of the recent jokes you're given. Fresh is better than famous.
- Punchline ends with an exclamation point. One emoji that matches the joke.`;

const SCHEMA = {
  type: 'object',
  properties: { setup: { type: 'string' }, punchline: { type: 'string' }, emoji: { type: 'string' } },
  required: ['setup', 'punchline', 'emoji'],
  additionalProperties: false,
};

async function writeJoke(recent, apiKey, audience) {
  const client = new Anthropic({ apiKey });
  const res = await client.messages.create({
    model: 'claude-haiku-5-5',
    max_tokens: 2000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: system(audience),
    messages: [{ role: 'user', content: `Recent jokes, don't repeat:\n${recent.map((j) => `- ${j.setup}`).join('\n') || '(none)'}\n\nToday's joke?` }],
  });
  const text = res.content.find((b) => b.type === 'text')?.text;
  return JSON.parse(text);
}

// Two jokes a day (morning, and a fresh one at noon in the home time zone), remembered so we don't repeat.
const halfDay = () => (Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date())) < 12 ? 'am' : 'pm');

// Forget the current joke (but not the recent ones), so the next request makes a new one.
export async function skipJoke() {
  const hit = await cacheGet('joke');
  if (hit) await cacheSet('joke', { ...hit.data, slot: '' });
}

export async function jokeOfTheDay(today, apiKey, audience) {
  const slot = `${today}-${halfDay()}`;
  const hit = await cacheGet('joke');
  if (hit?.data?.slot === slot) return hit.data;
  const recent = hit?.data?.recent || [];
  let joke;
  if (apiKey) {
    try { joke = await writeJoke(recent, apiKey, audience); } catch (err) { console.error('joke failed:', err.message); }
  }
  if (!joke) {
    // Walk the list one per day, skipping anything shown recently.
    const seen = new Set(recent.map((j) => j.setup));
    const start = (Math.floor(Date.parse(today) / 86400000) * 2 + (slot.endsWith('pm') ? 1 : 0)) % FALLBACK.length;
    let n = start;
    for (let i = 0; i < FALLBACK.length && seen.has(FALLBACK[n][0]); i++) n = (n + 1) % FALLBACK.length;
    joke = { setup: FALLBACK[n][0], punchline: FALLBACK[n][1], emoji: '😄' };
  }
  const data = { date: today, slot, ...joke, recent: [{ setup: joke.setup }, ...recent].slice(0, 60) };
  await cacheSet('joke', data);
  return data;
}
