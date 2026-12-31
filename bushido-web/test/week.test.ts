import { afterEach, describe, expect, it, vi } from 'vitest';
import { fromYmd } from '../src/core/dates';
import { demoSheets } from '../src/core/demo';
import { GoogleSheet, openClient, prepareWeek, saveTo, undoWeek } from '../src/core/source';
import { type Cell, type Grid, parseTracker, planDay, planGoals, type RawTab } from '../src/core/tracker';
import { planNextWeek, shiftFormula } from '../src/core/week';

const MON = fromYmd(2026, 12, 21);
const HEAD = ['DATUM', 'VÁHA', 'KCAL', 'BÍLKOVINY', 'SACHARIDY', 'TUKY', 'VLÁKNINA', 'KROKY', 'SPÁNEK', 'MENSTRUACE'];

/** Two weeks laid out the way the coach's sheets are: dates chained by formulas, title, goals and status above. */
function sheet({ dates = 'formula', title = 'formula' as Cell | 'formula' } = {}) {
  const values: Grid = [], formulas: Grid = [];
  const put = (row: number, cells: Record<number, Cell | [Cell, string]>) => {
    values[row] = Array(12).fill(null); formulas[row] = Array(12).fill(null);
    for (const [c, v] of Object.entries(cells)) { values[row][+c] = Array.isArray(v) ? v[0] : v; formulas[row][+c] = Array.isArray(v) ? v[1] : v; }
  };
  for (let w = 0; w < 2; w++) {
    const t = 1 + w * 17, first = MON + w * 7; // rows t+0 … t+14, then two empty ones
    put(t, { 0: title === 'formula' ? ['Týden', `=TEXT(A${t + 8};"d.m.")`] : title });
    put(t + 1, { 3: 'STAV' });
    put(t + 2, { 0: 'CÍLE:', 1: 'Pravidelně pít', 3: 'Splněno', 6: 'WEEK 12', 7: 'KCAL', 8: 'BÍLKOVINY', 9: 'SACHARIDY', 10: 'TUKY', 11: 'VLÁKNINA' });
    put(t + 3, { 1: 'Chodit', 3: 'Nesplněno', 6: 'CÍL', 7: [2680, `=I${t + 4}*4+J${t + 4}*4+K${t + 4}*9`], 8: 190, 9: 300, 10: 80, 11: '35-40 G' });
    put(t + 6, Object.fromEntries(HEAD.map((h, i) => [i, h])));
    for (let i = 0; i < 7; i++) {
      const r = t + 7 + i, day = first + i;
      const date: Cell | [Cell, string] = dates === 'formula' ? [day, i ? `=A${r}+1` : `=MAX(A$1:A${t})+1`] : dates === 'text' ? `${['21.12', '28.12'][w].replace(/^\d+/, (d) => String(+d + i))}.2026` : day;
      put(r, { 0: dates === 'text' && w && i > 3 ? `${i - 3}.1.2027` : date, 1: 90, 2: 2700, 3: 190, 8: '7-8 hodin', 9: i === 2 });
    }
    put(t + 14, { 0: 'PRŮMĚR', 1: [90, `=AVERAGE(B${t + 8}:B${t + 14})`] });
  }
  for (let r = 0; r < values.length; r++) { values[r] ??= []; formulas[r] ??= []; }
  return { name: 'tracker', values, formulas, options: {} } satisfies RawTab;
}
const at = (p: ReturnType<typeof planNextWeek>, row: number, col: number) => p.writes.find((w) => w.ref.row === row && w.ref.col === col)?.value;

