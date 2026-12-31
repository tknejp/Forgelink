import { useState } from 'react';
import { type Day, mondayOf } from '../core/dates';
import type { FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { type Goals, parseGoal, parseNumber, type Patch, weekRows } from '../core/tracker';
import type { WeekPlan } from '../core/week';
import type { Weeks } from './App';

const ORDER: FieldId[] = ['protein', 'carbs', 'fat', 'fiber', 'steps', 'kcal', 'weight'];
export const STEP: Partial<Record<FieldId, number>> = { protein: 5, carbs: 10, fat: 5, fiber: 1, steps: 500, kcal: 50, weight: 0.5 };
export const kcalOf = (g: (id: FieldId) => number | undefined) => {
  const [p, c, f] = [g('protein'), g('carbs'), g('fat')];
  return p === undefined || c === undefined || f === undefined ? null : p * 4 + c * 4 + f * 9;
};

/** Goals being prepared for the coming week, shared by the check and the "next week" page. */
export function useWeekPlan(client: Client, today: Day, weeks: Weeks) {
  const { tracker } = client;
  const monday = mondayOf(today) + 7;
  const exists = tracker.days.has(monday);
  const last = Math.max(...tracker.days.keys());
  const base = weekRows(tracker, exists ? monday : mondayOf(last))[0];
  const goals: Goals = base?.goals ?? {}, texts = base?.texts ?? [];
  // What the client goes by this week; the coach reads every change against it.
  const now: Goals = weekRows(tracker, mondayOf(today))[0]?.goals ?? goals;
  // One long table has a single set of goals: they apply to this week as well.
  const shared = exists && Object.values(goals)[0]?.ref.row === Object.values(weekRows(tracker, monday - 7)[0]?.goals ?? {})[0]?.ref.row && Object.keys(goals).length > 0;
  const [draft, setDraft] = useState<Partial<Record<FieldId, string>>>({});
  const [words, setWords] = useState<Record<number, string>>({});
  const [state, setState] = useState<'idle' | 'saving'>('idle');
  const [problem, setProblem] = useState<Error | null>(null);
  const [made, setMade] = useState<WeekPlan | null>(null);

  const ids = ORDER.filter((id) => goals[id] && !goals[id]!.formula);
  const raw = (id: FieldId) => String(goals[id]?.raw ?? '');
  const text = (id: FieldId) => draft[id] ?? raw(id);
  const bad = ids.filter((id) => draft[id] !== undefined && parseGoal(draft[id]) === null);
  const patch: Patch = {};
  for (const id of ids) if (draft[id] !== undefined && draft[id] !== raw(id)) patch[id] = parseNumber(draft[id]) ?? draft[id]!;
  const said = Object.fromEntries(Object.entries(words).filter(([i, t]) => texts[Number(i)] && texts[Number(i)].value !== t));
  const changed = Object.keys(patch).length + Object.keys(said).length > 0;
  const of = (id: FieldId) => parseGoal(draft[id] ?? goals[id]?.raw)?.[0];
  const before = (id: FieldId) => parseGoal(now[id]?.raw)?.[0];

  const run = async (work: () => Promise<void>) => {
    setState('saving');
    setProblem(null);
    try { await work(); return true; } catch (e) { setProblem(e as Error); return false; } finally { setState('idle'); }
  };
  return {
    monday, exists, shared, ids, goals, now, texts, text, bad, changed, state, problem, made,
    word: (i: number) => words[i] ?? texts[i].value,
    setWord: (i: number, t: string) => setWords((w) => ({ ...w, [i]: t })),
    set: (id: FieldId, t: string) => setDraft((d) => ({ ...d, [id]: t })),
    /** A range moves as a whole: 35-40 → 36-41. */
    move: (id: FieldId, by: number) => setDraft((d) => {
      const now = d[id] ?? raw(id), n = parseNumber(now);
      return { ...d, [id]: n !== null ? String(Math.max(0, Math.round((n + by) * 10) / 10)).replace('.', ',') : now.replace(/\d+/g, (x) => String(Math.max(0, Number(x) + by))) };
    }),
    kcal: kcalOf(of), kcalBefore: before('kcal') ?? kcalOf(before),
    submit: () => run(async () => {
      if (exists && !changed) return;
      setMade(await weeks.prepare(client.source.id, monday, patch, said));
      setDraft({}); setWords({});
    }),
    undo: () => run(async () => { await weeks.undo(client.source.id, made!); setMade(null); }),
  };
}
export type WeekDraft = ReturnType<typeof useWeekPlan>;
