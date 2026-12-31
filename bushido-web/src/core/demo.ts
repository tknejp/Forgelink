import { type Day, mondayOf, toYmd, weekday } from './dates';
import { FIELDS, type FieldId } from './fields';
import type { Review } from './review';
import type { SheetSource } from './source';
import type { Cell, CellWrite, Grid, RawTab } from './tracker';
import { shiftFormula, type WeekPlan } from './week';

/** Made-up clients. Each sheet is laid out differently on purpose. */
interface Person {
  name: string;
  headers: [string, FieldId | 'date' | 'x'][];
  start: number; // weight
  trend: number; // kg per week
  goal: [number, number, number]; // protein, carbs, fat
  adherence: number;
  /** Days since the hand-filled fields were last filled. */
  silent: number;
  /** Days ago with nothing at all, with only weight and steps, and without weight. */
  gaps?: { blank: number; sparse: number; light: number };
  /** Sleeps badly lately. */
  tired?: boolean;
  textDates?: boolean;
  /** Days until the coach's check (negative = overdue) and since the last one. */
  check?: { due: number; ago: number };
  /** One long table instead of one per week. */
  single?: boolean;
  /** Next week is already in the sheet. */
  ahead?: boolean;
  note?: { ago: number; text: string };
}

const PEOPLE: Person[] = [
  {
    name: 'Jan Ukázka', start: 92.4, trend: -0.35, goal: [190, 300, 80], adherence: 1.01, silent: 1, gaps: { blank: 14, sparse: 11, light: 4 }, check: { due: 1, ago: 6 },
    headers: [['DATUM', 'date'], ['VÁHA', 'weight'], ['KCAL', 'kcal'], ['BÍLKOVINY', 'protein'], ['SACHARIDY', 'carbs'], ['TUKY', 'fat'], ['VLÁKNINA', 'fiber'], ['KROKY', 'steps'], ['POCIT HLADU', 'hunger'], ['HYDRATACE', 'hydration'], ['SPÁNEK', 'sleep'], ['STRES', 'stress'], ['VÝKON', 'performance'], ['REGENERACE', 'recovery'], ['POZNÁMKY', 'notes']],
  },
  {
    name: 'Eva Příkladná', start: 63.8, trend: -0.2, goal: [120, 210, 60], adherence: 0.97, silent: 1, tired: true, textDates: true, ahead: true, note: { ago: 1, text: 'Špatně se mi teď usíná, v práci uzávěrka.' }, check: { due: 0, ago: 7 },
    headers: [['Poznámka', 'notes'], ['Datum', 'date'], ['Spánek', 'sleep'], ['Regenerace', 'recovery'], ['Hmotnost (kg)', 'weight'], ['Kroky celkem', 'steps'], ['Bílkoviny (g)', 'protein'], ['Tuky (g)', 'fat'], ['Sacharidy (g)', 'carbs'], ['Kalorie', 'kcal'], ['Hlad', 'hunger'], ['Menstruace', 'menstruation']],
  },
  {
    name: 'Petr Vzorový', start: 104.9, trend: 0.45, goal: [220, 380, 95], adherence: 1.16, silent: 6, note: { ago: 6, text: 'Přes svátky jsem jedl u rodiny, moc jsem nevážil.' }, check: { due: -2, ago: 9 },
    headers: [['DATUM', 'date'], ['VÁHA', 'weight'], ['SACHARIDY', 'carbs'], ['BÍLKOVINY', 'protein'], ['TUKY', 'fat'], ['VLÁKNINA', 'fiber'], ['KCAL', 'kcal'], ['POCIT HLADU', 'hunger'], ['HYDRATACE', 'hydration'], ['STRES', 'stress'], ['KROKY', 'steps'], ['POZNÁMKY', 'notes']],
  },
  {
    name: 'Klára Zkušební', start: 71.2, trend: 0.05, goal: [140, 260, 70], adherence: 0.99, silent: 1, single: true,
    headers: [['Den', 'date'], ['Kcal', 'kcal'], ['Protein', 'protein'], ['Carbs', 'carbs'], ['Fat', 'fat'], ['Ranní váha', 'weight'], ['Kvalita jídla', 'x'], ['Délka spánku', 'sleep'], ['Stres', 'stress'], ['Výkon', 'performance']],
  },
  {
    name: 'Lucie Zkusmá', start: 58.6, trend: 0.15, goal: [115, 240, 60], adherence: 1.02, silent: 1, check: { due: 3, ago: 4 },
    headers: [['DATUM', 'date'], ['KROKY', 'steps'], ['VÁHA', 'weight'], ['BÍLKOVINY', 'protein'], ['SACHARIDY', 'carbs'], ['TUKY', 'fat'], ['KCAL', 'kcal'], ['SPÁNEK', 'sleep'], ['STRES', 'stress'], ['POZNÁMKY', 'notes']],
  },
  {
    name: 'Martin Nanečisto', start: 88.1, trend: -0.5, goal: [180, 230, 70], adherence: 0.84, silent: 1, check: { due: 5, ago: 2 },
    headers: [['DATUM', 'date'], ['VÁHA', 'weight'], ['KCAL', 'kcal'], ['BÍLKOVINY', 'protein'], ['SACHARIDY', 'carbs'], ['TUKY', 'fat'], ['SPÁNEK', 'sleep'], ['REGENERACE', 'recovery'], ['STRES', 'stress'], ['KROKY', 'steps']],
  },
];

function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WEEKS = 9; // finished + current

