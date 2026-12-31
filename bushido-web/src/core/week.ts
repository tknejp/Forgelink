import { type Day, formatWeek, parseDateCell, toYmd, weekday } from './dates';
import { normalizeHeader } from './fields';
import {
  type Cell, type CellWrite, findGoals, findHeaders, findTexts, type Goals, isEmpty, isFormula,
  type Mapping, type Patch, planGoalCells, type RawTab, SheetProblem, type TextGoal,
} from './tracker';

/** A copy of the last week's rows to a place below it, and the cells to change in the copy. */
export interface WeekPlan {
  /** Monday of the new week. */
  first: Day;
  from: { top: number; end: number }; // rows, 0-based, end included
  to: number;
  writes: CellWrite[];
}

export interface LastWeek { top: number; end: number; header: number; gap: number; first: Day; rows: number[]; dateCol: number; cols: [number, number]; goals: Goals; texts: TextGoal[] }

const refuse = (why: string) => new SheetProblem(`${why} Další týden prosím založ přímo v Tabulkách Google.`);
const used = (tab: RawTab, row: number) =>
  [...(tab.values[row] ?? []), ...(tab.formulas[row] ?? [])].some((c) => !isEmpty(c) && c !== false);

/**
 * The last week with everything that belongs to it: title, goals, days and
 * averages. Any doubt about where it starts or ends is an error, not a guess.
 */
export function lastWeek(tab: RawTab, mapping: Mapping): LastWeek {
  const headers = findHeaders(tab.values, mapping).sort((a, b) => a.row - b.row);
  const own = headers.at(-1), before = headers.at(-2);
  if (!own) throw refuse('V tabulce jsem nenašel žádný týden.');
  if (!before) throw refuse('V tabulce je jen jeden blok s dny, takže nepoznám, jak má vypadat další.');
  if (before.row === own.row) throw refuse('V tabulce jsou dva týdny vedle sebe.');

  const total = Math.max(tab.values.length, tab.formulas.length);
  const daysUnder = (from: number, to: number, col: number) => {
    const out: { row: number; day: Day }[] = [];
    for (let row = from + 1; row < to; row++) {
      const day = parseDateCell(tab.values[row]?.[col]);
      if (day !== null) out.push({ row, day });
    }
    return out;
  };
  const endOf = (last: number, limit: number) => { let r = last; while (r + 1 < limit && used(tab, r + 1)) r++; return r; };

  const days = daysUnder(own.row, total, own.dateCol), earlier = daysUnder(before.row, own.row, before.dateCol);
  const whole = days.length === 7 && days.every((d, i) => d.day === days[0].day + i && d.row === days[0].row + i);
  if (!whole) throw refuse('Poslední týden v tabulce nemá sedm dní po sobě.');
  if (weekday(days[0].day) !== 0) throw refuse('Týden v tabulce nezačíná pondělím.');
  if (!earlier.length || earlier.some((d) => d.day >= days[0].day)) throw refuse('Týdny v tabulce nejdou po sobě.');

  const previousEnd = endOf(earlier.at(-1)!.row, own.row);
  let top = previousEnd + 1;
  while (top < own.row && !used(tab, top)) top++;
  const end = endOf(days[6].row, total);
  for (let r = end + 1; r < total; r++) if (used(tab, r)) throw refuse('Pod posledním týdnem je v tabulce ještě něco dalšího.');

  const cols = own.columns.map((c) => c.col);
  return {
    top, end, header: own.row, gap: top - previousEnd - 1, first: days[0].day, rows: days.map((d) => d.row), dateCol: own.dateCol,
    cols: [Math.min(own.dateCol, ...cols), Math.max(...cols)],
    goals: findGoals(tab, top, own.row), texts: findTexts(tab, top, own.row),
  };
}

