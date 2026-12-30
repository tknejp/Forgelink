import { useState } from 'react';
import { type Day, formatDay, mondayOf, toYmd, weekday, weekdayName } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { dayStatus, type DayStatus, goalState, missingOf, toFill } from '../core/stats';
import { parseNumber } from '../core/tracker';
import type { Save } from './App';
import { Answers } from './Answers';
import { DOW, goalText, num } from './format';
import { Icon } from './Icon';
import { Numbers } from './Numbers';
import type { Autosave } from './useAutosave';
import { useSwipe } from './useSwipe';

interface Props { client: Client; day: Day; today: Day; pick: (d: Day) => void; auto: Autosave; save: Save; columns: () => void }

const STATUS: Record<DayStatus, string> = { full: 'vyplněno', partial: 'něco chybí', few: 'většina chybí', empty: 'prázdné', none: 'není v tabulce' };

export function DayTab({ client, day, today, pick, auto, save, columns }: Props) {
  const { tracker } = client;
  const [first] = useState(() => Math.min(today, ...tracker.days.keys()));
  const [side, setSide] = useState('');
  const move = (to: Day) => {
    const next = Math.max(first, Math.min(today, to));
    if (next === day) return;
    setSide(next > day ? 'later' : 'earlier');
    pick(next);
  };
  const byDay = useSwipe((by) => move(day + by));
  const byWeek = useSwipe((by) => move(day + by * 7), true);
  const monday = mondayOf(day);

  const row = tracker.days.get(day);
  const usable = !!row && !tracker.duplicates.has(day);
  const others = toFill(tracker, today).filter((d) => d.day !== day);
  const now = day === today;

  return <>
    <nav className="strip" aria-label="Dny v týdnu" {...byWeek}>
      {Array.from({ length: 7 }, (_, i) => monday + i).map((d) => {
        const s = d > today ? 'future' : dayStatus(tracker, d);
        return <button key={d} disabled={d > today || d < first} aria-pressed={d === day} className={d === today ? 'now' : ''}
          aria-label={`${weekdayName(d)} ${formatDay(d)}${d > today ? '' : `, ${STATUS[s as DayStatus]}`}`} onClick={() => move(d)}>
          <i>{DOW[weekday(d)]}</i><b className={`day ${s}`}>{toYmd(d).d}</b>
          <span>{s === 'full' ? <Icon name="check" size={16} weight={3.5} /> : d < today && missingOf(tracker, d).length > 0 && <em />}</span></button>;
      })}
    </nav>
    <div className="daypage" {...byDay}>
      <div className="hello">
        <button className="square" aria-label="Předchozí den" disabled={day <= first} onClick={() => move(day - 1)}><Icon name="left" /></button>
        <div aria-live="polite"><h1 className="cap">{now ? 'Dnes' : day === today - 1 ? 'Včera' : weekdayName(day)}</h1><span className="muted">{now || day === today - 1 ? `${weekdayName(day)} ` : ''}{formatDay(day)}</span></div>
        <button className="square" aria-label="Další den" disabled={now} onClick={() => move(day + 1)}><Icon name="right" /></button>
      </div>
      <div key={day} className={`stack-day ${side}`}>
        {!now && <button className="text back" onClick={() => move(today)}>Zpět na dnešek<Icon name="right" size={16} weight={3} /></button>}
        {usable && <Answers tracker={tracker} day={day} today={today} auto={auto} />}
        {!usable && <p className="notice bad">{row ? 'Tohle datum je v tabulce víckrát, takže do něj nezapisuji. Nech ho tam jen jednou.' : now ? 'Dnešek v tabulce zatím není. Jakmile kouč přidá další týden, půjde vyplnit.' : 'Tenhle den v tabulce není.'}</p>}
        {usable && <Figures client={client} day={day} today={today} save={save} />}
      </div>
      {others.length > 0 && <section className="todo">
        <h2><Icon name="bell" />Ještě chybí</h2>
        {others.slice(0, 3).map((d) => <button key={d.day} onClick={() => { move(d.day); scrollTo(0, 0); }}><span><b className="cap">{weekdayName(d.day)} {formatDay(d.day)}</b><i>{list(d.missing)}</i></span><Icon name="right" size={18} weight={3} /></button>)}
        {others.length > 3 && <p>A dalších dnů: {others.length - 3}. Najdeš je v kalendáři.</p>}
      </section>}
      <button className="quiet" onClick={columns}><Icon name="sheet" size={20} />Sloupce v mojí tabulce</button>
    </div>
  </>;
}

/** "výkon, regenerace a 2 další" */
function list(ids: FieldId[]) {
  const names = ids.map((id) => FIELDS[id].label.toLowerCase());
  const rest = names.length - 3;
  return rest > 0 ? `${names.slice(0, 3).join(', ')} a ${rest} další${rest > 4 ? 'ch' : ''}` : names.join(', ');
}

/** The numbers of a day; Forgelink usually fills these in. */
function Figures({ client, day, today, save }: { client: Client; day: Day; today: Day; save: Save }) {
  const { tracker } = client;
  const [editing, setEditing] = useState(false);
  const edit = () => setEditing(true);
  const row = tracker.days.get(day)!;
  const value = (id: FieldId) => parseNumber(row.cells[id]?.value);
  const big = (['weight', 'kcal', 'steps'] as const).filter((id) => row.cells[id]);
  const macros = (['protein', 'carbs', 'fat'] as const).filter((id) => row.cells[id]);
  if (!big.length && !macros.length) return null;
  const missing = day < today ? missingOf(tracker, day) : [];
  // Too little is a miss only once the day is over.
  const tone = (id: FieldId) => {
    const s = row.mislabeled ? null : goalState(id, value(id), row.goals[id]);
    return s === 'ok' ? 'ok' : s === 'high' || (s === 'low' && day < today) ? 'off' : '';
  };
  if (editing) return <Numbers client={client} day={day} save={save} close={() => setEditing(false)} />;
  return (
    <section className="plate">
      <div className="row"><h2>Čísla dne</h2><button className="text" onClick={edit}><Icon name="edit" size={16} />Upravit</button></div>
      {row.mislabeled && <p className="notice bad">Kalorie a makra nesedí k názvům sloupců, nejspíš jsou v tabulce prohozené. Do průměrů je nepočítám.</p>}
      <div className="big">{big.map((id) => <div key={id}><i>{FIELDS[id].label}</i>{value(id) !== null
        ? <span><b>{num(id, value(id)!)}</b>{FIELDS[id].unit && <i> {FIELDS[id].unit}</i>}{tone(id) === 'ok' && <span className="met"><Icon name="check" size={16} weight={3.5} />v cíli</span>}</span>
        : missing.includes(id) ? <button className="add" onClick={edit}>Doplnit</button> : <b>–</b>}</div>)}</div>
      {macros.some((id) => value(id) !== null) && <div className="macros">{macros.map((id) => {
        const v = value(id), g = row.goals[id], goal = goalText(id, g);
        return <div key={id}><i>{FIELDS[id].label}</i><span><b>{v === null ? '–' : num(id, v)}</b>{goal && <i> / {goal} g</i>}</span>
          {goal && <div className={`bar ${tone(id)}`}><div style={{ width: `${Math.min(100, ((v ?? 0) / g!.min) * 100)}%` }} /></div>}</div>;
      })}</div>}
    </section>
  );
}
