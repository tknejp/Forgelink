# Bushido worker (pilot)

A small Cloudflare Worker that reads daily food totals from Kalorické tabulky (KT) for a signed-in person, plus a plain page to try it on. Pilot for one account; not connected to `bushido-web` yet.

## How the login is kept

- The browser holds the KT login as an encrypted cookie that page scripts can't read. The server holds only the key. Nothing is stored on the server and request logs are off.
- The password itself is never kept, only the MD5 hash KT's login expects. The hash works like the password, so treat it as one.
- The login passes through the server's memory on every request; whoever runs the Worker could change it to read logins.
- Only emails in `ALLOWED_EMAILS` can sign in. Empty means nobody.

KT's API is unofficial and its terms forbid automated extraction; KT may block the account. Tell people before they sign in.

## API

- `POST /api/kt/login` `{email, password}` sets the cookie
- `GET /api/kt/days?from=yyyy-MM-dd&to=yyyy-MM-dd` up to 14 days; a day with nothing logged is `null`, a missing value is `null`, never 0
- `POST /api/kt/logout`

Errors: `signed_out`, `kt_rejected`, `kt_unavailable` (with `detail`), `not_in_pilot`, `bad_request`.

## Deploy

Needs Node.js 22+ and a free Cloudflare account. In this folder:

```bash
npm install
npx wrangler login
npx wrangler deploy
npx wrangler secret put ALLOWED_EMAILS   # your KT email
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
npx wrangler secret put COOKIE_KEY       # paste the line printed above
```

`deploy` prints the address. To remove everything: `npx wrangler delete`.

## Develop

`npm test`, `npm run typecheck`, `npm run dev` (put both secrets in `.dev.vars`).