/** Copies the last week below itself, empties its days and puts the new goals in. */
export function planNextWeek(tab: RawTab, mapping: Mapping, goals: Patch = {}, texts: Record<number, string> = {}): WeekPlan {
  const w = lastWeek(tab, mapping);
  const to = w.end + 1 + w.gap, by = to - w.top;
  const writes = new Map<string, CellWrite>();
  const put = (row: number, col: number, value: string | number | boolean) =>
    writes.set(`${row}:${col}`, { ref: { row: row + by, col }, value });
  const fixed = (row: number, col: number) => isFormula(tab.formulas[row]?.[col]);

  // Titles typed by hand ("Týden 28.12. – 3.1.", "WEEK 12") move on; formulas do it themselves.
  let status: number | null = null;
  for (let row = w.top; row < w.header; row++) {
    if (!used(tab, row)) status = null;
    (tab.values[row] ?? []).forEach((v, col) => {
      if (typeof v !== 'string' || fixed(row, col)) return;
      if (normalizeHeader(v) === 'STAV') { status = col; return; }
      if (status === col) { if (!isEmpty(v)) put(row, col, ''); return; }
      const next = moveOn(v, w.first);
      if (next !== v && !w.texts.some((t) => t.ref.row === row && t.ref.col === col)) put(row, col, next);
    });
  }
  w.rows.forEach((row) => {
    const date = tab.values[row][w.dateCol];
    if (!fixed(row, w.dateCol)) put(row, w.dateCol, typeof date === 'number' ? date + 7 : moveDate(String(date)));
    for (let col = w.cols[0]; col <= w.cols[1]; col++) {
      const v = tab.values[row]?.[col];
      if (col === w.dateCol || fixed(row, col) || isEmpty(v) || v === false) continue;
      put(row, col, v === true ? false : '');
    }
  });
  // Averages written as plain numbers would belong to the old week.
  for (let row = w.rows[6] + 1; row <= w.end; row++) {
    (tab.values[row] ?? []).forEach((v, col) => { if (typeof v === 'number' && !fixed(row, col)) put(row, col, ''); });
  }
  for (const g of planGoalCells(w.goals, goals).writes) put(g.ref.row, g.ref.col, g.value);
  for (const [i, text] of Object.entries(texts)) {
    const t = w.texts[Number(i)];
    if (t && t.value !== text) put(t.ref.row, t.ref.col, text);
  }
  return { first: w.first + 7, from: { top: w.top, end: w.end }, to, writes: [...writes.values()] };
}

/** `28.12.2026` → `4.1.2027`, written the same way. */
function moveDate(s: string): string {
  const day = parseDateCell(s);
  if (day === null) throw refuse('Datum v posledním týdnu nejde přečíst.');
  const { y, m, d } = toYmd(day + 7);
  const two = (n: number, like: string) => (like.length === 2 && like.startsWith('0') ? String(n).padStart(2, '0') : String(n));
  if (/^\s*\d{4}-/.test(s)) return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return s.replace(/(\d{1,2})(\s*[./]\s*)(\d{1,2})(\s*[./]\s*)(\d{4}|\d{2})\s*$/, (_, dd: string, a: string, mm: string, b: string, yy: string) =>
    `${two(d, dd)}${a}${two(m, mm)}${b}${yy.length === 2 ? String(y).slice(2) : y}`);
}

function moveOn(s: string, first: Day): string {
  const { y } = toYmd(first);
  return s
    .replace(/(\d{1,2})(\.\s*)(\d{1,2})(\.)(\s*\d{4})?/g, (all, d: string, a: string, m: string, b: string, year?: string) => {
      for (const guess of [y, y + 1]) {
        const day = parseDateCell(`${d}.${m}.${year?.trim() ?? guess}`);
        if (day === null || day < first || day > first + 6) continue;
        const n = toYmd(day + 7);
        return `${n.d}${a}${n.m}${b}${year ? year.replace(/\d{4}/, String(n.y)) : ''}`;
      }
      return all;
    })
    .replace(/(t[ýy]den|week)(\s*(?:č\.\s*|#)?)(\d+)(?![\d.])/i, (_, w: string, s2: string, n: string) => `${w}${s2}${Number(n) + 1}`);
}

export const weekExists = (first: Day) => new SheetProblem(`Týden ${formatWeek(first)} už v tabulce je.`);

/** Moves row numbers of relative references, the way a copied formula does. */
export const shiftFormula = (f: Cell, by: number): Cell =>
  !isFormula(f) ? f : String(f).replace(/(\$?[A-Z]{1,3})(\$?)(\d+)\b/g, (_, col: string, lock: string, row: string) => `${col}${lock}${lock ? row : Number(row) + by}`);
