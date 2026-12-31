import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import fixture from '../../test/fixtures/kt_summary_2026-04-09.json';
import worker, { dateRange, type Env } from '../src/index';
import { parseSummary } from '../src/kt';

const ORIGIN = 'https://pilot.example';
const env: Env = { COOKIE_KEY: Buffer.alloc(32, 7).toString('base64'), ALLOWED_EMAILS: 'tom@example.com' };
const HASH = '5ebe2294ecd0e0f08eab7690d2a6ee69'; // md5('secret')
let kt: ReturnType<typeof vi.fn>;

beforeEach(() => {
  kt = vi.fn(async (url: string, init: RequestInit) => {
    if (url.includes('/login/create')) {
      const ok = JSON.parse(init.body as string).password === HASH;
      return Response.json({ code: ok ? 0 : 1 }, { headers: { 'Set-Cookie': 'JSESSIONID=abc; Path=/' } });
    }
    return Response.json(url.includes('/09.04.2026/') ? fixture : { code: 0, data: { items: [], foodstuffEnergyTotal: 0 } });
  });
  vi.stubGlobal('fetch', kt);
});
afterEach(() => vi.unstubAllGlobals());

const signIn = (email = 'tom@example.com', password = 'secret', origin = ORIGIN) =>
  worker.fetch(new Request(`${ORIGIN}/api/kt/login`, {
    method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ email, password }),
  }), env);
const getDays = (cookie: string, with_ = env) =>
  worker.fetch(new Request(`${ORIGIN}/api/kt/days?from=2026-04-08&to=2026-04-09`, { headers: { Cookie: cookie } }), with_);
const cookieOf = (response: Response) => response.headers.get('Set-Cookie')!.split(';')[0];

test('signs in, then reads days with the stored login', async () => {
  const response = await signIn();
  expect(response.status).toBe(200);
  const set = response.headers.get('Set-Cookie')!;
  expect(set).toMatch(/HttpOnly; Secure; SameSite=Strict/);
  expect(Buffer.from(cookieOf(response).split('=')[1], 'base64url').toString('latin1')).not.toMatch(/tom@|5ebe/);

  const { days } = await (await getDays(cookieOf(response))).json() as { days: Record<string, any> };
  expect(days['2026-04-08']).toBeNull();
  expect(days['2026-04-09'].kcal).toBe(2700);
  expect(kt.mock.lastCall![1].headers.Cookie).toBe('JSESSIONID=abc');
});

test('a rejected login stores nothing', async () => {
  const response = await signIn(undefined, 'wrong');
  expect(response.status).toBe(401);
  expect(response.headers.get('Set-Cookie')).toBeNull();
});

test('only listed people, from the own page, reach KT', async () => {
  expect((await signIn('someone@example.com')).status).toBe(403);
  expect((await signIn(undefined, undefined, 'https://evil.example')).status).toBe(403);
  expect(kt).not.toHaveBeenCalled();
});

test('a damaged cookie, another key or a removed person means signed out', async () => {
  const cookie = cookieOf(await signIn());
  kt.mockClear();
  expect((await getDays(`${cookie}x`.replace('=', '=A'))).status).toBe(401);
  expect((await getDays(cookie, { ...env, COOKIE_KEY: Buffer.alloc(32, 8).toString('base64') })).status).toBe(401);
  expect((await getDays(cookie, { ...env, ALLOWED_EMAILS: '' })).status).toBe(401);
  expect(kt).not.toHaveBeenCalled();
});

test('KT blocking the server is reported, not read as an empty day', async () => {
  const cookie = cookieOf(await signIn());
  kt.mockResolvedValue(new Response('<html>blocked</html>', { status: 403 }));
  const response = await getDays(cookie);
  expect(response.status).toBe(502);
  expect(await response.json()).toMatchObject({ error: 'kt_unavailable', detail: 'KT answered HTTP 403' });
});

test('summary matches Forgelink: exact values, missing stays null, kJ converted', () => {
  expect(parseSummary(fixture.data as never)).toEqual({
    kcal: 2700, protein: 216.009, carbs: 308.422, fat: 61.2185, fiber: 26.645,
  });
  expect(parseSummary({ items: [{ code: 'fat', actual: '1 026,5' }] })).toEqual({
    kcal: null, protein: null, carbs: null, fat: 1026.5, fiber: null,
  });
  expect(parseSummary({ items: [{ code: 'fiber', actualValue: 0 }] }).fiber).toBe(0);
  expect(parseSummary({ foodstuffEnergyTotal: 4184, energyUnit: 'kJ' }).kcal).toBeCloseTo(1000);
});

test('date ranges are real dates, at most 14 days', () => {
  expect(dateRange('2026-12-31', '2027-01-01')).toEqual(['2026-12-31', '2027-01-01']);
  expect(dateRange('2026-02-31', '2026-03-01')).toBeNull();
  expect(dateRange('2026-01-01', '2026-01-15')).toBeNull();
  expect(dateRange('2026-01-02', '2026-01-01')).toBeNull();
});
