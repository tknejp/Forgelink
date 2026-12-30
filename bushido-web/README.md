# Bushido web

Web app for filling in the coach's Google Sheet comfortably, with an overview for the coach. First version, meant to be shown to the coach.

**The clients' sheets are the only storage.** There is no server and no database: the app reads and writes each sheet directly, so Forgelink keeps filling the same sheet in the background. The browser remembers only which sheets were picked and the column choices, never health data. The coach's check days live there too, so they don't follow the coach to another device yet.

## The coach's weekly check

`src/core/review.ts`: every client can have a weekday for the check. The list is ordered by whose turn it is, overdue first; a check done early or late settles the right week. Reminding works in the app, in the browser tab's title and through a prefilled weekly Google Calendar event.

## How columns are recognised

`src/core/fields.ts` and `src/core/tracker.ts`:

- by header name (case, diacritics and units in brackets don't matter), never by position, separately in every weekly table;
- a likely name ("Kroky celkem") is only suggested, and used after the person confirms it;
- two columns with the same meaning: neither is used until one is chosen;
- calories that don't match the macros for most of a week mean wrong headers: left out of averages, not written.

Writes send values only, re-read the sheet first, and skip formulas. A date that appears twice is refused.

## Look

`src/ui/style.css` holds both themes as variables; the device decides until the person picks one (`src/ui/theme.ts`). Options are shown exactly as the sheet words them. Their colours (`rank`, `rankColor` in `src/core/fields.ts`) follow the order in the sheet, best first; hydration uses the sheet's own shades.

## Filling in

Numbers and questions are filled in on the day's page and each value is written right away, one write at a time (`src/ui/useAutosave.ts`). A failed write keeps the answer and offers a retry.

## Run

```bash
npm install
npm run dev
npm test
npm run build        # dist/, static files for any host
npm run build:demo   # dist-demo/index.html, one file with made-up clients
```

Without Google settings only the demo is offered.

## Connecting Google Sheets

Not yet tried against the live API. In Google Cloud:

1. Enable the Sheets API and the Picker API.
2. Create a **Web** OAuth client with the app's address as an authorized JavaScript origin.
3. Create a browser API key restricted to the Picker API and that address.
4. Copy `.env.example` to `.env.local` and fill in both, plus the project number.

The only scope is `drive.file`: the app sees just the files the person picks.
