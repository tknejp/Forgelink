import { useState } from 'react';
import { type Day, formatDay, mondayOf, toYmd, weekday, weekdayName } from '../core/dates';
import { FIELDS, type FieldId } from '../core/fields';
import type { Client } from '../core/source';
import { dayStatus, questionsOf } from '../core/stats';
import { goalText as goalOf, answers, num } from './format';
import { hasValue, parseNumber } from '../core/tracker';
import type { Remap, Save } from './App';
import { Calendar } from './Calendar';
import { Columns, needsAttention } from './Columns';
import { type Draft, Flow } from './Flow';
import { Chevrons, Icon } from './Icon';
import { Numbers } from './Numbers';
import { WeekTab } from './WeekTab';

interface Props { client: Client; today: Day; save: Save; remap: Remap }
type Tab = 'day' | 'calendar' | 'week';
const TABS: [Tab, string][] = [['day', 'Dnes'], ['calendar', 'Kalendář'], ['week', 'Týden']];

export function ClientHome({ client, today, save, remap }: Props) {
  const [tab, setTab] = useState<Tab>('day');
  const [picked, setPicked] = useState(today);
  const [open, setOpen] = useState<{ what: 'flow' | 'numbers'; day: Day } | { what: 'columns' } | null>(null);
  // Unsaved answers survive leaving the questions.
  const [drafts, setDrafts] = useState<Record<Day, Draft>>({});
  const { tracker } = client;

  if (!tracker.days.size) {
    return <main className="phone"><p className="notice bad">V tabulce „{client.name}“ jsem nenašel žádnou část s datem a denními hodnotami. Zkontroluj, že je to správný soubor.</p></main>;
  }
  const close = () => { setOpen(null); scrollTo(0, 0); };
  if (open?.what === 'columns') return <Columns client={client} remap={remap} close={close} />;
  if (open) {
    const props = { client, day: open.day, save, close };
    return open.what === 'numbers' ? <Numbers {...props} />
      : <Flow {...props} today={today} draft={drafts[open.day] ?? {}} setDraft={(d) => setDrafts((all) => ({ ...all, [open.day]: d }))} />;
  }

  const go = (what: 'flow' | 'numbers', day: Day) => { setOpen({ what, day }); scrollTo(0, 0); };
  const pending = needsAttention(tracker.columns);
  return (
    <main className="phone tabbed">
      {pending > 0 && (
        <button className="notice ask" onClick={() => setOpen({ what: 'columns' })}>
          <b>{pending === 1 ? 'Jeden sloupec tabulky potřebuje potvrdit' : `Sloupce tabulky k potvrzení: ${pending}`}</b><Icon name="right" size={18} weight={3} />
        </button>
      )}
      {tab === 'day' && <Today client={client} today={today} go={go} columns={() => setOpen({ what: 'columns' })} pick={(d) => { setPicked(d); setTab('calendar'); }} />}
      {tab === 'calendar' && <>
        <Calendar tracker={tracker} today={today} selected={picked} onSelect={setPicked} />
        <DayCard client={client} day={picked} today={today} go={go} />
      </>}
      {tab === 'week' && <WeekTab tracker={tracker} today={today} />}
      <nav className="tabs" aria-label="Hlavní">
        {TABS.map(([id, label]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); scrollTo(0, 0); }}><Icon name={id} />{label}</button>
        ))}
      </nav>
    </main>
  );
}

type Go = (what: 'flow' | 'numbers', day: Day) => void;

