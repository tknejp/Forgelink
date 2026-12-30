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

/** Body and movement on top, food below: calories in the ring, what they are made of beside it. */
const STATS: FieldId[] = ['weight', 'steps'];
const PARTS: FieldId[] = ['protein', 'carbs', 'fat', 'fiber'];
const NUMBERS: FieldId[] = [...STATS, 'kcal', ...PARTS];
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
  const field = (id: FieldId, shape: Shape) => {
    const own = auto.draft(day)[id];
    const value = own === undefined ? row.cells[id]!.value : own;
    const v = parseNumber(value), goal = row.goals[id];
    const s = row.mislabeled ? null : goalState(id, v, goal);
    // Too little is a miss only once the day is over.
    const tone = s === 'ok' ? 'ok' : s === 'high' || (s === 'low' && day < today) ? 'off' : '';
    return <NumberField key={id} id={id} shape={shape} value={value} tone={tone} goal={goalText(id, goal)} share={v === null || !goal ? 0 : v / goal.min}
      missing={missing.includes(id) && v === null} locked={row.cells[id]!.formula || (!!row.mislabeled && NUTRITION.includes(id))} commit={(x) => auto.set(day, id, x)} />;
  };
  return (
    <section className="plate numbers">
      <div className="row"><h2>Čísla dne</h2><SaveState state={auto.state(day, ids)} /></div>
      {row.mislabeled && <p className="notice bad">Kalorie a makra nesedí k názvům sloupců, nejspíš jsou v tabulce prohozené. Do průměrů je nepočítám a nejdou odsud upravit.</p>}
      <SaveProblem auto={auto} day={day} ids={ids} />
      {ids.some((id) => STATS.includes(id)) && <div className="stats">{ids.filter((id) => STATS.includes(id)).map((id) => field(id, 'stat'))}</div>}
      {ids.some((id) => !STATS.includes(id)) && <div className="food">
        {ids.includes('kcal') && field('kcal', 'ring')}
        {ids.some((id) => PARTS.includes(id)) && <div className="parts">{ids.filter((id) => PARTS.includes(id)).map((id) => field(id, 'part'))}</div>}
      </div>}
    </section>
  );
}

type Shape = 'stat' | 'ring' | 'part';
interface FieldProps { id: FieldId; shape: Shape; value: Cell; tone: string; goal: string | null; share: number; missing: boolean; locked: boolean; commit: (v: number | '') => void }

function NumberField({ id, shape, value, tone, goal, share, missing, locked, commit }: FieldProps) {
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
  const filled = Math.min(1, share);
  const unit = shape === 'part' ? ' g' : '';
  return (
    <label data-field={id} className={`num ${shape} ${tone}${missing ? ' gap' : ''}${wrong !== null ? ' wrong' : ''}`}>
      {shape === 'ring' && <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" />{filled > 0 && <circle className="fill" cx="60" cy="60" r="54" pathLength="100" strokeDasharray={`${filled * 100} 100`} />}</svg>}
      <span className="name">{f.label}{tone === 'ok' && shape === 'stat' && <Icon name="check" size={14} weight={4} />}</span>
      <span className="value"><input inputMode="decimal" enterKeyHint="done" autoComplete="off" placeholder={id === 'weight' ? (missing ? 'Doplnit' : 'Zapsat') : '0'} readOnly={locked} aria-invalid={wrong !== null}
        aria-label={`${f.label}${f.unit ? `, ${f.unit}` : ''}${goal ? `, cíl ${goal}` : ''}${missing ? ', chybí' : tone === 'ok' ? ', v cíli' : tone === 'off' ? ', mimo cíl' : ''}`}
        value={field.text ?? wrong ?? (v === null ? String(value ?? '') : num(id, v))}
        onFocus={(e) => { if (locked) return; fresh.current = true; flushSync(() => field.open(wrong ?? asText(value))); e.target.select(); }}
        onClick={(e) => { if (fresh.current) e.currentTarget.select(); fresh.current = false; }}
        onChange={(e) => { fresh.current = false; setWrong(null); field.type(e.target.value); }} onBlur={field.leave}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <small>{goal ? `${shape === 'ring' ? 'z' : '/'} ${goal}${unit}` : f.unit}</small></span>
      {wrong !== null && <em role="alert">{hint}</em>}
      {goal && shape !== 'ring' && <span className={`bar ${tone}`} aria-hidden="true"><span style={{ width: `${filled * 100}%` }} /></span>}
    </label>
  );
}
