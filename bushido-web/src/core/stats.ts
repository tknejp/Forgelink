import { type Day, mondayOf } from './dates';
import { type FieldId, FIELDS, rank } from './fields';
import { type Goal, type Goals, hasValue, NUTRITION, parseNumber, type Tracker, weekRows } from './tracker';

/** Fields a person fills in by hand and the coach waits for. */
export const FEELINGS: FieldId[] = ['sleep', 'recovery', 'stress', 'hunger', 'hydration', 'performance'];
const EXPECTED: FieldId[] = ['weight', 'kcal', 'protein', 'carbs', 'fat', ...FEELINGS];

/** From best to worst; `few` = less than half filled. */
export type DayStatus = 'full' | 'partial' | 'few' | 'empty' | 'none';

/** Only columns the client's sheet really has count. */
export function dayStatus(t: Tracker, day: Day): DayStatus {
  const row = t.days.get(day);
  if (!row || t.duplicates.has(day)) return 'none';
  const wanted = EXPECTED.filter((id) => row.cells[id]);
  const filled = wanted.filter((id) => hasValue(row, id)).length;
  return filled === 0 ? 'empty' : filled === wanted.length ? 'full' : filled * 2 < wanted.length ? 'few' : 'partial';
}

/** How much of the day is filled in, 0 to 1. */
export function dayShare(t: Tracker, day: Day): number {
  const row = t.days.get(day), wanted = EXPECTED.filter((id) => row?.cells[id]);
  return wanted.length ? wanted.filter((id) => hasValue(row, id)).length / wanted.length : 0;
}

export interface Week {
  monday: Day;
  goals: Goals;
  avg: Partial<Record<FieldId, number>>;
  count: Partial<Record<FieldId, number>>;
}

const NUMERIC = (Object.keys(FIELDS) as FieldId[]).filter((id) => FIELDS[id].kind === 'number');

export function weekOf(t: Tracker, monday: Day): Week {
  const rows = weekRows(t, monday);
  const week: Week = { monday, goals: rows[0]?.goals ?? {}, avg: {}, count: {} };
  for (const id of NUMERIC) {
    const nums = rows.map((r) => (r.mislabeled && NUTRITION.includes(id) ? null : parseNumber(r.cells[id]?.value))).filter((n): n is number => n !== null);
    week.count[id] = nums.length;
    if (nums.length) week.avg[id] = nums.reduce((a, b) => a + b, 0) / nums.length;
  }
  return week;
}

/** Weeks with any number in them, oldest first. */
export function weeksOf(t: Tracker): Week[] {
  const mondays = [...new Set([...t.days.keys()].map(mondayOf))].sort((a, b) => a - b);
  return mondays.map((m) => weekOf(t, m)).filter((w) => Object.keys(w.avg).length > 0);
}

/** Share of the goal met (1 = 100 %). Inside a range counts as 100 %. */
export function fulfilment(week: Week, id: FieldId): number | null {
  const v = week.avg[id];
  const g = week.goals[id];
  if (v === undefined || !g || !(g.min > 0)) return null;
  return v < g.min ? v / g.min : v > g.max ? v / g.max : 1;
}

/**
 * Energy expenditure from intake and weight change, as the coach's sheet does
 * it: Ø intake − weekly weight change × 1100 kcal, averaged over the last three
 * finished weeks. Null until there is enough data to mean something.
 */
export function expenditure(weeks: Week[], today: Day): number | null {
  const done = weeks.filter((w) => w.monday + 6 < today);
  const est: number[] = [];
  for (let i = 1; i < done.length; i++) {
    const [a, b] = [done[i - 1], done[i]];
    if (b.monday - a.monday !== 7) continue;
    if ((a.count.weight ?? 0) < 3 || (b.count.weight ?? 0) < 3 || (b.count.kcal ?? 0) < 5) continue;
    est.push(b.avg.kcal! - (b.avg.weight! - a.avg.weight!) * 1100);
  }
  const last = est.slice(-3);
  return last.length ? last.reduce((x, y) => x + y, 0) / last.length : null;
}

/** Hand-filled fields with a list of options in this client's sheet, in asking order. */
export const questionsOf = (t: Tracker, day: Day): FieldId[] =>
  [...FEELINGS, 'training' as const].filter((id) => t.days.get(day)?.cells[id] && !t.days.get(day)!.cells[id]!.formula && t.options[id]?.length);