describe('next week', () => {
  it('copies the last week with its spacing, empties the days and leaves formulas alone', () => {
    const p = planNextWeek(sheet(), {}, { protein: 200, kcal: 1 }, { 1: 'Chodit denně' });
    expect(p).toMatchObject({ first: MON + 14, from: { top: 18, end: 32 }, to: 35 });
    expect(at(p, 42, 0)).toBeUndefined(); // the date computes itself
    expect(at(p, 42, 1)).toBe('');
    expect(at(p, 44, 9)).toBe(false);
    expect(at(p, 43, 9)).toBeUndefined(); // unticked already
    expect(at(p, 49, 1)).toBeUndefined(); // average is a formula
    expect([at(p, 37, 3), at(p, 38, 3)]).toEqual(['', '']); // status of the goals in words
    expect(at(p, 38, 8)).toBe(200);
    expect(at(p, 38, 7)).toBeUndefined();
    expect(at(p, 38, 1)).toBe('Chodit denně');
    expect(at(p, 37, 6)).toBe('WEEK 13');
  });
  it('moves dates and titles typed by hand, also into the new year', () => {
    const p = planNextWeek(sheet({ dates: 'text', title: 'Týden 28.12. – 3.1.' }), {});
    expect(at(p, 35, 0)).toBe('Týden 4.1. – 10.1.');
    expect([at(p, 42, 0), at(p, 48, 0)]).toEqual(['4.1.2027', '10.1.2027']);
    expect(at(planNextWeek(sheet({ dates: 'number' }), {}), 42, 0)).toBe(MON + 14);
  });
  it('refuses rather than guesses', () => {
    const below = sheet(); below.values[40] = ['něco']; below.formulas[40] = ['něco'];
    expect(() => planNextWeek(below, {})).toThrow('Pod posledním týdnem');
    const short = sheet(); short.values[31][0] = null;
    expect(() => planNextWeek(short, {})).toThrow('sedm dní');
    const one = sheet(); one.values.splice(0, 17); one.formulas.splice(0, 17);
    expect(() => planNextWeek(one, {})).toThrow('jen jeden');
  });
  it('shifts references like a copied formula', () => {
    expect(shiftFormula('=IF(COUNT(A$1:A177)=0;$N$7;MAX(A$1:A177)+1)', 17)).toBe('=IF(COUNT(A$1:A194)=0;$N$7;MAX(A$1:A194)+1)');
  });
});

