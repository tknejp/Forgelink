import { goalShare } from '../src/core/stats';
import { describe, expect, it } from 'vitest';
import { rank, rankColor } from '../src/core/fields';
import { formatDay, fromYmd, mondayOf, parseDateCell, weekday } from '../src/core/dates';
import { demoSheets } from '../src/core/demo';
import { suggestRole } from '../src/core/fields';
import { openClient, saveTo } from '../src/core/source';
import { dayStatus, expenditure, goalState, missingOf, overview, toFill, weekOf, weeksOf } from '../src/core/stats';
import { type Grid, parseGoal, parseNumber, parseTracker, planDay, planGoals, type RawTab } from '../src/core/tracker';

const MON = fromYmd(2026, 10, 19);
const tab = (values: Grid, formulas: Grid = values): RawTab => ({ name: 't', values, formulas, options: {} });
const cells = (values: Grid, day = MON, mapping = {}) => {
  const row = parseTracker(tab(values), mapping).days.get(day);
  return Object.fromEntries(Object.entries(row?.cells ?? {}).map(([k, c]) => [k, c.value]));
};

describe('dates', () => {
  it('reads real dates and typed ones', () => {
    expect(weekday(MON)).toBe(0);
    for (const c of [MON, MON + 0.4, '19.10.2026', '19. 10. 2026', 'Po 19.10.2026', '19.10.26', '2026-10-19']) expect(parseDateCell(c)).toBe(MON);
  });
  it('refuses what is not a full date', () => {
    for (const c of ['19.10.', '31.2.2026', 'CÍLE:', 105.5, null, true, '19.10. – 25.10.']) expect(parseDateCell(c)).toBeNull();
  });
});

describe('recognising columns', () => {
  it('goes by name, whatever the order', () => {
    expect(cells([['DATUM', 'VÁHA', 'KCAL', 'KROKY'], [MON, 90, 3000, 8000]])).toEqual({ weight: 90, kcal: 3000, steps: 8000 });
    expect(cells([['kroky', 'Kalorie', 'Datum', 'Hmotnost (kg)'], [8000, 3000, MON, 90]])).toEqual({ weight: 90, kcal: 3000, steps: 8000 });
  });
  it('handles a different order in every week of one sheet', () => {
    const v: Grid = [['DATUM', 'VÁHA', 'KCAL'], [MON, 90, 3000], ['', 90, 3000], [], ['KCAL', 'DATUM', 'VÁHA'], [3100, MON + 7, 91]];
    expect(cells(v)).toEqual({ weight: 90, kcal: 3000 });
    expect(cells(v, MON + 7)).toEqual({ weight: 91, kcal: 3100 });
  });
  it('splits tables placed side by side', () => {
    const v: Grid = [['DATUM', 'VÁHA', 'KCAL', '', 'DATUM', 'KCAL', 'VÁHA'], [MON, 90, 3000, '', MON + 7, 3100, 91]];
    expect(cells(v)).toEqual({ weight: 90, kcal: 3000 });
    expect(cells(v, MON + 7)).toEqual({ weight: 91, kcal: 3100 });
  });
  it('only suggests an uncertain name, and uses it once confirmed', () => {
    const v: Grid = [['DATUM', 'VÁHA', 'KCAL', 'KROKY CELKEM'], [MON, 90, 3000, 8000]];
    expect(parseTracker(tab(v)).columns[3]).toMatchObject({ role: null, suggestion: 'steps' });
    expect(cells(v)).not.toHaveProperty('steps');
    expect(cells(v, MON, { 'KROKY CELKEM': 'steps' })).toHaveProperty('steps', 8000);
  });
  it('does not mistake body fat for eaten fat', () => {
    expect(suggestRole('Tělesný tuk')).toBeNull();
    expect(suggestRole('Tělesné tuky %')).toBeNull();
    expect(suggestRole('Cíl kroky')).toBeNull();
  });
  it('uses neither of two columns with the same meaning until one is chosen', () => {
    const v: Grid = [['DATUM', 'VÁHA', 'HMOTNOST', 'KCAL', 'KROKY'], [MON, 90, 91, 3000, 1]];
    expect(cells(v)).not.toHaveProperty('weight');
    expect(cells(v, MON, { HMOTNOST: 'weight' })).toHaveProperty('weight', 91);
  });
  it('ignores rows that only look like a header', () => {
    expect(parseTracker(tab([['DATUM', 'DÉLKA SPÁNKU'], [MON, 8]])).days.size).toBe(0);
  });
});

