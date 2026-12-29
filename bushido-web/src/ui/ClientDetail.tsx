import { useState } from 'react';
import { type Day, formatDay, formatWeek, mondayOf } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { expenditure, FEELINGS, fulfilment, type Week, weeksOf } from '../core/stats';
import { parseGoal, parseNumber, type Patch, planGoals, weekRows } from '../core/tracker';
import type { Remap, Save } from './App';
import { Columns } from './Columns';
import { goalText, num, signed, withUnit } from './format';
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

  return (
    <main className="page">
      <button className="link" onClick={close}>‹ Klienti</button>
      <div className="pagehead"><h1>{client.name}</h1><button className="soft" onClick={() => setColumns(true)}>Sloupce</button></div>
      {!now ? <p className="notice bad">V tabulce jsem nenašel denní hodnoty. Zkontroluj sloupce nebo vybraný soubor.</p> : <>
        <div className="tiles">
          <Tile label="Ø váha tento týden" value={now.avg.weight === undefined ? '–' : withUnit('weight', now.avg.weight)} />
          <Tile label="Změna za týden" value={now.avg.weight === undefined || prev?.avg.weight === undefined ? '–' : signed(now.avg.weight - prev.avg.weight)} />
          <Tile label="Odhad výdeje" value={spend === null ? 'Málo dat' : withUnit('kcal', spend)} />
        </div>
        <div className="two wideleft">
          <div>
            <section className="card"><h2>Průměrná váha po týdnech</h2><WeightChart weeks={weeks} /></section>
            <Averages weeks={weeks} />
          </div>
          <div>
            <GoalsCard client={client} today={today} save={save} />
            <Feelings client={client} today={today} />
          </div>
        </div>
      </>}
    </main>
  );
}

const Tile = ({ label, value }: { label: string; value: string }) => <div className="tile"><i>{label}</i><b>{value}</b></div>;

function Averages({ weeks }: { weeks: Week[] }) {
  const ids = TABLE.filter((id) => weeks.some((w) => w.avg[id] !== undefined));
  return (
    <section className="card">
      <h2>Týdenní průměry</h2>
      <div className="scroll">
        <table>
          <thead><tr><th>Týden</th><th>Váha</th>{ids.map((id) => <th key={id}>{FIELDS[id].label}</th>)}</tr></thead>
          <tbody>
            {[...weeks].reverse().map((w) => (
              <tr key={w.monday}>
                <th>{formatWeek(w.monday)}</th>
                <td>{w.avg.weight === undefined ? '–' : num('weight', w.avg.weight)}</td>
                {ids.map((id) => {
                  const f = fulfilment(w, id);
                  const off = f !== null && Math.abs(f - 1) > 0.1;
                  const goal = goalText(id, w.goals[id]);
                  return <td key={id} className={off ? 'off' : ''}>{w.avg[id] === undefined ? '–' : num(id, w.avg[id]!)}{off && (f! > 1 ? ' ↑' : ' ↓')}
                    {goal && <i>{goal}</i>}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Pod průměrem je cíl. Šipka znamená odchylku větší než 10 %.</p>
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
    return <section className="card"><h2>Cíle</h2><p className="muted">Nad tímhle týdnem v tabulce není řádek s cíli, takže je zatím nejde nastavit odsud.</p></section>;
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
  return (
    <section className="card">
      <h2>Cíle</h2>
      {separate && (
        <div className="chips tabs">
          {[thisWeek, thisWeek + 7].map((m, i) => (
            <button key={m} aria-pressed={m === monday} onClick={() => { setMonday(m); setDraft({}); setState('idle'); }}>{i ? 'Příští týden' : 'Tento týden'}</button>
          ))}
        </div>
      )}
      <p className="muted small">{separate ? formatWeek(monday) : 'Platí pro celou tabulku, ve které je tento týden.'}</p>
      <div className="numbers">
        {ids.map((id) => {
          const locked = goals[id]!.formula;
          return (
            <label key={id} className={bad.includes(id) ? 'number bad' : 'number'}>
              <span>{FIELDS[id].label}</span>
              <div>{locked
                ? <output>{id === 'kcal' && kcal !== null ? num('kcal', kcal) : goalText(id, goals[id]) ?? '–'}</output>
                : <input inputMode="text" value={text(id)} onChange={(e) => { setDraft((d) => ({ ...d, [id]: e.target.value })); setState('idle'); }} />}
                {FIELDS[id].unit && !/[a-z]/i.test(text(id)) && <i>{FIELDS[id].unit}</i>}</div>
              {locked && <em className="calm">Počítá tabulka</em>}
              {bad.includes(id) && <em>Zadej číslo nebo rozsah, třeba 35-40</em>}
            </label>
          );
        })}
      </div>
      {problem && <p className="notice bad" role="alert">{problem}</p>}
      <button className="primary wide" disabled={!dirty || bad.length > 0 || state === 'saving'} onClick={submit}>
        {state === 'saving' ? 'Ukládám…' : state === 'saved' && !dirty ? 'Uloženo do tabulky' : 'Uložit cíle'}
      </button>
    </section>
  );
}

/** The last seven finished days, each hand-filled field as a row of dots. */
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
    <section className="card">
      <h2>Posledních 7 dní</h2>
      <div className="scroll">
        <table className="feel">
          <thead><tr><th />{range.map((d) => <th key={d}>{formatDay(d)}</th>)}</tr></thead>
          <tbody>
            {ids.map((id) => (
              <tr key={id}><th>{FIELDS[id].label}</th>
                {range.map((d) => {
                  const v = tracker.days.get(d)?.cells[id]?.value;
                  const o = tracker.options[id] ?? [];
                  const at = v ? o.indexOf(String(v)) : -1;
                  return <td key={d} title={v ? String(v) : 'nevyplněno'}>{v ? <span className={at < 0 || String(v) === 'Bez tréninku' ? 'mark' : `mark l${Math.min(at, 4)}`}>{at < 0 ? '?' : String(v) === 'Bez tréninku' ? '×' : at + 1}</span> : <span className="mark none">–</span>}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">1 je první (nejlepší) možnost v nabídce tabulky, × den bez tréninku, pomlčka nevyplněno.</p>
      {notes.map(({ d, v }) => <p key={d} className="note"><b>{formatDay(d)}</b> {v}</p>)}
    </section>
  );
}