function Today({ client, today, go, columns, pick }: { client: Client; today: Day; go: Go; columns: () => void; pick: (d: Day) => void }) {
  const { tracker } = client;
  const row = tracker.days.get(today);
  const usable = !!row && !tracker.duplicates.has(today);
  const asked = questionsOf(tracker, today);
  const left = asked.filter((id) => !hasValue(row, id)).length;
  const monday = mondayOf(today);
  return <>
    <div className="hello"><div><span className="muted cap">{weekdayName(today)} {formatDay(today)}</span><h1>Dnešní den</h1></div>
      <button className="square" aria-label="Sloupce v mojí tabulce" onClick={columns}><Icon name="sheet" /></button></div>
    {usable && asked.length > 0 && (left ? (
      <section className="hero">
        <div className="row"><div><h2>Jak ti dnes bylo?</h2><p>{left === asked.length ? `${answers(left)}, asi 20 vteřin` : `Zbývá ${answers(left)}`}</p></div><Chevrons size={32} dim /></div>
        <button onClick={() => go('flow', today)}>Vyplnit dnešek <Icon name="right" size={20} weight={3} /></button>
      </section>
    ) : (
      <section className="hero done">
        <div className="row"><h2>Dnešek máš vyplněný</h2><Icon name="check" size={34} weight={3} /></div>
        <button onClick={() => go('flow', today)}>Upravit odpovědi</button>
      </section>
    ))}
    {!usable && <p className="notice bad">{row ? 'Dnešní datum je v tabulce víckrát, takže do něj nezapisuji. Nech ho tam jen jednou.' : 'Dnešek v tabulce zatím není. Jakmile kouč přidá další týden, půjde vyplnit.'}</p>}
    {usable && <Figures client={client} day={today} edit={() => go('numbers', today)} />}
    <section className="strip"><h2>Tento týden</h2>
      <div>{Array.from({ length: 7 }, (_, i) => monday + i).map((d) => {
        const s = d > today ? 'future' : dayStatus(tracker, d);
        return <button key={d} disabled={d > today} aria-label={`${weekdayName(d)} ${formatDay(d)}`} onClick={() => pick(d)}><i>{['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'][weekday(d)]}</i>
          <b className={`day ${s}${d === today ? ' today' : ''}`}>{s === 'full' ? <Icon name="check" size={20} weight={3} /> : toYmd(d).d}</b></button>;
      })}</div>
    </section>
  </>;
}

/** The numbers of a day; Forgelink usually fills these in. */
function Figures({ client, day, edit }: { client: Client; day: Day; edit: () => void }) {
  const row = client.tracker.days.get(day)!;
  const value = (id: FieldId) => parseNumber(row.cells[id]?.value);
  const big = (['weight', 'kcal', 'steps'] as const).filter((id) => row.cells[id]);
  const macros = (['protein', 'carbs', 'fat'] as const).filter((id) => row.cells[id]);
  if (!big.length && !macros.length) return null;
  return (
    <section className="plate">
      <div className="row"><h2>Čísla dne</h2><button className="text" onClick={edit}><Icon name="edit" size={16} />Upravit</button></div>
      {row.mislabeled && <p className="notice bad">Kalorie a makra nesedí k názvům sloupců, nejspíš jsou v tabulce prohozené. Do průměrů je nepočítám.</p>}
      <div className="big">{big.map((id) => <div key={id}><i>{FIELDS[id].label}</i><span><b>{value(id) === null ? '–' : num(id, value(id)!)}</b>{FIELDS[id].unit && <i> {FIELDS[id].unit}</i>}</span></div>)}</div>
      {macros.some((id) => value(id) !== null) && <div className="macros">{macros.map((id) => {
        const v = value(id), g = row.goals[id], goal = goalOf(id, g);
        return <div key={id}><i>{FIELDS[id].label}</i><span><b>{v === null ? '–' : num(id, v)}</b>{goal && <i> / {goal} g</i>}</span>
          {goal && <div className="bar"><div style={{ width: `${Math.min(100, ((v ?? 0) / g!.min) * 100)}%` }} /></div>}</div>;
      })}</div>}
    </section>
  );
}

function DayCard({ client, day, today, go }: { client: Client; day: Day; today: Day; go: Go }) {
  const { tracker } = client;
  const row = tracker.days.get(day);
  const title = <h2 className="cap">{day === today ? 'Dnes' : weekdayName(day)} {formatDay(day)}</h2>;
  if (!row || tracker.duplicates.has(day)) {
    return <section className="paper-card">{title}<p>{row ? 'Tohle datum je v tabulce víckrát, takže do něj nezapisuji. Nech ho tam jen jednou.' : 'Tenhle den v tabulce není.'}</p></section>;
  }
  const asked = questionsOf(tracker, day);
  const missing = asked.filter((id) => !hasValue(row, id));
  return <>
    <section className="paper-card">{title}
      {asked.length > 0 && <p>{missing.length ? `Máš ${asked.length - missing.length} z ${answers(asked.length)}.` : 'Všechny odpovědi máš.'}</p>}
      {missing.length > 0 && missing.length < asked.length && <div className="missing">{missing.map((id) => <span key={id}>Chybí {FIELDS[id].label.toLowerCase()}</span>)}</div>}
      {asked.length > 0 && <button className={missing.length ? 'primary' : 'outline'} onClick={() => go('flow', day)}>
        {missing.length === asked.length ? 'Vyplnit den' : missing.length ? `Doplnit ${answers(missing.length)}` : 'Upravit odpovědi'}</button>}
    </section>
    <Figures client={client} day={day} edit={() => go('numbers', day)} />
  </>;
}