describe('numbers and goals', () => {
  it('parses Czech numbers', () => {
    expect(parseNumber('105,5')).toBe(105.5);
    expect(parseNumber('8 000')).toBe(8000);
    expect(parseNumber('asi 8000')).toBeNull();
  });
  it('parses goals as coaches write them', () => {
    expect(parseGoal('35-40 G')).toEqual([35, 40]);
    expect(parseGoal('~300 S')).toEqual([300, 300]);
    expect(parseGoal('9 500')).toEqual([9500, 9500]);
    expect(parseGoal('8 000 - 10 000')).toEqual([8000, 10000]);
    expect(parseGoal('dle pocitu')).toBeNull();
  });
  const week: Grid = [
    ['CÍLE:', '', 'WEEK 1', 'KCAL', 'BÍLKOVINY', 'VLÁKNINA'], ['', '', 'CÍL', 3000, 200, '35-40 G'], ['', '', 'PLNĚNÍ', 1, 1, 1], [],
    ['DATUM', 'BÍLKOVINY', 'KCAL'], [MON, 190, 2900],
  ];
  it('finds goals above the table even in another column order', () => {
    const g = parseTracker(tab(week)).days.get(MON)!.goals;
    expect([g.kcal?.min, g.protein?.min, g.fiber?.min, g.fiber?.max]).toEqual([3000, 200, 35, 40]);
  });
  it('never overwrites a goal that is a formula', () => {
    const f = structuredClone(week);
    f[1][3] = '=E2*4';
    const plan = planGoals(parseTracker(tab(week, f)), MON, { kcal: 1, protein: 210 });
    expect(plan).toEqual({ skippedFormula: ['kcal'], writes: [{ ref: { row: 1, col: 4 }, value: 210 }] });
  });
});

describe('writing a day', () => {
  const v: Grid = [['KCAL', 'DATUM', 'VÁHA'], [3000, MON, 90], [null, MON + 1, null], [1, MON + 1, 2]];
  it('targets the right cell and skips unchanged values', () => {
    expect(planDay(parseTracker(tab(v)), MON, { weight: 91, kcal: 3000 }).writes).toEqual([{ ref: { row: 1, col: 2 }, value: 91 }]);
  });
  it('refuses duplicated and missing dates and missing columns', () => {
    const t = parseTracker(tab(v));
    expect(() => planDay(t, MON + 1, { weight: 1 })).toThrow('víckrát');
    expect(() => planDay(t, MON + 9, { weight: 1 })).toThrow('není');
    expect(() => planDay(t, MON, { sleep: '8+ hodin' })).toThrow('Spánek');
  });
  it('can clear a cell', () => {
    expect(planDay(parseTracker(tab(v)), MON, { weight: '' }).writes).toHaveLength(1);
  });
});

describe('values under the wrong headers', () => {
  const head = ['DATUM', 'BÍLKOVINY', 'SACHARIDY', 'TUKY', 'KCAL', 'SPÁNEK'];
  const wrong = [2886, 216, 305, 13];
  const right = [216, 305, 87, 2867];
  it('are left out of averages and never written to', () => {
    const t = parseTracker(tab([head, [MON, ...wrong], [MON + 1, ...wrong], [MON + 2, ...wrong]]));
    expect(weekOf(t, MON).avg.kcal).toBeUndefined();
    expect(() => planDay(t, MON, { kcal: 2900 })).toThrow('nesedí');
    expect(planDay(t, MON, { sleep: '8+ hodin' }).writes).toHaveLength(1);
  });
  it('do not raise a false alarm for one odd day', () => {
    const t = parseTracker(tab([head, [MON, ...right], [MON + 1, ...right], [MON + 2, ...wrong]]));
    expect(t.days.get(MON)!.mislabeled).toBe(false);
  });
});

describe('demo clients', () => {
  const now = fromYmd(2026, 12, 30);
  it('are all understood despite different layouts', async () => {
    for (const s of demoSheets(now)) {
      const { tracker, name } = await openClient(s, {});
      expect(tracker.days.size, name).toBe(['Eva Příkladná', 'Klára Zkušební'].includes(name) ? 70 : 63);
      expect(weekOf(tracker, mondayOf(now) - 7).count.kcal, name).toBe(7);
      expect(weeksOf(tracker).at(-1)!.monday).toBe(mondayOf(now));
      const e = expenditure(weeksOf(tracker), now)!;
      expect(e, name).toBeGreaterThan(1000);
      expect(e, name).toBeLessThan(5500);
    }
  });
  it('saves a day and a goal through the whole path', async () => {
    let c = await openClient(demoSheets(now)[0], {});
    c = await saveTo(c, (t) => planDay(t, now - 1, { sleep: '6-7 hodin', notes: '=1+1' }));
    expect(c.tracker.days.get(now - 1)!.cells.sleep!.value).toBe('6-7 hodin');
    const next = mondayOf(now);
    c = await saveTo(c, (t) => planGoals(t, next, { protein: 200 }));
    expect(c.tracker.days.get(next)!.goals.kcal!.min).toBe(200 * 4 + 300 * 4 + 80 * 9);
    expect(c.tracker.days.get(next - 7)!.goals.protein!.min).toBe(190);
  });
  it('shows who stopped filling in', async () => {
    const all = await Promise.all(demoSheets(now).map((s) => openClient(s, {})));
    expect(overview(all[2].tracker, now).missing).toBe(5);
    expect(overview(all[0].tracker, now).missing).toBe(0);
    expect(dayStatus(all[2].tracker, now - 1)).toBe('partial');
    expect(formatDay(now)).toBe('30. 12.');
  });
});

