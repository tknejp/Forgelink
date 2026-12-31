import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from '../worker/index';

const env: Env = { GOOGLE_CLIENT_ID: '123-abc.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_API_KEY: 'key' };
const HOST = 'https://bushido.example.workers.dev';
const DRIVE = 'https://www.googleapis.com/auth/drive.file';
const jar = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');
const post = (path: string, cookie = '', origin = HOST) => worker.fetch(new Request(HOST + path, { method: 'POST', headers: { Cookie: cookie, Origin: origin } }), env);
const id = `x.${btoa(String.fromCharCode(...new TextEncoder().encode('{"name":"Řehoř Zkušební","email":"r@example.com"}')))}.y`;
afterEach(() => vi.unstubAllGlobals());

/** Signs in against a pretended Google and returns the cookie. */
async function signIn(scope = `openid ${DRIVE}`) {
  const start = await worker.fetch(new Request(`${HOST}/api/auth/login`), env);
  const to = new URL(start.headers.get('Location')!);
  const google = vi.fn(async (_: string, init: RequestInit) => {
    const b = init.body as URLSearchParams;
    return Response.json(b.get('grant_type') === 'authorization_code' ? { refresh_token: 'lasting', scope, id_token: id } : { access_token: `hour-${b.get('refresh_token')}`, expires_in: 3599 });
  });
  vi.stubGlobal('fetch', google);
  const back = (state: string) => worker.fetch(new Request(`${HOST}/api/auth/callback?code=c&state=${state}`, { headers: { Cookie: jar(start) } }), env);
  return { start, to, google, back, end: await back(to.searchParams.get('state')!) };
}

describe('sign-in', () => {
  it('asks Google for picked files only and for a lasting token', async () => {
    const { to, start } = await signIn();
    expect(to.searchParams.get('scope')).not.toMatch(/spreadsheets|auth\/drive( |$)/);
    expect(to.searchParams.get('access_type')).toBe('offline');
    expect(to.searchParams.get('redirect_uri')).toBe(`${HOST}/api/auth/callback`);
    expect(start.headers.getSetCookie()[0]).toMatch(/HttpOnly; Secure; SameSite=Lax/);
  });
  it('keeps the lasting token sealed and hands out hourly ones', async () => {
    const { end } = await signIn();
    expect(end.headers.get('Location')).toBe('/');
    const cookie = jar(end);
    expect(cookie).not.toContain('lasting');
    const r = await post('/api/auth/token', cookie);
    expect(await r.json()).toEqual({ accessToken: 'hour-lasting', expiresIn: 3599, name: 'Řehoř Zkušební', email: 'r@example.com', apiKey: 'key', appId: '123' });
  });
  it('refuses a foreign state, a foreign page and a changed cookie', async () => {
    const { back, end } = await signIn();
    expect((await back('other')).headers.get('Location')).toBe('/?login=failed');
    expect((await post('/api/auth/token', jar(end), 'https://evil.example')).status).toBe(403);
    expect((await post('/api/auth/token', jar(end).slice(0, -3))).status).toBe(401);
  });
  it('says when the file permission was left out', async () => {
    expect((await signIn('openid email')).end.headers.get('Location')).toBe('/?login=files');
  });
  it('signs out when Google no longer accepts the token, not when it is down', async () => {
    const cookie = jar((await signIn()).end);
    vi.stubGlobal('fetch', async () => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    const gone = await post('/api/auth/token', cookie);
    expect([gone.status, gone.headers.getSetCookie()[0]]).toEqual([401, expect.stringContaining('Max-Age=0')]);
    vi.stubGlobal('fetch', async () => new Response('down', { status: 503 }));
    const down = await post('/api/auth/token', cookie);
    expect([down.status, down.headers.getSetCookie()]).toEqual([502, []]);
  });
  it('is off until it is set up', async () => {
    expect((await worker.fetch(new Request(`${HOST}/api/auth/token`, { method: 'POST' }), {})).status).toBe(503);
  });
});
