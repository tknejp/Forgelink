import { type KeyboardEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Day } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import { goalShare, type GoalState, goalState, missingOf } from '../core/stats';
import { type Cell, NUTRITION, parseNumber, type Tracker } from '../core/tracker';
import { goalText, num } from './format';
import { Icon } from './Icon';
import { SaveProblem, SaveState } from './SaveState';
import type { Autosave } from './useAutosave';
import { useField } from './useField';

/** One column in a fixed order, so the hand learns it. */
const NUMBERS: FieldId[] = ['weight', 'kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps'];

const asText = (v: Cell) => {
  const n = parseNumber(v);
  return n === null ? String(v ?? '') : String(Math.round(n * 10) / 10).replace('.', ',');
};

/** The day's numbers as a form: made for typing them in one after another. */
export function Numbers({ tracker, day, today, auto }: { tracker: Tracker; day: Day; today: Day; auto: Autosave }) {
  const row = tracker.days.get(day)!;
  const ids = NUMBERS.filter((id) => row.cells[id]);
  if (!ids.length) return null;
  const missing = day < today ? missingOf(tracker, day) : [];
  const valueOf = (id: FieldId): Cell => { const own = auto.draft(day)[id]; return own === undefined ? row.cells[id]?.value ?? null : own; };
  const locked = (id: FieldId) => row.cells[id]!.formula || (!!row.mislabeled && NUTRITION.includes(id));

  const [p, c, f] = (['protein', 'carbs', 'fat'] as const).map((id) => parseNumber(valueOf(id)));
  const sum = p !== null && c !== null && f !== null ? Math.round(p * 4 + c * 4 + f * 9) : null;

  const stateOf = (id: FieldId) => row.mislabeled ? null : goalState(id, parseNumber(valueOf(id)), row.goals[id]);
  const judged = ids.map(stateOf).filter((s) => s !== null);

  let last: number | null = null, d = day;
  while (last === null && --d >= day - 14) last = tracker.duplicates.has(d) ? null : parseNumber(tracker.days.get(d)?.cells.weight?.value);

  return (
    <section className="plate numbers">
      <div className="row"><h2>Čísla dne{judged.length > 0 && <small>{judged.filter((s) => s === 'ok').length} z {judged.length} v cíli</small>}</h2><SaveState state={auto.state(day, ids)} /></div>
      {row.mislabeled && <p className="notice bad">Kalorie a makra nesedí k názvům sloupců, nejspíš jsou v tabulce prohozené. Do průměrů je nepočítám a nejdou odsud upravit.</p>}
      <SaveProblem auto={auto} day={day} ids={ids} />
      <div className="form">
        {ids.map((id) => {
          const value = valueOf(id), v = parseNumber(value), goal = row.goals[id];
          const s = stateOf(id);
          return <NumberRow key={id} id={id} value={value} state={s} share={s && goalShare(v, goal)} open={day >= today} missing={missing.includes(id) && v === null} locked={locked(id)}
            note={goal && goalText(id, goal) ? `cíl ${goalText(id, goal)}` : id === 'weight' && last !== null ? `${day === today && d === day - 1 ? 'včera' : 'dříve'} ${num(id, last)}` : null}
            from={id === 'weight' ? v ?? last : null}
            offer={id === 'kcal' && v === null && sum ? sum : null} commit={(x) => auto.set(day, id, x)} />;
        })}
      </div>
    </section>
  );
}

/** Enter and the arrows walk through the fields as in a spreadsheet. */
function walk(from: HTMLInputElement, by: 1 | -1) {
  const all = [...from.closest('.form')!.querySelectorAll('input')].filter((x) => !x.readOnly);
  const to = all[all.indexOf(from) + by];
  if (to) to.focus(); else if (by > 0) from.blur();
}

interface RowProps { id: FieldId; value: Cell; state: GoalState | null; share: number | null; open: boolean; missing: boolean; locked: boolean; note: string | null; from: number | null; offer: number | null; commit: (v: number | '') => void }

function NumberRow({ id, value, state, share, open, missing, locked, note, from, offer, commit }: RowProps) {
  const f = FIELDS[id], [lo, hi] = f.range!;
  const [wrong, setWrong] = useState<string | null>(null);
  const fits = (t: string) => { const n = parseNumber(t.trim()); return !t.trim() || (n !== null && n >= lo && n <= hi); };
  const field = useField((t) => {
    if (!fits(t)) { setWrong(t); return; }
    setWrong(null);
    if (t.trim() !== asText(value)) commit(t.trim() ? parseNumber(t.trim())! : '');
  });
  // The click that opened the field puts the caret down after focus, so it selects once more.
  const fresh = useRef(false);
  const v = parseNumber(value);

  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    const by = e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (e.key === 'Escape') { const el = e.currentTarget; setWrong(null); flushSync(field.cancel); el.blur(); }
    if (!by) return;
    e.preventDefault();
    if (field.text !== null && !fits(field.text)) setWrong(field.text); else walk(e.currentTarget, by);
  };
  const step = (by: number) => { setWrong(null); commit(Math.min(hi, Math.max(lo, Math.round((from! + by) * 10) / 10))); };

  // Too little is a miss only once the day is over.
  const mark = state === null ? '' : state === 'ok' ? ' hit' : state === 'low' && open ? ' going' : ' off';

  return (
    <div className={`entry${mark}${missing ? ' gap' : ''}${wrong !== null ? ' wrong' : ''}`} data-field={id}>
      <label htmlFor={`n-${id}`}><b>{f.label}</b>{note && <small>{state === 'ok' && <Icon name="check" size={13} weight={4} />}{note}{share !== null && <> · <span>{share} %</span></>}</small>}</label>
      {from !== null && !locked && <button className="step" tabIndex={-1} aria-label={`${f.label} o 0,1 méně`} onClick={() => step(-0.1)}>−</button>}
      {from !== null && !locked && <button className="step" tabIndex={-1} aria-label={`${f.label} o 0,1 více`} onClick={() => step(0.1)}>+</button>}
      <span className="box"><input id={`n-${id}`} inputMode="decimal" enterKeyHint="next" autoComplete="off" placeholder={missing ? 'chybí' : ''} readOnly={locked} aria-invalid={wrong !== null}
        value={field.text ?? wrong ?? (v === null ? String(value ?? '') : num(id, v))}
        onFocus={(e) => { if (locked) return; fresh.current = true; flushSync(() => field.open(wrong ?? asText(value))); e.target.select(); }}
        onClick={(e) => { if (fresh.current) e.currentTarget.select(); fresh.current = false; }}
        onChange={(e) => { fresh.current = false; setWrong(null); field.type(e.target.value); }} onBlur={field.leave} onKeyDown={keys} />
        <label htmlFor={`n-${id}`}>{f.unit}</label></span>
      {wrong !== null && <em role="alert">Zadej číslo od {lo} do {hi.toLocaleString('cs-CZ')}</em>}
      {offer !== null && !locked && <button className="offer" tabIndex={-1} onClick={() => commit(offer)}>Podle maker {num(id, offer)}, doplnit</button>}
      {share !== null && <i className="reach" aria-hidden="true" style={{ width: `${Math.min(100, share)}%` }} />}
    </div>
  );
}
