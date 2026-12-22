# Superscreen: notes for AI coding assistants

A family wall display: a 1920×1080 touchscreen web page plus one function on Firebase.

- **This is the Hebrew version** of [machinegods/superscreen](https://github.com/machinegods/superscreen). Everything on screen is in Hebrew and laid out right to left; code, comments and `kind`/`id` values stay in English.
  - Address people in the plural or with verbal nouns (הקישו, הוספה), not in one gender. Times are 24-hour.
  - Put user text (event titles, list items) through `dir()` or `inline()` from `public/shared.js`, and times, ranges and temperatures through `ltr()`, so mixed Hebrew and English display correctly.
  - `\b` doesn't work next to Hebrew letters. Use the `he()` helper in `lib/config.js` for Hebrew kid rules.
- **No build step.** `public/` is served as-is (plain ES modules). `api/firebase.js` is the only function; it hands everything under `/api/` to `api/index.js`. `firebase.json` holds the routes and headers. Firebase Hosting passes on only a cookie named `__session`, and keeps `Set-Cookie` only on `private` responses.
- **Household settings live in `lib/config.js`.** Never hard-code names, places or colours elsewhere; read them from config (the screen gets `people`, `family`, `household` etc. from `/api/state`).
- **The settings page** (`/settings`, `lib/settings.js`) stores what the family changes in the database, layered over the defaults in config. It works on the wall screen and on phones; don't build separate settings for each. To add a setting: `effective()`, `view()`, `change()`, then `public/settings.js`. `view()` must never return a secret, only whether it's set.
- **People** can be changed on the settings page. On the server use `peopleOf(saved)` or `effective(saved).people`, never `PEOPLE` directly.
- **Google** (`lib/google.js`): sign-in, calendar picking and new events. Keep the scopes minimal, and never send tokens to a page. Claude features use an API key: Anthropic does not let apps like this one sign people in to use their Claude subscription.
- **Secrets live in env vars**, or encrypted in the database through `seal()` (see `.env.example`). Never commit them or put them in config.
- **Preview changes with `npm run demo`** (http://localhost:4180/?k=demo; `&at=09:00` fakes the time). It keeps the family's real setup in `.local/home.json` (git-ignored, contains credentials: never read it out, commit it or overwrite it), so use `npm run demo -- --fresh` for testing. If you add a field to `/api/state`, add sample data to `scripts/demo.mjs` too. Run `npm test` after touching calendar or lane logic.
- **Database:** Firestore, through `lib/db.js` only: one document per kind of thing, as JSON. Use `update()` for changes, so two people at once don't overwrite each other, and `cached(key, maxAgeMs, loader)` for anything fetched from the internet. The free quota counts documents read, so keep lists in one document.
- **Design:** paper (#F2EEE6) and ink (#111), exactly two fonts, `var(--display)` for headlines and big numbers and `var(--sans)` for the rest (pairs in `lib/fonts.js`, chosen by `FONTS` in config), one colour per person via the `--c`, `--c-rgb` and `--c-ink` CSS variables. Everything must be readable from across a kitchen and tappable by a small finger.
- **Privacy:** event notes are used for lane rules but never sent to the screen. Keep it that way.
- Deploys: `npm run deploy` (`scripts/deploy.mjs`). Open screens notice within 2 minutes, through `version.json`, and reload.
