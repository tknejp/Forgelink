/** Google sign-in and the Drive picker, loaded only when used. */
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
const API_KEY = import.meta.env.VITE_GOOGLE_API_KEY as string | undefined;
const APP_ID = import.meta.env.VITE_GOOGLE_APP_ID as string | undefined;

export const googleReady = !!(CLIENT_ID && API_KEY && APP_ID);

// Only files the person picks; not their whole Drive.
const SCOPE = 'https://www.googleapis.com/auth/drive.file';

/* eslint-disable @typescript-eslint/no-explicit-any */
const g = () => (window as any).google;

const scripts = new Map<string, Promise<void>>();
function script(src: string) {
  let p = scripts.get(src);
  if (!p) {
    p = new Promise<void>((ok, fail) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = () => ok();
      s.onerror = () => { scripts.delete(src); fail(new Error('Nepodařilo se načíst přihlášení Googlu.')); };
      document.head.append(s);
    });
    scripts.set(src, p);
  }
  return p;
}

let token: { value: string; until: number } | null = null;

export async function getToken(): Promise<string> {
  if (token && token.until > Date.now() + 60_000) return token.value;
  await script('https://accounts.google.com/gsi/client');
  return new Promise((ok, fail) => {
    g().accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r: any) => {
        if (r.error) return fail(new Error('Přihlášení ke Googlu se nedokončilo.'));
        token = { value: r.access_token, until: Date.now() + Number(r.expires_in) * 1000 };
        ok(token.value);
      },
      error_callback: () => fail(new Error('Přihlášení ke Googlu se nedokončilo.')),
    }).requestAccessToken({ prompt: '' });
  });
}

export async function pickSheets(many: boolean): Promise<string[]> {
  const access = await getToken();
  await script('https://apis.google.com/js/api.js');
  await new Promise<void>((ok) => (window as any).gapi.load('picker', () => ok()));
  const picker = g().picker;
  return new Promise((ok) => {
    const b = new picker.PickerBuilder()
      .addView(new picker.DocsView(picker.ViewId.SPREADSHEETS).setMode(picker.DocsViewMode.LIST))
      .setOAuthToken(access).setDeveloperKey(API_KEY).setAppId(APP_ID).setLocale('cs')
      .setCallback((d: any) => {
        if (d.action === picker.Action.PICKED) ok(d.docs.map((x: any) => x.id));
        if (d.action === picker.Action.CANCEL) ok([]);
      });
    if (many) b.enableFeature(picker.Feature.MULTISELECT_ENABLED);
    b.build().setVisible(true);
  });
}