export interface Overview {
  /** The last three answers about sleep were all in the worse half. */
  badSleep: boolean;
  /** Finished days of the last seven without any of the hand-filled fields. */
  missing: number;
  /** Finished days of the last seven that ask for them. */
  asked: number;
  weight: number | null;
  weightChange: number | null;
  /** Share of the goal, and the plain average. */
  kcal: number | null;
  eaten: number | null;
  /** Last day with a hand-filled field. */
  lastFilled: Day | null;
}

/** Averages of seven days; unlike calendar weeks they say as much on a Monday as on a Sunday. */
function sevenDays(t: Tracker, first: Day) {
  const rows = Array.from({ length: 7 }, (_, i) => t.days.get(first + i)).filter((r) => r !== undefined && !t.duplicates.has(r.day)).map((r) => r!);
  const weights = rows.map((r) => parseNumber(r.cells.weight?.value)).filter((n) => n !== null);
  const all = rows.map((r) => (r.mislabeled ? null : parseNumber(r.cells.kcal?.value))).filter((n) => n !== null);
  let eaten = 0, min = 0, max = 0;
  for (const r of rows) {
    const v = parseNumber(r.cells.kcal?.value), g = r.goals.kcal;
    if (v === null || r.mislabeled || !g || !(g.min > 0)) continue;
    eaten += v; min += g.min; max += g.max;
  }
  return {
    weight: weights.length ? weights.reduce((a, b) => a + b, 0) / weights.length : null,
    eaten: all.length ? all.reduce((a, b) => a + b, 0) / all.length : null,
    kcal: min ? (eaten < min ? eaten / min : eaten > max ? eaten / max : 1) : null,
  };
}

/** The last seven finished days, compared with the seven before. */
export function overview(t: Tracker, today: Day): Overview {
  const now = sevenDays(t, today - 7), prev = sevenDays(t, today - 14);
  let missing = 0, asks = 0;
  for (let d = today - 7; d < today; d++) {
    const row = t.days.get(d);
    if (!row) continue;
    const asked = FEELINGS.filter((id) => row.cells[id]);
    if (asked.length) asks++;
    if (asked.length && !asked.some((id) => hasValue(row, id))) missing++;
  }
  const filled = [...t.days.values()].filter((r) => r.day <= today && FEELINGS.some((id) => hasValue(r, id))).map((r) => r.day);
  const sleep = [...t.days.values()].filter((r) => r.day <= today && r.day >= today - 7 && hasValue(r, 'sleep'))
    .sort((a, b) => b.day - a.day).slice(0, 3).map((r) => rank(t.options.sleep ?? [], r.cells.sleep!.value));
  return {
    badSleep: sleep.length === 3 && sleep.every((r) => r !== null && r >= 3),
    missing,
    asked: asks,
    weight: now.weight,
    weightChange: now.weight !== null && prev.weight !== null ? now.weight - prev.weight : null,
    kcal: now.kcal,
    eaten: now.eaten,
    lastFilled: filled.length ? Math.max(...filled) : null,
  };
}

/** More of these than the goal asks is not a miss. */
const MORE_IS_FINE: FieldId[] = ['steps', 'fiber'];
export type GoalState = 'ok' | 'low' | 'high';

/** The range that counts as meeting a goal: 10 % around it. */
export const goalZone = (g: Goal): [number, number] => [g.min * 0.9, g.max * 1.1];

export function goalState(id: FieldId, v: number | null | undefined, g: Goal | undefined): GoalState | null {
  if (v === null || v === undefined || !g || !(g.min > 0)) return null;
  const [lo, hi] = goalZone(g);
  return v < lo ? 'low' : v > hi && !MORE_IS_FINE.includes(id) ? 'high' : 'ok';
}

/** Percent of the goal reached; a goal given as a range counts as 100 anywhere inside it. */
export function goalShare(v: number | null | undefined, g: Goal | undefined): number | null {
  if (v === null || v === undefined || !g || !(g.min > 0)) return null;
  return Math.round((v < g.min ? v / g.min : v > g.max ? v / g.max : 1) * 100);
}

/** The day's values the client still has to supply; formulas and mislabeled columns are not theirs to fill. */
export function missingOf(t: Tracker, day: Day): FieldId[] {
  const row = t.days.get(day);
  if (!row || t.duplicates.has(day)) return [];
  return EXPECTED.filter((id) => row.cells[id] && !row.cells[id]!.formula && !hasValue(row, id) && !(row.mislabeled && NUTRITION.includes(id)));
}

/** Finished days of the last week (or longer) with something missing, newest first. */
export const toFill = (t: Tracker, today: Day, span = 7): { day: Day; missing: FieldId[] }[] =>
  Array.from({ length: span }, (_, i) => today - 1 - i).map((day) => ({ day, missing: missingOf(t, day) })).filter((d) => d.missing.length);
