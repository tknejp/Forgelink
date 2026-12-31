import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Day } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import { goalShare, goalState } from '../core/stats';
import { type Cell, hasValue, NUTRITION, parseNumber, type Tracker } from '../core/tracker';
import { goalText, num, unit } from './format';
import { Icon } from './Icon';
import { SaveProblem, SaveState } from './parts';
import type { Autosave } from './useAutosave';
import { useField } from './useField';

/** One column in a fixed order, so the hand learns it. */
const NUMBERS: FieldId[] = ['weight', 'kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps'];

export const asText = (v: Cell) => {
  const n = parseNumber(v);
  return n === null ? String(v ?? '') : String(Math.round(n * 10) / 10).replace('.', ',');
};
export const fits = (id: FieldId, t: string) => {
  const n = parseNumber(t.trim()), [lo, hi] = FIELDS[id].range!;
  return !t.trim() || (n !== null && n >= lo && n <= hi);
};

/** The day's numbers as a form: made for typing them in one after another. */
export function Numbers({ tracker, day, today, auto, phone }: { tracker: Tracker; day: Day; today: Day; auto: Autosave; phone: boolean }) {
  const row = tracker.days.get(day)!;
  const ids = NUMBERS.filter((id) => row.cells[id]);
  const locked = (id: FieldId) => row.cells[id]!.formula || (!!row.mislabeled && NUTRITION.includes(id));
  const open = ids.filter((id) => !locked(id));
  const valueOf = (id: FieldId): Cell => auto.draft(day)[id] ?? row.cells[id]?.value ?? null;

  const [active, setActive] = useState<FieldId | null>(null);
  const [wrong, setWrong] = useState<{ id: FieldId; text: string } | null>(null);
  const target = useRef<FieldId | null>(null);
  const fresh = useRef(false); // the next digit replaces what was there
  const field = useField((t) => {
    const id = target.current;
    if (!id) return;
    if (!fits(id, t)) { setWrong({ id, text: t }); return; }
    if (t.trim() !== asText(valueOf(id))) auto.set(day, id, t.trim() ? parseNumber(t.trim())! : '');
  });
  const card = useRef<HTMLElement>(null);
  const input = (id: FieldId) => card.current?.querySelector<HTMLInputElement>(`#n-${id}`);

  const enter = (id: FieldId) => {
    if (target.current === id && field.text !== null) return;
    if (field.text !== null) flushSync(field.leave);
    target.current = id;
    fresh.current = true;
    const kept = wrong?.id === id ? wrong.text : asText(valueOf(id));
    setWrong(null);
    flushSync(() => { setActive(id); field.open(kept); });
    input(id)?.select();
  };
  const leave = () => { if (field.text === null) return; field.leave(); target.current = null; setActive(null); };
  const walk = (by: 1 | -1) => {
    const id = target.current;
    if (!id) return;
    if (field.text !== null && !fits(id, field.text)) { setWrong({ id, text: field.text }); return; }
    const to = open[open.indexOf(id) + by];
    if (to) input(to)?.focus(); else if (by > 0) { input(id)?.blur(); leave(); }
  };
  const type = (t: string) => { fresh.current = false; setWrong(null); field.type(t); };
  const press = (k: string) => {
    const was = fresh.current && k !== 'back' ? '' : field.text ?? '';
    if (k === 'back') type(was.slice(0, -1));
    else if (k === ',') { if (was && !was.includes(',')) type(`${was},`); }
    else if (was.replace(',', '').length < 6) type(was + k);
  };
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    const by = e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (e.key === 'Escape') { const el = e.currentTarget; setWrong(null); flushSync(field.cancel); target.current = null; setActive(null); el.blur(); }
    if (by) { e.preventDefault(); walk(by); }
  };
  useEffect(() => { if (active && phone) card.current?.querySelector('.entry.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [active, phone]);

  if (!ids.length) return null;
  const numberOf = (id: FieldId) => (active === id && field.text !== null && fits(id, field.text) ? parseNumber(field.text) : parseNumber(valueOf(id)));
  const [p, c, f] = (['protein', 'carbs', 'fat'] as const).map(numberOf);
  const sum = p !== null && c !== null && f !== null ? Math.round(p * 4 + c * 4 + f * 9) : null;
  let last: number | null = null, d = day;
  while (last === null && --d >= day - 14) last = tracker.duplicates.has(d) ? null : parseNumber(tracker.days.get(d)?.cells.weight?.value);
  const before = last !== null && `${d === today - 1 ? 'včera' : d === day - 1 ? 'den předtím' : 'naposledy'} ${num('weight', last)}`;
  const note = (id: FieldId) => { const g = goalText(id, row.goals[id]); return g ? `cíl ${g}${['kcal', 'steps'].includes(id) ? '' : ` ${unit(id)}`}` : id === 'weight' && before ? before : ''; };
  const offer = active === 'weight' && last !== null ? { label: `Jako ${d === today - 1 ? 'včera' : 'minule'} ${num('weight', last)}`, value: last }
    : active === 'kcal' && sum ? { label: `Z maker ${num('kcal', sum)}`, value: sum } : null;
  const filled = ids.filter((id) => (auto.draft(day)[id] === undefined ? hasValue(row, id) : auto.draft(day)[id] !== '')).length;

  return <>
    <section className="card numbers" ref={card} aria-label="Čísla dne">
      <div className="title"><h2>Čísla dne</h2><span className="muted">{filled} z {ids.length}</span><SaveState state={auto.state(day, ids)} /></div>
      {row.mislabeled && <p className="notice bad">Kalorie a makra nesedí k názvům sloupců, nejspíš jsou v tabulce prohozené. Do průměrů je nepočítám a nejdou odsud upravit.</p>}
      <SaveProblem auto={auto} day={day} ids={ids} />
      {ids.map((id) => {
        const v = numberOf(id), on = active === id, bad = wrong?.id === id, goal = row.goals[id];
        const share = row.mislabeled ? null : goalShare(v, goal), ok = goalState(id, v, goal) === 'ok';
        const [lo, hi] = FIELDS[id].range!;
        return <div key={id} className={`entry${on ? ' on' : ''}${v === null ? ' empty' : ''}${bad ? ' wrong' : ''}${share === null ? '' : ok ? ' ok' : ' off'}`}>
          <div><label htmlFor={`n-${id}`}><b>{FIELDS[id].label}</b><small>{note(id)}</small></label>
            {!phone && id === 'kcal' && v === null && !on && sum && !locked(id) ? <button className="offer" tabIndex={-1} onClick={() => auto.set(day, id, sum)}>Z maker {num('kcal', sum)}</button> : share !== null && <em>{share} %</em>}
            <span className="box"><input id={`n-${id}`} inputMode={phone ? 'none' : 'decimal'} enterKeyHint="next" autoComplete="off" placeholder="–" readOnly={locked(id)} aria-invalid={bad}
              value={on && field.text !== null ? field.text : bad ? wrong.text : v === null ? String(valueOf(id) ?? '') : num(id, v)}
              onFocus={() => { if (!locked(id)) enter(id); }} onClick={(e) => { if (fresh.current) e.currentTarget.select(); }}
              onChange={(e) => type(e.target.value.replace(/[^\d,.\s]/g, ''))} onKeyDown={keys}
              onBlur={(e) => { if (!card.current?.contains(e.relatedTarget) || !(e.relatedTarget instanceof HTMLInputElement)) leave(); }} />
              <label htmlFor={`n-${id}`}>{unit(id)}</label></span></div>
          {bad && <strong role="alert">Zadej číslo od {num('kcal', lo)} do {num('kcal', hi)}</strong>}
          <i aria-hidden="true">{share !== null && <s style={{ width: `${Math.min(100, share)}%` }} />}</i>
        </div>;
      })}
      {!phone && <p className="muted hint">Enter nebo šipka dolů přejde na další políčko.</p>}
    </section>
    {phone && active && (
      <div className="keypad" role="group" aria-label="Číselník" onMouseDown={(e) => e.preventDefault()}>
        <div className="title"><span><b>{FIELDS[active].label}</b> <small>{note(active)}</small></span>
          {offer && <button className="btn small line" onClick={() => { type(asText(offer.value)); walk(1); }}>{offer.label}</button>}
          <button className="square clear" aria-label="Zavřít číselník" onClick={() => { input(active)?.blur(); leave(); }}><Icon name="close" /></button></div>
        <div className="keys">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0'].map((k) => <button key={k} onClick={() => press(k)}>{k}</button>)}
          <button className="erase" aria-label="Smazat číslici" onClick={() => press('back')}><Icon name="erase" size={25} /></button>
          <button className="prev" disabled={open[0] === active} onClick={() => walk(-1)}>Zpět</button>
          <button className="next" onClick={() => walk(1)}>{open.at(-1) === active ? 'Hotovo' : 'Další'}<Icon name={open.at(-1) === active ? 'check' : 'right'} size={26} weight={2.6} /></button>
        </div>
      </div>
    )}
  </>;
}
