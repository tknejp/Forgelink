import { useState } from 'react';
import type { Day } from '../core/dates';
import type { Client } from '../core/source';
import { questionsOf, toFill } from '../core/stats';
import { hasValue } from '../core/tracker';
import type { Remap, Save } from './App';
import { Calendar } from './Calendar';
import { Columns, needsAttention } from './Columns';
import { DayTab } from './DayTab';
import { type Draft, Flow } from './Flow';
import { Icon } from './Icon';
import { Numbers } from './Numbers';
import { WeekTab } from './WeekTab';

interface Props { client: Client; today: Day; save: Save; remap: Remap }
type Tab = 'day' | 'calendar' | 'week';
const TABS: [Tab, string][] = [['day', 'Den'], ['calendar', 'Kalendář'], ['week', 'Týden']];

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
  const waiting = toFill(tracker, today).length + (questionsOf(tracker, today).some((id) => !hasValue(tracker.days.get(today), id)) ? 1 : 0);
  const pending = needsAttention(tracker.columns);
  return (
    <main className="phone tabbed">
      {pending > 0 && (
        <button className="notice ask" onClick={() => setOpen({ what: 'columns' })}>
          <b>{pending === 1 ? 'Jeden sloupec tabulky potřebuje potvrdit' : `Sloupce tabulky k potvrzení: ${pending}`}</b><Icon name="right" size={18} weight={3} />
        </button>
      )}
      {tab === 'day' && <DayTab client={client} day={picked} today={today} pick={setPicked} go={go} columns={() => { setOpen({ what: 'columns' }); scrollTo(0, 0); }} />}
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
