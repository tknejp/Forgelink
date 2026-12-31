import { type Day, mondayOf, parseDateCell } from './dates';
import { type ColumnRole, exactRole, FIELDS, type FieldId, normalizeHeader, suggestRole } from './fields';

export type Cell = string | number | boolean | null | undefined;
export type Grid = Cell[][];

/** One tab as read from a sheet. `formulas` has the same shape as `values`. */
export interface RawTab {
  name: string;
  values: Grid;
  formulas: Grid;
  /** Dropdown options by column index (null = checkbox), from the newest week. */
  options: Record<number, string[] | null>;
}

/** The person's own assignments: normalized header → role. */
export type Mapping = Record<string, ColumnRole>;

export interface CellRef { row: number; col: number } // 0-based

export interface Column {
  col: number;
  header: string;
  key: string;
  role: ColumnRole | null;
  how: 'name' | 'manual' | 'none';
  suggestion: FieldId | null;
  /** Two columns claim the same field, so neither is used. */
  conflict: boolean;
}

export interface Goal { ref: CellRef; raw: Cell; min: number; max: number; formula: boolean }
export type Goals = Partial<Record<FieldId, Goal>>;

/** A goal in words ("Pravidelně pít"), written beside the word CÍLE above a table. */
export interface TextGoal { ref: CellRef; value: string }

export interface DayRow {
  day: Day;
  row: number;
  cells: Partial<Record<FieldId, { ref: CellRef; value: Cell; formula: boolean }>>;
  goals: Goals;
  texts: TextGoal[];
  /** Calories and macros in this table don't add up: its headers are likely wrong. */
  mislabeled: boolean;
}

export interface Tracker {
  tab: string;
  days: Map<Day, DayRow>;
  /** Dates on more than one row. Never written. */
  duplicates: Set<Day>;
  /** Columns of the newest table; the ones a person maps and fills in. */
  columns: Column[];
  options: Partial<Record<FieldId, string[] | null>>;
  tables: number;
  /** Last filled cells of columns still waiting for confirmation, by column. */
  samples: Record<number, { day: Day; value: Cell }[]>;
}