function buildTab(p: Person, seed: number, today: Day): RawTab {
  const rnd = random(seed);
  const around = (n: number, spread: number) => n * (1 + (rnd() - 0.5) * 2 * spread);
  const values: Grid = [[], ['', '', 'Jméno', p.name], []];
  const formulas: Grid = [[], ['', '', 'Jméno', p.name], []];
  const push = (v: Cell[], f: Cell[] = v) => { values.push([...v]); formulas.push([...f]); };
  const [protein, carbs, fat] = p.goal;
  const kcal = protein * 4 + carbs * 4 + fat * 9;
  const first = mondayOf(today) - (WEEKS - 1) * 7;

  for (let w = 0; w < WEEKS + (p.ahead || p.single ? 1 : 0); w++) {
    if (!p.single || w === 0) {
      push([`Týden ${w + 1}`]);
      push(['CÍLE:', 'Pravidelně pít', '', '', '', '', `WEEK ${w + 1}`, 'KCAL', 'BÍLKOVINY', 'SACHARIDY', 'TUKY', 'VLÁKNINA', 'KROKY']);
      const r = values.length + 1;
      const rest: Cell[] = [protein, carbs, fat, '30-35 G', 9000];
      push(['', '', '', '', '', '', 'CÍL', kcal, ...rest], ['', '', '', '', '', '', 'CÍL', `=I${r}*4+J${r}*4+K${r}*9`, ...rest]);
      push([]);
      push(p.headers.map(([h]) => h));
    }
    for (let i = 0; i < 7; i++) {
      const day = first + w * 7 + i;
      const past = day < today;
      const ago = today - day;
      const weekend = i > 4 ? 1.06 : 1;
      const P = Math.round(around(protein, 0.08));
      const C = Math.round(around(carbs * p.adherence * weekend, 0.12));
      const F = Math.round(around(fat * p.adherence * weekend, 0.15));
      const pick = (id: FieldId) => {
        const o = FIELDS[id].options!;
        if (p.tired && id === 'sleep' && day >= today - 4) return o[3];
        return o[Math.min(o.length - 1, Math.floor(rnd() * rnd() * 5))];
      };
      const filled = day <= today - p.silent;
      push(p.headers.map(([, id]): Cell => {
        const { y, m, d } = toYmd(day);
        if (id === 'date') return p.textDates ? `${d}.${m}.${y}` : day;
        if (id === 'menstruation') return false;
        if (ago === p.gaps?.blank || (ago === p.gaps?.sparse && id !== 'weight' && id !== 'steps') || (ago === p.gaps?.light && id === 'weight')) return null;
        if (id === 'weight') return day <= today && rnd() > 0.06 ? Math.round((p.start + (p.trend * (w * 7 + i)) / 7 + (rnd() - 0.5) * 0.9) * 10) / 10 : null;
        if (!past || id === 'x') return null;
        switch (id) {
          case 'kcal': return P * 4 + C * 4 + F * 9;
          case 'protein': return P;
          case 'carbs': return C;
          case 'fat': return F;
          case 'fiber': return Math.round(around(29, 0.3));
          case 'steps': return Math.round(around(8900, 0.35));
          case 'notes': return p.note?.ago === ago ? p.note.text : null;
          default: return filled ? pick(id) : null;
        }
      }));
    }
    if (!p.single) { push([]); push([]); }
  }
  const options: RawTab['options'] = {};
  p.headers.forEach(([, id], col) => {
    if (id === 'menstruation') options[col] = null;
    else if (id !== 'date' && id !== 'x' && FIELDS[id].options) options[col] = FIELDS[id].options!;
  });
  return { name: 'tracker', values, formulas, options };
}

class DemoSheet implements SheetSource {
  readonly id: string;
  readonly url = null;
  private tab: RawTab;
  constructor(private person: Person, seed: number, today: Day) {
    this.id = `demo-${seed}`;
    this.tab = buildTab(person, seed, today);
  }
  async load() {
    return { title: this.person.name, tab: structuredClone(this.tab) };
  }
  async write(_tab: string, writes: CellWrite[]) {
    await new Promise((r) => setTimeout(r, 250)); // about as slow as the real thing, so the demo shows saving
    for (const { ref, value } of writes) {
      for (const grid of [this.tab.values, this.tab.formulas]) (grid[ref.row] ??= [])[ref.col] = value;
    }
    this.compute();
  }
  // The one formula the demo sheets have: goal kcal from the macros.
  private compute() {
    this.tab.formulas.forEach((row, r) => row?.forEach((c, col) => {
      if (typeof c === 'string' && c.startsWith('=')) {
        const [p, s, t] = [1, 2, 3].map((o) => Number(this.tab.values[r][col + o]));
        this.tab.values[r][col] = p * 4 + s * 4 + t * 9;
      }
    }));
  }
  async addWeek(name: string, plan: WeekPlan) {
    for (let i = 0; i <= plan.from.end - plan.from.top; i++) {
      const from = plan.from.top + i, to = plan.to + i;
      this.tab.values[to] = [...(this.tab.values[from] ?? [])];
      this.tab.formulas[to] = (this.tab.formulas[from] ?? []).map((c) => shiftFormula(c, to - from));
    }
    for (const grid of [this.tab.values, this.tab.formulas]) for (let r = 0; r < plan.to; r++) grid[r] ??= [];
    await this.write(name, plan.writes);
  }
  async removeWeek(_tab: string, plan: WeekPlan) {
    for (const grid of [this.tab.values, this.tab.formulas]) grid.splice(plan.to, plan.from.end - plan.from.top + 1);
  }
}

export const demoSheets = (today: Day): SheetSource[] => PEOPLE.map((p, i) => new DemoSheet(p, i + 7, today));

/** Check days for the demo, gone when it is left. */
export const demoReviews = (today: Day) => ({
  load: (id: string): Review | null => {
    const c = PEOPLE[Number(id.slice(5)) - 7]?.check;
    return c ? { weekday: weekday(today + c.due), covers: today + c.due - 7, at: today - c.ago } : null;
  },
  store: () => {},
});
