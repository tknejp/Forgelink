# Bushido web

Web app for filling in the coach's Google Sheet comfortably, with an overview for the coach. Meant to be shown to the coach first.

**The clients' sheets are the only storage of what clients fill in.** There is no database. A small Cloudflare Worker (`worker/index.ts`) only keeps people signed in: the lasting Google token sits encrypted in a cookie, the page gets hourly tokens. Which sheets were picked, column choices and check days live in a hidden `settings.json` in the person's own Drive, so they follow them to every device. Never health data there.

## The coach's weekly check

`src/core/review.ts`: every client can have a weekday for the check. The list is ordered by whose turn it is, overdue first; a check done early or late settles the right week. Reminding works in the app, in the browser tab's title and through a prefilled weekly Google Calendar event.

## How columns are recognised

`src/core/fields.ts` and `src/core/tracker.ts`:

- by header name (case, diacritics and units in brackets don't matter), never by position, separately in every weekly table;
- a likely name ("Kroky celkem") is only suggested, and used after the person confirms it;
- two columns with the same meaning: neither is used until one is chosen;
- calories that don't match the macros for most of a week mean wrong headers: left out of averages, not written.

`src/core/week.ts` starts the next week: it copies the client's last week in one request (dropdowns, colours and the Table come along), empties the days, writes the new goals, reads it back and takes it out again if it doesn't fit. An unclear layout is refused.

Writes send values only, re-read the sheet first, and skip formulas. A date that appears twice is refused.

## Look

`src/ui/style.css` holds both themes as variables; the device decides until the person picks one (`src/ui/theme.ts`). Options are shown exactly as the sheet words them. Their colours (`rank`, `rankColor` in `src/core/fields.ts`) follow the order in the sheet, best first; hydration uses the sheet's own shades.

## Filling in

Numbers and questions are filled in on the day's page and each value is written right away, one write at a time (`src/ui/useAutosave.ts`). A failed write keeps the answer and offers a retry.

## Run

```bash
npm install
npm run dev          # the page only, so just the demo
npm test
npm run build:demo   # dist-demo/index.html, one file with made-up clients
npx wrangler dev     # the page with the Worker, after npm run build
```

## Deploy

Cloudflare builds the branch itself: root directory `bushido-web`, deploy command `npx wrangler deploy` (it runs the build). The Worker needs three secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_API_KEY`. For `wrangler dev` put them into `.dev.vars` (git-ignored). Until they are set only the demo works.

In Google Cloud: the Sheets, Drive and Picker APIs, a Web OAuth client with the redirect URI `https://<address>/api/auth/callback`, and an API key limited to the Picker API and to the app's address plus `https://docs.google.com`. Scopes are `drive.file` (only files the person picks) and `drive.appdata`. Changing the client secret signs everybody out.
