<div dir="rtl">

# תיבת ההודעות ל־AI

ל־Superscreen יש תיבת הודעות לכתיבה בלבד, כדי שעוזר ה־AI שלכם יוכל לשים דברים על הקיר: **תקציר** יומי (עלון קצר על היום של המשפחה) ו**תזכורות** (כרטיסים קופצים שכל אחד יכול לסגור עם ✕).

זה פשוט בכוונה. העוזר רק שולח בקשת רשת לתיבה ולא צריך לקרוא שום דבר בחזרה, כך שכל עוזר עם משימות מתוזמנות ויכולת לשלוח בקשת רשת יתאים: ChatGPT,‏ Claude, קיצור דרך בטלפון או משימת cron.

## הגדרה

1. צרו מפתח אקראי שני (למשל, הריצו `openssl rand -hex 24`) והוסיפו אותו ל־`.env` בשם `INBOX_TOKEN`. הריצו `npm run deploy`. המפתח הזה יכול **רק לפרסם הודעות**: הוא לא יכול לקרוא את היומן או הרשימות. לכן בטוח לתת אותו ל־AI.
2. בחרו איך העוזר יפרסם:
   - **בקשת רשת (הכי טוב):** בקשת `POST` אל `https://your-project.web.app/api/inbox` עם הכותרת `Authorization: Bearer INBOX_TOKEN` וגוף JSON (למטה).
   - **טופס (לעוזרים שיודעים רק לגלוש):** שיפתח את `https://your-project.web.app/inbox?k=INBOX_TOKEN`, ימלא את הטופס וישלח.
3. תנו לעוזר את ההוראות שבהמשך ותזמנו אותו.

## מה לשלוח

</div>

```json
{
  "kind": "digest",
  "title": "צהריים עמוסים, ערב רגוע",
  "text": "אלכס – סטנדאפ בבוקר ורופא שיניים ב־16:00.\nסם – איסוף מהגן ב־15:00 ושחייה ב־17:00.\n- **לארוז תיק שחייה**\n- לקנות נרות יום הולדת"
}
```

<div dir="rtl">

| שדה | הערות |
|---|---|
| `kind` | `digest` (תקציר) או `reminder` (תזכורת). הערך נשאר באנגלית. |
| `title` | כותרת. שתהיה קצרה. |
| `text` | בתקציר: משפט אחד בכל שורה, ואז משימות כשורות שמתחילות ב־`- ` (אפשר להדגיש עם `**הדגשה**`). שורות שמסתיימות ב־`:` נחשבות כותרות ומוסתרות. |
| `who` | לא חובה. שם מתוך `config.js`, בדיוק כפי שהוא כתוב שם (למשל `מאיה`), צובע את כרטיס התזכורת. |
| `urgent` | לא חובה, לתזכורות בלבד: `true` מציג אותה באדום וראשונה. |
| `expires` | לא חובה, בימים. ברירת מחדל: תקציר 1, תזכורת 3. |

התקציר החדש ביותר מחליף את כרטיס ״הבא בתור״ במסך ״היום״, אבל רק אם פורסם היום אחרי 4:00, כך שתקציר ישן אף פעם לא נתקע. פרסום תזכורת עם כותרת זהה לתזכורת פעילה מרענן אותה במקום ליצור כפילות.

## הוראות להדבקה אצל העוזר שלכם

העתיקו, מלאו את הסוגריים, ושמרו את המפתח לעצמכם.

</div>

```text
You keep our family's kitchen display up to date. A few times a day ([6 AM, noon, 5 PM]),
post a fresh digest to the display. You can also post reminders when something needs a heads-up.

Write everything that appears on the display in natural, everyday Hebrew, with 24-hour times.

How to post: send POST https://[your-project].web.app/api/inbox
with header "Authorization: Bearer [INBOX_TOKEN]" and a JSON body:
  {"kind": "digest", "title": "...", "text": "..."}
  {"kind": "reminder", "title": "...", "text": "...", "who": "[שם]", "urgent": false}

The digest:
- A short, warm headline about the day.
- One sentence each on what [אלכס] and [סם] have going on, including work at a high level.
  Add a line for [מאיה] or the whole family if there's something.
- Up to 4 to-dos as "- " bullets, the most important in **bold**.
- In the evening, preview tomorrow instead.
- It's read by the whole family, kids included. Keep it kind and kitchen-appropriate,
  and never spoil a surprise (gifts, parties) that's on one person's calendar.

Reminders: at most 3 active at once, only for things worth interrupting the kitchen for.
```

<div dir="rtl">

## הערות בטיחות

- כל מה שמתפרסם מופיע על מסך בבית שלכם, שאורחים וילדים יכולים לראות. אמרו לעוזר מה מחוץ לתחום.
- אם המפתח דלף, החליפו את `INBOX_TOKEN` ופרסמו מחדש. המפתח הראשי `FRAME_TOKEN` לא מושפע.

</div>
