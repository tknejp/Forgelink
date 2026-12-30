import { useState } from 'react';
import type { Day } from '../core/dates';
import type { Client } from '../core/source';
import { questionsOf, toFill } from '../core/stats';
import { hasValue } from '../core/tracker';
import type { Remap, Save } from './App';
import { Calendar } from './Calendar';
import { Columns, needsAttention } from './Columns';
import { DayTab } from './DayTab';
import { Icon } from './Icon';
import { useAutosave } from './useAutosave';
import { WeekTab } from './WeekTab';

interface Props { client: Client; today: Day; save: Save; remap: Remap }
type Tab = 'day' | 'calendar' | 'week';
const TABS: [Tab, string][] = [['day', 'Den'], ['calendar', 'Kalendář'], ['week', 'Týden']];

export function ClientHome({ client, today, save, remap }: Props) {
  const [tab, setTab] = useState<Tab>('day');
  const [picked, setPicked] = useState(today);
  const [columns, setColumns] = useState(false);
  const auto = useAutosave(client, save);
  const { tracker } = client;

  if (!tracker.days.size) {
    return <main className="phone"><p className="notice bad">V tabulce „{client.name}“ jsem nenašel žádnou část s datem a denními hodnotami. Zkontroluj, že je to správný soubor.</p></main>;
  }
  const showColumns = (on: boolean) => { setColumns(on); scrollTo(0, 0); };
  if (columns) return <Columns client={client} remap={remap} close={() => showColumns(false)} />;

  const waiting = toFill(tracker, today).length + (questionsOf(tracker, today).some((id) => !hasValue(tracker.days.get(today), id)) ? 1 : 0);
  const pending = needsAttention(tracker.columns);
  return (
    <main className="phone tabbed">
      {pending > 0 && (
        <button className="notice ask" onClick={() => showColumns(true)}>
          <b>{pending === 1 ? 'Jeden sloupec tabulky potřebuje potvrdit' : `Sloupce tabulky k potvrzení: ${pending}`}</b><Icon name="right" size={18} weight={3} />
        </button>
      )}
      {tab === 'day' && <DayTab client={client} day={picked} today={today} pick={setPicked} auto={auto} save={save} columns={() => showColumns(true)} />}
      {tab === 'calendar' && <Calendar tracker={tracker} today={today} selected={picked} onSelect={(d) => { setPicked(d); setTab('day'); scrollTo(0, 0); }} />}
      {tab === 'week' && <WeekTab tracker={tracker} today={today} />}
      <nav className="tabs" aria-label="Hlavní">
        {TABS.map(([id, label]) => (
          <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => { if (id === 'day') setPicked(today); setTab(id); scrollTo(0, 0); }}>
            <span><Icon name={id} />{id === 'day' && waiting > 0 && <em aria-label={`Dnů k doplnění: ${waiting}`}>{waiting}</em>}</span>{label}</button>
        ))}
      </nav>
    </main>
  );
}
