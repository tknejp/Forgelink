import { fetchDay, hashPassword, KtError, login, type DayNutrition } from './kt';
import { seal, setCookie, unseal } from './seal';

export interface Env {
  /** 32 random bytes in base64. Changing it signs everyone out. */
  COOKIE_KEY: string;
  /** Comma-separated KT emails that may sign in. Empty = nobody. */
  ALLOWED_EMAILS: string;
}

const MAX_DAYS = 14;

const json = (body: unknown, status = 200, cookie?: string) =>
  Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...(cookie !== undefined && { 'Set-Cookie': cookie }) },
  });

const isAllowed = (email: string, env: Env) =>
  (env.ALLOWED_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
    .includes(email.toLowerCase());

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await route(request, env);
    } catch (e) {
      if (e instanceof KtError) {
        return json({ error: e.code, detail: e.message }, e.code === 'kt_rejected' ? 401 : 502);
      }
      return json({ error: 'server_error' }, 500);
    }
  },
};

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const action = `${request.method} ${url.pathname}`;
  if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) {
    return json({ error: 'forbidden' }, 403);
  }
  switch (action) {
    case 'POST /api/kt/login': return signIn(request, env);
    case 'POST /api/kt/logout': return json({ ok: true }, 200, setCookie(''));
    case 'GET /api/kt/days': return days(request, url, env);
    default: return json({ error: 'not_found' }, 404);
  }
}

async function signIn(request: Request, env: Env): Promise<Response> {
  const body = await request.json().catch(() => null) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email || !password) return json({ error: 'bad_request' }, 400);
  if (!isAllowed(email, env)) return json({ error: 'not_in_pilot' }, 403);

  const credentials = { email, hash: hashPassword(password) };
  await login(credentials);
  return json({ ok: true }, 200, setCookie(await seal(credentials, env.COOKIE_KEY)));
}

/** GET /api/kt/days?from=yyyy-MM-dd&to=yyyy-MM-dd */
async function days(request: Request, url: URL, env: Env): Promise<Response> {
  const dates = dateRange(url.searchParams.get('from'), url.searchParams.get('to'));
  if (!dates) return json({ error: 'bad_request' }, 400);
  const credentials = await unseal(request.headers.get('Cookie'), env.COOKIE_KEY);
  if (!credentials || !isAllowed(credentials.email, env)) return json({ error: 'signed_out' }, 401);

  const session = await login(credentials);
  const result: Record<string, DayNutrition | null> = {};
  // One at a time, like the app on a phone: no bursts at KT.
  for (const date of dates) result[date] = await fetchDay(session, date);
  return json({ days: result });
}

export function dateRange(from: string | null, to: string | null): string[] | null {
  const start = parseDate(from);
  const end = parseDate(to);
  if (start === null || end === null || end < start) return null;
  const count = (end - start) / 86_400_000 + 1;
  if (count > MAX_DAYS) return null;
  return Array.from({ length: count }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10));
}

function parseDate(value: string | null): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  // Rejects 2026-02-31, which would otherwise roll over.
  return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value) ? time : null;
}
