import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Day } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import { goalState, missingOf } from '../core/stats';
import { type Cell, NUTRITION, parseNumber, type Tracker } from '../core/tracker';
import { goalText, num } from './format';
import { Icon } from './Icon';
import { SaveProblem, SaveState } from './SaveState';
import type { Autosave } from './useAutosave';
import { useField } from './useField';

const NUMBERS: FieldId[] = ['weight', 'steps', 'kcal', 'protein', 'carbs', 'fat', 'fiber'];
/** Weight and steps share a row; food follows: calories, the three macros under them, fibre last. */
const PAIR: FieldId[] = ['weight', 'steps'];
const MACROS: FieldId[] = ['protein', 'carbs', 'fat'];
const sizeOf = (id: FieldId, ids: FieldId[]) => (MACROS.includes(id) ? 'third' : PAIR.every((x) => ids.includes(x)) && PAIR.includes(id) ? 'half' : 'slim whole');

const asText = (v: Cell) => {
  const n = parseNumber(v);
  return n === null ? String(v ?? '') : String(Math.round(n * 10) / 10).replace('.', ',');
};

/** The day's numbers, open for typing. What Forgelink fills in shows up here too. */
export function Numbers({ tracker, day, today, auto }: { tracker: Tracker; day: Day; today: Day; auto: Autosave }) {
  const row = tracker.days.get(day)!;
  const ids = NUMBERS.filter((id) => row.cells[id]);
  if (!ids.length) return null;
  const missing = day < today ? missingOf(tracker, day) : [];
  return (
    <section className="plate numbers">
      <div className="row"><h2>Čísla dne</h2><SaveState state={auto.state(day, ids)} /></div>
      {row.mislabeled && <p className="notice bad">Kalorie a makra nesedí k názvům sloupců, nejspíš jsou v tabulce prohozené. Do průměrů je nepočítám a nejdou odsud upravit.</p>}
      <SaveProblem auto={auto} day={day} ids={ids} />
      <div className="fields">
        {ids.map((id) => {
          const own = auto.draft(day)[id];
          const value = own === undefined ? row.cells[id]!.value : own;
          const v = parseNumber(value);
          const s = row.mislabeled ? null : goalState(id, v, row.goals[id]);
          // Too little is a miss only once the day is over.
          const tone = s === 'ok' ? 'ok' : s === 'high' || (s === 'low' && day < today) ? 'off' : '';
          return <NumberField key={id} id={id} size={sizeOf(id, ids)} value={value} tone={tone} goal={goalText(id, row.goals[id])} share={v === null || !row.goals[id] ? 0 : v / row.goals[id]!.min}
            missing={missing.includes(id) && v === null} locked={row.cells[id]!.formula || (!!row.mislabeled && NUTRITION.includes(id))} commit={(x) => auto.set(day, id, x)} />;
        })}
      </div>
    </section>
  );
}

interface FieldProps { id: FieldId; size: string; value: Cell; tone: string; goal: string | null; share: number; missing: boolean; locked: boolean; commit: (v: number | '') => void }

function NumberField({ id, size, value, tone, goal, share, missing, locked, commit }: FieldProps) {
  const f = FIELDS[id], [lo, hi] = f.range!;
  const [wrong, setWrong] = useState<string | null>(null);
  const field = useField((t) => {
    const n = parseNumber(t.trim());
    if (t.trim() && (n === null || n < lo || n > hi)) { setWrong(t); return; }
    setWrong(null);
    if (t.trim() !== asText(value)) commit(t.trim() ? n! : '');
  });
  // The click that opened the field puts the caret down after focus, so it selects once more.
  const fresh = useRef(false);
  const v = parseNumber(value);
  const hint = `Zadej ${lo} až ${hi}`;
  return (
    <label data-field={id} className={`field ${size}${missing ? ' gap' : ''}${wrong !== null ? ' wrong' : ''}`}>
      <i>{f.label}{tone === 'ok' && <Icon name="check" size={15} weight={3.5} />}</i>
      <span><input inputMode="decimal" enterKeyHint="done" autoComplete="off" placeholder={missing ? 'Doplnit' : '–'} readOnly={locked} aria-invalid={wrong !== null}
        aria-label={`${f.label}${f.unit ? `, ${f.unit}` : ''}${goal ? `, cíl ${goal}` : ''}`}
        value={field.text ?? wrong ?? (v === null ? String(value ?? '') : num(id, v))}
        onFocus={(e) => { if (locked) return; fresh.current = true; flushSync(() => field.open(wrong ?? asText(value))); e.target.select(); }}
        onClick={(e) => { if (fresh.current) e.currentTarget.select(); fresh.current = false; }}
        onChange={(e) => { fresh.current = false; setWrong(null); field.type(e.target.value); }} onBlur={field.leave}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></span>
      {wrong !== null ? <em role="alert">{hint}</em> : <small>{goal ? `cíl ${goal}${f.unit === 'g' ? ' g' : ''}` : f.unit}</small>}
      {goal && <span className={`bar ${tone}`} aria-hidden="true"><span style={{ width: `${Math.min(100, share * 100)}%` }} /></span>}
    </label>
  );
}
