import { useState } from 'react';
import { type Day, formatDay, formatWeek, mondayOf, weekday } from '../core/dates';
import { FIELDS, type FieldId, isRestDay, rank, rankColor, rankInk } from '../core/fields';
import type { Client } from '../core/source';
import { expenditure, FEELINGS, fulfilment, overview, type Week, weeksOf } from '../core/stats';
import { parseGoal, parseNumber, type Patch, planGoals, weekRows } from '../core/tracker';
import type { Remap, Save } from './App';
import { reasons } from './CoachHome';
import { Columns } from './Columns';
import { goalText, num, signed, withUnit } from './format';
import { Icon } from './Icon';
import { WeightChart } from './WeightChart';

interface Props { client: Client; today: Day; save: Save; remap: Remap; close: () => void }
const TABLE: FieldId[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'steps'];

export function ClientDetail({ client, today, save, remap, close }: Props) {
  const [columns, setColumns] = useState(false);
  if (columns) return <Columns client={client} remap={remap} close={() => setColumns(false)} />;
  const { tracker } = client;
  const weeks = weeksOf(tracker).filter((w) => w.monday <= today).slice(-12);
  const now = weeks.at(-1);
  const prev = weeks.at(-2);
  const spend = expenditure(weeks, today);

  const why = reasons(client, overview(tracker, today));
  return (
    <main className="page">
      <button className="link" onClick={close}><Icon name="left" size={20} weight={3} />Klienti</button>
      <div className="pagehead"><div className="who"><h1>{client.name}</h1>{why.map((w) => <span className="flag" key={w}>{w}</span>)}</div>
        <button className="soft" onClick={() => setColumns(true)}>Sloupce</button></div>
      {!now ? <p className="notice bad">V tabulce jsem nenašel denní hodnoty. Zkontroluj sloupce nebo vybraný soubor.</p> : (
        <div className="detail">
          <div>
            <section className="plate">
              <div className="chart-head"><h2>Vývoj váhy</h2>
                <Figure label="Za týden" value={now.avg.weight === undefined || prev?.avg.weight === undefined ? '–' : signed(now.avg.weight - prev.avg.weight)} />
                <Figure label="Odhad výdeje" value={spend === null ? 'Málo dat' : withUnit('kcal', spend)} /></div>
              <WeightChart weeks={weeks} />
            </section>
            <Averages weeks={weeks} />
          </div>
          <div><GoalsCard client={client} today={today} save={save} /><Feelings client={client} today={today} /></div>
        </div>
      )}
    </main>
  );
}

const Figure = ({ label, value }: { label: string; value: string }) => <div><i>{label}</i><b>{value}</b></div>;

function Averages({ weeks }: { weeks: Week[] }) {
  const ids = TABLE.filter((id) => weeks.some((w) => w.avg[id] !== undefined));
  return (
    <section className="plate">
      <div><h2>Týdenní průměry</h2><p className="muted">Pod průměrem je cíl. Červeně je víc než 10 % mimo.</p></div>
      <div className="scroll"><table>
        <thead><tr><th scope="col">Týden</th><th scope="col">Váha</th>{ids.map((id) => <th scope="col" key={id}>{FIELDS[id].label}</th>)}</tr></thead>
        <tbody>{[...weeks].reverse().map((w) => (
          <tr key={w.monday}><th scope="row">{formatWeek(w.monday)}</th><td><b>{w.avg.weight === undefined ? '–' : num('weight', w.avg.weight)}</b></td>
            {ids.map((id) => {
              const f = fulfilment(w, id), off = f !== null && Math.abs(f - 1) > 0.1, goal = goalText(id, w.goals[id]);
              return <td key={id}><b className={off ? 'off' : ''}>{w.avg[id] === undefined ? '–' : num(id, w.avg[id]!)}{off && (f! > 1 ? ' ↑' : ' ↓')}</b>{goal && <i>{goal}</i>}</td>;
            })}</tr>
        ))}</tbody>
      </table></div>
    </section>
  );
}

