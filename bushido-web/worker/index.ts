/**
 * Google sign-in for the app. The server stores nothing: the long-lived Google
 * token sits encrypted in a cookie that page scripts can't read, and the page
 * only ever gets a token that lasts an hour.
 */
export interface Env {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_API_KEY?: string;
}

// Only files the person picks, plus the app's own hidden settings file.
const DRIVE_FILE = 'https://www.googleapis.com/auth/drive.file';
const SCOPE = `openid email profile ${DRIVE_FILE} https://www.googleapis.com/auth/drive.appdata`;
const KEEP = '__Host-bushido', FLOW = '__Host-bushido-login';
const YEAR = 400 * 86_400; // the longest browsers allow

interface Kept { refresh: string; name: string; email: string }
interface Flow { state: string; verifier: string }

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const unb64 = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const utf8 = new TextEncoder();

// The cookie key comes from the client secret, so there is one secret less to set up.
async function key(env: Env) {
  const base = await crypto.subtle.importKey('raw', utf8.encode(env.GOOGLE_CLIENT_SECRET), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: utf8.encode('bushido cookie v1') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function seal(env: Env, name: string, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(name) }, await key(env), utf8.encode(JSON.stringify(value)));
  return `${b64(iv)}.${b64(new Uint8Array(data))}`;
}
async function open<T>(env: Env, name: string, req: Request): Promise<T | null> {
  const raw = req.headers.get('Cookie')?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);
  if (!raw) return null;
  try {
    const [iv, data] = raw.split('.').map(unb64);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(name) }, await key(env), data))) as T;
  } catch { return null; }
}
const cookie = (name: string, value: string, age: number) => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

function reply(body: unknown, status = 200, cookies: string[] = []) {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  cookies.forEach((c) => headers.append('Set-Cookie', c));
  return new Response(JSON.stringify(body), { status, headers });
}
function go(to: string, cookies: string[] = []) {
  const headers = new Headers({ Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  cookies.forEach((c) => headers.append('Set-Cookie', c));
  return new Response(null, { status: 302, headers });
}

const google = (env: Env, body: Record<string, string>) => fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, ...body }),
});

async function login(env: Env, url: URL) {
  const flow: Flow = { state: random(), verifier: random() };
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8.encode(flow.verifier))));
  return go(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!, redirect_uri: `${url.origin}/api/auth/callback`, response_type: 'code', scope: SCOPE,
    access_type: 'offline', prompt: 'consent', // without it Google leaves the lasting token out on a second sign-in
    state: flow.state, code_challenge: challenge, code_challenge_method: 'S256',
  })}`, [cookie(FLOW, await seal(env, FLOW, flow), 600)]);
}

async function callback(env: Env, url: URL, req: Request) {
  const flow = await open<Flow>(env, FLOW, req);
  const back = (problem: string) => go(`/?login=${problem}`, [cookie(FLOW, '', 0)]);
  if (url.searchParams.get('error')) return back('denied');
  const code = url.searchParams.get('code');
  if (!flow || !code || url.searchParams.get('state') !== flow.state) return back('failed');
  const res = await google(env, { grant_type: 'authorization_code', code, code_verifier: flow.verifier, redirect_uri: `${url.origin}/api/auth/callback` });
  if (!res.ok) return back('failed');
  const t = await res.json() as { refresh_token?: string; scope?: string; id_token?: string };
  // Google lets a person untick single permissions; without this one the app can't do anything.
  if (!t.scope?.split(' ').includes(DRIVE_FILE)) return back('files');
  if (!t.refresh_token || !t.id_token) return back('failed');
  // Straight from Google over HTTPS, so its signature needs no check here.
  const who = JSON.parse(new TextDecoder().decode(unb64(t.id_token.split('.')[1]))) as { name?: string; email?: string };
  const kept: Kept = { refresh: t.refresh_token, name: who.name ?? who.email ?? '', email: who.email ?? '' };
  return go('/', [cookie(KEEP, await seal(env, KEEP, kept), YEAR), cookie(FLOW, '', 0)]);
}

async function token(env: Env, req: Request) {
  const kept = await open<Kept>(env, KEEP, req);
  if (!kept) return reply({ error: 'signed_out' }, 401);
  const res = await google(env, { grant_type: 'refresh_token', refresh_token: kept.refresh });
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({})) as { error?: string };
    return error === 'invalid_grant' ? reply({ error: 'signed_out' }, 401, [cookie(KEEP, '', 0)]) : reply({ error: 'google_unavailable' }, 502);
  }
  const t = await res.json() as { access_token: string; expires_in: number };
  return reply({
    accessToken: t.access_token, expiresIn: t.expires_in, name: kept.name, email: kept.email,
    apiKey: env.GOOGLE_API_KEY, appId: env.GOOGLE_CLIENT_ID!.split('-')[0], // a client ID starts with the project number
  }, 200, [cookie(KEEP, await seal(env, KEEP, kept), YEAR)]);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const route = `${req.method} ${url.pathname}`;
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_API_KEY) return reply({ error: 'not_set_up' }, 503);
    if (route === 'GET /api/auth/login') return login(env, url);
    if (route === 'GET /api/auth/callback') return callback(env, url, req);
    if (req.method === 'POST' && req.headers.get('Origin') !== url.origin) return reply({ error: 'forbidden' }, 403);
    if (route === 'POST /api/auth/token') return token(env, req);
    if (route === 'POST /api/auth/logout') return reply({}, 200, [cookie(KEEP, '', 0)]);
    return reply({ error: 'not_found' }, 404);
  },
};
