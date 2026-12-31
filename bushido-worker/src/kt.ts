import { createHash } from 'node:crypto';

// Port of Forgelink's KT client (lib/sources/kt). The API is unofficial and
// can change; an absent value stays null and is never turned into 0.

const BASE = 'https://www.kaloricketabulky.cz';
const TIMEOUT_MS = 20_000;
const KJ_PER_KCAL = 4.184;

export type KtErrorCode = 'kt_rejected' | 'kt_unavailable';

export class KtError extends Error {
  constructor(readonly code: KtErrorCode, message: string) {
    super(message);
  }
}

export interface Credentials {
  email: string;
  /** MD5 of the password: what KT's login expects, and as good as the password. */
  hash: string;
}

export interface DayNutrition {
  kcal: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  fiber: number | null;
}

type Json = Record<string, unknown>;

export const hashPassword = (password: string) =>
  createHash('md5').update(password, 'utf8').digest('hex');

async function request(path: string, init: RequestInit): Promise<{ response: Response; body: Json }> {
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new KtError('kt_unavailable', 'KT did not answer');
  }
  if (response.status !== 200) {
    throw new KtError('kt_unavailable', `KT answered HTTP ${response.status}`);
  }
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new KtError('kt_unavailable', 'KT answered something other than JSON');
  }
  if (!isObject(body)) throw new KtError('kt_unavailable', 'KT answered an unexpected shape');
  return { response, body };
}

/** Logs in and returns the session's Cookie header. */
export async function login({ email, hash }: Credentials): Promise<string> {
  const { response, body } = await request('/login/create?=&format=json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password: hash }),
  });
  if (body.code !== 0) throw new KtError('kt_rejected', 'KT rejected the login');
  const cookie = response.headers.getSetCookie().map((c) => c.split(';')[0].trim()).join('; ');
  if (!cookie) throw new KtError('kt_unavailable', 'KT sent no session');
  return cookie;
}

/** One day's totals; `date` is yyyy-MM-dd. Null when nothing is logged. */
export async function fetchDay(cookie: string, date: string): Promise<DayNutrition | null> {
  const ktDate = date.split('-').reverse().join('.');
  const { body } = await request(`/user/diary/summary/${ktDate}/get?format=json`, {
    headers: { Accept: 'application/json', Cookie: cookie },
  });
  const data = body.data;
  if ((body.code !== 0 && body.code != null) || !isObject(data)
    || !['foodstuffEnergyTotal', 'items', 'itemsDynamic'].some((key) => key in data)) {
    throw new KtError('kt_unavailable', 'KT answered without a day summary');
  }
  const day = parseSummary(data);
  return (day.kcal ?? 0) > 0 || (day.protein ?? 0) > 0 ? day : null;
}

export function parseSummary(data: Json): DayNutrition {
  const byCode = new Map<string, number>();
  const add = (entry: unknown): void => {
    if (Array.isArray(entry)) return entry.forEach(add);
    if (!isObject(entry) || !entry.code) return;
    const exact = toNumber(entry.actualValue);
    const shown = toNumber(entry.actual);
    const value = exact || shown || (exact ?? shown);
    if (value === null) return;
    const code = String(entry.code);
    // The same code can appear twice: a real value wins over a zero.
    if (!byCode.get(code) || value !== 0) byCode.set(code, value);
  };
  add(data.items);
  add(data.itemsDynamic);

  let kcal = toNumber(data.foodstuffEnergyTotal) || (byCode.get('total') ?? null);
  if (kcal !== null && String(data.energyUnit ?? '').toLowerCase().includes('kj')) kcal /= KJ_PER_KCAL;
  return {
    kcal,
    protein: byCode.get('protein') ?? null,
    carbs: byCode.get('carbohydrate') ?? null,
    fat: byCode.get('fat') ?? null,
    fiber: byCode.get('fiber') ?? null,
  };
}

/** Numbers arrive as 26.6 or as the Czech '26,6' and '2 700'. */
function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const n = Number(value.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
