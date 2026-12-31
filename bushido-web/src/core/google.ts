/** Google sign-in (kept by our small server) and the Drive picker, loaded only when used. */
export interface Account { name: string; email: string }
interface Session extends Account { token: string; until: number; apiKey: string; appId: string }

/** The person has to sign in again; nothing else helps. */
export class SignedOut extends Error {
  constructor() { super('Přihlášení ke Googlu vypršelo. Přihlas se znovu, nic se neztratilo.'); }
}

let session: Session | null = null;
let asking: Promise<Session> | null = null;

async function ask(): Promise<Session> {
  const res = await fetch('/api/auth/token', { method: 'POST' });
  if (res.status === 401) { session = null; throw new SignedOut(); }
  if (!res.ok) throw new Error('Přihlášení teď neodpovídá. Zkus to za chvíli.');
  const r = await res.json() as { accessToken: string; expiresIn: number; name: string; email: string; apiKey: string; appId: string };
  return { token: r.accessToken, until: Date.now() + r.expiresIn * 1000, name: r.name, email: r.email, apiKey: r.apiKey, appId: r.appId };
}

async function current(fresh = false): Promise<Session> {
  if (!fresh && session && session.until > Date.now() + 60_000) return session;
  // Many sheets ask at once; one answer serves them all.
  asking ??= ask().then((s) => (session = s)).finally(() => { asking = null; });
  return asking;
}

export const getToken = async (fresh = false) => (await current(fresh)).token;

export type Boot = { state: 'in'; account: Account } | { state: 'out' | 'offline' | 'unavailable' };

/** Who is signed in. `unavailable` = this address has no sign-in set up, only the demo works. */
export async function boot(): Promise<Boot> {
  if (import.meta.env.MODE === 'demo') return { state: 'unavailable' };
  try {
    const { name, email } = await current();
    return { state: 'in', account: { name, email } };
  } catch (e) {
    if (e instanceof SignedOut) return { state: 'out' };
    return { state: e instanceof TypeError ? 'offline' : 'unavailable' };
  }
}

export const signIn = () => { location.assign('/api/auth/login'); };
export async function signOut() {
  await fetch('/api/auth/logout', { method: 'POST' });
  session = null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
let script: Promise<void> | null = null;
function loadPicker() {
  script ??= new Promise<void>((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://apis.google.com/js/api.js';
    s.onload = () => (window as any).gapi.load('picker', { callback: ok, onerror: fail });
    s.onerror = fail;
    document.head.append(s);
  }).catch(() => { script = null; throw new Error('Nepodařilo se otevřít výběr z Disku. Zkus to znovu.'); });
  return script;
}

/** The person picks files; the app gets access to those only. */
export async function pickSheets(many: boolean): Promise<string[]> {
  const [{ token, apiKey, appId }] = await Promise.all([current(), loadPicker()]);
  const picker = (window as any).google.picker;
  return new Promise((ok) => {
    const view = (shared: boolean) => new picker.DocsView(picker.ViewId.SPREADSHEETS).setMode(picker.DocsViewMode.LIST).setOwnedByMe(!shared);
    const b = new picker.PickerBuilder()
      // Clients' sheets are usually shared with the coach, a client's own may be either.
      .addView(view(false)).addView(view(true))
      .setOAuthToken(token).setDeveloperKey(apiKey).setAppId(appId).setLocale('cs').setOrigin(location.origin)
      .setCallback((d: any) => {
        if (d.action === picker.Action.PICKED) ok(d.docs.map((x: any) => x.id));
        if (d.action === picker.Action.CANCEL) ok([]);
      });
    if (many) b.enableFeature(picker.Feature.MULTISELECT_ENABLED);
    b.build().setVisible(true);
  });
}