/** Just enough of Google Sheets: grid, copy, rows and computed dates. */
function fakeGoogle(tab: RawTab, rowCount = 40) {
  const { formulas } = tab, seen: string[] = [];
  let busy = 0, rows = rowCount, breakDates = false;
  const value = (r: number, c: number, deep = 0): Cell => {
    const f = formulas[r]?.[c];
    if (typeof f !== 'string' || !f.startsWith('=') || deep > 99) return f ?? null;
    let m = /^=A(\d+)\+1$/.exec(f); if (m) return Number(value(+m[1] - 1, 0, deep + 1)) + 1;
    m = /^=MAX\(A\$1:A(\d+)\)\+1$/.exec(f);
    if (m) { const n = formulas.slice(0, +m[1]).map((_, i) => (tab.values[i]?.[0] === 'Týden' || /TEXT/.test(String(formulas[i]?.[0])) ? null : value(i, 0, deep + 1))).filter((x): x is number => typeof x === 'number'); return breakDates ? null : n.length ? Math.max(...n) + 1 : MON; }
    m = /^=I(\d+)\*4\+J\d+\*4\+K\d+\*9$/.exec(f); if (m) { const g = formulas[+m[1] - 1] as number[]; return g[8] * 4 + g[9] * 4 + g[10] * 9; }
    return 'x';
  };
  const cell = (r: number, c: number) => {
    const v = value(r, c), f = formulas[r]?.[c];
    return { ...(v === null || v === '' ? {} : { effectiveValue: typeof v === 'number' ? { numberValue: v } : typeof v === 'boolean' ? { boolValue: v } : { stringValue: v } }),
      ...(typeof f === 'string' && f.startsWith('=') ? { userEnteredValue: { formulaValue: f } } : {}), ...(c === 8 && r > 8 ? { dataValidation: { condition: { type: 'ONE_OF_LIST', values: [{ userEnteredValue: '7-8 hodin' }] } } } : {}) };
  };
  const grid = (): Grid => Array.from({ length: formulas.length }, (_, r) => Array.from({ length: 12 }, (_, c) => value(r, c)));
  const apply = (q: any) => {
    if (q.appendDimension) rows += q.appendDimension.length;
    if (q.copyPaste) {
      const { source: s, destination: d } = q.copyPaste;
      expect(d.endRowIndex).toBeLessThanOrEqual(rows);
      for (let i = 0; i < s.endRowIndex - s.startRowIndex; i++) formulas[d.startRowIndex + i] = (formulas[s.startRowIndex + i] ?? []).map((f) => shiftFormula(f, d.startRowIndex - s.startRowIndex));
      for (let i = 0; i < formulas.length; i++) formulas[i] ??= [];
    }
    if (q.updateCells) { const v = q.updateCells.rows[0].values[0].userEnteredValue; formulas[q.updateCells.start.rowIndex][q.updateCells.start.columnIndex] = v ? v.stringValue ?? v.numberValue ?? v.boolValue : null; }
    if (q.insertDimension) { const { startIndex: a, endIndex: b } = q.insertDimension.range; formulas.splice(a, 0, ...Array.from({ length: b - a }, () => [])); }
    if (q.deleteDimension) { const { startIndex: a, endIndex: b } = q.deleteDimension.range; formulas.splice(a, b - a); }
  };
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const url = new URL(input), body = init.body ? JSON.parse(String(init.body)) : null;
    seen.push(`${init.method} ${url.pathname.replace(/.*\/id/, '')}`);
    if (busy-- > 0) return new Response('{}', { status: 429 });
    const range = url.searchParams.get('ranges') ?? '';
    if (url.pathname.endsWith('/values:batchGet')) return Response.json({ valueRanges: [{ values: [['ahoj']] }, { values: grid() }] });
    if (url.pathname.endsWith('/values:batchUpdate')) {
      for (const d of body.data) { const [, col, row] = /!([A-Z]+)(\d+)$/.exec(d.range)!; formulas[+row - 1][col.charCodeAt(0) - 65] = d.values[0][0]; }
      return Response.json({});
    }
    if (url.pathname.endsWith(':batchUpdate')) { body.requests.forEach(apply); return Response.json({}); }
    if (!range) return Response.json({ properties: { title: 'Adam' }, sheets: [{ properties: { title: 'Info' } }, { properties: { title: 'tracker' } }, { properties: { title: 'old', hidden: true } }] });
    if (/!\d+:\d+$/.test(range)) return Response.json({ sheets: [{ properties: { sheetId: 7, gridProperties: { rowCount: rows, columnCount: 12 } }, data: [{ rowMetadata: [{ pixelSize: 30 }] }] }] });
    if (range !== "'tracker'") return new Response('{}', { status: 400 });
    return Response.json({ properties: { title: 'Adam' }, sheets: [{ data: [{ rowData: formulas.map((_, r) => ({ values: Array.from({ length: 12 }, (_, c) => cell(r, c)) })) }] }] });
  });
  return { formulas, seen, slowDown: (n: number) => { busy = n; }, breakDates: () => { breakDates = true; } };
}
const memory = (tab: string | null = null) => ({ tab, get() { return this.tab; }, set(_: string, t: string) { this.tab = t; } });
const open = (m = memory()) => openClient(new GoogleSheet('id', async () => 'token', m, () => MON + 8), {});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Google Sheets', () => {
  it('finds the tab once, then reads and writes with one request each', async () => {
    const g = fakeGoogle(sheet()), m = memory();
    let c = await open(m);
    expect(c).toMatchObject({ name: 'Adam', tracker: { options: { sleep: ['7-8 hodin'] } } });
    expect([g.seen.length, m.tab]).toEqual([3, 'tracker']);
    g.seen.length = 0;
    c = await saveTo(c, (t) => planDay(t, MON + 8, { weight: 88.8 }));
    expect(g.seen).toEqual(['GET ', 'POST /values:batchUpdate']);
    expect(g.formulas[26][1]).toBe(88.8);
    expect(c.tracker.days.get(MON + 8)!.cells.weight!.value).toBe(88.8);
    c = await saveTo(c, (t) => planGoals(t, MON + 7, { protein: 200 }));
    expect(c.tracker.days.get(MON + 7)!.goals.kcal!.min).toBe(2720); // the sheet's own formula, read again
  });
  it('looks for the tab again when it was renamed', async () => {
    fakeGoogle(sheet());
    const m = memory('starý název');
    expect((await open(m)).tracker.days.size).toBe(14);
    expect(m.tab).toBe('tracker');
  });
  it('waits when Google asks to slow down', async () => {
    vi.useFakeTimers();
    const g = fakeGoogle(sheet());
    g.slowDown(2);
    const c = open();
    await vi.advanceTimersByTimeAsync(7000);
    expect((await c).tracker.days.size).toBe(14);
  });
  it('makes next week with new goals, and takes it back while it is empty', async () => {
    const g = fakeGoogle(sheet());
    const before = structuredClone(g.formulas);
    const { client, made } = await prepareWeek(await open(), MON + 14, { protein: 210 }, { 0: 'Pít víc' });
    const day = client.tracker.days.get(MON + 14)!;
    expect(day.goals.protein!.min).toBe(210);
    expect(day.goals.kcal).toMatchObject({ min: 2760, formula: true });
    expect(day.texts.map((t) => t.value)).toEqual(['Pít víc', 'Chodit']);
    expect(day.cells.weight!.value).toBeNull();
    expect(client.tracker.days.get(MON + 20)!.cells.menstruation!.value).toBe(false);
    expect(client.tracker.days.get(MON + 7)!.cells.weight!.value).toBe(90); // last week untouched
    const back = await undoWeek(client, made!);
    expect(back.tracker.days.has(MON + 14)).toBe(false);
    expect(g.formulas.slice(0, before.length)).toEqual(before);
    expect((await prepareWeek(back, MON + 28, {})).client.tracker.days.has(MON + 34)).toBe(true); // a skipped week is filled in too
  });
  it('keeps a new week that already has something in it', async () => {
    fakeGoogle(sheet());
    const { client, made } = await prepareWeek(await open(), MON + 14, {});
    const c = await saveTo(client, (t) => planDay(t, MON + 15, { weight: 88 }));
    await expect(undoWeek(c, made!)).rejects.toThrow('něco zapsané');
  });
  it('takes a week back when its dates do not come out right', async () => {
    const g = fakeGoogle(sheet());
    const c = await open(), size = g.formulas.length;
    const real = fetch;
    vi.stubGlobal('fetch', async (u: string, i: RequestInit) => { const r = await real(u, i); if (String(u).endsWith('/id:batchUpdate') && String(i.body).includes('copyPaste')) g.formulas[42][0] = 'špatně'; return r; });
    await expect(prepareWeek(c, MON + 14, {})).rejects.toThrow('nespočítal správně');
    expect(parseTracker({ ...sheet(), values: g.formulas }).days.size).toBeLessThanOrEqual(14);
    expect(g.formulas.slice(size).flat().every((x) => x === null)).toBe(true);
  });
});

it('the demo makes a week the same way', async () => {
  const today = fromYmd(2026, 12, 31);
  for (const s of demoSheets(today).filter((_, i) => i !== 3)) {
    const c = await openClient(s, {});
    const { client } = await prepareWeek(c, fromYmd(2027, 1, 4), { protein: 111 });
    const row = client.tracker.days.get(fromYmd(2027, 1, 10))!;
    expect([row.goals.protein!.raw, row.cells.weight?.value ?? null]).toEqual([111, null]);
    expect(client.tracker.duplicates.size).toBe(0);
  }
});