export function parseNumber(cell: Cell): number | null {
  if (typeof cell === 'number') return Number.isFinite(cell) ? cell : null;
  if (typeof cell !== 'string') return null;
  const s = cell.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** `230`, `"250 G"`, `"~300 S"`, `"35-40 G"` → a range (equal ends = one value). */
export function parseGoal(cell: Cell): [number, number] | null {
  if (typeof cell === 'number') return [cell, cell];
  if (typeof cell !== 'string') return null;
  const nums = cell
    .replace(/(\d)[\s\u00a0\u202f](?=\d{3}(\D|$))/g, '$1')
    .match(/\d+(?:[.,]\d+)?/g)
    ?.map((n) => Number(n.replace(',', '.')));
  if (!nums?.length || nums.length > 2) return null;
  return [nums[0], nums[1] ?? nums[0]];
}

export const isEmpty = (c: Cell) => c === null || c === undefined || c === '';
export const isFormula = (c: Cell) => typeof c === 'string' && c.startsWith('=');

function readColumns(cells: { col: number; header: string }[], mapping: Mapping): Column[] {
  const columns = cells.map(({ col, header }): Column => {
    const key = normalizeHeader(header);
    const manual = Object.hasOwn(mapping, key) ? mapping[key] : undefined;
    const role = manual ?? exactRole(header);
    return {
      col, header, key, role,
      how: manual ? 'manual' : role ? 'name' : 'none',
      suggestion: role ? null : suggestRole(header),
      conflict: false,
    };
  });
  for (const c of columns) {
    if (!c.role || c.role === 'ignore') continue;
    const same = columns.filter((o) => o.role === c.role);
    // The person's choice beats a match by name.
    const winners = same.filter((o) => o.how === 'manual');
    c.conflict = same.length > 1 && !(winners.length === 1 && winners[0] === c);
  }
  return columns;
}

export interface Header { row: number; dateCol: number; columns: Column[] }

/**
 * Header rows of day tables: a date header plus at least two known fields.
 * Two tables next to each other are split at their date columns.
 */
export function findHeaders(values: Grid, mapping: Mapping): Header[] {
  const found: Header[] = [];
  values.forEach((cells, row) => {
    const named = cells.flatMap((c, col) =>
      typeof c === 'string' && normalizeHeader(c) ? [{ col, header: c.trim() }] : []);
    const role = (h: string) => mapping[normalizeHeader(h)] ?? exactRole(h);
    const dates = named.filter((c) => role(c.header) === 'date');
    dates.forEach((date, i) => {
      const from = i === 0 ? 0 : date.col;
      const to = dates[i + 1]?.col ?? Infinity;
      const part = named.filter((c) => c.col >= from && c.col < to);
      const known = part.filter((c) => {
        const r = role(c.header);
        return r && r !== 'date' && r !== 'ignore';
      });
      if (known.length >= 2) found.push({ row, dateCol: date.col, columns: readColumns(part, mapping) });
    });
  });
  return found;
}

const GOAL_FIELDS: FieldId[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps', 'weight'];

/** Goals written above a table: a row of field names with the values under it. */
export function findGoals(tab: RawTab, fromRow: number, toRow: number): Goals {
  for (let r = toRow - 1; r >= fromRow; r--) {
    const labels = (tab.values[r] ?? []).flatMap((c, col) => {
      const role = exactRole(c);
      return role && GOAL_FIELDS.includes(role as FieldId) ? [{ col, id: role as FieldId }] : [];
    });
    if (labels.length < 2) continue;
    const candidates = [r + 1, r + 2].filter((x) => x < toRow);
    const row = candidates.find((x) => (tab.values[x] ?? []).some((c) => /^CILE?$/.test(normalizeHeader(c))))
      ?? candidates[0];
    if (row === undefined) return {};
    const goals: Goals = {};
    for (const { col, id } of labels) {
      const raw = tab.values[row]?.[col];
      const range = parseGoal(raw);
      goals[id] = {
        ref: { row, col }, raw,
        min: range?.[0] ?? NaN, max: range?.[1] ?? NaN,
        formula: isFormula(tab.formulas[row]?.[col]),
      };
    }
    return goals;
  }
  return {};
}

export function findTexts(tab: RawTab, fromRow: number, toRow: number): TextGoal[] {
  for (let row = fromRow; row < toRow; row++) {
    const at = (tab.values[row] ?? []).findIndex((c) => normalizeHeader(c) === 'CILE');
    if (at < 0) continue;
    const found: TextGoal[] = [];
    for (let r = row; r < toRow; r++) {
      const v = tab.values[r]?.[at + 1];
      if (typeof v !== 'string' || !v.trim() || exactRole(v) || isFormula(tab.formulas[r]?.[at + 1])) break;
      found.push({ ref: { row: r, col: at + 1 }, value: v });
    }
    return found;
  }
  return [];
}

export const NUTRITION: FieldId[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber'];

/**
 * Names alone miss a table whose values were pasted under other headers. Then
 * calories are nowhere near 4·protein + 4·carbs + 9·fat, day after day.
 */
function looksMislabeled(rows: DayRow[]): boolean {
  const off = rows.flatMap((r) => {
    const [kcal, p, c, f] = (['kcal', 'protein', 'carbs', 'fat'] as const).map((id) => parseNumber(r.cells[id]?.value));
    if (kcal === null || p === null || c === null || f === null || !(kcal > 0)) return [];
    const sum = p * 4 + c * 4 + f * 9;
    return [Math.abs(kcal - sum) / Math.max(kcal, sum) > 0.5];
  });
  return off.length >= 2 && off.filter(Boolean).length > off.length / 2;
}

export function parseTracker(tab: RawTab, mapping: Mapping = {}): Tracker {
  const headers = findHeaders(tab.values, mapping);
  const days = new Map<Day, DayRow>();
  const duplicates = new Set<Day>();
  let newest: { header: Header; day: Day } | null = null;

  for (const h of headers) {
    const below = headers.filter((o) => o.row > h.row).map((o) => o.row);
    const end = below.length ? Math.min(...below) : tab.values.length;
    const above = headers.filter((o) => o.row < h.row).map((o) => o.row);
    const start = above.length ? Math.max(...above) + 1 : 0;
    const goals = findGoals(tab, start, h.row), texts = findTexts(tab, start, h.row);

    const own: DayRow[] = [];
    for (let row = h.row + 1; row < end; row++) {
      const day = parseDateCell(tab.values[row]?.[h.dateCol]);
      if (day === null) continue;
      if (days.has(day)) { duplicates.add(day); continue; }
      const cells: DayRow['cells'] = {};
      for (const c of h.columns) {
        if (!c.role || c.role === 'date' || c.role === 'ignore' || c.conflict) continue;
        cells[c.role] = {
          ref: { row, col: c.col },
          value: tab.values[row]?.[c.col] ?? null,
          formula: isFormula(tab.formulas[row]?.[c.col]),
        };
      }
      const entry: DayRow = { day, row, cells, goals, texts, mislabeled: false };
      own.push(entry);
      days.set(day, entry);
      if (!newest || day > newest.day) newest = { header: h, day };
    }
    for (const week of Map.groupBy(own, (r) => mondayOf(r.day)).values()) {
      if (looksMislabeled(week)) week.forEach((r) => { r.mislabeled = true; });
    }
  }

  const columns = newest?.header.columns ?? [];
  const options: Tracker['options'] = {};
  for (const c of columns) {
    if (c.role && c.role !== 'date' && c.role !== 'ignore' && !c.conflict) {
      if (c.col in tab.options) options[c.role] = tab.options[c.col];
      else if (FIELDS[c.role].options) options[c.role] = FIELDS[c.role].options!;
    }
  }
  const samples: Tracker['samples'] = {};
  for (const c of columns.filter((x) => x.suggestion)) {
    samples[c.col] = [...days.values()]
      .flatMap((r) => {
        // Only tables where this column sits in the same place.
        const own = headers.findLast((h) => h.row < r.row);
        const value = tab.values[r.row]?.[c.col];
        return own?.columns.some((o) => o.col === c.col && o.key === c.key) && !isEmpty(value) ? [{ day: r.day, value }] : [];
      })
      .sort((a, b) => a.day - b.day).slice(-2);
  }
  return { tab: tab.name, days, duplicates, columns, options, samples, tables: headers.length };
}

/** First data row of the newest table (to read its dropdowns), 0-based. */
export function newestRow(values: Grid, mapping: Mapping = {}): number | null {
  const t = parseTracker({ name: '', values, formulas: [], options: {} }, mapping);
  if (!t.days.size) return null;
  return t.days.get(Math.max(...t.days.keys()))!.row;
}

export const hasValue = (row: DayRow | undefined, id: FieldId) => !isEmpty(row?.cells[id]?.value);

// --- Writing ---------------------------------------------------------------

export interface CellWrite { ref: CellRef; value: string | number | boolean }
export interface WritePlan { writes: CellWrite[]; skippedFormula: FieldId[] }
export type Patch = Partial<Record<FieldId, string | number | boolean>>;

export class SheetProblem extends Error {}

/**
 * Cells to change for one day. Values only: formulas are left alone, unchanged
 * cells are not sent, and an unclear target is an error rather than a guess.
 */
export function planDay(t: Tracker, day: Day, patch: Patch): WritePlan {
  if (t.duplicates.has(day)) throw new SheetProblem('Tohle datum je v tabulce víckrát. Nech ho tam jen jednou a zkus to znovu.');
  const row = t.days.get(day);
  if (!row) throw new SheetProblem('Tenhle den v tabulce zatím není.');
  const plan: WritePlan = { writes: [], skippedFormula: [] };
  for (const [id, value] of Object.entries(patch) as [FieldId, string | number | boolean][]) {
    const cell = row.cells[id];
    if (!cell) throw new SheetProblem(`V tabulce chybí sloupec „${FIELDS[id].label}“.`);
    if (row.mislabeled && NUTRITION.includes(id)) throw new SheetProblem('Kalorie a makra v tomhle týdnu nesedí k názvům sloupců. Oprav nejdřív názvy v tabulce.');
    if (cell.formula) plan.skippedFormula.push(id);
    else if ((cell.value ?? '') !== value) plan.writes.push({ ref: cell.ref, value });
  }
  return plan;
}

/** New goals into cells that hold goals now; a goal the sheet computes stays a formula. */
export function planGoalCells(goals: Goals, patch: Patch): WritePlan {
  const plan: WritePlan = { writes: [], skippedFormula: [] };
  for (const [id, value] of Object.entries(patch) as [FieldId, string | number | boolean][]) {
    const goal = goals[id];
    if (!goal) throw new SheetProblem(`V tabulce chybí cíl „${FIELDS[id].label}“.`);
    if (goal.formula) plan.skippedFormula.push(id);
    else if (goal.raw !== value) plan.writes.push({ ref: goal.ref, value });
  }
  return plan;
}

export function planGoals(t: Tracker, monday: Day, patch: Patch, texts: Record<number, string> = {}): WritePlan {
  const row = weekRows(t, monday)[0];
  if (!row) throw new SheetProblem('Tenhle týden v tabulce zatím není.');
  const plan = planGoalCells(row.goals, patch);
  for (const [i, value] of Object.entries(texts)) {
    const goal = row.texts[Number(i)];
    if (goal && goal.value !== value) plan.writes.push({ ref: goal.ref, value });
  }
  return plan;
}

export function weekRows(t: Tracker, monday: Day): DayRow[] {
  return Array.from({ length: 7 }, (_, i) => t.days.get(monday + i)).filter((r): r is DayRow => !!r);
}

export function columnLetter(index: number): string {
  let s = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