function GoalsCard({ client, today, save }: { client: Client; today: Day; save: Save }) {
  const { tracker } = client;
  const thisWeek = mondayOf(today);
  const hasGoals = (m: Day) => Object.keys(weekRows(tracker, m)[0]?.goals ?? {}).length > 0;
  const rowOf = (m: Day) => Object.values(weekRows(tracker, m)[0]?.goals ?? {})[0]?.ref.row;
  // One long table has a single set of goals: "next week" would change this week too.
  const separate = hasGoals(thisWeek + 7) && rowOf(thisWeek + 7) !== rowOf(thisWeek);
  const [monday, setMonday] = useState(separate ? thisWeek + 7 : thisWeek);
  const [draft, setDraft] = useState<Partial<Record<FieldId, string>>>({});
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [problem, setProblem] = useState<string | null>(null);

  if (!hasGoals(monday)) {
    return <section className="paper-card"><h2>Cíle</h2><p>Nad tímhle týdnem v tabulce není řádek s cíli, takže je zatím nejde nastavit odsud.</p></section>;
  }
  const goals = weekRows(tracker, monday)[0].goals;
  const ids = (Object.keys(goals) as FieldId[]);
  const text = (id: FieldId) => draft[id] ?? String(goals[id]!.raw ?? '');
  const bad = ids.filter((id) => draft[id] !== undefined && (parseGoal(draft[id]) === null));
  const patch: Patch = {};
  for (const id of ids) if (draft[id] !== undefined && draft[id] !== String(goals[id]!.raw ?? '')) patch[id] = parseNumber(draft[id]) ?? draft[id]!;
  const dirty = Object.keys(patch).length > 0;
  const live = (id: FieldId) => parseGoal(draft[id] ?? goals[id]?.raw)?.[0];
  const [p, c, f] = [live('protein'), live('carbs'), live('fat')];
  const kcal = p !== undefined && c !== undefined && f !== undefined ? p * 4 + c * 4 + f * 9 : null;

  const submit = async () => {
    setState('saving');
    setProblem(null);
    try {
      await save(client.source.id, (t) => planGoals(t, monday, patch));
      setDraft({});
      setState('saved');
    } catch (e) { setState('idle'); setProblem((e as Error).message); }
  };
  const step = (id: FieldId) => (id === 'steps' ? 500 : id === 'kcal' ? 50 : id === 'weight' ? 0.5 : 5);
  const move = (id: FieldId, by: number) => {
    setDraft((d) => ({ ...d, [id]: String(Math.max(0, (parseNumber(d[id] ?? goals[id]!.raw) ?? 0) + by)).replace('.', ',') }));
    setState('idle');
  };
  const before = parseGoal(goals.kcal?.raw)?.[0];
  const diff = kcal !== null && before !== undefined ? Math.round(kcal - before) : 0;
  return (
    <section className="paper-card goals">
      <div><h2>{!separate ? 'Cíle' : monday > thisWeek ? 'Cíle na příští týden' : 'Cíle na tento týden'}</h2>
        <p>{separate ? `${formatWeek(monday)}, denně` : 'Platí pro celou tabulku, ve které je tento týden.'}</p></div>
      {separate && <div className="switch">{[thisWeek, thisWeek + 7].map((m, i) => (
        <button key={m} aria-pressed={m === monday} onClick={() => { setMonday(m); setDraft({}); setState('idle'); }}>{i ? 'Příští týden' : 'Tento týden'}</button>))}</div>}
      {ids.filter((id) => !goals[id]!.formula).map((id) => {
        const plain = parseNumber(text(id)) !== null;
        return <div className="goal" key={id}><label htmlFor={`goal-${id}`}>{FIELDS[id].label}{plain && FIELDS[id].unit && <i>{FIELDS[id].unit}</i>}{bad.includes(id) && <em>Číslo nebo rozsah, třeba 35-40</em>}</label>
          {plain && <button aria-label={`${FIELDS[id].label} ubrat`} onClick={() => move(id, -step(id))}>−</button>}
          <input id={`goal-${id}`} value={text(id)} aria-invalid={bad.includes(id)} className={plain ? '' : 'long'} onChange={(e) => { setDraft((d) => ({ ...d, [id]: e.target.value })); setState('idle'); }} />
          {plain && <button aria-label={`${FIELDS[id].label} přidat`} onClick={() => move(id, step(id))}>+</button>}</div>;
      })}
      {goals.kcal?.formula && <div className="total"><span>Kalorie<i>{diff === 0 ? 'počítá tabulka z maker' : `o ${num('kcal', Math.abs(diff))} ${diff > 0 ? 'víc' : 'méně'} než teď`}</i></span><output>{kcal !== null ? num('kcal', kcal) : goalText('kcal', goals.kcal) ?? '–'}</output></div>}
      {problem && <p className="notice bad" role="alert">{problem}</p>}
      <button className="primary" disabled={!dirty || bad.length > 0 || state === 'saving'} onClick={submit}>
        {state === 'saving' ? 'Ukládám…' : state === 'saved' && !dirty ? 'Uloženo do tabulky' : 'Uložit cíle'}</button>
    </section>
  );
}

/** The last seven finished days, each answer coloured from best to worst. */
function Feelings({ client, today }: { client: Client; today: Day }) {
  const { tracker } = client;
  const range = Array.from({ length: 7 }, (_, i) => today - 7 + i);
  const ids = FEELINGS.filter((id) => range.some((d) => tracker.days.get(d)?.cells[id]));
  if (!ids.length) return null;
  const notes = range.flatMap((d) => {
    const v = tracker.days.get(d)?.cells.notes?.value;
    return v ? [{ d, v: String(v) }] : [];
  });
  return (
    <section className="plate">
      <h2>Jak se cítil/a</h2>
      <div className="feel" role="table" aria-label="Odpovědi za posledních 7 dní">
        <div role="row"><span role="columnheader" aria-label="Otázka" />{range.map((d) => <i role="columnheader" key={d}>{['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'][weekday(d)]}</i>)}</div>
        {ids.map((id) => (
          <div role="row" key={id}><b role="rowheader">{FIELDS[id].label}</b>{range.map((d) => {
            const v = tracker.days.get(d)?.cells[id]?.value;
            const r = v ? rank(tracker.options[id] ?? [], v) : null;
            const name = `${formatDay(d)}: ${v ? String(v) : 'nevyplněno'}`;
            return <span role="cell" key={d} title={name} aria-label={name} className={v ? '' : 'none'} style={v ? { background: rankColor(id, r), color: rankInk(id, r) } : undefined}>
              {!v ? '–' : r !== null ? r + 1 : isRestDay(String(v)) ? '×' : '?'}</span>;
          })}</div>
        ))}
      </div>
      <p className="muted">1 nejlepší, 5 nejhorší volba v tabulce, × bez tréninku.</p>
      {notes.map(({ d, v }) => <p key={d} className="note"><b>{formatDay(d)}</b> {v}</p>)}
    </section>
  );
}
