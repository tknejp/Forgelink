import { useState } from 'react';
import { type Day, formatDay, mondayOf, toYmd, weekday, weekdayName } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { dayStatus, type DayStatus, goalState, missingOf, questionsOf, toFill } from '../core/stats';
import { hasValue, parseNumber, type Tracker } from '../core/tracker';
import { answers, DOW, goalText, num } from './format';
import { Chevrons, Icon } from './Icon';
import { useSwipe } from './useSwipe';

interface Props { client: Client; day: Day; today: Day; pick: (d: Day) => void; go: (what: 'flow' | 'numbers', day: Day) => void; columns: () => void }

const STATUS: Record<DayStatus, string> = { full: 'vyplněno', partial: 'něco chybí', few: 'většina chybí', empty: 'prázdné', none: 'není v tabulce' };
const AT = ['v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu', 'v neděli'];

export function DayTab({ client, day, today, pick, go, columns }: Props) {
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
  const asked = questionsOf(tracker, day);
  const left = asked.filter((id) => !hasValue(row, id)).length;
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
        {usable && asked.length > 0 && (left ? (
          <section className="hero">
            <div className="row"><div><h2>{now ? 'Jak ti dnes bylo?' : `Jak ti bylo ${AT[weekday(day)]}?`}</h2><p>{left === asked.length ? `${answers(left)}, asi 20 vteřin` : `Zbývá ${answers(left)}`}</p></div><Chevrons size={32} /></div>
            <button onClick={() => go('flow', day)}>{left < asked.length ? 'Doplnit' : now ? 'Vyplnit dnešek' : 'Vyplnit den'} <Icon name="right" size={20} weight={3} /></button>
          </section>
        ) : (
          <section className="hero done">
            <div className="row"><h2>Odpovědi máš hotové</h2><Icon name="check" size={32} weight={3} /></div>
            <button onClick={() => go('flow', day)}>Upravit</button>
          </section>
        ))}
        {!usable && <p className="notice bad">{row ? 'Tohle datum je v tabulce víckrát, takže do něj nezapisuji. Nech ho tam jen jednou.' : now ? 'Dnešek v tabulce zatím není. Jakmile kouč přidá další týden, půjde vyplnit.' : 'Tenhle den v tabulce není.'}</p>}
        {usable && <Figures tracker={tracker} day={day} today={today} edit={() => go('numbers', day)} />}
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
function Figures({ tracker, day, today, edit }: { tracker: Tracker; day: Day; today: Day; edit: () => void }) {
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
