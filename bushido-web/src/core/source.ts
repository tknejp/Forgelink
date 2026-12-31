import type { Day } from './dates';
import {
  type Cell, type CellWrite, columnLetter, type Mapping, newestRow, type Patch, planGoals, type RawTab, parseTracker, SheetProblem, type Tracker,
} from './tracker';
import { planNextWeek, type WeekPlan, weekExists } from './week';

/** A client's sheet: a real Google Sheet or the in-memory demo. */
export interface SheetSource {
  id: string;
  /** Address to open the sheet itself. */
  url: string | null;
  load(mapping: Mapping): Promise<{ title: string; tab: RawTab }>;
  write(tab: string, writes: CellWrite[]): Promise<void>;
  addWeek(tab: string, plan: WeekPlan): Promise<void>;
  removeWeek(tab: string, plan: WeekPlan): Promise<void>;
}

export interface Client { source: SheetSource; name: string; mapping: Mapping; tracker: Tracker }

export async function openClient(source: SheetSource, mapping: Mapping): Promise<Client> {
  const { title, tab } = await source.load(mapping);
  return { source, name: title, mapping, tracker: parseTracker(tab, mapping) };
}

/**
 * Reads the sheet again right before writing, so that a row moved or a column
 * reordered in the meantime is still hit correctly.
 */
export async function saveTo(client: Client, plan: (t: Tracker) => { writes: CellWrite[] }): Promise<Client> {
  const { source, mapping } = client;
  const { title, tab } = await source.load(mapping);
  const tracker = parseTracker(tab, mapping);
  const { writes } = plan(tracker);
  if (writes.length) await source.write(tab.name, writes);
  // Google allows a person 60 reads a minute: read again only where the sheet computes something from it.
  const plain = writes.every(({ ref }) => {
    const row = [...tracker.days.values()].find((r) => r.row === ref.row);
    return row && !Object.values(row.cells).some((c) => c.formula);
  });
  if (!plain) return openClient(source, mapping);
  for (const { ref, value } of writes) for (const grid of [tab.values, tab.formulas]) (grid[ref.row] ??= [])[ref.col] = value;
  return { source, name: title, mapping, tracker: parseTracker(tab, mapping) };
}

const holds = (t: Tracker, first: Day) => Array.from({ length: 7 }, (_, i) => first + i).every((d) => t.days.has(d) && !t.duplicates.has(d));

/** Goals for a week; a week the sheet doesn't have yet is made from the last one. */
export async function prepareWeek(client: Client, monday: Day, goals: Patch, texts: Record<number, string> = {}): Promise<{ client: Client; made: WeekPlan | null }> {
  const { source, mapping } = client;
  for (let i = 0; i < 6; i++) {
    const { tab } = await source.load(mapping);
    const t = parseTracker(tab, mapping);
    if (t.days.has(monday)) return { client: await saveTo(client, (x) => planGoals(x, monday, goals, texts)), made: null };
    let plan = planNextWeek(tab, mapping);
    if (plan.first === monday) plan = planNextWeek(tab, mapping, goals, texts);
    if (plan.first > monday) throw new SheetProblem('Tenhle týden už je minulý a v tabulce chybí. Doplň ho přímo v Tabulkách Google.');
    if (t.days.has(plan.first)) throw weekExists(plan.first);
    await source.addWeek(tab.name, plan);
    const after = await openClient(source, mapping);
    if (!holds(after.tracker, plan.first)) {
      await source.removeWeek(tab.name, plan);
      throw new SheetProblem('Nový týden se v tabulce nespočítal správně, tak jsem ho zase odebral. Založ ho prosím přímo v Tabulkách Google.');
    }
    if (plan.first === monday) return { client: after, made: plan };
  }
  throw new SheetProblem('V tabulce chybí víc než pět týdnů. Doplň je prosím přímo v Tabulkách Google.');
}

/** Takes a week back, as long as nobody has written into it. */
export async function undoWeek(client: Client, plan: WeekPlan): Promise<Client> {
  const { source, mapping } = client;
  const { tab } = await source.load(mapping);
  const t = parseTracker(tab, mapping), row = t.days.get(plan.first);
  const last = Math.max(...t.days.keys());
  if (!row || row.row < plan.to || row.row > plan.to + plan.from.end - plan.from.top || last !== plan.first + 6) throw new SheetProblem('Tabulka se mezitím změnila, takže týden už nejde vrátit odsud.');
  for (let d = plan.first; d <= last; d++) {
    if (Object.values(t.days.get(d)?.cells ?? {}).some((c) => !c.formula && c.value !== null && c.value !== '' && c.value !== false)) throw new SheetProblem('V novém týdnu už je něco zapsané, takže ho nechávám.');
  }
  await source.removeWeek(tab.name, plan);
  return openClient(source, mapping);
}

