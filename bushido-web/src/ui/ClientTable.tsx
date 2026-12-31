import { type KeyboardEvent, useState } from 'react';
import { type Day, formatDay, formatWeek, mondayOf } from '../core/dates';
import { FIELD_IDS, FIELDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { goalState, weekOf } from '../core/stats';
import { type Cell, NUTRITION, parseGoal, parseNumber, type Patch, planGoals, weekRows } from '../core/tracker';
import type { Save } from './App';
import { failure } from './ClientPage';
import { DOW, num, unit } from './format';
import { href } from './hooks';
import { Icon } from './Icon';
import { asText, fits } from './Numbers';
import { Problem } from './parts';
import { useAutosave } from './useAutosave';
import { useField } from './useField';

/** The client's week as a table the coach can type into; every cell saves itself. */
export function ClientTable({ client, today, save }: { client: Client; today: Day; save: Save }) {
  const { tracker } = client;
  const [monday, setMonday] = useState(mondayOf(today));
  const [failed, setFailed] = useState<Error | null>(null);
  const auto = useAutosave(client, save);
  const rows = weekRows(tracker, monday), goals = rows[0]?.goals ?? {}, week = weekOf(tracker, monday);
  const ids = FIELD_IDS.filter((id) => rows.some((r) => r.cells[id]));
  const all = [...tracker.days.keys()], first = mondayOf(Math.min(...all)), last = mondayOf(Math.max(...all));
  const states = rows.map((r) => auto.state(r.day, ids));
  const setGoal = (id: FieldId, t: string) => {
    if (parseGoal(t) === null) { setFailed(new Error('Cíl musí být číslo nebo rozsah, třeba 30-35.')); return; }
    setFailed(null);
    const patch: Patch = { [id]: parseNumber(t) ?? t };
    save(client.source.id, (x) => planGoals(x, monday, patch)).catch((e: Error) => setFailed(e));
  };
  const keys = (e: KeyboardEvent<HTMLElement>) => {
    const by = e.key === 'Enter' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, el = e.target as HTMLElement;
    if (!by || el.tagName !== 'INPUT') return;
    e.preventDefault();
    const col = [...e.currentTarget.querySelectorAll<HTMLInputElement>(`input[data-col="${el.dataset.col}"]`)].filter((x) => !x.readOnly);
    const to = col[col.indexOf(el as HTMLInputElement) + by];
    if (to) { to.focus(); to.select(); } else el.blur();
  };
  return <>
    <div className="weekbar"><button className="square" aria-label="Předchozí týden" disabled={monday <= first} onClick={() => setMonday(monday - 7)}><Icon name="left" /></button>
      <h2>{formatWeek(monday)}</h2><button className="square" aria-label="Další týden" disabled={monday >= last} onClick={() => setMonday(monday + 7)}><Icon name="right" /></button>
      <span className="saving" role="status">{states.includes('saving') ? 'Ukládám…' : states.includes('saved') ? <><Icon name="check" size={14} weight={3.4} />Uloženo</> : null}</span>
      <a className="btn" href={href('klient', client.source.id, 'sloupce')}>Sloupce</a>
      {client.source.url && <a className="btn" href={client.source.url} target="_blank" rel="noreferrer"><Icon name="sheet" size={18} />Otevřít v Sheets</a>}</div>
    {auto.problem && <Problem text={auto.problem.text} signIn={auto.problem.signIn} retry={auto.retry} />}
    {failure(failed)}
    {!rows.length ? <p className="card muted">Tenhle týden v tabulce není.</p> : <div className="table sheet" onKeyDown={keys}><table>
      <thead><tr><th scope="col">Den</th>{ids.map((id) => <th scope="col" key={id} className={FIELDS[id].kind}>{FIELDS[id].label}{unit(id) && id !== 'kcal' ? ` (${unit(id)})` : ''}</th>)}</tr></thead>
      <tbody>
        <tr className="goalrow"><th scope="row">Cíl</th>{ids.map((id) => <td key={id}>{!goals[id] ? null : goals[id]!.formula ? <span title="Počítá tabulka z maker">{num(id, goals[id]!.min)}</span>
          : <Box key={`${monday}${id}`} label={`Cíl ${FIELDS[id].label}`} col={`g${id}`} text={String(goals[id]!.raw ?? '')} commit={(t) => { setGoal(id, t); return true; }} />}</td>)}</tr>
        {rows.map((r) => <tr key={r.day} className={r.day === today ? 'today' : ''}><th scope="row">{DOW[r.day - monday]} {formatDay(r.day)}</th>{ids.map((id) => {
          const cell = r.cells[id], name = `${FIELDS[id].label}, ${DOW[r.day - monday]} ${formatDay(r.day)}`;
          if (!cell) return <td key={id} />;
          const v: Cell = auto.draft(r.day)[id] ?? cell.value ?? null, locked = cell.formula || tracker.duplicates.has(r.day) || (r.mislabeled && NUTRITION.includes(id)), options = tracker.options[id];
          return <td key={id}>{options === null ? <input type="checkbox" aria-label={name} disabled={locked} checked={v === true} onChange={(e) => auto.set(r.day, id, e.target.checked)} />
            : options?.length ? <select aria-label={name} disabled={locked} className={v ? '' : 'none'} value={String(v ?? '')} onChange={(e) => auto.set(r.day, id, e.target.value)}><option value="">–</option>{[...new Set([...options, ...(v ? [String(v)] : [])])].map((o) => <option key={o}>{o}</option>)}</select>
              : <Box label={name} col={id} locked={locked} long={FIELDS[id].kind === 'text'} text={FIELDS[id].kind === 'number' ? asText(v) : String(v ?? '')}
                commit={(t) => { if (FIELDS[id].kind !== 'number') { auto.set(r.day, id, t); return true; } if (!fits(id, t)) return false; auto.set(r.day, id, t.trim() ? parseNumber(t.trim())! : ''); return true; }} />}</td>;
        })}</tr>)}
      </tbody>
      <tfoot><tr><th scope="row">Průměr</th>{ids.map((id) => { const s = goalState(id, week.avg[id], goals[id]); return <td key={id} className={s && s !== 'ok' ? 'warn' : ''}>{week.avg[id] === undefined ? '' : num(id, week.avg[id]!)}</td>; })}</tr></tfoot>
    </table></div>}
    <p className="muted">Všechno se rovnou píše do klientovy tabulky.{goals.kcal?.formula ? ' Kalorie v cíli počítá tabulka z maker.' : ''}</p>
  </>;
}

function Box({ label, col, text, locked = false, long = false, commit }: { label: string; col: string; text: string; locked?: boolean; long?: boolean; commit: (t: string) => boolean }) {
  const [wrong, setWrong] = useState<string | null>(null);
  const field = useField((t) => { if (t.trim() === text) { setWrong(null); return; } setWrong(commit(t.trim()) ? null : t); });
  return <input aria-label={label} data-col={col} className={long ? 'long' : ''} readOnly={locked} aria-invalid={wrong !== null} title={wrong !== null ? 'Tohle číslo nevypadá správně' : undefined} autoComplete="off"
    value={field.text ?? wrong ?? text} onFocus={(e) => { if (!locked) { field.open(wrong ?? text); const el = e.target; requestAnimationFrame(() => el.select()); } }} onChange={(e) => field.type(e.target.value)} onBlur={field.leave} />;
}