describe('answer colours', () => {
  const stress = ['Žádný stres', 'Nízký stres', 'Průměrný', 'Vysoký stres', 'Velmi vysoký stres'];
  it('go from best to worst in the order of the sheet', () => {
    expect(stress.map((o) => rank(stress, o))).toEqual([0, 1, 2, 3, 4]);
    expect(rank(['a', 'b', 'c'], 'c')).toBe(4);
    expect(rank(stress, 'něco jiného')).toBeNull();
  });
  it('leave a rest day unrated wherever it is listed', () => {
    const o = ['Bez tréninku', 'Výborný', 'Dobrý', 'Průměrný', 'Podprůměrný', 'Velmi podprůměrný'];
    expect(rank(o, 'Bez tréninku')).toBeNull();
    expect(rank(o, 'Výborný')).toBe(0);
  });
  it('use the sheet shades for hydration', () => {
    expect(rankColor('hydration', 0)).toBe('#fcffbf');
    expect(rankColor('sleep', 4)).toBe('#e5484d');
  });
});

describe('day status', () => {
  it('goes from empty through few and partial to full', async () => {
    const now = fromYmd(2026, 12, 30);
    const { tracker } = await openClient(demoSheets(now)[0], {});
    const day = now - 1, row = tracker.days.get(day)!;
    const ids = (['weight', 'kcal', 'protein', 'carbs', 'fat', 'sleep', 'recovery', 'stress', 'hunger', 'hydration', 'performance'] as const).filter((id) => row.cells[id]);
    const at = (n: number) => { ids.forEach((id, i) => { row.cells[id]!.value = i < n ? 1 : ''; }); return dayStatus(tracker, day); };
    expect([0, 1, Math.ceil(ids.length / 2), ids.length - 1, ids.length].map(at)).toEqual(['empty', 'few', 'partial', 'partial', 'full']);
  });
});

describe('goals and missing input', () => {
  const g = { min: 100, max: 100 } as never;
  it('counts 10 % around the goal as met', () => {
    expect([89, 90, 110, 111].map((v) => goalState('kcal', v, g))).toEqual(['low', 'ok', 'ok', 'high']);
    expect(goalState('kcal', null, g)).toBeNull();
    expect(goalState('kcal', 50, undefined)).toBeNull();
  });
  it('does not mind more steps or fibre', () => {
    expect(goalState('steps', 200, g)).toBe('ok');
    expect(goalState('fiber', 200, g)).toBe('ok');
    expect(goalState('steps', 50, g)).toBe('low');
  });
  it('lists only finished days with an empty column the sheet has', async () => {
    const now = fromYmd(2026, 12, 30);
    const { tracker } = await openClient(demoSheets(now)[0], {});
    const days = toFill(tracker, now);
    expect(days.every((d) => d.day < now && d.day >= now - 7)).toBe(true);
    for (const d of days) for (const id of d.missing) expect(tracker.days.get(d.day)!.cells[id]).toBeDefined();
    expect(days.map((d) => d.day)).toEqual([...tracker.days.keys()].filter((d) => d >= now - 7 && d < now && dayStatus(tracker, d) !== 'full').sort((a, b) => b - a));
    expect(missingOf(tracker, now + 1000)).toEqual([]);
  });
});

it('share of a goal', () => {
  const goal = (min: number, max: number) => ({ min, max, ref: '', raw: '', formula: false }) as unknown as Parameters<typeof goalShare>[1];
  expect(goalShare(95, goal(190, 190))).toBe(50);
  expect(goalShare(32, goal(30, 35))).toBe(100);
  expect(goalShare(42, goal(30, 35))).toBe(120);
  expect(goalShare(null, goal(30, 35))).toBeNull();
  expect(goalShare(10, undefined)).toBeNull();
});
