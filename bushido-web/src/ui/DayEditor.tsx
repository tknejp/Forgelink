import { useState } from 'react';
import { type Day, formatDay, weekdayName } from '../core/dates';
import { FIELD_IDS, FIELDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { FEELINGS } from '../core/stats';
import { type Cell, hasValue, parseNumber, type Patch, planDay } from '../core/tracker';
import type { Save } from './App';
import { num } from './format';

const NUMBERS: FieldId[] = ['weight', 'kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps'];
export type Draft = Partial<Record<FieldId, string | boolean>>;

const asText = (id: FieldId, v: Cell): string => {
  if (v === null || v === undefined) return '';
  const n = FIELDS[id].kind === 'number' ? parseNumber(v) : null;
  return n === null ? String(v) : String(Math.round(n * 10) / 10).replace('.', ',');
};

interface Props { client: Client; day: Day; today: Day; save: Save; draft: Draft; setDraft: (d: Draft) => void }

export function DayEditor({ client, day, today, save, draft, setDraft }: Props) {
  const { tracker } = client;
  const row = tracker.days.get(day);
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [problem, setProblem] = useState<string | null>(null);

  const title = (
    <div className="dayhead">
      <h2>{day === today ? 'Dnes' : day === today - 1 ? 'Včera' : weekdayName(day)}</h2>
      <span className="muted">{weekdayName(day)} {formatDay(day, true)}</span>
    </div>
  );
  if (!row || tracker.duplicates.has(day)) {
    return (
      <section className="card">{title}
        <p className="muted">{row ? 'Tohle datum je v tabulce víckrát, takže do něj nezapisuji. Nech ho v tabulce jen jednou.' : 'Tenhle den v tabulce zatím není. Jakmile kouč přidá další týden, půjde vyplnit.'}</p>
      </section>
    );
  }

  const has = (id: FieldId) => !!row.cells[id];
  const set = (id: FieldId, v: string | boolean) => { setDraft({ ...draft, [id]: v }); setState('idle'); setProblem(null); };
  const shown = (id: FieldId) => (draft[id] !== undefined ? String(draft[id]) : asText(id, row.cells[id]?.value));

  const bad = NUMBERS.filter((id) => {
    const v = draft[id];
    if (typeof v !== 'string' || v.trim() === '') return false;
    const n = parseNumber(v);
    const [lo, hi] = FIELDS[id].range!;
    return n === null || n < lo || n > hi;
  });
  const patch: Patch = {};
  for (const id of FIELD_IDS) {
    const v = draft[id];
    if (v === undefined || !has(id)) continue;
    if (v === (typeof v === 'boolean' ? row.cells[id]!.value === true : asText(id, row.cells[id]!.value))) continue;
    patch[id] = typeof v === 'string' && FIELDS[id].kind === 'number' && v.trim() ? parseNumber(v) ?? v : v;
  }
  const dirty = Object.keys(patch).length > 0;

  const feelings = [...FEELINGS, 'training' as const].filter((id) => has(id) && tracker.options[id]?.length);
  const checks = FIELD_IDS.filter((id) => has(id) && tracker.options[id] === null);
  const texts = FIELD_IDS.filter((id) => has(id) && FIELDS[id].kind !== 'number' && !feelings.includes(id as never) && !checks.includes(id));

  // The last earlier day with something filled in, offered as a starting point.
  let before: Day | null = null;
  for (let d = day - 1; d >= day - 7 && before === null; d--) {
    if (feelings.some((id) => hasValue(tracker.days.get(d), id))) before = d;
  }
  const blanks = feelings.filter((id) => !shown(id));
  const copy = () => {
    const from = tracker.days.get(before!)!;
    setDraft({ ...draft, ...Object.fromEntries(blanks.flatMap((id) => (hasValue(from, id) ? [[id, String(from.cells[id]!.value)]] : []))) });
    setState('idle');
  };

  const submit = async () => {
    setState('saving');
    setProblem(null);
    try {
      await save(client.source.id, (t) => planDay(t, day, patch));
      setDraft({});
      setState('saved');
    } catch (e) {
      setState('idle');
      setProblem((e as Error).message);
    }
  };

  return (
    <section className="card editor">
      {title}
      {row.mislabeled && <p className="notice bad">Kalorie a makra v tomhle týdnu nesedí k názvům sloupců, nejspíš jsou v tabulce prohozené. Do průměrů je nepočítám a nezapisuji do nich.</p>}
      <div className="numbers">
        {NUMBERS.filter(has).map((id) => {
          const f = FIELDS[id];
          const locked = row.cells[id]!.formula;
          return (
            <label key={id} className={bad.includes(id) ? 'number bad' : 'number'}>
              <span>{f.label}</span>
              <div><input inputMode="decimal" value={shown(id)} placeholder="–" readOnly={locked} aria-invalid={bad.includes(id)}
                onChange={(e) => set(id, e.target.value)} />{f.unit && <i>{f.unit}</i>}</div>
              {bad.includes(id) && <em>Zadej číslo {num(id, f.range![0])} až {num(id, f.range![1])}</em>}
            </label>
          );
        })}
      </div>

      {before !== null && blanks.length > 0 && (
        <button className="soft wide" onClick={copy}>Doplnit prázdné jako {before === day - 1 ? 'předchozí den' : formatDay(before)}</button>
      )}
      {feelings.map((id) => {
        const f = FIELDS[id];
        const value = shown(id);
        const options = tracker.options[id]!;
        return (
          <fieldset key={id}>
            <legend>{f.label}</legend>
            <div className="chips">
              {options.map((o) => (
                <button key={o} type="button" aria-pressed={value === o} onClick={() => set(id, value === o ? '' : o)}>
                  {(f.trim ? o.replace(f.trim, '') : o) || o}
                </button>
              ))}
              {value && !options.includes(value) && <button type="button" aria-pressed>{value}</button>}
            </div>
          </fieldset>
        );
      })}
      {checks.map((id) => {
        const on = draft[id] !== undefined ? draft[id] === true : row.cells[id]!.value === true;
        return <label key={id} className="check"><input type="checkbox" checked={on} onChange={(e) => set(id, e.target.checked)} />{FIELDS[id].label}</label>;
      })}
      {texts.map((id) => (
        <label key={id} className="text"><span>{FIELDS[id].label}</span>
          <textarea rows={2} value={shown(id)} onChange={(e) => set(id, e.target.value)} />
        </label>
      ))}

      {problem && <p className="notice bad" role="alert">{problem}</p>}
      <div className="savebar">
        <button className="primary wide" disabled={!dirty || bad.length > 0 || state === 'saving'} onClick={submit}>
          {state === 'saving' ? 'Ukládám…' : state === 'saved' && !dirty ? 'Uloženo do tabulky' : 'Uložit den'}
        </button>
      </div>
    </section>
  );
}
