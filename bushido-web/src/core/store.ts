import { getToken } from './google';
import type { Review } from './review';
import type { TabMemory } from './source';
import type { Mapping } from './tracker';

export type Role = 'client' | 'coach';
/** Which sheets were picked, column choices and the coach's check days. Never health data. */
export interface Settings { role: Role | null; sheets: string[]; columns: Record<string, Mapping>; reviews: Record<string, Review> }
export const EMPTY: Settings = { role: null, sheets: [], columns: {}, reviews: {} };

function read<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(`bushido.${key}`);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(`bushido.${key}`, JSON.stringify(value)); } catch { /* private mode: works, just isn't remembered */ }
}

export const tabMemory: TabMemory = { get: (id) => read<string | null>(`tab.${id}`, null), set: (id, tab) => write(`tab.${id}`, tab) };

const DRIVE = 'https://www.googleapis.com';
const NAME = 'settings.json';
async function drive(path: string, method = 'GET', body?: string) {
  const res = await fetch(`${DRIVE}${path}`, { method, body, headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json' } });
  if (!res.ok) throw new Error(`Drive ${res.status}`);
  return res.json();
}

/**
 * The same settings on every device: a small file in the app's hidden folder on
 * the person's own Drive. A copy in the browser covers a Drive that says no.
 */
export function settingsOf(email: string) {
  const local = `settings.${email}`;
  let file: string | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  return {
    async load(): Promise<Settings> {
      try {
        const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${NAME}'`, orderBy: 'createdTime', fields: 'files(id)' });
        const { files } = await drive(`/drive/v3/files?${q}`) as { files: { id: string }[] };
        file = files[0]?.id ?? null;
        if (file) {
          const found = { ...EMPTY, ...(await drive(`/drive/v3/files/${file}?alt=media`) as Partial<Settings>) };
          write(local, found);
          return found;
        }
      } catch { /* offline, or the permission was unticked */ }
      return { ...EMPTY, ...read<Partial<Settings>>(local, {}) };
    },
    save(s: Settings) {
      write(local, s);
      queue = queue.then(async () => {
        file ??= (await drive('/drive/v3/files?fields=id', 'POST', JSON.stringify({ name: NAME, parents: ['appDataFolder'] })) as { id: string }).id;
        await drive(`/upload/drive/v3/files/${file}?uploadType=media&fields=id`, 'PATCH', JSON.stringify(s));
      }).catch(() => {});
    },
  };
}
export type SettingsStore = ReturnType<typeof settingsOf>;

/** Answers not sent yet, kept in this tab only while the person signs in again. */
const DRAFTS = 'bushido.drafts';
export function parkDrafts(id: string, drafts: unknown) { try { sessionStorage.setItem(DRAFTS, JSON.stringify({ id, drafts })); } catch { /* nothing to do */ } }
export function takeDrafts<T>(id: string): T | null {
  try {
    const s = sessionStorage.getItem(DRAFTS);
    const p = s ? JSON.parse(s) as { id: string; drafts: T } : null;
    return p?.id === id ? p.drafts : null;
  } catch { return null; }
}
export const dropDrafts = () => { try { sessionStorage.removeItem(DRAFTS); } catch { /* nothing to do */ } };
