/** Days are Google Sheets serial numbers (whole days since 1899-12-30). */
export type Day = number;

const EPOCH = Date.UTC(1899, 11, 30);
const MS = 86_400_000;

export const fromYmd = (y: number, m: number, d: number): Day =>
  Math.round((Date.UTC(y, m - 1, d) - EPOCH) / MS);

export function toYmd(day: Day) {
  const d = new Date(EPOCH + day * MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}

export function today(now = new Date()): Day {
  return fromYmd(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** 0 = Monday … 6 = Sunday. */
export const weekday = (day: Day) => (((day - 2) % 7) + 7) % 7;
export const mondayOf = (day: Day): Day => day - weekday(day);

export function formatDay(day: Day, withYear = false): string {
  const { y, m, d } = toYmd(day);
  return `${d}. ${m}.${withYear ? ` ${y}` : ''}`;
}

const NAMES = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'];
export const weekdayName = (day: Day) => NAMES[weekday(day)];
export const formatWeek = (monday: Day) => `${formatDay(monday)} – ${formatDay(monday + 6)}`;

function valid(y: number, m: number, d: number): Day | null {
  if (y < 2000 || y > 2100) return null;
  const day = fromYmd(y, m, d);
  const back = toYmd(day);
  return back.y === y && back.m === m && back.d === d ? day : null;
}

/**
 * A date cell → day. Accepts real dates (serials) and the text forms people
 * type: `19.10.2026`, `19. 10. 26`, `Po 19.10.2026`, `2026-10-19`. A date
 * without a year is refused: guessing it could write into the wrong row.
 */
export function parseDateCell(cell: unknown): Day | null {
  if (typeof cell === 'number') {
    return cell >= 36526 && cell <= 73051 ? Math.floor(cell) : null;
  }
  if (typeof cell !== 'string') return null;
  const s = cell.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (iso) return valid(+iso[1], +iso[2], +iso[3]);
  const cz = /^(?:\p{L}+\.?,?\s+)?(\d{1,2})\s*[./]\s*(\d{1,2})\s*[./]\s*(\d{4}|\d{2})$/u.exec(s);
  if (!cz) return null;
  const y = +cz[3];
  return valid(y < 100 ? 2000 + y : y, +cz[2], +cz[1]);
}