const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const quote = (tab: string) => `'${tab.replaceAll("'", "''")}'`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface GridCell {
  effectiveValue?: { numberValue?: number; stringValue?: string; boolValue?: boolean };
  userEnteredValue?: { formulaValue?: string };
  dataValidation?: { condition?: { type: string; values?: { userEnteredValue?: string }[] } };
}
interface Props { sheetId: number; title: string; hidden?: boolean; sheetType?: string; gridProperties?: { rowCount: number; columnCount: number } }

/** Where the days are, remembered between visits: it saves two reads out of three. */
export interface TabMemory { get(id: string): string | null; set(id: string, tab: string): void }

export class GoogleSheet implements SheetSource {
  readonly url: string;
  private tab: string | null;
  private looked = false;
  constructor(readonly id: string, private token: (fresh?: boolean) => Promise<string>, private memory: TabMemory, private today: () => Day) {
    this.url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;
    this.tab = memory.get(id);
  }

  private async call<T>(path: string, body?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${API}/${encodeURIComponent(this.id)}${path}`, {
        method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
        headers: { Authorization: `Bearer ${await this.token(attempt === 1)}`, 'Content-Type': 'application/json' },
      });
      if (res.ok) return res.json() as Promise<T>;
      if (res.status === 401 && attempt === 0) continue;
      // Too many requests: nothing was done, so waiting and asking again is safe.
      if (res.status === 429 && attempt < 5) { await wait(Math.min(20_000, 2000 * 2 ** attempt)); continue; }
      if (res.status === 400 && !body) throw new MissingTab();
      throw new Error(
        res.status === 403 || res.status === 404 ? 'K tabulce nemám přístup. Vyber ji znovu z Disku.'
          : res.status === 401 ? 'Google přihlášení nepřijal. Odhlas se a přihlas znovu.'
            : `Google Sheets teď neodpovídá správně (${res.status}). Zkus to za chvíli.`);
    }
  }

  async load(mapping: Mapping) {
    if (this.tab) {
      try {
        const found = await this.read(this.tab, mapping);
        // The coach may have started a new tab: look around once when today isn't here.
        if (this.looked || parseTracker(found.tab, mapping).days.has(this.today())) return found;
      } catch (e) { if (!(e instanceof MissingTab)) throw e; }
    }
    this.looked = true;
    const { title, name } = await this.find(mapping);
    if (!name) return { title, tab: { name: '', values: [], formulas: [], options: {} } };
    this.tab = name;
    this.memory.set(this.id, name);
    return this.read(name, mapping);
  }

  /** The tab name is the client's business: take the one with the newest days. */
  private async find(mapping: Mapping): Promise<{ title: string; name: string | null }> {
    const meta = await this.call<{ properties: { title: string }; sheets: { properties: Props }[] }>('?fields=properties.title,sheets.properties(title,hidden,sheetType)');
    const names = meta.sheets.map((s) => s.properties).filter((p) => !p.hidden && (p.sheetType ?? 'GRID') === 'GRID').map((p) => p.title);
    const q = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'SERIAL_NUMBER' });
    names.forEach((t) => q.append('ranges', quote(t)));
    const all = await this.call<{ valueRanges: { values?: Cell[][] }[] }>(`/values:batchGet?${q}`);
    const best = all.valueRanges
      .map(({ values = [] }, i) => {
        const days = [...parseTracker({ name: '', values, formulas: [], options: {} }, mapping).days.keys()];
        return { name: names[i], newest: days.length ? Math.max(...days) : 0, count: days.length };
      })
      .sort((a, b) => b.newest - a.newest || b.count - a.count)[0];
    return { title: meta.properties.title, name: best?.count ? best.name : null };
  }

  /** Values, formulas and dropdowns in a single request. */
  private async read(name: string, mapping: Mapping): Promise<{ title: string; tab: RawTab }> {
    const q = new URLSearchParams({
      ranges: quote(name),
      fields: 'properties.title,sheets.data(startRow,startColumn,rowData.values(effectiveValue,userEnteredValue.formulaValue,dataValidation.condition))',
    });
    const r = await this.call<{ properties: { title: string }; sheets?: { data?: { rowData?: { values?: GridCell[] }[] }[] }[] }>(`?${q}`);
    const rows = r.sheets?.[0]?.data?.[0]?.rowData ?? [];
    const values = rows.map((row) => (row.values ?? []).map((c): Cell => {
      const v = c.effectiveValue;
      return v?.numberValue ?? v?.stringValue ?? v?.boolValue ?? null;
    }));
    const formulas = rows.map((row, i) => (row.values ?? []).map((c, j): Cell => c.userEnteredValue?.formulaValue ?? values[i][j]));
    const options: RawTab['options'] = {};
    const newest = newestRow(values, mapping);
    (newest === null ? [] : rows[newest].values ?? []).forEach((c, col) => {
      const rule = c.dataValidation?.condition;
      if (rule?.type === 'BOOLEAN') options[col] = null;
      if (rule?.type === 'ONE_OF_LIST') options[col] = (rule.values ?? []).map((x) => x.userEnteredValue ?? '').filter(Boolean);
    });
    return { title: r.properties.title, tab: { name, values, formulas, options } };
  }

  async write(tab: string, writes: CellWrite[]) {
    // RAW: a note that starts with "=" stays a note.
    await this.call('/values:batchUpdate', {
      valueInputOption: 'RAW',
      data: writes.map((w) => ({ range: `${quote(tab)}!${columnLetter(w.ref.col)}${w.ref.row + 1}`, values: [[w.value]] })),
    });
  }

  private async geometry(tab: string, rows: [number, number]) {
    const q = new URLSearchParams({
      ranges: `${quote(tab)}!${rows[0] + 1}:${rows[1] + 1}`,
      fields: 'sheets(properties(sheetId,gridProperties(rowCount,columnCount)),data.rowMetadata.pixelSize)',
    });
    const r = await this.call<{ sheets: { properties: Props; data?: { rowMetadata?: { pixelSize?: number }[] }[] }[] }>(`?${q}`);
    const { sheetId, gridProperties } = r.sheets[0].properties;
    return { sheetId: sheetId ?? 0, ...gridProperties!, heights: (r.sheets[0].data?.[0]?.rowMetadata ?? []).map((m) => m.pixelSize) };
  }

  /** One request, so the sheet never ends up half done. The copy brings formulas, dropdowns, colours and the Table itself along. */
  async addWeek(tab: string, plan: WeekPlan) {
    const { top, end } = plan.from, size = end - top + 1;
    const { sheetId, rowCount, columnCount, heights } = await this.geometry(tab, [top, end]);
    const range = (row: number) => ({ sheetId, startRowIndex: row, endRowIndex: row + size, startColumnIndex: 0, endColumnIndex: columnCount });
    const extra = plan.to + size - rowCount;
    await this.call(':batchUpdate', { requests: [
      ...(extra > 0 ? [{ appendDimension: { sheetId, dimension: 'ROWS', length: extra } }] : []),
      { copyPaste: { source: range(top), destination: range(plan.to), pasteType: 'PASTE_NORMAL' } },
      ...plan.writes.map(({ ref, value }) => ({ updateCells: {
        start: { sheetId, rowIndex: ref.row, columnIndex: ref.col }, fields: 'userEnteredValue',
        rows: [{ values: [value === '' ? {} : { userEnteredValue: typeof value === 'number' ? { numberValue: value } : typeof value === 'boolean' ? { boolValue: value } : { stringValue: value } }] }],
      } })),
      ...heights.flatMap((pixelSize, i) => (pixelSize ? [{ updateDimensionProperties: {
        range: { sheetId, dimension: 'ROWS', startIndex: plan.to + i, endIndex: plan.to + i + 1 }, properties: { pixelSize }, fields: 'pixelSize',
      } }] : [])),
    ] });
  }

  /** Empty rows go in before the week goes out, so references elsewhere keep their length. */
  async removeWeek(tab: string, plan: WeekPlan) {
    const size = plan.from.end - plan.from.top + 1;
    const { sheetId } = await this.geometry(tab, [0, 0]);
    const rows = (startIndex: number) => ({ sheetId, dimension: 'ROWS', startIndex, endIndex: startIndex + size });
    await this.call(':batchUpdate', { requests: [
      { insertDimension: { range: rows(plan.to), inheritFromBefore: true } },
      { deleteDimension: { range: rows(plan.to + size) } },
    ] });
  }
}

class MissingTab extends Error { constructor() { super('List s týdny v tabulce nenacházím.'); } }
