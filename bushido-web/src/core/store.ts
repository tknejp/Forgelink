import type { Review } from './review';
import type { Mapping } from './tracker';

/** What stays in this browser: which sheets were picked, column choices and the coach's check days. Never health data. */
export type Role = 'client' | 'coach';
export interface Saved { role: Role; sheets: string[] }

function read<T>(key: string, fallback: T): T {
  try {
    const s = localStorage.getItem(`bushido.${key}`);
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(`bushido.${key}`, JSON.stringify(value));
  } catch { /* private mode: works, just isn't remembered */ }
}

export const loadSaved = () => read<Saved | null>('saved', null);
export const storeSaved = (s: Saved | null) => write('saved', s);
export const loadMapping = (id: string) => read<Mapping>(`columns.${id}`, {});
export const storeMapping = (id: string, m: Mapping) => write(`columns.${id}`, m);
export const loadReview = (id: string) => read<Review | null>(`review.${id}`, null);
export const storeReview = (id: string, r: Review) => write(`review.${id}`, r);
