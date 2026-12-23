<div dir="rtl">

# Superscreen בעברית

**הגרסה העברית של [Superscreen](https://github.com/machinegods/superscreen):** ממשק בעברית, פריסה מימין לשמאל, שעון 24 שעות ובדיחות שנכתבו בעברית.

הפכו מסגרת תמונות דיגיטלית זולה (או כל טאבלט או מסך פנוי) למרכז הבקרה של המשפחה על קיר המטבח: היומנים של כולם, רשימות קניות ומשימות משותפות, מזג האוויר, מצגת תמונות, בדיחה יומית ותקציר יומי שכותב עוזר ה־AI שלכם.

![מסך ״היום״, עם משפחה בדויה](docs/images/today.png)

את Superscreen יצר Kevin Roose למטבח של משפחתו, ושיתף עם המאזינים של [Machine Gods](https://machinegods.fm), שם הוא מספר איך בנה אותו.

זו אפליקציית ווב קטנה בלי שלב בנייה: HTML,‏ CSS ו־JavaScript פשוטים בצד הלקוח, ופונקציית שרת אחת. היא רצה ב־[Firebase](https://firebase.google.com) של Google, עם מסד הנתונים Firestore. היא נבנתה כדי שישכפלו וישנו אותה. הדרך הטובה ביותר להתאים אותה אליכם היא לפתוח אותה בכלי תכנות מבוסס AI כמו [Claude Code](https://claude.com/claude-code) ולתאר מה אתם רוצים.

## מה יש בה

- **היום:** שעון גדול, מזג האוויר עם טיפ בשפה פשוטה (״צפוי גשם בסביבות 15:00. כדאי לקחת מעיל גשם.״) ובהקשה תחזית מפורטת ל־24 שעות ולשבוע, מה הדבר הבא, ועמודה לכל אחד ואחת עם האירועים של היום. אירוע שמופיע ביומנים של שני אנשים עובר למסלול משפחתי משותף. פגישות עבודה מתקפלות לשורת 💼 אחת כדי שלא יאפילו על החיים בבית.
- **מסלול לילדים:** לילדים בדרך כלל אין יומן משלהם, ולכן אירועים שמזכירים גן, חוג, שיעור שחייה וכדומה עוברים אוטומטית לעמודה שלהם. אתם קובעים את המילים. הכללים מזהים גם עברית (כולל אותיות שימוש, כמו ״לקייטנה״) וגם אנגלית.
- **תיקון בהקשה:** הקישו על אירוע כדי להעביר אותו לעמודה אחרת. המסך זוכר.
- **השבוע:** שבעה ימים במבט אחד, עם התחזית.
- **רשימות:** קניות ומשימות שמסמנים ישירות על הקיר (במסך הראשי או במסך **רשימות** המלא), ודף לטלפון (`/lists`) להוספה מהסופר. אפשר להשתמש במסד הנתונים המובנה או לסנכרן עם [Todoist](https://todoist.com).
- **תמונות:** אחרי שלוש דקות בלי מגע, המסך הופך למצגת מאלבום משותף ב־Google Photos. תמונות לאורך מוצגות בזוגות, ותמונות מ״היום לפני שנה״ מופיעות לעיתים קרובות יותר.
- **תיבת הודעות ל־AI:** העוזר שלכם (ChatGPT,‏ Claude, סקריפט, כל מה שיודע לשלוח בקשת רשת) יכול לפרסם על המסך תקציר יומי ותזכורות. ראו [docs/ai-inbox.md](docs/ai-inbox.md).
- **דיבור:** הקישו על **דברו** ואמרו ״תוסיפו חלב וביצים״, ״קנינו לחם״, ״מה יש לנו מחר?״ או ״רופא שיניים ביום חמישי בארבע״. הרשימות מתעדכנות מיד, ואירוע ליומן מחכה לאישור שלכם. צריך מפתח API של Claude. זיהוי הדיבור הוא של הדפדפן: הוא עובד ב־Chrome, וברוב אפליקציות הקיוסק לא; שם מקלידים, או מדברים דרך המיקרופון של המקלדת. את המודל בוחרים ב־`VOICE_MODEL` שב־`lib/config.js`.
- **חדשות:** כותרת גדולה במרכז המסך ולצידה הבאות בתור, מאתרי החדשות שתבחרו (הארץ, ynet, וואלה, מעריב, mako, או כל כתובת RSS).
- **ימי הולדת וספירה לאחור:** ״🎂 סבא בעוד 3 ימים״ ו״✈️ חופשה בים בעוד 12 יום״ מתחת לתאריך, וכרטיס תזכורת ביום עצמו.
- **הבדיחה היומית:** בדיחה שמתאימה לילדים, עם תשובה שמתגלה בהקשה. היא מגיעה מרשימה מובנית של 78 בדיחות בעברית, או נכתבת במיוחד על ידי Claude אם מוסיפים מפתח API של Anthropic.
- **מצב לילה:** בין 21:30 ל־6:00 המסך מתעמעם לשעון ולאירוע הראשון של מחר.
- **מתעדכן לבד:** כשמעלים שינוי, המסך שעל הקיר נטען מחדש בתוך שתי דקות.

## לנסות בדקה אחת (בלי חשבונות)

צריך [Node.js](https://nodejs.org) בגרסה 20 ומעלה.

</div>

```sh
git clone https://github.com/roy651/superscreen.git
cd superscreen
npm install
npm run demo
```

<div dir="rtl">

פתחו בדפדפן את <http://localhost:4180/?k=demo>. תופיע משפחה בדויה עם נתונים לדוגמה, והכול ניתן להקשה. הוסיפו `--digest` (כלומר `npm run demo -- --digest`) כדי לראות את כרטיס התקציר של ה־AI, `--live-news` כדי לראות כותרות אמיתיות, או `&at=08:30` לכתובת כדי להעמיד פנים שזו שעה אחרת ביום.

מה שתגדירו כאן נשמר על המחשב שלכם בקובץ `.local/home.json`, גם אחרי שעוצרים: ההגדרות, הרשימות והעברות של אירועים בין בני המשפחה. הקובץ לא עולה ל־GitHub, אבל יש בו גם את החיבור ל־Google ואת מפתח ה־API, אז אל תשתפו אותו. כדי לראות את המשפחה הבדויה בלי לשמור כלום, הריצו `npm run demo -- --fresh`.

## התקנה אמיתית

### 1. להתאים אליכם

ערכו את [`lib/config.js`](lib/config.js): שם משק הבית, אזור הזמן, המיקום, האנשים והצבעים שלהם, איזה יומן שייך למי, השם והפעילויות של הילדים, והקניות הקבועות. ברירת המחדל היא תל אביב, שעון ישראל ומעלות צלזיוס. באותו קובץ בוחרים גם את זוג הגופנים (`FONTS`) ואת אתרי החדשות (`NEWS`). זה הקובץ היחיד שאמורים לגעת בו. הריצו שוב `npm run demo` כדי לבדוק את השינויים, ו־`npm test` כדי לבדוק את כללי היומן.

#### דף ההגדרות

חלק מההגדרות אפשר לשנות בלי לגעת בקוד: הקישו על **הגדרות** בתפריט של המסך, או פתחו את `/settings` בטלפון. יש שם בני המשפחה (שמות, צבעים ומי מהם ילד או ילדה), נושאי חדשות של "הארץ", פידים נוספים של RSS, התראות לפני אירועים, אלבום התמונות ושומר המסך, גופנים ומפתח ה־API של Claude לבדיחות. מה שנבחר שם גובר על `lib/config.js`. המפתח וקישור האלבום נשמרים מוצפנים במסד הנתונים; אם תחליפו את `FRAME_TOKEN`, תצטרכו להזין אותם מחדש.

צליל ההתראה פועל רק אחרי שנגעו במסך פעם אחת מאז שהדף נטען, כי כך דפדפנים עובדים.

### 2. להעלות ל־Firebase

Firebase הוא שירות אחסון של Google. צריך תוכנית **Blaze**, שדורשת אמצעי תשלום, אבל השימוש של מסך משפחתי אמור להישאר בתוך המכסה החינמית.

1. ב־[Firebase console](https://console.firebase.google.com) צרו פרויקט. אם כבר יצרתם פרויקט ב־Google Cloud בשביל היומן, הוסיפו את Firebase אליו.
2. שדרגו את הפרויקט ל־**Blaze**, והגדירו התראת תקציב נמוכה.
3. הריצו `npm install` ואז `npm run deploy`. בפעם הראשונה הפקודה תפתח התחברות ל־Google, תשאל מה מזהה הפרויקט, תיצור מפתח גישה ותציע להעתיק את מה שהגדרתם ב־`npm run demo`. אם היא שואלת כמה ימים לשמור גרסאות ישנות, 1 מספיק.
4. פתחו במסך ובטלפונים את הקישורים שמופיעים בסוף. המפתח נשמר במכשיר, והחלק `?k=` נעלם משורת הכתובת. בטלפון הוסיפו את הדף למסך הבית.

ההגדרות הסודיות נמצאות בקובץ `.env` (הרשימה המלאה ב־[`.env.example`](.env.example)). הוא לא עולה ל־GitHub, ו־`npm run deploy` שולח אותו לפרויקט שלכם. אחרי כל שינוי בקוד או בקובץ, הריצו שוב `npm run deploy`.

> **מפתח הגישה מגן על המידע של המשפחה.** כל מי שיש לו את הקישור המלא יכול לראות את היומן והרשימות, אז שתפו אותו רק עם בני הבית. כדי לבטל גישה, מחקו את `FRAME_TOKEN` מ־`.env` והריצו `npm run deploy`; ייווצר מפתח חדש, ותצטרכו להתחבר שוב ל־Google ולהזין מחדש את מפתח Claude ואת האלבום.

### 3. לחבר את הדברים שלכם

| מה | איך |
|---|---|
| **Google Calendar** | התחברו בדף ההגדרות ובחרו יומנים לפי שם; ההכנה החד־פעמית מופיעה למטה, תחת [להתחבר ל־Google](#להתחבר-ל־google). אפשר גם בלי התחברות: הגדרות היומן ← **שילוב היומן** ← **הכתובת הסודית בפורמט iCal**, והדביקו אותה במשתנה הסביבה המתאים (למשל `CAL_ALEX_PERSONAL`). כך מחברים גם iCloud ו־Outlook, אבל בלי הוספת אירועים מהמסך. |
| **תמונות** | צרו אלבום משותף ב־Google Photos, צרו קישור, ושימו אותו ב־`ALBUM_URL`. אפשר להוסיף תמונות מהטלפון של כל אחד. (זה קורא את דף השיתוף הציבורי; זו דרך לא רשמית שעלולה להישבר אם Google תשנה משהו. במקרה כזה נשמרת הרשימה התקינה האחרונה.) |
| **Todoist** (לא חובה) | הגדירו `TODOIST_TOKEN` (ב־Settings → Integrations → Developer), וגם `TODOIST_SHOPPING_PROJECT` ו־`TODOIST_TODO_PROJECT` (מזהה הפרויקט מופיע בכתובת שלו). בלי אלה, הרשימות נשמרות במסד הנתונים שלכם. |
| **בדיחות חדשות** (לא חובה) | `ANTHROPIC_API_KEY` מתוך [Claude Console](https://platform.claude.com/keys/api-keys). מדביקים אותו בדף ההגדרות או ב־`.env`, אף פעם לא בתוך `lib/config.js`, כי הקובץ גלוי ב־GitHub. עולה שבריר סנט ליום. |
| **תיבת הודעות ל־AI** (לא חובה) | `INBOX_TOKEN`: מפתח אקראי שני שיכול רק לפרסם הודעות. ראו [docs/ai-inbox.md](docs/ai-inbox.md). |
| **ימי הולדת** | טענו אותם פעם אחת עם `curl` (למטה), או בקשו מעוזר ה־AI שלכם. |

#### להתחבר ל־Google

הכנה חד־פעמית של כמה דקות, ב־[Google Cloud Console](https://console.cloud.google.com):

1. צרו פרויקט חדש, והפעילו בו את **Google Calendar API** (תחת APIs & Services ← Library).
2. פתחו את **Google Auth Platform**, מלאו שם ואימייל, ובחרו קהל יעד **External**.
3. תחת **Audience** לחצו **Publish app**, כדי שהמצב יהיה **In production**. במצב Testing החיבור פג כל 7 ימים.
4. תחת **Clients** צרו לקוח מסוג **Web application**. ב־**Authorized redirect URIs** הוסיפו `https://your-project.web.app/api/google/callback`, וכדי לנסות על המחשב גם `http://localhost:4180/api/google/callback`.
5. שימו את `GOOGLE_CLIENT_ID` ואת `GOOGLE_CLIENT_SECRET` בקובץ `.env` בתיקיית הפרויקט (הוא לא עולה ל־GitHub), והריצו `npm run deploy`.

אחר כך, בדף ההגדרות: **התחברות עם Google**, ובחירה של מי כל יומן. כל אחד מבני הבית יכול לחבר חשבון משלו. Google תזהיר שהאפליקציה לא מאומתת; זה צפוי באפליקציה פרטית שלכם, וממשיכים דרך **Advanced**. המסך מבקש רק לקרוא את שמות היומנים, ולקרוא ולכתוב אירועים.

אפשר להתחבר מהטלפון במקום מהטאבלט: החיבור נשמר לכל הבית. Google חוסמת התחברות מתוך חלק מאפליקציות הקיוסק.

טעינת ימי הולדת:

</div>

```sh
curl -X POST https://your-project.web.app/api/birthdays \
  -H "Authorization: Bearer $FRAME_TOKEN" -H "Content-Type: application/json" \
  -d '{"birthdays":[{"name":"סבא","month":7,"day":12,"year":1950},{"name":"דודה רותי","month":2,"day":29}]}'
```

<div dir="rtl">

בקשת `GET` לאותה כתובת מציגה את הרשימה, ושליחת `{"delete":"דודה רותי"}` מוחקת רשומה.

### 4. לתלות על הקיר

הפריסה תוכננה למסך מגע לרוחב ברזולוציית 1920×1080, ומתאימה את עצמה לכל גודל. האפשרויות, מהקלה לקשה:

- **טאבלט פנוי או מחשב נייד ישן** בדפדפן במצב קיוסק או מסך מלא. זהו.
- **מסגרת תמונות דיגיטלית פרוצה.** מסגרת בסגנון Frameo ב־60–150 דולר היא בגודל ובמחיר המושלמים, אבל החלפת התוכנה שלה דורשת קצת התעסקות. ראו [docs/hardware.md](docs/hardware.md).

## איך זה בנוי

</div>

```
api/firebase.js     what Firebase runs; hands requests to index.js
api/index.js        everything the screen asks for: /api/state, lists, lanes, inbox, birthdays…
lib/config.js       your household (edit this)
lib/google.js       Google sign-in, choosing calendars, adding events
lib/calendar.js     reads iCal feeds, sorts events into people's columns
lib/weather.js      Open-Meteo forecast (free, no key) + the plain-Hebrew tip
lib/lists.js        shopping/to-do, in the database or Todoist
lib/photos.js       Google Photos shared album → image list
lib/voice.js        the voice button: Claude turns speech into list changes, events and answers
lib/news.js         rotating headlines from RSS feeds
lib/settings.js     the settings page: defaults, saved choices, encrypted keys
lib/people.js       the family members, and which kid an event belongs to
lib/fonts.js        the font pairs
lib/notes.js        AI inbox: digests and reminders
lib/birthdays.js    birthdays → pills and reminder cards
lib/joke.js         joke of the day (built-in Hebrew list, or Claude)
lib/db.js           Firestore + a small cache
public/             the screen (index.html, frame.js, frame.css) and other pages (settings, lists, inbox)
scripts/demo.mjs    the offline demo server
scripts/deploy.mjs  puts the screen online (npm run deploy)
```

<div dir="rtl">

המסך מבקש מהשרת את הכול בקריאה אחת (`/api/state`) כל 15 דקות ביום ופעם בשעה בלילה, ומשלים פערים בכל פעם שנוגעים בו. הרשימות נבדקות גם כל 30 שניות במשך היום. היומנים נשמרים במטמון ל־10 דקות ומזג האוויר ל־15.

## להפוך את זה לשלכם

החלק הכיפי הוא לשנות. כמה רעיונות שאנשים בנו על מערכות כאלה: טבלת מטלות עם דמי כיס, מתג ״מי אוסף היום?״, זמני אוטובוס או רכבת, ספירה לאחור לסוף השבוע, תוצאות ספורט, תפריט שבועי. פתחו את התיקייה ב־Claude Code (או בכלי ה־AI המועדף עליכם) ובקשו. הקובץ [`CLAUDE.md`](CLAUDE.md) נותן לעוזר נקודת פתיחה להבנת הפרויקט.

## קרדיטים

- המקור נבנה על ידי Kevin Roose (עם הרבה עזרה מ־Claude Code): [machinegods/superscreen](https://github.com/machinegods/superscreen). הסיפור המלא ב־[Machine Gods](https://machinegods.fm).
- העיצוב (נייר ודיו, צבע לכל אדם) והגישה לאפליקציית הקיוסק מגיעים מ־[photo-frame-dashboard](https://github.com/wesbos/photo-frame-dashboard) של Wes Bos (רישיון MIT), שהוא גם המקום להתחיל בו אם רוצים לפרוץ מסגרת. הגופנים (Rubik,‏ Heebo ואחרים) מ־[Google Fonts](https://fonts.google.com).
- מזג האוויר מ־[Open-Meteo](https://open-meteo.com). פענוח היומנים עם [ical-expander](https://github.com/mifi/ical-expander).

## רישיון

MIT. ראו [LICENSE](LICENSE).

</div>
